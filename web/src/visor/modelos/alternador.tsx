// Alternador EL-402. «Ver por dentro» separa las tapas a lo largo del eje: la delantera sale con la
// polea, la trasera con el conector y el borne, y quedan a la vista el estator y el rotor de garras.
// Una unidad de la escena son unos 72 mm. Es un modelo ilustrativo.
//
// Las piezas de revolución se arman sobre el eje y de un grupo girado: en la escena, el eje queda
// horizontal (x) con la polea hacia +x. «Arriba» en la escena es −x local.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import {
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  InstancedMesh,
  LatheGeometry,
  MathUtils,
  Matrix4,
  Path,
  Quaternion,
  Shape,
  TorusGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Group,
  type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rayos, Revolucion, useAvance, useInteraccion, useRecursos, type PuntoPerfil, type Recursos } from '../comun';
import { crearRuido, lienzo, repetir } from '../texturas';
import type { DefinicionModelo, PropsModelo } from '../tipos';

/** Altura del eje sobre el piso: la oreja de abajo casi toca el suelo. */
const EJE = 1.16;
/** Desplazamientos del despiece, a lo largo del eje. */
const DESPIECE = { delantera: 0.95, rotor: 0.42, trasera: -0.72 } as const;
/** Conector y borne miran hacia la cámara (+z) y un poco hacia arriba. */
const ANGULO_CONECTOR = -Math.PI / 6;

type Perfil = [number, number][];

/** Tapa delantera: borde que abraza el estator, cara frontal con ventanas y buje del rodamiento. */
const DELANTERA: Perfil = [
  [0.9, -0.02],
  [0.9, 0.06],
  [0.9, 0.22],
  [0.885, 0.3],
  [0.84, 0.36],
  [0.76, 0.4],
  [0.5, 0.435],
  [0.37, 0.45],
  [0.345, 0.5],
  [0.3, 0.58],
  [0.2, 0.6],
  [0.12, 0.6],
];
const TRASERA: Perfil = [
  [0.9, 0.02],
  [0.9, -0.06],
  [0.9, -0.3],
  [0.875, -0.38],
  [0.8, -0.44],
  [0.66, -0.48],
  [0.4, -0.5],
  [0.12, -0.5],
];

interface Ventanas {
  /** Índices del perfil entre los que van las ranuras. */
  desde: number;
  hasta: number;
  cantidad: number;
  /** Fracción de cada periodo que queda abierta. */
  abierto: number;
  /** Margen dentro del tramo, en fracción del tramo, para que la ranura no toque los bordes. */
  margen: number;
}

/** Mapa de transparencia de una tapa: blanco es metal y negro es ranura. */
function crearVentanas(perfil: Perfil, zonas: Ventanas[]) {
  const ancho = 1024;
  const alto = 512;
  const { canvas, ctx } = lienzo(ancho, alto);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, ancho, alto);
  ctx.fillStyle = '#000000';
  const v = (indice: number) => indice / (perfil.length - 1);
  for (const zona of zonas) {
    const inicio = v(zona.desde);
    const fin = v(zona.hasta);
    const margen = (fin - inicio) * zona.margen;
    // En el lienzo, v = 0 es el borde de abajo.
    const y0 = (1 - (fin - margen)) * alto;
    const y1 = (1 - (inicio + margen)) * alto;
    const periodo = ancho / zona.cantidad;
    for (let k = 0; k < zona.cantidad; k++) {
      const w = periodo * zona.abierto;
      ctx.beginPath();
      ctx.roundRect(k * periodo + (periodo - w) / 2, y0, w, y1 - y0, Math.min(w, y1 - y0) / 2);
      ctx.fill();
    }
  }
  return canvas;
}

function lathe(perfil: Perfil, segmentos = 128): LatheGeometry {
  return new LatheGeometry(
    perfil.map(([r, y]) => new Vector2(r, y)),
    segmentos,
  );
}

/** Oreja de montaje: lengüeta con agujero, en el plano perpendicular al eje y con grosor a lo largo de él. */
function oreja(): BufferGeometry {
  const forma = new Shape();
  const medio = 0.17;
  forma.moveTo(-0.24, 0.62);
  forma.lineTo(-medio, 0.86);
  forma.lineTo(-medio, 0.96);
  forma.absarc(0, 0.96, medio, Math.PI, 0, true);
  forma.lineTo(medio, 0.86);
  forma.lineTo(0.24, 0.62);
  forma.lineTo(-0.24, 0.62);
  const agujero = new Path();
  agujero.absarc(0, 0.96, 0.085, 0, Math.PI * 2, false);
  forma.holes.push(agujero);
  const geometria = new ExtrudeGeometry(forma, { depth: 0.2, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 2, curveSegments: 24 });
  // La forma queda en xz (radial hacia −z) y el grosor a lo largo del eje y.
  geometria.rotateX(-Math.PI / 2);
  return geometria;
}

