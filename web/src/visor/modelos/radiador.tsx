// Radiador RE-501: panal de aluminio con dos filas de tubos planos entre dos tanques laterales de
// plástico. Es de flujo cruzado: el refrigerante entra arriba por un tanque, cruza por los tubos y sale
// abajo por el otro. Escala de vitrina: una unidad son unos 200 mm. El corte separa el tercio derecho
// para ver los tubos de frente, cortados de través.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import {
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  InstancedMesh,
  MathUtils,
  Matrix4,
  PlaneGeometry,
  RepeatWrapping,
  type BufferGeometry,
  type Group,
  type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Revolucion, rayos, useAvance, useInteraccion, useRecursos, type PuntoPerfil, type Recursos } from '../comun';
import { conFuentes, crearRuido, letra, lienzo, MONO, redondeado, repetir, SANS, texturaDeColor, type Pincel } from '../texturas';
import type { DefinicionModelo, PropsModelo } from '../tipos';

const NUCLEO = { izquierda: -0.9, derecha: 0.9, abajo: 0.21, arriba: 1.63, fondo: 0.2 } as const;
const ALTO_NUCLEO = NUCLEO.arriba - NUCLEO.abajo;
const MEDIO_Y = (NUCLEO.arriba + NUCLEO.abajo) / 2;
const TUBOS = 30;
const PASO_TUBO = ALTO_NUCLEO / TUBOS;
/** Ancho de un mosaico de la textura del panal: unas catorce aletas. */
const PASO_ALETAS = 0.1;
const CANAL = 0.035;
const TANQUE = { ancho: 0.2, alto: 1.62, fondo: 0.3, abajo: 0.12, x: 1.03 } as const;
const CORTE_X = 0.3;
const DESPLAZAMIENTO = 0.62;

/** Cara del panal con coordenadas de textura tomadas de la posición: el dibujo sigue igual al cortar. */
function caraNucleo(x0: number, x1: number, atras: boolean): PlaneGeometry {
  const geometria = new PlaneGeometry(x1 - x0, ALTO_NUCLEO);
  if (atras) geometria.rotateY(Math.PI);
  geometria.translate((x0 + x1) / 2, MEDIO_Y, ((atras ? -1 : 1) * NUCLEO.fondo) / 2);
  const posicion = geometria.getAttribute('position');
  const uv = geometria.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, posicion.getX(i) / PASO_ALETAS, (posicion.getY(i) - NUCLEO.abajo) / PASO_TUBO);
  return geometria;
}

/** Cara del corte: mira hacia +x (pedazo izquierdo) o hacia −x (pedazo derecho). */
function caraCorte(haciaDerecha: boolean): PlaneGeometry {
  const geometria = new PlaneGeometry(NUCLEO.fondo, ALTO_NUCLEO);
  geometria.rotateY(haciaDerecha ? Math.PI / 2 : -Math.PI / 2);
  geometria.translate(CORTE_X + (haciaDerecha ? 0.0008 : -0.0008), MEDIO_Y, 0);
  return geometria;
}

function instancias(geometria: BufferGeometry, material: Material, posiciones: [number, number, number][]): InstancedMesh {
  const malla = new InstancedMesh(geometria, material, posiciones.length);
  posiciones.forEach((posicion, indice) => malla.setMatrixAt(indice, new Matrix4().makeTranslation(...posicion)));
  malla.instanceMatrix.needsUpdate = true;
  malla.computeBoundingSphere();
  return malla;
}

/** Mosaico del panal visto de frente: un tubo plano y la fila de aletas con persianas. */
function dibujarPanal(ctx: Pincel, ancho: number, alto: number, relieve: boolean) {
  ctx.fillStyle = relieve ? '#3c3c3c' : '#3a3f44';
  ctx.fillRect(0, 0, ancho, alto);
  const aletas = 14;
  const paso = ancho / aletas;
  for (let k = 0; k < aletas; k++) {
    const x = k * paso;
    if (relieve) {
      ctx.fillStyle = '#9a9a9a';
      ctx.fillRect(x, 0, paso * 0.34, alto);
    } else {
      const lamina = ctx.createLinearGradient(x, 0, x + paso * 0.34, 0);
      lamina.addColorStop(0, '#d5dade');
      lamina.addColorStop(1, '#9fa5ab');
      ctx.fillStyle = lamina;
      ctx.fillRect(x, 0, paso * 0.34, alto);
      // Persianas de la aleta: cortes finos que rompen el aire.
      ctx.fillStyle = 'rgba(40, 44, 48, 0.45)';
      for (let y = 6; y < alto; y += 9) ctx.fillRect(x, y, paso * 0.34, 1.5);
    }
  }
  const altoTubo = alto * 0.27;
  const y0 = alto / 2 - altoTubo / 2;
  if (relieve) {
    ctx.fillStyle = '#e8e8e8';
  } else {
    const tubo = ctx.createLinearGradient(0, y0, 0, y0 + altoTubo);
    tubo.addColorStop(0, '#eef1f3');
    tubo.addColorStop(0.45, '#cdd2d6');
    tubo.addColorStop(1, '#8f969c');
    ctx.fillStyle = tubo;
  }
  ctx.fillRect(0, y0, ancho, altoTubo);
}

