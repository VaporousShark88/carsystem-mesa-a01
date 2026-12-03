// Rótula de dirección SU-302: de pie, con la brida de tres pernos, el guardapolvo de fuelle y el perno
// cónico hacia arriba; la tuerca con anillo de nailon va acostada al lado. Una unidad son unos 35 mm.
// El corte abre la carcasa, el asiento y el guardapolvo y deja ver la bola. La brida, que no es de
// revolución, se corta con dos planos de recorte que siguen la misma cuña.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import {
  CircleGeometry,
  DoubleSide,
  ExtrudeGeometry,
  LatheGeometry,
  MathUtils,
  Path,
  Plane,
  PlaneGeometry,
  Shape,
  SphereGeometry,
  Vector2,
  Vector3,
  Mesh,
  type Group,
  type Intersection,
} from 'three';
import { CENTRO_CORTE, caraDeCorte, rayos, useAvance, useInteraccion, useRecursos, type PuntoPerfil, type Recursos } from '../comun';
import type { DefinicionModelo, PropsModelo } from '../tipos';
import { arco, curva, paredDelgada, revolucion, rosca } from './revolucionPerfiles';

const CUNA = Math.PI / 2;
/** Centro de la bola y su radio. */
const BOLA = { y: 0.66, radio: 0.33 } as const;
const BRIDA = { desde: 0.4, hasta: 0.52, valle: 0.6, lobulo: 0.98, agujero: 0.095, radioPernos: 0.76, carcasa: 0.47 } as const;
/** Los lóbulos de la brida: uno mira a la cámara y los otros dos quedan atrás, lejos de los bordes de la cuña. */
const LOBULOS = [CENTRO_CORTE, CENTRO_CORTE + (Math.PI * 2) / 3, CENTRO_CORTE - (Math.PI * 2) / 3];
const TUERCA = { x: 1.3, z: 0.45, giro: 0.35 } as const;
/** La pieza se corre a la izquierda para que la carcasa y la tuerca queden centradas sobre la sombra. */
const CORRIMIENTO = -0.32;

/** Contorno de la brida en coordenadas polares: tres lóbulos redondeados con valles suaves. */
function radioBrida(angulo: number): number {
  const lobulo = (1 + Math.cos(3 * (angulo - CENTRO_CORTE))) / 2;
  return BRIDA.valle + (BRIDA.lobulo - BRIDA.valle) * lobulo ** 1.6;
}

/**
 * Brida acostada: la forma se dibuja en el plano xy y se extruye en z; al girarla −90° en x, el punto
 * (x, y) de la forma cae en (x, 0, −y). Para que el ángulo φ siga la convención de las piezas de
 * revolución (x = r·sen φ, z = r·cos φ), la forma usa y = −r·cos φ.
 */
function formaBrida(): Shape {
  const forma = new Shape();
  const pasos = 180;
  for (let i = 0; i <= pasos; i++) {
    const angulo = (i / pasos) * Math.PI * 2;
    const r = radioBrida(angulo);
    const punto = new Vector2(r * Math.sin(angulo), -r * Math.cos(angulo));
    if (i === 0) forma.moveTo(punto.x, punto.y);
    else forma.lineTo(punto.x, punto.y);
  }
  const centro = new Path();
  centro.absarc(0, 0, BRIDA.carcasa - 0.01, 0, Math.PI * 2, false);
  forma.holes.push(centro);
  for (const angulo of LOBULOS) {
    const agujero = new Path();
    agujero.absarc(BRIDA.radioPernos * Math.sin(angulo), -BRIDA.radioPernos * Math.cos(angulo), BRIDA.agujero, 0, Math.PI * 2, false);
    forma.holes.push(agujero);
  }
  return forma;
}

