// Disco de freno ventilado FR-102: Ø 259 mm y 20 mm de espesor, acostado con la campana hacia arriba.
// Una unidad de la escena son 100 mm. Dos pistas de hierro fundido unidas por aletas, y la campana
// con recubrimiento anticorrosión. El corte quita una cuña entre dos pernos para ver las aletas.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  MathUtils,
  Matrix4,
  Mesh,
  Path,
  Quaternion,
  RingGeometry,
  Shape,
  Vector2,
  Vector3,
  type Group,
} from 'three';
import { AnilloDePiezas, CENTRO_CORTE, Revolucion, rayos, useAvance, useInteraccion, useRecursos, type PuntoPerfil, type Recursos } from '../comun';
import { azarCon, conFuentes, crearRuido, letra, lienzo, repetir, SANS, texturaDeColor, type Pincel } from '../texturas';
import type { DefinicionModelo, PropsModelo } from '../tipos';

const RADIO = {
  pista: 1.295,
  /** La pista superior llega hasta la pared de la campana; la inferior deja libre la entrada de aire. */
  superior: 0.78,
  inferior: 0.86,
  campana: 0.78,
  pared: 0.7,
  centro: 0.3,
  pernos: 0.5,
  agujero: 0.064,
} as const;
const ALTURA = { inferior: 0.065, superior: 0.135, pista: 0.2, campana: 0.36, tapa: 0.42 } as const;
const PERNOS = [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2];
/** Unos 69°: la cuña cabe entre dos pernos (a 0° y 90°) sin tocar sus agujeros. */
const ABERTURA = 1.2;
const ALETAS = 36;
const BISEL = 0.008;
const COLOR_CAMPANA = '#3a3d42';

const bordeSuave = 0.008;
const PERFIL_INFERIOR: PuntoPerfil[] = [
  [RADIO.inferior, 0],
  [RADIO.pista - bordeSuave, 0],
  [RADIO.pista, bordeSuave],
  [RADIO.pista, ALTURA.inferior - bordeSuave],
  [RADIO.pista - bordeSuave, ALTURA.inferior],
  [RADIO.inferior, ALTURA.inferior],
];
const PERFIL_SUPERIOR: PuntoPerfil[] = [
  [RADIO.superior, ALTURA.superior],
  [RADIO.pista - bordeSuave, ALTURA.superior],
  [RADIO.pista, ALTURA.superior + bordeSuave],
  [RADIO.pista, ALTURA.pista - bordeSuave],
  [RADIO.pista - bordeSuave, ALTURA.pista],
  [RADIO.superior, ALTURA.pista],
];
const PERFIL_PARED: PuntoPerfil[] = [
  [RADIO.pared, ALTURA.superior],
  [RADIO.campana, ALTURA.superior],
  [RADIO.campana, ALTURA.campana + 0.01],
  [RADIO.pared, ALTURA.campana + 0.01],
];
/** Pared del agujero central, apenas por dentro de la tapa para que se vea y reciba el puntero. */
const PERFIL_BUJE: PuntoPerfil[] = [
  [RADIO.centro - 0.0035, ALTURA.campana],
  [RADIO.centro - 0.0015, ALTURA.campana],
  [RADIO.centro - 0.0015, ALTURA.tapa],
  [RADIO.centro - 0.0035, ALTURA.tapa],
];

/** Punto de la tapa en el plano de la forma: así queda alineado con los sólidos de revolución. */
function enForma(radio: number, angulo: number): Vector2 {
  return new Vector2(radio * Math.sin(angulo), -radio * Math.cos(angulo));
}

function circulo(radio: number, centro: Vector2, horario: boolean): Path {
  const camino = new Path();
  camino.absarc(centro.x, centro.y, radio, 0, Math.PI * 2, horario);
  return camino;
}

/** Tapa de la campana: un anillo con los agujeros de los pernos, o un sector si hay corte. */
function formaTapa(abertura: number): Shape {
  const exterior = RADIO.campana - BISEL;
  const interior = RADIO.centro + BISEL;
  const agujeros = PERNOS.map((angulo) => circulo(RADIO.agujero + BISEL, enForma(RADIO.pernos, angulo), true));
  if (abertura <= 2e-3) {
    const forma = new Shape();
    forma.absarc(0, 0, exterior, 0, Math.PI * 2, false);
    forma.holes.push(circulo(interior, new Vector2(), true), ...agujeros);
    return forma;
  }
  const inicio = CENTRO_CORTE + abertura / 2;
  const largo = Math.PI * 2 - abertura;
  const pasos = Math.round(112 * (largo / (Math.PI * 2)));
  const puntos: Vector2[] = [];
  for (let k = 0; k <= pasos; k++) puntos.push(enForma(exterior, inicio + (largo * k) / pasos));
  for (let k = pasos; k >= 0; k--) puntos.push(enForma(interior, inicio + (largo * k) / pasos));
  const forma = new Shape(puntos);
  forma.holes.push(...agujeros);
  return forma;
}