/** Garra del rotor: trapecio que se angosta hacia la punta. */
function garra(): BufferGeometry {
  const forma = new Shape();
  forma.moveTo(-0.13, 0);
  forma.lineTo(0.13, 0);
  forma.lineTo(0.05, -0.36);
  forma.lineTo(-0.05, -0.36);
  forma.lineTo(-0.13, 0);
  const geometria = new ExtrudeGeometry(forma, { depth: 0.07, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.01, bevelSegments: 1 });
  return geometria;
}

/** Copia la misma pieza alrededor del eje y, a un radio dado. */
function anillo(geometria: BufferGeometry, material: Material, cantidad: number, colocar: (indice: number, matriz: Matrix4) => void) {
  const malla = new InstancedMesh(geometria, material, cantidad);
  const matriz = new Matrix4();
  for (let i = 0; i < cantidad; i++) {
    colocar(i, matriz);
    malla.setMatrixAt(i, matriz);
  }
  malla.instanceMatrix.needsUpdate = true;
  malla.computeBoundingSphere();
  return malla;
}

const eje = new Vector3(0, 1, 0);
const giro = (angulo: number) => new Quaternion().setFromAxisAngle(eje, angulo);

function crear(recursos: Recursos) {
  const ruido = recursos.guardar(repetir(crearRuido(19, 90), 4));
  const rayas = lienzo(16, 256);
  for (let y = 0; y < 256; y += 4) {
    rayas.ctx.fillStyle = y % 8 === 0 ? '#9a9a9a' : '#d2d2d2';
    rayas.ctx.fillRect(0, y, 16, 4);
  }
  const laminas = recursos.guardar(repetir(new CanvasTexture(rayas.canvas), 1, 40));

  const ventanasDelantera = recursos.guardar(
    new CanvasTexture(
      crearVentanas(DELANTERA, [
        { desde: 1, hasta: 2, cantidad: 28, abierto: 0.42, margen: 0.12 },
        { desde: 5, hasta: 6, cantidad: 7, abierto: 0.7, margen: 0.08 },
      ]),
    ),
  );
  const ventanasTrasera = recursos.guardar(
    new CanvasTexture(
      crearVentanas(TRASERA, [
        { desde: 1, hasta: 2, cantidad: 28, abierto: 0.42, margen: 0.12 },
        { desde: 5, hasta: 6, cantidad: 10, abierto: 0.55, margen: 0.1 },
      ]),
    ),
  );

  const aluminio = { metalness: 0.9, roughness: 0.56, bumpMap: ruido, bumpScale: 0.6 } as const;
  const tapa = { side: DoubleSide, alphaTest: 0.5, alphaToCoverage: true } as const;
  const m = {
    delantera: recursos.estandar({ color: '#adb1b5', ...aluminio, ...tapa, alphaMap: ventanasDelantera }),
    trasera: recursos.estandar({ color: '#adb1b5', ...aluminio, ...tapa, alphaMap: ventanasTrasera }),
    orejas: recursos.estandar({ color: '#adb1b5', ...aluminio }),
    tapaTrasera: recursos.plastico('#1d1f23', 0.55),
    polea: recursos.metal('#9aa1a8', 0.3),
    tuerca: recursos.metal('#c7cbcf', 0.25),
    conector: recursos.plastico('#2b2e33', 0.5),
    pines: recursos.metal('#c9a35a', 0.3),
    hueco: recursos.estandar({ color: '#060708', roughness: 0.9 }),
    borne: recursos.metal('#c7a35a', 0.32),
    capuchon: recursos.fisico({ color: '#b3202a', roughness: 0.55, clearcoat: 0.25 }),
    nucleo: recursos.metal('#55595f', 0.42, { bumpMap: laminas, bumpScale: 1.4 }),
    cobre: recursos.fisico({ color: '#b5602b', metalness: 1, roughness: 0.32, clearcoat: 0.7, clearcoatRoughness: 0.2 }),
    garras: recursos.metal('#6c7177', 0.34),
    bobina: recursos.fisico({ color: '#a8592a', metalness: 1, roughness: 0.38, clearcoat: 0.6 }),
    ejeRotor: recursos.metal('#cfd3d7', 0.2),
  };

  const geometria = <T extends BufferGeometry>(g: T) => recursos.guardar(g);
  const g = {
    delantera: geometria(lathe(DELANTERA)),
    trasera: geometria(lathe(TRASERA)),
    borde: geometria(new TorusGeometry(0.9, 0.022, 10, 128)),
    oreja: geometria(oreja()),
    tuerca: geometria(new CylinderGeometry(0.12, 0.12, 0.09, 6)),
    arandela: geometria(new CylinderGeometry(0.15, 0.15, 0.02, 40)),
    puntaEje: geometria(new CylinderGeometry(0.055, 0.055, 0.06, 24)),
    conector: geometria(new RoundedBoxGeometry(0.24, 0.28, 0.2, 3, 0.04)),
    boca: geometria(new RoundedBoxGeometry(0.17, 0.2, 0.02, 2, 0.02)),
    pin: geometria(new RoundedBoxGeometry(0.025, 0.12, 0.025, 1, 0.006)),
    perno: geometria(new CylinderGeometry(0.04, 0.04, 0.3, 16)),
    tuercaBorne: geometria(new CylinderGeometry(0.075, 0.075, 0.05, 6)),
    ejeRotor: geometria(new CylinderGeometry(0.085, 0.085, 1.5, 32)),
    placaRotor: geometria(new CylinderGeometry(0.56, 0.56, 0.05, 64)),
    bobinaRotor: geometria(new CylinderGeometry(0.42, 0.42, 0.34, 64)),
    anilloRozante: geometria(new CylinderGeometry(0.105, 0.105, 0.03, 32)),
    discoAspas: geometria(new CylinderGeometry(0.5, 0.5, 0.015, 64)),
    aspa: geometria(new RoundedBoxGeometry(0.2, 0.07, 0.014, 1, 0.005)),
    garra: geometria(garra()),
    espira: geometria(new TorusGeometry(0.056, 0.026, 8, 18, Math.PI)),
  };

  // Polea poli-V de 6 canales, maciza y con el agujero del eje.
  const canales: PuntoPerfil[] = [];
  const paso = 0.26 / 6;
  for (let k = 0; k <= 6; k++) {
    canales.push([0.36, 0.7 + k * paso]);
    if (k < 6) canales.push([0.316, 0.7 + (k + 0.5) * paso]);
  }
  const polea = recursos.guardar(
    new Revolucion(
      [[0.1, 0.62], [0.2, 0.62], [0.2, 0.68], [0.345, 0.68], ...canales, [0.345, 0.98], [0.2, 0.985], [0.16, 1.0], [0.1, 1.0]],
      m.polea,
      { segmentos: 96 },
    ),
  );
  const tapaTrasera = recursos.guardar(
    new Revolucion(
      [
        [0, -0.49],
        [0.62, -0.49],
        [0.62, -0.6],
        [0.585, -0.67, 1],
        [0.5, -0.71, 1],
        [0.3, -0.735],
        [0, -0.74],
      ],
      m.tapaTrasera,
    ),
  );
  const nucleo = recursos.guardar(
    new Revolucion(
      [
        [0.6, -0.13],
        [0.86, -0.13],
        [0.86, 0.13],
        [0.6, 0.13],
      ],
      m.nucleo,
    ),
  );
  const capuchon = recursos.guardar(
    new Revolucion(
      [
        [0, 0],
        [0.11, 0],
        [0.12, 0.05, 1],
        [0.1, 0.2, 1],
        [0.075, 0.26, 1],
        [0.03, 0.285, 1],
        [0, 0.29],
      ],
      m.capuchon,
      { segmentos: 48 },
    ),
  );

  // Cabezas de bobina del estator: espiras de cobre a cada lado del núcleo.
  const espiras = 36;
  const bobinas = recursos.guardar(
    anillo(g.espira, m.cobre, espiras * 2, (i, matriz) => {
      const lado = i < espiras ? 1 : -1;
      const angulo = ((i % espiras) / espiras) * Math.PI * 2 + (lado > 0 ? 0 : Math.PI / espiras);
      const q = giro(angulo);
      if (lado < 0) q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI));
      matriz.compose(new Vector3(0.71 * Math.sin(angulo), lado * 0.125, 0.71 * Math.cos(angulo)), q, new Vector3(1, 1, 1));
    }),
  );
  // Seis garras de cada polo, intercaladas.
  const garras = recursos.guardar(
    anillo(g.garra, m.garras, 12, (i, matriz) => {
      const delante = i < 6;
      const angulo = ((i % 6) / 6) * Math.PI * 2 + (delante ? 0 : Math.PI / 6);
      const q = giro(angulo);
      if (!delante) q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI));
      matriz.compose(new Vector3(0.49 * Math.sin(angulo), delante ? 0.2 : -0.2, 0.49 * Math.cos(angulo)), q, new Vector3(1, 1, 1));
    }),
  );
  // Ventiladores internos a cada lado del rotor.
  const aspas = recursos.guardar(
    anillo(g.aspa, m.garras, 20, (i, matriz) => {
      const lado = i < 10 ? 1 : -1;
      const angulo = ((i % 10) / 10) * Math.PI * 2;
      const q = giro(angulo - Math.PI / 2);
      matriz.compose(new Vector3(0.38 * Math.sin(angulo), lado * 0.29, 0.38 * Math.cos(angulo)), q, new Vector3(1, 1, 1));
    }),
  );

  return {
    m,
    g,
    polea,
    tapaTrasera,
    nucleo,
    capuchon,
    bobinas,
    garras,
    aspas,
    partes: {
      polea: [m.polea, m.tuerca],
      carcasa: [m.delantera, m.trasera, m.orejas, m.tapaTrasera],
      conector: [m.conector, m.pines],
      borne: [m.borne, m.capuchon],
      rotor: [m.garras, m.bobina, m.ejeRotor],
      estator: [m.nucleo, m.cobre],
    },
  };
}