function crear(recursos: Recursos) {
  // Dos planos de recorte; el material de la brida descarta lo que queda entre ambos (la cuña).
  const planos = [new Plane(), new Plane()];
  const m = {
    carcasa: recursos.fisico({ color: '#3b3f45', metalness: 0.65, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.4 }),
    brida: recursos.fisico({
      color: '#3b3f45',
      metalness: 0.65,
      roughness: 0.42,
      clearcoat: 0.25,
      clearcoatRoughness: 0.4,
      clippingPlanes: planos,
      clipIntersection: true,
    }),
    corteBrida: recursos.estandar({ color: '#c3c7cb', metalness: 0.6, roughness: 0.3, side: DoubleSide }),
    guardapolvo: recursos.fisico({ color: '#1b1c1f', roughness: 0.62, clearcoat: 0.2, clearcoatRoughness: 0.5 }),
    abrazadera: recursos.metal('#a8adb3', 0.3),
    perno: recursos.metal('#aab0b6', 0.24),
    roscaPerno: recursos.metal('#8e949a', 0.34),
    hexagono: recursos.estandar({ color: '#141517', roughness: 0.8 }),
    bola: recursos.metal('#dde1e5', 0.1),
    asiento: recursos.plastico('#e4dfd0', 0.42),
    tuerca: recursos.metal('#c9c3ad', 0.28),
    nailon: recursos.plastico('#ece6d6', 0.5),
    roscaTuerca: recursos.estandar({ color: '#24262a', metalness: 0.6, roughness: 0.5 }),
    corte: caraDeCorte(recursos, '#c3c7cb', 0.3),
    corteCaucho: caraDeCorte(recursos, '#2c2d30', 0.7),
    corteAsiento: caraDeCorte(recursos, '#ece8db', 0.5),
  };
  const conCorte = { materialCorte: m.corte };

  // Carcasa: barril cerrado abajo, hombro sobre la brida y el labio rolado que retiene la bola.
  const perfilCarcasa: PuntoPerfil[] = [
    [0, 0],
    [0.43, 0],
    ...arco(0.43, 0.05, 0.05, -90, 0, 5),
    [0.48, 0.5],
    [0.5, 0.53],
    [0.5, 0.8],
    ...arco(0.44, 0.8, 0.06, 0, 90, 6),
    [0.37, 0.88],
    [0.35, 0.86],
    [0.42, 0.8],
    [0.42, 0.3],
    [0, 0.3],
  ];
  // Asiento de polímero: abraza la mitad de abajo de la bola y sube hasta el labio.
  const radioAsiento = BOLA.radio + 0.004;
  const bordeAsiento = (Math.asin((0.8 - BOLA.y) / radioAsiento) * 180) / Math.PI;
  const perfilAsiento: PuntoPerfil[] = [[0, 0.3], [0.42, 0.3], [0.42, 0.8], ...arco(0, BOLA.y, radioAsiento, bordeAsiento, -90, 16)];

  // Guardapolvo: fuelle de caucho del labio de la carcasa al cuello del perno.
  const contornoFuelle = curva(
    [
      [0.47, 0.82],
      [0.53, 0.9],
      [0.55, 0.97],
      [0.46, 1.03],
      [0.5, 1.09],
      [0.4, 1.16],
      [0.27, 1.2],
      [0.205, 1.23],
      [0.19, 1.28],
    ],
    48,
  );
  // El fuelle se recorre de abajo hacia arriba por fuera: la pared crece hacia adentro.
  const fuelle = paredDelgada(contornoFuelle, 0.035);

  // Perno: cuello, cono que encaja en la mangueta y rosca con un hexágono hueco en la punta.
  const perfilPerno: PuntoPerfil[] = [
    [0, 0.9],
    [0.15, 0.9],
    [0.15, 1.3],
    [0.205, 1.33],
    [0.15, 1.78],
    [0.13, 1.8],
    ...rosca(0.13, 0.115, 1.82, 2.1, 0.043),
    [0.1, 2.13],
    [0, 2.13],
  ];

  const piezas = {
    carcasa: revolucion(recursos, perfilCarcasa, m.carcasa, conCorte),
    asiento: revolucion(recursos, perfilAsiento, m.asiento, { materialCorte: m.corteAsiento }),
    guardapolvo: revolucion(recursos, fuelle, m.guardapolvo, { materialCorte: m.corteCaucho }),
    abrazadera: revolucion(recursos, [[0.47, 0.83], [0.505, 0.83], [0.505, 0.88], [0.47, 0.88]], m.abrazadera, conCorte),
    perno: revolucion(recursos, perfilPerno, m.perno),
    // Collar de la tuerca: una copa donde va el anillo de nailon que frena la rosca.
    collar: revolucion(recursos, [[0.2, 0], [0.3, 0], [0.3, 0.06], [0.28, 0.105], [0.258, 0.112], [0.25, 0.1], [0.25, 0.04], [0.2, 0.04]], m.tuerca),
    nailon: revolucion(recursos, [[0.188, 0.04], [0.25, 0.04], [0.25, 0.096], [0.188, 0.096]], m.nailon),
  };

  const geometrias = {
    brida: recursos.guardar(new ExtrudeGeometry(formaBrida(), { depth: BRIDA.hasta - BRIDA.desde, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.012, bevelSegments: 2, curveSegments: 24 })),
    cara: recursos.guardar(new PlaneGeometry(1, 1)),
    bola: recursos.guardar(new SphereGeometry(BOLA.radio, 64, 40)),
    hexagono: recursos.guardar(new CircleGeometry(0.055, 6)),
    // Tuerca hexagonal de 22 mm entre caras con el collar donde va el anillo de nailon.
    tuerca: recursos.guardar(
      new ExtrudeGeometry(
        (() => {
          const forma = new Shape();
          for (let i = 0; i < 6; i++) {
            const angulo = (i / 6) * Math.PI * 2;
            const punto = new Vector2(0.36 * Math.cos(angulo), 0.36 * Math.sin(angulo));
            if (i === 0) forma.moveTo(punto.x, punto.y);
            else forma.lineTo(punto.x, punto.y);
          }
          forma.closePath();
          const hueco = new Path();
          hueco.absarc(0, 0, 0.2, 0, Math.PI * 2, false);
          forma.holes.push(hueco);
          return forma;
        })(),
        { depth: 0.24, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 3, curveSegments: 32 },
      ),
    ),
    // La rosca de la tuerca se recorre de arriba abajo para que mire hacia el eje.
    roscaTuerca: recursos.guardar(new LatheGeometry(rosca(0.2, 0.186, 0.4, 0.0, 0.043).map(([r, y]) => new Vector2(r, y)), 48)),
  };

  return {
    m,
    planos,
    piezas,
    geometrias,
    cortables: [piezas.carcasa, piezas.asiento, piezas.guardapolvo, piezas.abrazadera],
    partes: {
      perno: [m.perno],
      tuerca: [m.tuerca, m.nailon, m.roscaTuerca],
      guardapolvo: [m.guardapolvo, m.abrazadera],
      carcasa: [m.carcasa, m.brida, m.corteBrida],
      bola: [m.bola, m.asiento],
    },
  };
}

