import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, MathUtils, Mesh, type Group, type Object3D } from 'three';
import { ALTURA, BORNE, crearModelo } from './modelo';
import type { Parte } from './partes';

interface Props {
  dentro: boolean;
  seleccionada: Parte | null;
  resaltada: Parte | null;
  reducido: boolean;
  onResaltar: (parte: Parte | null) => void;
  onSeleccionar: (parte: Parte) => void;
}

/**
 * Resalte de la parte bajo el puntero. La pieza se ilumina sin cambiar de color (el capuchón sigue
 * rojo y las placas siguen marrón y gris): su color se multiplica y suma un brillo blanco mínimo,
 * para que también se note en el plástico negro. Entra rápido y sale despacio.
 * La parte elegida no se tiñe; la señalan el encuadre, la lista y el rótulo.
 */
const RESALTE = { multiplicar: 0.9, brillo: 0.018, entrada: 16, salida: 8 } as const;

/**
 * Margen para que el resalte no parpadee en el borde entre dos piezas: entrar desde el vacío es
 * inmediato, pasar a otra pieza exige quedarse un instante sobre ella y salir espera un poco más.
 */
const ESPERA = { cambio: 90, salida: 160 } as const;

const sinRayo: Object3D['raycast'] = () => undefined;

function rayos(objeto: Object3D | null, activos: boolean) {
  objeto?.traverse((hijo) => {
    if (hijo instanceof Mesh) hijo.raycast = activos ? Mesh.prototype.raycast : sinRayo;
  });
}

