// Escena 3D del visor. Se descarga aparte (three.js pesa) y solo cuando alguien abre la vitrina.
//
// Rendimiento: el lienzo dibuja solo cuando algo cambia (frameloop «demand»): al arrastrar, durante
// una transición o mientras gira solo. Quieto, no gasta GPU. El entorno de luz se genera en el
// navegador, sin descargar mapas HDR, y la sombra es una textura fija en vez de un mapa de sombras.

import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { use, useEffect, useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import { MathUtils, NeutralToneMapping, PMREMGenerator, Spherical, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { cargarModelo } from './modelos';
import { crearSombra, MARGEN_SOMBRA, type Huella } from './texturas';
import type { DefinicionModelo, Vista } from './tipos';

export interface ControlVisor {
  /** Gira alrededor del repuesto: azimut a la derecha y altura hacia arriba, en radianes. */
  girar: (azimut: number, altura: number) => void;
  /** Multiplica la distancia de la cámara: menos de 1 acerca. */
  acercar: (factor: number) => void;
  vistaInicial: () => void;
}

export interface PropsEscena {
  ref?: Ref<ControlVisor>;
  sku: string;
  oscuro: boolean;
  reducido: boolean;
  girando: boolean;
  /** Interruptor de la ficha: por dentro, en corte, caliente… */
  alterno: boolean;
  seleccionada: string | null;
  resaltada: string | null;
  onResaltar: (parte: string | null) => void;
  onSeleccionar: (parte: string) => void;
  /** La persona arrastró o usó la rueda: se detiene el giro solo. */
  onInteraccion: () => void;
  onListo: () => void;
}

const LIMITES = { distanciaMinima: 2.2, distanciaMaxima: 11, alturaMinima: 0.12, alturaMaxima: 1.5 } as const;

interface Destino {
  objetivo: Vector3;
  esferica: Spherical;
}

function Entorno() {
  const gl = useThree((estado) => estado.gl);
  const escena = useThree((estado) => estado.scene);
  const invalidate = useThree((estado) => estado.invalidate);

  useEffect(() => {
    const generador = new PMREMGenerator(gl);
    const sala = new RoomEnvironment();
    const mapa = generador.fromScene(sala, 0.04).texture;
    sala.dispose();
    generador.dispose();
    escena.environment = mapa;
    escena.environmentIntensity = 0.42;
    invalidate();
    return () => {
      escena.environment = null;
      mapa.dispose();
    };
  }, [gl, escena, invalidate]);

  return null;
}

function Sombra({ oscuro, huella }: { oscuro: boolean; huella: Huella }) {
  const textura = useMemo(() => crearSombra(huella), [huella]);
  useEffect(() => () => textura.dispose(), [textura]);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]} renderOrder={-1}>
      <planeGeometry args={[huella.ancho + MARGEN_SOMBRA * 2, huella.fondo + MARGEN_SOMBRA * 2]} />
      <meshBasicMaterial map={textura} transparent depthWrite={false} toneMapped={false} opacity={oscuro ? 1 : 0.85} />
    </mesh>
  );
}

/** Mano sobre una parte que se puede elegir; agarre mientras se arrastra (lo pone la cámara). */
function Cursor({ resaltada }: { resaltada: string | null }) {
  const gl = useThree((estado) => estado.gl);
  useEffect(() => {
    const lienzo = gl.domElement;
    if (lienzo.style.cursor !== 'grabbing') lienzo.style.cursor = resaltada ? 'pointer' : '';
  }, [gl, resaltada]);
  return null;
}