const OPCIONES_TAPA = {
  depth: ALTURA.tapa - ALTURA.campana - BISEL * 2,
  bevelEnabled: true,
  bevelThickness: BISEL,
  bevelSize: BISEL,
  bevelSegments: 2,
  curveSegments: 48,
};

/** Surcos del torneado: anillos concéntricos que modulan la rugosidad y el relieve de las pistas. */
function texturaTorneado(anisotropia: number): CanvasTexture {
  const lado = 1024;
  const { canvas, ctx } = lienzo(lado, lado);
  ctx.fillStyle = 'rgb(140, 140, 140)';
  ctx.fillRect(0, 0, lado, lado);
  const azar = azarCon(23);
  const centro = lado / 2;
  ctx.lineWidth = 1.3;
  for (let radio = 2; radio < centro; radio += 1.6) {
    const valor = Math.round(105 + azar() * 75);
    ctx.strokeStyle = `rgb(${valor}, ${valor}, ${valor})`;
    ctx.beginPath();
    ctx.arc(centro, centro, radio, 0, Math.PI * 2);
    ctx.stroke();
  }
  const textura = new CanvasTexture(canvas);
  textura.anisotropy = anisotropia;
  return textura;
}

/** Lado de la tapa más alejado de la cámara inicial: ahí el rótulo se lee derecho y no lo toca el corte. */
const ANGULO_ROTULO = 0.66 + Math.PI;

/**
 * Marcas impresas sobre la tapa de la campana, en arco. El lienzo cubre el cuadrado de ±0,78 de la
 * forma. Las letras miran hacia afuera y avanzan en sentido horario para leerse desde el frente.
 */
function dibujarRotulo(ctx: Pincel, lado: number) {
  ctx.fillStyle = COLOR_CAMPANA;
  ctx.fillRect(0, 0, lado, lado);
  const escala = lado / (RADIO.campana * 2);
  const enArco = (texto: string, radio: number, fuente: string, color: string, espaciado: number) => {
    letra(ctx, fuente, espaciado);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const enLienzo = radio * escala;
    const anchos = [...texto].map((caracter) => ctx.measureText(caracter).width / enLienzo);
    let angulo = ANGULO_ROTULO + anchos.reduce((suma, ancho) => suma + ancho, 0) / 2;
    [...texto].forEach((caracter, indice) => {
      const medio = angulo - anchos[indice]! / 2;
      ctx.save();
      ctx.translate(lado / 2 + enLienzo * Math.sin(medio), lado / 2 + enLienzo * Math.cos(medio));
      ctx.rotate(Math.PI - medio);
      ctx.fillText(caracter, 0, 0);
      ctx.restore();
      angulo -= anchos[indice]!;
    });
  };
  enArco('FRENOTEC', 0.7, `800 46px ${SANS}`, '#e6e7e9', 8);
  enArco('FT-DV2580 · MIN TH 18 mm', 0.625, `600 27px ${SANS}`, '#aeb2b8', 3);
}

