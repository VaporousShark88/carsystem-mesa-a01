// Termostato RE-502 de cápsula de cera. Al «calentarlo», la cera se expande contra el pasador fijo del
// puente: la cápsula y la válvula bajan, la válvula se separa del asiento y el resorte se comprime.
// Una unidad de la escena son unos 25 mm (brida de 54 mm). Es un modelo ilustrativo.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  CatmullRomCurve3,
  CircleGeometry,
  Curve,
  CylinderGeometry,
  ExtrudeGeometry,
  MathUtils,
  MeshBasicMaterial,
  PlaneGeometry,
  Shape,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type Group,
  type Mesh,
} from 'three';
import { Revolucion, useAvance, useInteraccion, useRecursos, type PuntoPerfil, type Recursos } from '../comun';
import { conFuentes, crearRuido, letra, lienzo, repetir, SANS, texturaDeColor } from '../texturas';
import type { DefinicionModelo, PropsModelo } from '../tipos';

/** Alturas de referencia con la válvula cerrada. */
const Y = { brida: 1.4, bridaArriba: 1.47, asiento: 1.36, valvula: 1.28, travesano: 0.47, puente: 2.1 } as const;
/** Cuánto bajan la cápsula y la válvula al abrir. */
const CARRERA = 0.28;
/** Patas del puente (sobre la brida) y del yugo (debajo, por fuera de la válvula). */
const PATAS = 0.7;
const YUGO = 0.8;
const RESORTE = { radio: 0.46, alambre: 0.038, vueltas: 4.5, base: Y.travesano + 0.05 } as const;
/** Válvula de purga y marca estampada: en la cara de la brida que mira a la cámara. */
const PURGA = { radio: 0.86, angulo: Math.PI / 3 } as const;
const MARCA = { radio: 0.85, angulo: 0.18 } as const;