/** Mosaico del corte: dos tubos planos (las dos filas) y la aleta que cruza entre tubo y tubo. */
function dibujarSeccion(ctx: Pincel, ancho: number, alto: number) {
  ctx.fillStyle = '#23272b';
  ctx.fillRect(0, 0, ancho, alto);
  ctx.strokeStyle = '#a7adb3';
  ctx.lineWidth = 2;
  for (const y of [alto * 0.14, alto * 0.86]) {
    ctx.beginPath();
    ctx.moveTo(6, y + 3);
    ctx.lineTo(ancho - 6, y - 3);
    ctx.stroke();
  }
  const altoTubo = alto * 0.26;
  const margen = 16;
  const separacion = 22;
  const anchoTubo = (ancho - margen * 2 - separacion) / 2;
  for (const x of [margen, margen + anchoTubo + separacion]) {
    const y = alto / 2 - altoTubo / 2;
    const metal = ctx.createLinearGradient(0, y, 0, y + altoTubo);
    metal.addColorStop(0, '#eef1f3');
    metal.addColorStop(1, '#a9afb5');
    ctx.fillStyle = metal;
    redondeado(ctx, x, y, anchoTubo, altoTubo, altoTubo / 2);
    ctx.fill();
    ctx.fillStyle = '#16191c';
    redondeado(ctx, x + 5, y + 5, anchoTubo - 10, altoTubo - 10, (altoTubo - 10) / 2);
    ctx.fill();
  }
}

/** Etiqueta del fabricante en el tanque derecho. Termocar es una marca ficticia, como el caso. */
function dibujarEtiqueta(ctx: Pincel, ancho: number, alto: number) {
  ctx.clearRect(0, 0, ancho, alto);
  ctx.fillStyle = '#f4f4f1';
  redondeado(ctx, 0, 0, ancho, alto, 14);
  ctx.fill();
  ctx.fillStyle = '#0e7c86';
  ctx.beginPath();
  ctx.roundRect(0, 0, ancho, 150, [14, 14, 0, 0]);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  letra(ctx, `820 84px ${SANS}`, 0);
  ctx.fillText('T', ancho / 2, 78);
  ctx.save();
  ctx.translate(ancho / 2 - 18, 410);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#15171a';
  letra(ctx, `800 58px ${SANS}`, 8);
  ctx.fillText('TERMOCAR', 0, 0);
  ctx.translate(0, 58);
  ctx.fillStyle = '#4a4e54';
  letra(ctx, `500 30px ${MONO}`, 2);
  ctx.fillText('TC-R1102 · 2 FILAS', 0, 0);
  ctx.restore();
}

const PERFIL_TUBO: PuntoPerfil[] = [
  [0.056, -0.04],
  [0.075, -0.04],
  [0.075, 0.2],
  [0.088, 0.214, 1],
  [0.088, 0.232, 1],
  [0.075, 0.248],
  [0.075, 0.292],
  [0.067, 0.3],
  [0.056, 0.3],
];