function crear(recursos: Recursos) {
  const ruido = recursos.guardar(repetir(crearRuido(31, 70), 4));
  const torneado = recursos.guardar(texturaTorneado(recursos.anisotropia));
  const rotulo = lienzo(1024, 1024);
  dibujarRotulo(rotulo.ctx, 1024);
  const texturaRotulo = recursos.guardar(texturaDeColor(rotulo.canvas, recursos.anisotropia));
  // Las coordenadas de la tapa son las de la forma (±0,78): se llevan al cuadrado 0–1 del lienzo.
  texturaRotulo.repeat.set(1 / (RADIO.campana * 2), 1 / (RADIO.campana * 2));
  texturaRotulo.offset.set(0.5, 0.5);
  const listo = conFuentes(() => dibujarRotulo(rotulo.ctx, 1024), [texturaRotulo]);

  const m = {
    maquinada: recursos.fisico({
      color: '#c9c7c3',
      metalness: 1,
      roughness: 0.5,
      roughnessMap: torneado,
      bumpMap: torneado,
      bumpScale: 0.35,
    }),
    canto: recursos.metal('#9d9b97', 0.44, { bumpMap: ruido, bumpScale: 0.3 }),
    corte: recursos.estandar({ color: '#d2d0cb', metalness: 1, roughness: 0.3, side: DoubleSide }),
    aletas: recursos.metal('#5a5855', 0.62, { bumpMap: ruido, bumpScale: 0.5 }),
    campana: recursos.fisico({ color: COLOR_CAMPANA, metalness: 0.5, roughness: 0.5, clearcoat: 0.12, bumpMap: ruido, bumpScale: 0.35 }),
    tapa: recursos.fisico({ map: texturaRotulo, metalness: 0.5, roughness: 0.5, clearcoat: 0.12, bumpMap: ruido, bumpScale: 0.35 }),
    corteCampana: recursos.estandar({ color: '#cbc9c4', metalness: 1, roughness: 0.32, side: DoubleSide }),
    agujeros: recursos.estandar({ color: '#bdbbb6', metalness: 1, roughness: 0.26, side: DoubleSide }),
  };

  const inferior = recursos.guardar(new Revolucion(PERFIL_INFERIOR, m.canto, { materialCorte: m.corte, segmentos: 160 }));
  const superior = recursos.guardar(new Revolucion(PERFIL_SUPERIOR, m.canto, { materialCorte: m.corte, segmentos: 160 }));
  const pared = recursos.guardar(new Revolucion(PERFIL_PARED, m.campana, { materialCorte: m.corteCampana, segmentos: 128 }));
  const buje = recursos.guardar(new Revolucion(PERFIL_BUJE, m.agujeros, { segmentos: 64 }));

  // Aletas rectas entre las dos pistas, del borde interior al exterior.
  const largoAleta = 0.41;
  const geometriaAleta = recursos.guardar(new BoxGeometry(0.036, ALTURA.superior - ALTURA.inferior, largoAleta));
  const radioAleta = RADIO.pista - 0.012 - largoAleta / 2;
  const piezas = Array.from({ length: ALETAS }, (_, indice) => {
    const angulo = ((indice + 0.5) / ALETAS) * Math.PI * 2;
    const matriz = new Matrix4().compose(
      new Vector3(radioAleta * Math.sin(angulo), (ALTURA.inferior + ALTURA.superior) / 2, radioAleta * Math.cos(angulo)),
      new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), angulo),
      new Vector3(1, 1, 1),
    );
    return { matriz, angulo };
  });
  const aletas = recursos.guardar(new AnilloDePiezas(geometriaAleta, m.aletas, piezas));

  // Cara torneada de la pista superior: un anillo plano con los surcos concéntricos.
  const cara = new Mesh(undefined, m.maquinada);
  cara.rotation.x = -Math.PI / 2;
  cara.position.y = ALTURA.pista + 0.0006;
  // Tapa de la campana: las caras llevan el rótulo; los cantos, el recubrimiento liso.
  const tapa = new Mesh(undefined, [m.tapa, m.campana]);
  tapa.rotation.x = -Math.PI / 2;
  tapa.position.y = ALTURA.campana + BISEL;
  // Chaflán torneado alrededor del agujero central.
  const chaflan = new Mesh(undefined, m.agujeros);
  chaflan.rotation.x = -Math.PI / 2;
  chaflan.position.y = ALTURA.tapa + 0.0008;
  recursos.guardar({
    dispose: () => {
      cara.geometry.dispose();
      tapa.geometry.dispose();
      chaflan.geometry.dispose();
    },
  });

  let actual = -1;
  /** Rehace todo lo que atraviesa la cuña. Solo corre mientras el corte se anima. */
  function cortar(abertura: number) {
    if (abertura === actual || (Math.abs(abertura - actual) < 0.004 && abertura !== 0 && abertura !== ABERTURA)) return;
    actual = abertura;
    for (const solido of [inferior, superior, pared, buje]) solido.abrir(abertura);
    aletas.abrir(abertura);
    const entero = abertura <= 2e-3;
    // El anillo plano tiene su ángulo 90° desfasado respecto de los sólidos de revolución.
    const inicio = (entero ? 0 : CENTRO_CORTE + abertura / 2) - Math.PI / 2;
    const largo = entero ? Math.PI * 2 : Math.PI * 2 - abertura;
    cara.geometry.dispose();
    cara.geometry = new RingGeometry(RADIO.superior + 0.02, RADIO.pista - bordeSuave, 192, 1, inicio, largo);
    chaflan.geometry.dispose();
    chaflan.geometry = new RingGeometry(RADIO.centro - 0.0015, RADIO.centro + 0.026, 96, 1, inicio, largo);
    tapa.geometry.dispose();
    tapa.geometry = new ExtrudeGeometry(formaTapa(abertura), OPCIONES_TAPA);
  }
  cortar(0);

  // Agujeros de los pernos: pared interior y chaflán torneado. Quedan fuera de la cuña.
  const paredPerno = recursos.guardar(new CylinderGeometry(RADIO.agujero - 0.0015, RADIO.agujero - 0.0015, ALTURA.tapa - ALTURA.campana, 32, 1, true));
  const anilloPerno = recursos.guardar(new RingGeometry(RADIO.agujero - 0.0015, RADIO.agujero + 0.022, 40));
  const pernos = PERNOS.map((angulo) => [RADIO.pernos * Math.sin(angulo), RADIO.pernos * Math.cos(angulo)] as const);

  return {
    m,
    inferior,
    superior,
    pared,
    buje,
    aletas,
    cara,
    tapa,
    chaflan,
    cortar,
    paredPerno,
    anilloPerno,
    pernos,
    listo,
    partes: {
      pista: [m.maquinada, m.canto, m.corte],
      campana: [m.campana, m.tapa, m.corteCampana],
      agujeros: [m.agujeros],
      aletas: [m.aletas],
    },
  };
}