/** Normal de un plano de la cuña: la tangente del giro en ese ángulo, hacia afuera de la cuña. */
function tangente(angulo: number, signo: 1 | -1, destino: Vector3) {
  return destino.set(Math.cos(angulo) * signo, 0, -Math.sin(angulo) * signo);
}

function Rotula(props: PropsModelo) {
  const { alterno, reducido } = props;
  const gl = useThree((estado) => estado.gl);
  const modelo = useRecursos(crear);
  const { piezas: p, m, geometrias: g } = modelo;
  const eventos = useInteraccion(props, modelo.partes);
  const corte = useAvance(alterno ? 1 : 0, 3.6, reducido);
  const bola = useRef<Group>(null);
  const caras = useRef<[Mesh | null, Mesh | null]>([null, null]);
  const rayosBola = useRef(false);
  const normal = useRef(new Vector3());
  const eje = useRef(new Vector3(CORRIMIENTO, 0, 0));
  const brida = useRef<Mesh>(null);

  // El rayo del puntero no sabe de planos de recorte: se descartan los toques en la parte recortada
  // de la brida, para que la bola y el asiento que se ven detrás reciban el puntero.
  useEffect(() => {
    const malla = brida.current;
    if (!malla) return;
    const [a, b] = modelo.planos as [Plane, Plane];
    malla.raycast = (rayo, intersecciones) => {
      const propias: Intersection[] = [];
      Mesh.prototype.raycast.call(malla, rayo, propias);
      for (const toque of propias) if (!(a.distanceToPoint(toque.point) < 0 && b.distanceToPoint(toque.point) < 0)) intersecciones.push(toque);
    };
  }, [modelo]);

  // Los planos de recorte por material necesitan este permiso del renderizador.
  useEffect(() => {
    const antes = gl.localClippingEnabled;
    gl.localClippingEnabled = true;
    return () => {
      gl.localClippingEnabled = antes;
    };
  }, [gl]);
  useEffect(() => rayos(bola.current, false), []);

  useFrame(() => {
    const avance = corte.current;
    const abertura = MathUtils.smootherstep(avance, 0, 1) * CUNA;
    for (const pieza of modelo.cortables) pieza.abrir(abertura);

    // Con abertura cero los dos planos se anulan y la brida queda entera.
    const desde = CENTRO_CORTE - abertura / 2;
    const hasta = CENTRO_CORTE + abertura / 2;
    // Los planos van en coordenadas del mundo y pasan por el eje de la pieza.
    modelo.planos[0]!.setFromNormalAndCoplanarPoint(tangente(desde, -1, normal.current), eje.current);
    modelo.planos[1]!.setFromNormalAndCoplanarPoint(tangente(hasta, 1, normal.current), eje.current);

    // Caras del corte de la brida: del borde de la carcasa al contorno de la brida en cada ángulo.
    [desde, hasta].forEach((angulo, indice) => {
      const cara = caras.current[indice];
      if (!cara) return;
      cara.visible = abertura > 0.002;
      const largo = radioBrida(angulo) - BRIDA.carcasa;
      const medio = BRIDA.carcasa + largo / 2;
      cara.position.set(medio * Math.sin(angulo), (BRIDA.desde + BRIDA.hasta) / 2, medio * Math.cos(angulo));
      cara.rotation.set(0, angulo - Math.PI / 2, 0);
      cara.scale.set(largo, BRIDA.hasta - BRIDA.desde + 0.02, 1);
    });

    if (bola.current) bola.current.visible = avance > 0.001;
    if (avance > 0.4 !== rayosBola.current) {
      rayosBola.current = avance > 0.4;
      rayos(bola.current, rayosBola.current);
    }
  });

  return (
    <group position={[CORRIMIENTO, 0, 0]}>
      <group {...eventos('carcasa')}>
        <primitive object={p.carcasa} />
        <mesh ref={brida} geometry={g.brida} material={m.brida} position={[0, BRIDA.desde, 0]} rotation={[-Math.PI / 2, 0, 0]} />
        <mesh ref={(malla) => void (caras.current[0] = malla)} geometry={g.cara} material={m.corteBrida} visible={false} />
        <mesh ref={(malla) => void (caras.current[1] = malla)} geometry={g.cara} material={m.corteBrida} visible={false} />
      </group>
      <group {...eventos('guardapolvo')}>
        <primitive object={p.guardapolvo} />
        <primitive object={p.abrazadera} />
      </group>
      <group {...eventos('perno')}>
        <primitive object={p.perno} />
        <mesh geometry={g.hexagono} material={m.hexagono} position={[0, 2.131, 0]} rotation={[-Math.PI / 2, 0, 0]} />
      </group>
      <group ref={bola} visible={false} {...eventos('bola')}>
        <mesh geometry={g.bola} material={m.bola} position={[0, BOLA.y, 0]} />
        <primitive object={p.asiento} />
      </group>
      <group position={[TUERCA.x, 0, TUERCA.z]} rotation={[0, TUERCA.giro, 0]} {...eventos('tuerca')}>
        <mesh geometry={g.tuerca} material={m.tuerca} position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} />
        <primitive object={p.collar} position={[0, 0.29, 0]} />
        <primitive object={p.nailon} position={[0, 0.29, 0]} />
        <mesh geometry={g.roscaTuerca} material={m.roscaTuerca} />
      </group>
    </group>
  );
}

const definicion: DefinicionModelo = {
  Componente: Rotula,
  vistas: {
    inicial: { objetivo: [0, 0.95, 0.1], direccion: [0.56, 0.42, 0.72], distancia: 6.4 },
    partes: {
      perno: { objetivo: [CORRIMIENTO, 1.62, 0], direccion: [0.5, 0.3, 0.81], distancia: 3.6 },
      tuerca: { objetivo: [TUERCA.x + CORRIMIENTO, 0.2, TUERCA.z], direccion: [0.62, 0.62, 0.48], distancia: 3.4 },
      guardapolvo: { objetivo: [CORRIMIENTO, 1.05, 0], direccion: [0.56, 0.34, 0.75], distancia: 3.6 },
      carcasa: { objetivo: [CORRIMIENTO, 0.5, 0], direccion: [0.5, 0.56, 0.66], distancia: 4.4 },
      bola: { objetivo: [CORRIMIENTO, 0.68, 0], direccion: [0.62, 0.36, 0.7], distancia: 3.6 },
    },
  },
  base: { ancho: 2.7, fondo: 1.8, radio: 0.85 },
};

export default definicion;