/** Coloca un objeto sobre la superficie a un ángulo alrededor del eje, con +z local hacia afuera. */
function radial(angulo: number, radio: number, y: number) {
  return {
    position: [radio * Math.sin(angulo), y, radio * Math.cos(angulo)] as [number, number, number],
    rotation: [0, angulo, 0] as [number, number, number],
  };
}

function Alternador(props: PropsModelo) {
  const { alterno, reducido } = props;
  const modelo = useRecursos(crear);
  const { m, g } = modelo;
  const eventos = useInteraccion(props, modelo.partes);
  const despiece = useAvance(alterno ? 1 : 0, 3.6, reducido);
  const delantera = useRef<Group>(null);
  const trasera = useRef<Group>(null);
  const rotor = useRef<Group>(null);
  const estator = useRef<Group>(null);
  const internas = useRef(false);
  const invalidate = useThree((estado) => estado.invalidate);

  useEffect(() => {
    rayos(rotor.current, false);
    rayos(estator.current, false);
    invalidate();
  }, [invalidate]);

  useFrame(() => {
    const p = MathUtils.smootherstep(despiece.current, 0, 1);
    if (delantera.current) delantera.current.position.y = p * DESPIECE.delantera;
    if (trasera.current) trasera.current.position.y = p * DESPIECE.trasera;
    if (rotor.current) rotor.current.position.y = MathUtils.smootherstep(despiece.current, 0.15, 1) * DESPIECE.rotor;
    // Cerrado, el cobre se ve por las ranuras pero el puntero no llega a las piezas internas.
    const activas = despiece.current > 0.5;
    if (activas !== internas.current) {
      internas.current = activas;
      rayos(rotor.current, activas);
      rayos(estator.current, activas);
    }
  });

  const conector = radial(ANGULO_CONECTOR, 0.86, -0.3);

  return (
    <group position={[0, EJE, 0]} rotation={[0, 0, -Math.PI / 2]}>
      <group ref={estator} {...eventos('estator')}>
        <primitive object={modelo.nucleo} />
        <primitive object={modelo.bobinas} />
      </group>

      <group ref={rotor} {...eventos('rotor')}>
        <mesh geometry={g.ejeRotor} material={m.ejeRotor} position={[0, 0.3, 0]} />
        <mesh geometry={g.bobinaRotor} material={m.bobina} />
        <mesh geometry={g.placaRotor} material={m.garras} position={[0, 0.2, 0]} />
        <mesh geometry={g.placaRotor} material={m.garras} position={[0, -0.2, 0]} />
        <primitive object={modelo.garras} />
        <primitive object={modelo.aspas} />
        <mesh geometry={g.discoAspas} material={m.garras} position={[0, 0.255, 0]} />
        <mesh geometry={g.discoAspas} material={m.garras} position={[0, -0.255, 0]} />
        <mesh geometry={g.anilloRozante} material={m.ejeRotor} position={[0, -0.4, 0]} />
        <mesh geometry={g.anilloRozante} material={m.bobina} position={[0, -0.44, 0]} />
      </group>

      <group ref={delantera}>
        <group {...eventos('carcasa')}>
          <mesh geometry={g.delantera} material={m.delantera} />
          <mesh geometry={g.borde} material={m.orejas} position={[0, -0.02, 0]} rotation={[Math.PI / 2, 0, 0]} />
          <mesh geometry={g.oreja} material={m.orejas} position={[0, 0.03, 0]} rotation={[0, -Math.PI / 2 + Math.PI, 0]} />
          <mesh geometry={g.oreja} material={m.orejas} position={[0, 0.03, 0]} rotation={[0, Math.PI / 2 + Math.PI, 0]} />
        </group>
        <group {...eventos('polea')}>
          <primitive object={modelo.polea} />
          <mesh geometry={g.arandela} material={m.tuerca} position={[0, 1.01, 0]} />
          <mesh geometry={g.tuerca} material={m.tuerca} position={[0, 1.065, 0]} />
          <mesh geometry={g.puntaEje} material={m.ejeRotor} position={[0, 1.12, 0]} />
        </group>
      </group>

      <group ref={trasera}>
        <group {...eventos('carcasa')}>
          <mesh geometry={g.trasera} material={m.trasera} />
          <mesh geometry={g.borde} material={m.orejas} position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]} />
          <mesh geometry={g.oreja} material={m.orejas} position={[0, -0.25, 0]} rotation={[0, -Math.PI / 2 + Math.PI, 0]} />
          <mesh geometry={g.oreja} material={m.orejas} position={[0, -0.25, 0]} rotation={[0, Math.PI / 2 + Math.PI, 0]} />
          <primitive object={modelo.tapaTrasera} />
        </group>

        <group position={conector.position} rotation={conector.rotation} {...eventos('conector')}>
          <mesh geometry={g.conector} material={m.conector} position={[0, 0, 0.06]} />
          <mesh geometry={g.boca} material={m.hueco} position={[0, 0, 0.162]} />
          {[-0.05, 0, 0.05].map((x) => (
            <mesh key={x} geometry={g.pin} material={m.pines} position={[x, 0, 0.14]} />
          ))}
        </group>

        {/* Borne B+ en la tapa trasera, hacia atrás, con su capuchón de caucho. */}
        <group position={[-0.32, -0.74, 0.22]} rotation={[Math.PI, 0, 0]} {...eventos('borne')}>
          <mesh geometry={g.perno} material={m.borne} position={[0, 0.15, 0]} />
          <mesh geometry={g.tuercaBorne} material={m.borne} position={[0, 0.07, 0]} />
          <group position={[0, 0.03, 0]}>
            <primitive object={modelo.capuchon} />
          </group>
        </group>
      </group>
    </group>
  );
}