function crear(recursos: Recursos) {
  const ruido = recursos.guardar(repetir(crearRuido(19, 70), 3));
  const panal = lienzo(256, 120);
  dibujarPanal(panal.ctx, 256, 120, false);
  const relieve = lienzo(256, 120);
  dibujarPanal(relieve.ctx, 256, 120, true);
  const seccion = lienzo(384, 130);
  dibujarSeccion(seccion.ctx, 384, 130);
  const etiqueta = lienzo(192, 640);
  dibujarEtiqueta(etiqueta.ctx, 192, 640);

  const texturaPanal = recursos.guardar(repetir(texturaDeColor(panal.canvas, recursos.anisotropia), 1));
  const texturaRelieve = recursos.guardar(repetir(new CanvasTexture(relieve.canvas), 1));
  texturaRelieve.anisotropy = recursos.anisotropia;
  const texturaSeccion = recursos.guardar(texturaDeColor(seccion.canvas, recursos.anisotropia));
  texturaSeccion.wrapT = RepeatWrapping;
  texturaSeccion.repeat.set(1, TUBOS);
  const texturaEtiqueta = recursos.guardar(texturaDeColor(etiqueta.canvas, recursos.anisotropia));
  const listo = conFuentes(() => dibujarEtiqueta(etiqueta.ctx, 192, 640), [texturaEtiqueta]);

  const plasticoTanque = { bumpMap: ruido, bumpScale: 0.45, clearcoat: 0.08 };
  const m = {
    panal: recursos.fisico({ map: texturaPanal, bumpMap: texturaRelieve, bumpScale: 1.4, metalness: 0.7, roughness: 0.5 }),
    canal: recursos.metal('#b5b8bc', 0.42),
    seccion: recursos.estandar({ map: texturaSeccion, metalness: 0.55, roughness: 0.42 }),
    tanque: recursos.plastico('#1e1f21', 0.64, plasticoTanque),
    cabezal: recursos.metal('#a6aaaf', 0.4),
    etiqueta: recursos.estandar({ map: texturaEtiqueta, roughness: 0.55, transparent: true, polygonOffset: true, polygonOffsetFactor: -2 }),
    caucho: recursos.caucho('#141516'),
    entrada: recursos.plastico('#1e1f21', 0.6, plasticoTanque),
    fondoEntrada: recursos.estandar({ color: '#0b0c0d', roughness: 0.9 }),
    salida: recursos.plastico('#1e1f21', 0.6, plasticoTanque),
    fondoSalida: recursos.estandar({ color: '#0b0c0d', roughness: 0.9 }),
  };

  const ancho = (x0: number, x1: number) => x1 - x0;
  const g = {
    frenteIzquierdo: recursos.guardar(caraNucleo(NUCLEO.izquierda, CORTE_X, false)),
    atrasIzquierdo: recursos.guardar(caraNucleo(NUCLEO.izquierda, CORTE_X, true)),
    frenteDerecho: recursos.guardar(caraNucleo(CORTE_X, NUCLEO.derecha, false)),
    atrasDerecho: recursos.guardar(caraNucleo(CORTE_X, NUCLEO.derecha, true)),
    // Cajas rectas: los dos pedazos del canal se juntan sin muesca en el corte.
    canalIzquierdo: recursos.guardar(new BoxGeometry(ancho(NUCLEO.izquierda, CORTE_X), CANAL, NUCLEO.fondo + 0.012)),
    canalDerecho: recursos.guardar(new BoxGeometry(ancho(CORTE_X, NUCLEO.derecha), CANAL, NUCLEO.fondo + 0.012)),
    corteIzquierdo: recursos.guardar(caraCorte(true)),
    corteDerecho: recursos.guardar(caraCorte(false)),
    cabezal: recursos.guardar(new RoundedBoxGeometry(0.035, ALTO_NUCLEO + 0.14, 0.29, 2, 0.008)),
    pestana: recursos.guardar(new RoundedBoxGeometry(0.03, 0.03, 0.012, 1, 0.004)),
    tanque: recursos.guardar(new RoundedBoxGeometry(TANQUE.ancho, TANQUE.alto, TANQUE.fondo, 4, 0.04)),
    nervio: recursos.guardar(new RoundedBoxGeometry(0.03, 0.022, 0.24, 2, 0.008)),
    nervioVertical: recursos.guardar(new RoundedBoxGeometry(0.03, TANQUE.alto - 0.16, 0.022, 2, 0.008)),
    perno: recursos.guardar(new CylinderGeometry(0.03, 0.034, 0.12, 24)),
    buje: recursos.guardar(new CylinderGeometry(0.052, 0.052, 0.05, 28)),
    etiqueta: recursos.guardar(new PlaneGeometry(0.1, 0.333)),
    base: recursos.guardar(new CylinderGeometry(0.1, 0.104, 0.05, 40)),
    fondoTubo: recursos.guardar(new CircleGeometry(0.057, 32)),
  };

  // Pestañas del cabezal, dobladas sobre el pie del tanque por delante y por detrás.
  const pestanas = (lado: 1 | -1) => {
    const posiciones: [number, number, number][] = [];
    for (let y = NUCLEO.abajo - 0.04; y <= NUCLEO.arriba + 0.04; y += 0.062) {
      for (const z of [-0.148, 0.148]) posiciones.push([lado * 0.94, y, z]);
    }
    return recursos.guardar(instancias(g.pestana, m.cabezal, posiciones));
  };
  const nervios = (lado: 1 | -1) => {
    const posiciones: [number, number, number][] = [];
    for (let y = TANQUE.abajo + 0.17; y < TANQUE.abajo + TANQUE.alto - 0.1; y += 0.18) posiciones.push([lado * (TANQUE.x + TANQUE.ancho / 2 + 0.008), y, 0]);
    return recursos.guardar(instancias(g.nervio, m.tanque, posiciones));
  };

  const tuboEntrada = recursos.guardar(new Revolucion(PERFIL_TUBO, m.entrada, { segmentos: 48 }));
  const tuboSalida = recursos.guardar(new Revolucion(PERFIL_TUBO, m.salida, { segmentos: 48 }));

  return {
    g,
    m,
    listo,
    pestanasIzquierda: pestanas(-1),
    pestanasDerecha: pestanas(1),
    nerviosIzquierda: nervios(-1),
    nerviosDerecha: nervios(1),
    tuboEntrada,
    tuboSalida,
    partes: {
      panal: [m.panal, m.canal],
      tanques: [m.tanque, m.cabezal, m.etiqueta, m.caucho],
      entrada: [m.entrada, m.fondoEntrada],
      salida: [m.salida, m.fondoSalida],
      tubos: [m.seccion],
    },
  };
}