/** Fleje doblado (puente o yugo): un perfil plano que sigue una línea central en el plano xy. */
function fleje(centro: [number, number][], grosor: number, ancho: number) {
  const curva = new CatmullRomCurve3(
    centro.map(([x, y]) => new Vector3(x, y, 0)),
    false,
    'catmullrom',
    0.35,
  );
  const puntos = curva.getSpacedPoints(64);
  const afuera: Vector2[] = [];
  const adentro: Vector2[] = [];
  puntos.forEach((punto, indice) => {
    const antes = puntos[Math.max(0, indice - 1)]!;
    const despues = puntos[Math.min(puntos.length - 1, indice + 1)]!;
    const tangente = new Vector2(despues.x - antes.x, despues.y - antes.y).normalize();
    const normal = new Vector2(-tangente.y, tangente.x).multiplyScalar(grosor / 2);
    afuera.push(new Vector2(punto.x, punto.y).add(normal));
    adentro.push(new Vector2(punto.x, punto.y).sub(normal));
  });
  const forma = new Shape([...afuera, ...adentro.reverse()]);
  const geometria = new ExtrudeGeometry(forma, {
    depth: ancho,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geometria.translate(0, 0, -ancho / 2);
  return geometria;
}

/** Hélice de paso constante: TubeGeometry la recorre a velocidad uniforme. */
class Helice extends Curve<Vector3> {
  constructor(
    private readonly radio: number,
    private readonly alto: number,
    private readonly vueltas: number,
  ) {
    super();
  }

  override getPoint(t: number, destino = new Vector3()): Vector3 {
    const angulo = t * this.vueltas * Math.PI * 2;
    return destino.set(this.radio * Math.sin(angulo), t * this.alto, this.radio * Math.cos(angulo));
  }
}

function dibujarMarca(ctx: CanvasRenderingContext2D) {
  ctx.clearRect(0, 0, 512, 160);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  letra(ctx, `760 104px ${SANS}`, 2);
  // Estampado: una sombra corrida y el texto un tono más oscuro que el acero.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fillText('89 °C', 256, 84);
  ctx.fillStyle = 'rgba(40, 44, 50, 0.75)';
  ctx.fillText('89 °C', 256, 80);
}

function crear(recursos: Recursos) {
  const ruido = recursos.guardar(repetir(crearRuido(31, 70), 3));
  const marca = lienzo(512, 160);
  dibujarMarca(marca.ctx);
  const texturaMarca = recursos.guardar(texturaDeColor(marca.canvas, recursos.anisotropia));
  const listo = conFuentes(() => dibujarMarca(marca.ctx), [texturaMarca]);

  const m = {
    brida: recursos.metal('#8e9399', 0.55, { bumpMap: ruido, bumpScale: 0.15 }),
    valvula: recursos.metal('#aab0b7', 0.26),
    cera: recursos.metal('#b3844b', 0.32, { bumpMap: ruido, bumpScale: 0.1 }),
    pasador: recursos.metal('#d7dade', 0.2),
    resorte: recursos.metal('#8f969e', 0.36),
    empaque: recursos.caucho('#18191c', { bumpMap: ruido, bumpScale: 0.4 }),
    purga: recursos.metal('#c9a35a', 0.28),
    hueco: recursos.estandar({ color: '#08090a', roughness: 0.9 }),
    marca: recursos.estandar({ map: texturaMarca, transparent: true, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }),
  };
  // Brillo cálido del calor: una piel aditiva sobre la cápsula, aparte del resalte del puntero.
  const calor = recursos.guardar(
    new MeshBasicMaterial({ color: '#ff9a52', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, toneMapped: false }),
  );

  const perfilBrida: PuntoPerfil[] = [
    [0.62, Y.asiento],
    [0.71, Y.asiento],
    [0.74, Y.brida],
    [1.02, Y.brida],
    [1.02, Y.bridaArriba],
    [0.68, Y.bridaArriba],
    [0.63, Y.bridaArriba - 0.03, 1],
  ];
  const perfilEmpaque: PuntoPerfil[] = [
    [0.985, 1.355],
    [1.085, 1.355],
    [1.118, 1.375, 1],
    [1.128, 1.435, 1],
    [1.118, 1.495, 1],
    [1.085, 1.515],
    [0.985, 1.515],
  ];
  // Disco de la válvula con el centro abombado donde se une a la cápsula.
  const perfilValvula: PuntoPerfil[] = [
    [0, 0],
    [0.7, 0],
    [0.7, 0.04],
    [0.3, 0.06, 1],
    [0.22, 0.085],
    [0, 0.085],
  ];
  // Cápsula de cera: vástago guía abajo, cuerpo redondeado y cuello hacia la válvula. Origen en la válvula.
  const base = Y.valvula;
  const perfilCera: PuntoPerfil[] = [
    [0, 0.36 - base],
    [0.07, 0.36 - base],
    [0.07, 0.6 - base],
    [0.2, 0.62 - base, 1],
    [0.28, 0.66 - base, 1],
    [0.3, 0.74 - base],
    [0.3, 1.1 - base],
    [0.2, 1.14 - base],
    [0.2, 0.002],
    [0, 0.002],
  ];

  const alto = Y.valvula - RESORTE.base;
  const vueltas = RESORTE.vueltas;
  const segmentos = 220;
  const radiales = 14;
  const resorte = recursos.guardar(new TubeGeometry(new Helice(RESORTE.radio, alto, vueltas), segmentos, RESORTE.alambre, radiales, false));
  // Para comprimirlo sin aplastar el alambre: se escala solo la línea central de cada anillo.
  const posiciones = resorte.getAttribute('position');
  const desfase = new Float32Array(posiciones.count);
  const centro = new Float32Array(posiciones.count);
  for (let i = 0; i <= segmentos; i++) {
    for (let j = 0; j <= radiales; j++) {
      const indice = i * (radiales + 1) + j;
      centro[indice] = (alto * i) / segmentos;
      desfase[indice] = posiciones.getY(indice) - centro[indice]!;
    }
  }

  return {
    listo,
    m,
    calor,
    brida: recursos.guardar(new Revolucion(perfilBrida, m.brida)),
    empaque: recursos.guardar(new Revolucion(perfilEmpaque, m.empaque)),
    valvula: recursos.guardar(new Revolucion(perfilValvula, m.valvula)),
    cera: recursos.guardar(new Revolucion(perfilCera, m.cera, { segmentos: 64 })),
    pielCalor: recursos.guardar(new Revolucion(perfilCera, calor, { segmentos: 64 })),
    g: {
      puente: recursos.guardar(
        fleje(
          [
            [-PATAS - 0.08, Y.bridaArriba + 0.028],
            [-PATAS, Y.bridaArriba + 0.06],
            [-PATAS + 0.02, 1.72],
            [-0.5, 1.98],
            [-0.24, Y.puente - 0.005],
            [0, Y.puente],
            [0.24, Y.puente - 0.005],
            [0.5, 1.98],
            [PATAS - 0.02, 1.72],
            [PATAS, Y.bridaArriba + 0.06],
            [PATAS + 0.08, Y.bridaArriba + 0.028],
          ],
          0.055,
          0.26,
        ),
      ),
      yugo: recursos.guardar(
        fleje(
          [
            [-YUGO, Y.brida - 0.01],
            [-YUGO, 0.9],
            [-YUGO + 0.02, 0.62],
            [-YUGO + 0.16, Y.travesano + 0.03],
            [0, Y.travesano + 0.025],
            [YUGO - 0.16, Y.travesano + 0.03],
            [YUGO - 0.02, 0.62],
            [YUGO, 0.9],
            [YUGO, Y.brida - 0.01],
          ],
          0.05,
          0.22,
        ),
      ),
      remache: recursos.guardar(new CylinderGeometry(0.045, 0.05, 0.02, 24)),
      apoyo: recursos.guardar(new CylinderGeometry(0.085, 0.1, 0.06, 32)),
      pasador: recursos.guardar(new CylinderGeometry(0.042, 0.042, Y.puente - 1.12, 24)),
      engaste: recursos.guardar(new TorusGeometry(0.295, 0.02, 12, 64)),
      resorte,
      cabezaPurga: recursos.guardar(new CylinderGeometry(0.052, 0.052, 0.025, 24)),
      cuerpoPurga: recursos.guardar(new CylinderGeometry(0.022, 0.022, 0.16, 16)),
      topePurga: recursos.guardar(new CylinderGeometry(0.03, 0.03, 0.018, 16)),
      hueco: recursos.guardar(new CircleGeometry(0.046, 24)),
      marca: recursos.guardar(new PlaneGeometry(0.42, 0.131)),
    },
    compresion: { desfase, centro },
    partes: {
      brida: [m.brida],
      valvula: [m.valvula],
      cera: [m.cera, m.pasador],
      resorte: [m.resorte],
      empaque: [m.empaque],
      purga: [m.purga],
    },
  };
}

function Termostato(props: PropsModelo) {
  const { alterno, reducido } = props;
  const modelo = useRecursos(crear);
  const { m, g } = modelo;
  const eventos = useInteraccion(props, modelo.partes);
  const calor = useAvance(alterno ? 1 : 0, 3, reducido);
  const movil = useRef<Group>(null);
  const resorte = useRef<Mesh>(null);
  const ultimo = useRef(-1);

  const invalidate = useThree((estado) => estado.invalidate);
  useEffect(() => {
    void modelo.listo.then(() => invalidate());
  }, [modelo, invalidate]);

  useFrame(() => {
    const p = calor.current;
    if (p === ultimo.current) return;
    ultimo.current = p;
    // La cera tarda en reaccionar: la válvula arranca un poco después de que empieza el calor.
    const apertura = MathUtils.smootherstep(p, 0.15, 1);
    if (movil.current) movil.current.position.y = -apertura * CARRERA;
    modelo.calor.opacity = 0.3 * MathUtils.smoothstep(p, 0, 0.6);
    modelo.pielCalor.visible = p > 0.001;

    const malla = resorte.current;
    if (malla) {
      const alto = Y.valvula - RESORTE.base;
      const escala = (alto - apertura * CARRERA) / alto;
      const posiciones = malla.geometry.getAttribute('position');
      const { desfase, centro } = modelo.compresion;
      for (let i = 0; i < posiciones.count; i++) posiciones.setY(i, centro[i]! * escala + desfase[i]!);
      posiciones.needsUpdate = true;
      malla.geometry.computeBoundingSphere();
    }
  });

  const purga = useMemo(() => {
    const x = PURGA.radio * Math.sin(PURGA.angulo);
    const z = PURGA.radio * Math.cos(PURGA.angulo);
    return [x, z] as const;
  }, []);

  return (
    <group>
      <group {...eventos('brida')}>
        <primitive object={modelo.brida} />
        <mesh geometry={g.puente} material={m.brida} />
        <mesh geometry={g.yugo} material={m.brida} />
        {[-1, 1].map((lado) => (
          <mesh key={lado} geometry={g.remache} material={m.brida} position={[lado * (PATAS + 0.06), Y.bridaArriba + 0.06, 0]} />
        ))}
        <mesh geometry={g.apoyo} material={m.brida} position={[0, Y.puente - 0.055, 0]} />
        <mesh
          geometry={g.marca}
          material={m.marca}
          position={[MARCA.radio * Math.sin(MARCA.angulo), Y.bridaArriba + 0.002, MARCA.radio * Math.cos(MARCA.angulo)]}
          rotation={[-Math.PI / 2, 0, MARCA.angulo]}
        />
      </group>

      <group {...eventos('empaque')}>
        <primitive object={modelo.empaque} />
      </group>

      <group position={[purga[0], 0, purga[1]]} {...eventos('purga')}>
        <mesh geometry={g.hueco} material={m.hueco} position={[0, Y.bridaArriba + 0.003, 0]} rotation={[-Math.PI / 2, 0, 0]} />
        <mesh geometry={g.cabezaPurga} material={m.purga} position={[0, Y.bridaArriba + 0.03, 0]} />
        <mesh geometry={g.cuerpoPurga} material={m.purga} position={[0, Y.bridaArriba - 0.05, 0]} />
        <mesh geometry={g.topePurga} material={m.purga} position={[0, Y.brida - 0.09, 0]} />
      </group>

      {/* El pasador queda fijo en el puente: la cera empuja contra él y es la cápsula la que baja. */}
      <mesh geometry={g.pasador} material={m.pasador} position={[0, (Y.puente + 1.12) / 2, 0]} {...eventos('cera')} />

      <mesh ref={resorte} geometry={g.resorte} material={m.resorte} position={[0, RESORTE.base, 0]} {...eventos('resorte')} />

      <group ref={movil}>
        <group position={[0, Y.valvula, 0]} {...eventos('valvula')}>
          <primitive object={modelo.valvula} />
        </group>
        <group position={[0, Y.valvula, 0]} {...eventos('cera')}>
          <primitive object={modelo.cera} />
          <mesh geometry={g.engaste} material={m.cera} position={[0, 1.11 - Y.valvula, 0]} rotation={[Math.PI / 2, 0, 0]} />
        </group>
        <group position={[0, Y.valvula, 0]} scale={[1.035, 1.01, 1.035]}>
          <primitive object={modelo.pielCalor} />
        </group>
      </group>
    </group>
  );
}

const definicion: DefinicionModelo = {
  Componente: Termostato,
  vistas: {
    inicial: { objetivo: [0, 1.2, 0], direccion: [0.56, 0.4, 0.72], distancia: 5.6 },
    partes: {
      valvula: { objetivo: [0, 1.22, 0], direccion: [0.5, 0.12, 0.86], distancia: 4.6 },
      cera: { objetivo: [0, 0.85, 0], direccion: [0.55, 0.18, 0.82], distancia: 4.4 },
      resorte: { objetivo: [0, 0.9, 0], direccion: [0.45, 0.2, 0.87], distancia: 4.8 },
      brida: { objetivo: [0, 1.6, 0], direccion: [0.45, 0.62, 0.64], distancia: 5.4 },
      empaque: { objetivo: [0.5, 1.45, 0.62], direccion: [0.5, 0.4, 0.77], distancia: 4.4 },
      purga: { objetivo: [0.74, 1.48, 0.43], direccion: [0.55, 0.62, 0.56], distancia: 4.2 },
    },
  },
  base: { ancho: 1.25, fondo: 1.25, radio: 0.62 },
};

export default definicion;