export function Bateria({ dentro, seleccionada, resaltada, reducido, onResaltar, onSeleccionar }: Props) {
  const gl = useThree((estado) => estado.gl);
  const invalidate = useThree((estado) => estado.invalidate);
  const modelo = useMemo(() => crearModelo(Math.min(8, gl.capabilities.getMaxAnisotropy())), [gl]);
  const { g, m, interior } = modelo;

  const carcasa = useRef<Group>(null);
  const celdas = useRef<Group>(null);
  const tapa = useRef<Group>(null);
  const capuchonPositivo = useRef<Group>(null);
  const capuchonNegativo = useRef<Group>(null);
  const asa = useRef<Group>(null);
  const avance = useRef({ despiece: 0, asa: 0, rayosCarcasa: true, rayosCeldas: false });

  useEffect(() => {
    void modelo.listo.then(() => invalidate());
    return () => modelo.liberar();
  }, [modelo, invalidate]);

  const partes = useMemo(
    () =>
      (Object.entries(modelo.partes) as [Parte, typeof modelo.partes.carcasa][]).map(([parte, materiales]) => ({
        parte,
        materiales: materiales.map((material) => {
          material.emissive.set('#ffffff');
          material.emissiveIntensity = 0;
          return { material, base: material.color.clone() };
        }),
      })),
    [modelo],
  );
  const brillo = useRef(new Map<Parte, number>());

  // Intención del puntero: la parte que propone el modelo antes de confirmarla con el margen.
  // «puesta» es la última que confirmó el modelo. Al salir del modelo, si mientras tanto la lista del
  // panel señaló otra parte, el temporizador no la apaga.
  const intencion = useRef<{ parte: Parte | null; puesta: Parte | null; temporizador?: number }>({ parte: null, puesta: null });
  const ultima = useRef(resaltada);
  useEffect(() => {
    ultima.current = resaltada;
  }, [resaltada]);
  useEffect(() => () => window.clearTimeout(intencion.current.temporizador), []);

  function proponer(parte: Parte | null) {
    const estado = intencion.current;
    if (parte === estado.parte) return;
    estado.parte = parte;
    window.clearTimeout(estado.temporizador);
    const confirmar = () => {
      estado.puesta = estado.parte;
      onResaltar(estado.parte);
    };
    if (parte !== null && ultima.current === null) {
      confirmar();
      return;
    }
    estado.temporizador = window.setTimeout(() => {
      if (estado.parte !== null || ultima.current === estado.puesta) confirmar();
    }, parte === null ? ESPERA.salida : ESPERA.cambio);
  }

  // Cada cambio de estado pide cuadros solo mientras dura la animación.
  useEffect(() => invalidate(), [dentro, seleccionada, resaltada, invalidate]);

  useFrame((_, delta) => {
    const paso = Math.min(delta, 1 / 30);
    const estado = avance.current;
    let sigue = false;
    const hacia = (actual: number, meta: number, rapidez: number) => {
      if (reducido) return meta;
      const siguiente = MathUtils.damp(actual, meta, rapidez, paso);
      if (Math.abs(siguiente - meta) < 0.0008) return meta;
      sigue = true;
      return siguiente;
    };
    // El resalte es un cambio de luz, no un movimiento: se desvanece también con movimiento reducido.
    for (const { parte, materiales } of partes) {
      const actual = brillo.current.get(parte) ?? 0;
      const meta = parte === resaltada ? 1 : 0;
      if (actual === meta) continue;
      let siguiente = MathUtils.damp(actual, meta, meta > actual ? RESALTE.entrada : RESALTE.salida, paso);
      if (Math.abs(siguiente - meta) < 0.003) siguiente = meta;
      else sigue = true;
      brillo.current.set(parte, siguiente);
      for (const { material, base } of materiales) {
        material.color.copy(base).multiplyScalar(1 + RESALTE.multiplicar * siguiente);
        material.emissiveIntensity = RESALTE.brillo * siguiente;
      }
    }

    estado.despiece = hacia(estado.despiece, dentro ? 1 : 0, 4.2);
    estado.asa = hacia(estado.asa, seleccionada === 'asa' ? 1 : 0, 5);

    const p = estado.despiece;
    if (tapa.current) tapa.current.position.y = MathUtils.smootherstep(p, 0, 1) * 0.74;
    const tapones = MathUtils.smoothstep(p, 0.3, 1) * 0.3;
    if (capuchonPositivo.current) capuchonPositivo.current.position.y = 0.035 + tapones;
    if (capuchonNegativo.current) capuchonNegativo.current.position.y = 0.035 + tapones;
    // La carcasa queda como vidrio ahumado; las etiquetas se van del todo para no tapar las celdas.
    m.carcasa.opacity = 1 - 0.86 * MathUtils.smoothstep(p, 0, 0.7);
    m.carcasa.depthWrite = m.carcasa.opacity > 0.99;
    const etiquetas = 1 - MathUtils.smoothstep(p, 0, 0.45);
    for (const material of [m.etiquetaFrontal, m.etiquetaTrasera]) {
      material.opacity = etiquetas;
      material.depthWrite = etiquetas > 0.99;
      material.visible = etiquetas > 0.001;
    }
    if (celdas.current) celdas.current.visible = p > 0.001;
    if (asa.current) asa.current.rotation.x = MathUtils.smootherstep(estado.asa, 0, 1) * 1.32;

    // Con la carcasa transparente, el puntero atraviesa hasta las celdas.
    const rayosCarcasa = p < 0.5;
    if (rayosCarcasa !== estado.rayosCarcasa) {
      rayos(carcasa.current, rayosCarcasa);
      estado.rayosCarcasa = rayosCarcasa;
    }
    const rayosCeldas = p > 0.001;
    if (rayosCeldas !== estado.rayosCeldas) {
      rayos(celdas.current, rayosCeldas);
      estado.rayosCeldas = rayosCeldas;
    }

    if (sigue) invalidate();
  });

  useEffect(() => rayos(celdas.current, false), []);

  const eventos = (parte: Parte) => ({
    onPointerOver: (evento: ThreeEvent<PointerEvent>) => {
      evento.stopPropagation();
      proponer(parte);
    },
    onPointerOut: (evento: ThreeEvent<PointerEvent>) => {
      evento.stopPropagation();
      proponer(null);
    },
    onClick: (evento: ThreeEvent<MouseEvent>) => {
      evento.stopPropagation();
      // Un arrastre para girar no cuenta como clic.
      if (evento.delta < 6) onSeleccionar(parte);
    },
  });

  const xTapones = [-0.675, -0.405, -0.135, 0.135, 0.405, 0.675];

  return (
    <group>
      <group ref={carcasa} {...eventos('carcasa')}>
        <mesh geometry={g.cuerpo} material={m.carcasa} position={[0, ALTURA.carcasa / 2, 0]} />
        <mesh geometry={g.pestana} material={m.carcasa} position={[0, 0.03, 0.895]} />
        <mesh geometry={g.pestana} material={m.carcasa} position={[0, 0.03, -0.895]} />
        {[-1, 1].flatMap((lado) =>
          [-0.45, 0, 0.45].map((z) => (
            <mesh key={`${lado}:${z}`} geometry={g.nervio} material={m.carcasa} position={[lado * 1.172, 0.86, z]} />
          )),
        )}
        <mesh geometry={g.etiquetaFrontal} material={m.etiquetaFrontal} position={[0, 0.84, 0.8665]} />
        <mesh geometry={g.etiquetaTrasera} material={m.etiquetaTrasera} position={[0, 0.9, -0.8665]} rotation={[0, Math.PI, 0]} />
      </group>

      <group ref={celdas} visible={false} {...eventos('celdas')}>
        <primitive object={interior.tabiques} />
        <primitive object={interior.negativas} />
        <primitive object={interior.positivas} />
        <primitive object={interior.separadores} />
        <primitive object={interior.barras} />
      </group>

      {/* La tapa sube en el despiece con todo lo que lleva encima. */}
      <group ref={tapa}>
        <group {...eventos('tapa')}>
          <mesh geometry={g.losa} material={m.tapa} position={[0, 1.75, 0]} />
          <mesh geometry={g.mesetaTrasera} material={m.tapa} position={[0, 1.86, -0.28]} />
          <mesh geometry={g.mesetaDelantera} material={m.tapa} position={[0, 1.86, 0.565]} />
          <mesh geometry={g.tira} material={m.tapones} position={[0, 1.935, -0.62]} />
          {xTapones.map((x) => (
            <mesh key={x} geometry={g.tapon} material={m.tapones} position={[x, 1.955, -0.62]} />
          ))}
          <mesh geometry={g.relieve} material={m.relieve} position={[-0.25, ALTURA.meseta + 0.001, 0.57]} rotation={[-Math.PI / 2, 0, 0]} />
          {/* Signos pintados detrás de cada borne. */}
          <mesh geometry={g.trazoLargo} material={m.pinturaRoja} position={[BORNE.x, ALTURA.meseta + 0.006, 0.1]} />
          <mesh geometry={g.trazoCorto} material={m.pinturaRoja} position={[BORNE.x, ALTURA.meseta + 0.006, 0.1]} />
          <mesh geometry={g.trazoLargo} material={m.pintura} position={[-BORNE.x, ALTURA.meseta + 0.006, 0.1]} />
        </group>

        <group position={[BORNE.x, ALTURA.tapa, BORNE.z]} {...eventos('positivo')}>
          <mesh geometry={g.collar} material={m.tapa} position={[0, 0.0175, 0]} />
          <mesh geometry={g.borne} material={m.bornePositivo} position={[0, 0.035, 0]} />
          <group ref={capuchonPositivo} position={[0, 0.035, 0]}>
            <mesh geometry={g.capuchon} material={m.capuchonPositivo} />
          </group>
        </group>

        <group position={[-BORNE.x, ALTURA.tapa, BORNE.z]} {...eventos('negativo')}>
          <mesh geometry={g.collar} material={m.tapa} position={[0, 0.0175, 0]} />
          {/* El negativo es un poco más delgado que el positivo, como en las baterías reales. */}
          <mesh geometry={g.borne} material={m.borneNegativo} position={[0, 0.035, 0]} scale={[0.9, 1, 0.9]} />
          <group ref={capuchonNegativo} position={[0, 0.035, 0]}>
            <mesh geometry={g.capuchon} material={m.capuchonNegativo} scale={[0.94, 1, 0.94]} />
          </group>
        </group>

        <group position={[0.46, ALTURA.meseta, 0.57]} {...eventos('indicador')}>
          <mesh geometry={g.aro} material={m.aro} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]} />
          <mesh geometry={g.ojo} material={m.ojo} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} />
          <mesh geometry={g.cupula} material={m.cupula} position={[0, 0.004, 0]} />
        </group>

        <group position={[0, ALTURA.meseta + 0.03, -0.05]} {...eventos('asa')}>
          <mesh geometry={g.pivote} material={m.tapa} position={[-0.72, 0, 0]} rotation={[0, 0, Math.PI / 2]} />
          <mesh geometry={g.pivote} material={m.tapa} position={[0.72, 0, 0]} rotation={[0, 0, Math.PI / 2]} />
          <group ref={asa}>
            <mesh geometry={g.asa} material={m.asa} />
            <mesh geometry={g.agarre} material={m.agarre} position={[0, 0, -0.38]} rotation={[0, 0, Math.PI / 2]} />
          </group>
        </group>
      </group>
    </group>
  );
}