type Modelo = ReturnType<typeof crear>;

/** Tanque lateral con su cabezal, nervios y pernos de montaje con bujes de caucho. */
function Tanque({ modelo, lado }: { modelo: Modelo; lado: 1 | -1 }) {
  const { g, m } = modelo;
  const x = lado * TANQUE.x;
  return (
    <group>
      <mesh geometry={g.cabezal} material={m.cabezal} position={[lado * 0.9175, MEDIO_Y, 0]} />
      <primitive object={lado === 1 ? modelo.pestanasDerecha : modelo.pestanasIzquierda} />
      <mesh geometry={g.tanque} material={m.tanque} position={[x, TANQUE.abajo + TANQUE.alto / 2, 0]} />
      <primitive object={lado === 1 ? modelo.nerviosDerecha : modelo.nerviosIzquierda} />
      <mesh geometry={g.nervioVertical} material={m.tanque} position={[lado * (TANQUE.x + TANQUE.ancho / 2 + 0.008), TANQUE.abajo + TANQUE.alto / 2, 0]} />
      {[0.06, TANQUE.abajo + TANQUE.alto + 0.06].map((y) => (
        <mesh key={y} geometry={g.perno} material={m.tanque} position={[x, y, 0]} />
      ))}
      <mesh geometry={g.buje} material={m.caucho} position={[x, 0.025, 0]} />
      <mesh geometry={g.buje} material={m.caucho} position={[x, TANQUE.abajo + TANQUE.alto + 0.095, 0]} />
      {lado === 1 && <mesh geometry={g.etiqueta} material={m.etiqueta} position={[x, 1.02, TANQUE.fondo / 2 + 0.0015]} />}
    </group>
  );
}

/** Tubo de manguera con su base sobre el costado del tanque; el interior se ve oscuro. */
function Tubo({ modelo, solido, fondo, posicion, giro }: { modelo: Modelo; solido: Revolucion; fondo: Material; posicion: [number, number, number]; giro: number }) {
  return (
    <group position={posicion} rotation={[0, 0, giro]}>
      <mesh geometry={modelo.g.base} material={solido.material} position={[0, 0.005, 0]} />
      <primitive object={solido} />
      <mesh geometry={modelo.g.fondoTubo} material={fondo} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} />
    </group>
  );
}