function Camara({
  ref,
  vistas,
  girando,
  reducido,
  seleccionada,
  onInteraccion,
  alterno,
}: Pick<PropsEscena, 'ref' | 'girando' | 'reducido' | 'seleccionada' | 'onInteraccion' | 'alterno'> & { vistas: DefinicionModelo['vistas'] }) {
  const camara = useThree((estado) => estado.camera);
  const gl = useThree((estado) => estado.gl);
  const invalidate = useThree((estado) => estado.invalidate);
  const tamano = useThree((estado) => estado.size);
  const controles = useRef<OrbitControls | null>(null);
  const destino = useRef<Destino | null>(null);
  // En un lienzo angosto (teléfono) la cámara se aleja para que el repuesto quepa completo.
  const holgura = useRef(1);
  holgura.current = Math.max(1, 1.5 / (tamano.width / Math.max(tamano.height, 1)));

  const destinoDe = (vista: Vista): Destino => {
    const desplazamiento = new Vector3(...vista.direccion).normalize().multiplyScalar(vista.distancia * holgura.current);
    return { objetivo: new Vector3(...vista.objetivo), esferica: new Spherical().setFromVector3(desplazamiento) };
  };

  /** Lo que la cámara muestra ahora, como punto de partida de un ajuste del teclado o los botones. */
  const actual = (): Destino => {
    if (destino.current) return destino.current;
    const objetivo = controles.current?.target.clone() ?? new Vector3(...vistas.inicial.objetivo);
    return { objetivo, esferica: new Spherical().setFromVector3(camara.position.clone().sub(objetivo)) };
  };

  const ir = (nuevo: Destino) => {
    nuevo.esferica.phi = MathUtils.clamp(nuevo.esferica.phi, LIMITES.alturaMinima, LIMITES.alturaMaxima);
    nuevo.esferica.radius = MathUtils.clamp(nuevo.esferica.radius, LIMITES.distanciaMinima, LIMITES.distanciaMaxima * holgura.current);
    destino.current = nuevo;
    invalidate();
  };

  useEffect(() => {
    const orbita = new OrbitControls(camara, gl.domElement);
    orbita.enableDamping = true;
    orbita.dampingFactor = 0.08;
    orbita.enablePan = false;
    orbita.rotateSpeed = 0.75;
    orbita.zoomSpeed = 0.7;
    orbita.minDistance = LIMITES.distanciaMinima;
    orbita.maxDistance = LIMITES.distanciaMaxima * holgura.current;
    orbita.minPolarAngle = LIMITES.alturaMinima;
    orbita.maxPolarAngle = LIMITES.alturaMaxima;
    orbita.autoRotateSpeed = 0.9;

    // Entrada: la cámara llega desde un poco más lejos, salvo con movimiento reducido.
    const inicio = destinoDe(vistas.inicial);
    orbita.target.copy(inicio.objetivo);
    const llegada = inicio.esferica.clone();
    if (!reducido) {
      llegada.radius *= 1.35;
      llegada.theta += 0.5;
    }
    camara.position.setFromSpherical(llegada).add(orbita.target);
    orbita.update();
    if (!reducido) destino.current = inicio;

    const alCambiar = () => invalidate();
    const alEmpezar = () => {
      destino.current = null;
      gl.domElement.style.cursor = 'grabbing';
      onInteraccion();
    };
    const alTerminar = () => {
      gl.domElement.style.cursor = '';
    };
    orbita.addEventListener('change', alCambiar);
    orbita.addEventListener('start', alEmpezar);
    orbita.addEventListener('end', alTerminar);
    controles.current = orbita;
    invalidate();

    return () => {
      orbita.removeEventListener('change', alCambiar);
      orbita.removeEventListener('start', alEmpezar);
      orbita.removeEventListener('end', alTerminar);
      orbita.dispose();
      controles.current = null;
    };
    // La cámara se arma una sola vez; los cambios de tamaño se atienden aparte.
  }, [camara, gl, invalidate]);

  useEffect(() => {
    if (controles.current) controles.current.maxDistance = LIMITES.distanciaMaxima * holgura.current;
  }, [tamano.width, tamano.height]);

  // Solo al elegir otra parte: un cambio de tamaño no debe mover la cámara.
  useEffect(() => {
    const vista = seleccionada ? vistas.partes[seleccionada] : undefined;
    if (vista) ir(destinoDe(vista));
  }, [seleccionada]);

  // Si el interruptor cambia la forma del repuesto (una tapa que sube, piezas que se separan), se
  // reencuadra sin cambiar el lado desde el que se mira. Si hay una parte elegida, manda su encuadre.
  const alternoAntes = useRef(alterno);
  useEffect(() => {
    if (alternoAntes.current === alterno) return;
    alternoAntes.current = alterno;
    if (seleccionada || !vistas.alterna) return;
    const nuevo = destinoDe(alterno ? vistas.alterna : vistas.inicial);
    nuevo.esferica.theta = actual().esferica.theta;
    ir(nuevo);
  }, [alterno]);

  useEffect(() => invalidate(), [girando, invalidate]);

  useImperativeHandle(ref, () => ({
    girar(azimut, altura) {
      const base = actual();
      const esferica = base.esferica.clone();
      esferica.theta -= azimut;
      esferica.phi -= altura;
      ir({ objetivo: base.objetivo.clone(), esferica });
    },
    acercar(factor) {
      const base = actual();
      const esferica = base.esferica.clone();
      esferica.radius *= factor;
      ir({ objetivo: base.objetivo.clone(), esferica });
    },
    vistaInicial() {
      ir(destinoDe(vistas.inicial));
    },
  }));

  const auxiliar = useMemo(() => ({ esferica: new Spherical(), desplazamiento: new Vector3() }), []);

  useFrame((_, delta) => {
    const orbita = controles.current;
    if (!orbita) return;
    const paso = Math.min(delta, 1 / 30);
    const meta = destino.current;

    if (meta) {
      // Se interpola en coordenadas esféricas: la cámara rodea el repuesto en vez de atravesarlo.
      const k = reducido ? 1 : 1 - Math.exp(-paso * 4.5);
      const ahora = auxiliar.esferica.setFromVector3(auxiliar.desplazamiento.subVectors(camara.position, orbita.target));
      const giro = Math.atan2(Math.sin(meta.esferica.theta - ahora.theta), Math.cos(meta.esferica.theta - ahora.theta));
      ahora.radius += (meta.esferica.radius - ahora.radius) * k;
      ahora.phi += (meta.esferica.phi - ahora.phi) * k;
      ahora.theta += giro * k;
      orbita.target.lerp(meta.objetivo, k);
      camara.position.setFromSpherical(ahora).add(orbita.target);
      const cerca =
        Math.abs(meta.esferica.radius - ahora.radius) < 0.002 &&
        Math.abs(meta.esferica.phi - ahora.phi) < 0.0008 &&
        Math.abs(giro) < 0.0008 &&
        orbita.target.distanceToSquared(meta.objetivo) < 1e-6;
      if (cerca) destino.current = null;
      invalidate();
    }

    orbita.autoRotate = girando && !destino.current;
    orbita.update(paso);
    if (orbita.autoRotate) invalidate();
  });

  return null;
}