const definicion: DefinicionModelo = {
  Componente: Alternador,
  vistas: {
    inicial: { objetivo: [0.12, EJE, 0], direccion: [0.22, 0.38, 0.9], distancia: 6.0 },
    alterna: { objetivo: [0.2, EJE, 0], direccion: [0.2, 0.42, 0.88], distancia: 7.6 },
    partes: {
      polea: { objetivo: [0.95, EJE, 0], direccion: [0.78, 0.3, 0.55], distancia: 4.4 },
      carcasa: { objetivo: [0, EJE, 0], direccion: [0.15, 0.45, 0.88], distancia: 6.6 },
      conector: { objetivo: [-0.3, EJE + 0.42, 0.75], direccion: [-0.3, 0.55, 0.78], distancia: 3.6 },
      borne: { objetivo: [-0.85, EJE + 0.32, 0.22], direccion: [-0.75, 0.42, 0.52], distancia: 3.8 },
      rotor: { objetivo: [0.42, EJE, 0], direccion: [0.35, 0.45, 0.82], distancia: 5.2 },
      estator: { objetivo: [0, EJE, 0], direccion: [0.5, 0.42, 0.76], distancia: 5.2 },
    },
  },
  base: { ancho: 1.9, fondo: 1.2, radio: 0.5 },
};

export default definicion;