function Radiador(props: PropsModelo) {
  const { alterno, reducido } = props;
  const invalidate = useThree((estado) => estado.invalidate);
  const modelo = useRecursos(crear);
  const { g, m } = modelo;
  const eventos = useInteraccion(props, modelo.partes);
  const corte = useAvance(alterno ? 1 : 0, 3.6, reducido);
  const derecho = useRef<Group>(null);
  // Las dos caras del corte: solo existen mientras el radiador está partido.
  const cortes = useRef<(Group | null)[]>([]);
  const rayosCortes = useRef(true);

  useEffect(() => {
    void modelo.listo.then(() => invalidate());
  }, [modelo, invalidate]);
  useFrame(() => {
    const p = corte.current;
    if (derecho.current) derecho.current.position.x = MathUtils.smootherstep(p, 0, 1) * DESPLAZAMIENTO;
    for (const cara of cortes.current) if (cara) cara.visible = p > 0.001;
    if (p > 0.5 !== rayosCortes.current) {
      rayosCortes.current = p > 0.5;
      for (const cara of cortes.current) rayos(cara, rayosCortes.current);
    }
  });

  const xCanalIzquierdo = (NUCLEO.izquierda + CORTE_X) / 2;
  const xCanalDerecho = (CORTE_X + NUCLEO.derecha) / 2;

  return (
    <group>
      {/* Pedazo izquierdo: queda quieto. */}
      <group {...eventos('panal')}>
        <mesh geometry={g.frenteIzquierdo} material={m.panal} />
        <mesh geometry={g.atrasIzquierdo} material={m.panal} />
        <mesh geometry={g.canalIzquierdo} material={m.canal} position={[xCanalIzquierdo, NUCLEO.abajo - CANAL / 2, 0]} />
        <mesh geometry={g.canalIzquierdo} material={m.canal} position={[xCanalIzquierdo, NUCLEO.arriba + CANAL / 2, 0]} />
      </group>
      <group {...eventos('tanques')}>
        <Tanque modelo={modelo} lado={-1} />
      </group>
      <group {...eventos('entrada')}>
        <Tubo modelo={modelo} solido={modelo.tuboEntrada} fondo={m.fondoEntrada} posicion={[-(TANQUE.x + TANQUE.ancho / 2) + 0.02, 1.47, 0]} giro={1.22} />
      </group>

      {/* Pedazo derecho: se desliza hacia afuera con el corte. */}
      <group ref={derecho}>
        <group {...eventos('panal')}>
          <mesh geometry={g.frenteDerecho} material={m.panal} />
          <mesh geometry={g.atrasDerecho} material={m.panal} />
          <mesh geometry={g.canalDerecho} material={m.canal} position={[xCanalDerecho, NUCLEO.abajo - CANAL / 2, 0]} />
          <mesh geometry={g.canalDerecho} material={m.canal} position={[xCanalDerecho, NUCLEO.arriba + CANAL / 2, 0]} />
        </group>
        <group {...eventos('tanques')}>
          <Tanque modelo={modelo} lado={1} />
        </group>
        <group {...eventos('salida')}>
          <Tubo modelo={modelo} solido={modelo.tuboSalida} fondo={m.fondoSalida} posicion={[TANQUE.x + TANQUE.ancho / 2 - 0.02, 0.42, 0]} giro={-1.92} />
        </group>
        <group ref={(cara) => void (cortes.current[1] = cara)} visible={false} {...eventos('tubos')}>
          <mesh geometry={g.corteDerecho} material={m.seccion} />
        </group>
      </group>

      <group ref={(cara) => void (cortes.current[0] = cara)} visible={false} {...eventos('tubos')}>
        <mesh geometry={g.corteIzquierdo} material={m.seccion} />
      </group>
    </group>
  );
}

const definicion: DefinicionModelo = {
  Componente: Radiador,
  vistas: {
    inicial: { objetivo: [0, 0.94, 0], direccion: [0.42, 0.24, 0.88], distancia: 5.8 },
    alterna: { objetivo: [0.3, 0.94, 0], direccion: [0.66, 0.3, 0.69], distancia: 6.9 },
    partes: {
      panal: { objetivo: [-0.3, 0.95, 0], direccion: [0.25, 0.16, 0.96], distancia: 4.8 },
      tanques: { objetivo: [1.03, 0.92, 0], direccion: [0.7, 0.24, 0.68], distancia: 5 },
      entrada: { objetivo: [-1.2, 1.5, 0], direccion: [-0.38, 0.34, 0.86], distancia: 3.4 },
      salida: { objetivo: [1.25, 0.4, 0], direccion: [0.52, 0.24, 0.82], distancia: 3.4 },
      tubos: { objetivo: [0.3, 1.02, 0], direccion: [0.86, 0.3, 0.4], distancia: 4 },
    },
  },
  base: { ancho: 2.36, fondo: 0.38, radio: 0.08 },
};

export default definicion;