export default function Escena({
  ref,
  sku,
  oscuro,
  reducido,
  girando,
  alterno,
  seleccionada,
  resaltada,
  onResaltar,
  onSeleccionar,
  onInteraccion,
  onListo,
}: PropsEscena) {
  // Cada modelo llega en su propio paquete; mientras tanto, la vitrina muestra «Preparando…».
  const { Componente, vistas, base } = use(cargarModelo(sku));
  return (
    <Canvas
      frameloop="demand"
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true, powerPreference: 'high-performance', toneMapping: NeutralToneMapping, toneMappingExposure: 1.02 }}
      camera={{ fov: 30, near: 0.05, far: 60, position: [5, 4, 7] }}
      onCreated={({ gl }) => {
        gl.domElement.setAttribute('aria-hidden', 'true');
        onListo();
      }}
    >
      <Entorno />
      <directionalLight position={[3.5, 6, 4.5]} intensity={2.3} color="#fff6ec" />
      <directionalLight position={[-4.5, 3.5, -4]} intensity={oscuro ? 2.6 : 1.4} color="#d6e4ff" />
      <directionalLight position={[-5, 1.5, 3]} intensity={0.35} color="#ffffff" />
      <Componente
        alterno={alterno}
        seleccionada={seleccionada}
        resaltada={resaltada}
        reducido={reducido}
        onResaltar={onResaltar}
        onSeleccionar={onSeleccionar}
      />
      <Sombra oscuro={oscuro} huella={base} />
      <Cursor resaltada={resaltada} />
      <Camara
        ref={ref}
        vistas={vistas}
        girando={girando}
        reducido={reducido}
        seleccionada={seleccionada}
        alterno={alterno}
        onInteraccion={onInteraccion}
      />
    </Canvas>
  );
}