function Disco(props: PropsModelo) {
  const { alterno, reducido } = props;
  const invalidate = useThree((estado) => estado.invalidate);
  const modelo = useRecursos(crear);
  const eventos = useInteraccion(props, modelo.partes);
  const corte = useAvance(alterno ? 1 : 0, 3.6, reducido);
  const grupoAletas = useRef<Group>(null);
  const rayosAletas = useRef(true);

  useEffect(() => {
    void modelo.listo.then(() => invalidate());
  }, [modelo, invalidate]);

  useFrame(() => {
    const p = corte.current;
    modelo.cortar(ABERTURA * MathUtils.smootherstep(p, 0, 1));
    // Las aletas se ven siempre por la ranura del borde, pero solo se eligen con el disco cortado.
    if (p > 0.5 !== rayosAletas.current) {
      rayosAletas.current = p > 0.5;
      rayos(grupoAletas.current, rayosAletas.current);
    }
  });

  return (
    <group>
      <group {...eventos('pista')}>
        <primitive object={modelo.inferior} />
        <primitive object={modelo.superior} />
        <primitive object={modelo.cara} />
      </group>
      <group ref={grupoAletas} {...eventos('aletas')}>
        <primitive object={modelo.aletas} />
      </group>
      <group {...eventos('campana')}>
        <primitive object={modelo.pared} />
        <primitive object={modelo.tapa} />
      </group>
      <group {...eventos('agujeros')}>
        <primitive object={modelo.buje} />
        <primitive object={modelo.chaflan} />
        {modelo.pernos.map(([x, z]) => (
          <group key={`${x}:${z}`} position={[x, 0, z]}>
            <mesh geometry={modelo.paredPerno} material={modelo.m.agujeros} position={[0, (ALTURA.campana + ALTURA.tapa) / 2, 0]} />
            <mesh geometry={modelo.anilloPerno} material={modelo.m.agujeros} position={[0, ALTURA.tapa + 0.0008, 0]} rotation={[-Math.PI / 2, 0, 0]} />
          </group>
        ))}
      </group>
    </group>
  );
}

const definicion: DefinicionModelo = {
  Componente: Disco,
  vistas: {
    inicial: { objetivo: [0, 0.14, 0], direccion: [0.5, 0.72, 0.64], distancia: 6.3 },
    partes: {
      pista: { objetivo: [0.55, 0.12, 0.45], direccion: [0.52, 0.55, 0.66], distancia: 4.8 },
      campana: { objetivo: [0, 0.32, 0], direccion: [0.42, 0.78, 0.48], distancia: 4.6 },
      agujeros: { objetivo: [0, 0.4, 0], direccion: [0.22, 0.95, 0.24], distancia: 4 },
      aletas: { objetivo: [0.72, 0.1, 0.72], direccion: [0.66, 0.42, 0.62], distancia: 3.9 },
    },
  },
  base: { ancho: RADIO.pista * 2, fondo: RADIO.pista * 2, radio: RADIO.pista },
};

export default definicion;
