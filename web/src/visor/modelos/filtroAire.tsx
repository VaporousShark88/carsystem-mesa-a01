// Filtro de aire FI-601: panel de papel plisado con marco de poliuretano y malla de soporte del lado
// limpio. Una unidad son unos 110 mm. El corte parte el panel a dos tercios de su largo y desliza el
// pedazo delantero: en las caras cortadas se ve el zigzag de los pliegues.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import {
  CanvasTexture,
  DoubleSide,
  ExtrudeGeometry,
  MathUtils,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  Vector2,
  type BufferGeometry,
  type Group,
} from 'three';
import { rayos, useAvance, useInteraccion, useRecursos, type Recursos } from '../comun';
import { conFuentes, crearRuido, letra, lienzo, MONO, repetir, SANS, texturaDeColor, type Pincel } from '../texturas';
import type { DefinicionModelo, PropsModelo } from '../tipos';

/** Paquete de papel: el zigzag avanza en x y las crestas corren a lo largo de z. */
const PAQUETE = { ancho: 2.2, largo: 1.5, alto: 0.4, base: 0.03 } as const;
const PLIEGUES = 34;
const PAPEL = 0.011;
/** Radio de la punta de cada pliegue, medido en la línea media del papel. */
const PUNTA = 0.012;
const MARCO = { pared: 0.07, labio: 0.09, alto: 0.46, grosorLabio: 0.06, bisel: 0.008 } as const;
/** El corte deja dos tercios atrás; el tercio delantero se desliza hacia la cámara. */
const CORTE_Z = PAQUETE.largo / 2 - PAQUETE.largo / 3;
const DESPLAZAMIENTO = 0.62;
const CELDA_MALLA = 0.12;
/** Arte de Filtrex, común a los tres filtros. Filtrex es una marca ficticia, como el caso. */
const FILTREX = { azul: '#0b4f6c', amarillo: '#f2c230' } as const;

/**
 * Línea media del papel plegado: tramos rectos unidos por arcos de radio PUNTA, del valle del extremo
 * izquierdo al del derecho. Los tramos son tangentes interiores entre la cresta y el valle vecinos.
 */
function lineaMedia(): Vector2[] {
  const paso = PAQUETE.ancho / PLIEGUES;
  const medio = paso / 2;
  const arriba = PAQUETE.alto - PAPEL / 2 - PUNTA;
  const abajo = PAPEL / 2 + PUNTA;
  const diferencia = new Vector2(medio, abajo - arriba);
  const distancia = diferencia.length();
  const normal = diferencia
    .clone()
    .normalize()
    .rotateAround(new Vector2(), Math.acos((2 * PUNTA) / distancia));
  const anguloArco = (x: number, y: number) => Math.atan2(y, x);
  const puntosArco = (cx: number, cy: number, desde: number, hasta: number, pasos = 6) =>
    Array.from({ length: pasos + 1 }, (_, k) => {
      const angulo = desde + ((hasta - desde) * k) / pasos;
      return new Vector2(cx + PUNTA * Math.cos(angulo), cy + PUNTA * Math.sin(angulo));
    });
  const valleIzquierdo = anguloArco(-normal.x, -normal.y);
  const valleDerecho = anguloArco(normal.x, -normal.y);
  const crestaIzquierda = anguloArco(-normal.x, normal.y);
  const crestaDerecha = anguloArco(normal.x, normal.y);
  const x0 = -PAQUETE.ancho / 2;
  const puntos: Vector2[] = [];
  for (let k = 0; k <= PLIEGUES; k++) {
    const xValle = x0 + k * paso;
    const desde = k === 0 ? -Math.PI / 2 : valleIzquierdo;
    const hasta = k === PLIEGUES ? -Math.PI / 2 : valleDerecho;
    puntos.push(...puntosArco(xValle, abajo, desde, hasta, k === 0 || k === PLIEGUES ? 3 : 6));
    if (k < PLIEGUES) puntos.push(...puntosArco(xValle + medio, arriba, crestaIzquierda, crestaDerecha));
  }
  return puntos;
}

/** El papel con su espesor: la línea media desplazada hacia cada lado según su normal. */
function formaPapel(): Shape {
  const media = lineaMedia();
  const normales = media.map((_, i) => {
    const antes = media[Math.max(0, i - 1)]!;
    const despues = media[Math.min(media.length - 1, i + 1)]!;
    const tangente = despues.clone().sub(antes).normalize();
    return new Vector2(-tangente.y, tangente.x);
  });
  const encima = media.map((punto, i) => punto.clone().addScaledVector(normales[i]!, PAPEL / 2));
  const debajo = media.map((punto, i) => punto.clone().addScaledVector(normales[i]!, -PAPEL / 2)).reverse();
  return new Shape([...encima, ...debajo]);
}

/** Perfil en L del marco: pared contra el papel y labio que sella contra la caja del filtro. */
function formaMarco(): Shape {
  const { pared, labio, alto, grosorLabio, bisel } = MARCO;
  const b = bisel;
  return new Shape(
    [
      [b, b],
      [pared - b, b],
      [pared - b, alto - grosorLabio + b],
      [pared + labio - b, alto - grosorLabio + b],
      [pared + labio - b, alto - b],
      [b, alto - b],
    ].map(([u, v]) => new Vector2(u!, v!)),
  );
}

function extrusionMarco(largo: number): ExtrudeGeometry {
  return new ExtrudeGeometry(formaMarco(), {
    depth: largo - MARCO.bisel * 2,
    bevelEnabled: true,
    bevelThickness: MARCO.bisel,
    bevelSize: MARCO.bisel,
    bevelSegments: 2,
  });
}

/** Malla en rombos, recortada con la transparencia de la textura. */
function dibujarMalla(ctx: Pincel, lado: number) {
  ctx.clearRect(0, 0, lado, lado);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = lado * 0.085;
  ctx.lineCap = 'square';
  for (const [x0, y0, x1, y1] of [
    [0, 0, lado, lado],
    [lado, 0, 0, lado],
  ]) {
    ctx.beginPath();
    ctx.moveTo(x0!, y0!);
    ctx.lineTo(x1!, y1!);
    ctx.stroke();
  }
}

/** Fibras del papel: un grano fino que el relieve convierte en textura de celulosa. */
function dibujarFibras(ctx: Pincel, lado: number) {
  ctx.fillStyle = '#8c8c8c';
  ctx.fillRect(0, 0, lado, lado);
  let semilla = 13;
  const azar = () => {
    semilla = (semilla * 16807) % 2147483647;
    return semilla / 2147483647;
  };
  for (let k = 0; k < 2600; k++) {
    const valor = Math.round(100 + azar() * 90);
    ctx.strokeStyle = `rgb(${valor}, ${valor}, ${valor})`;
    ctx.lineWidth = 1;
    const x = azar() * lado;
    const y = azar() * lado;
    const giro = azar() * Math.PI;
    const largo = 3 + azar() * 10;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(giro) * largo, y + Math.sin(giro) * largo);
    ctx.stroke();
  }
}

/** Franja impresa sobre el labio delantero del marco. */
function dibujarEtiqueta(ctx: Pincel, ancho: number, alto: number) {
  ctx.fillStyle = FILTREX.azul;
  ctx.beginPath();
  ctx.roundRect(0, 0, ancho, alto, 12);
  ctx.fill();
  ctx.fillStyle = FILTREX.amarillo;
  ctx.fillRect(0, 0, 26, alto);
  ctx.fillStyle = '#ffffff';
  ctx.textBaseline = 'middle';
  letra(ctx, `820 64px ${SANS}`, 6);
  ctx.fillText('FILTREX', 70, alto / 2 + 3);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  letra(ctx, `500 40px ${MONO}`, 2);
  ctx.textAlign = 'right';
  ctx.fillText('FX-A2215  ·  ALTA RETENCIÓN  ·  ↓ AIRE', ancho - 40, alto / 2 + 2);
  ctx.textAlign = 'left';
}

/** Plano de la malla con coordenadas de textura tomadas de la posición, en diagonal. */
function planoMalla(z0: number, z1: number): BufferGeometry {
  const geometria = new PlaneGeometry(PAQUETE.ancho, z1 - z0);
  geometria.rotateX(-Math.PI / 2);
  geometria.translate(0, PAQUETE.base + PAQUETE.alto + 0.004, (z0 + z1) / 2);
  const posicion = geometria.getAttribute('position');
  const uv = geometria.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, posicion.getX(i) / CELDA_MALLA, posicion.getZ(i) / CELDA_MALLA);
  return geometria;
}

function crear(recursos: Recursos) {
  const forma = formaPapel();
  const fibras = lienzo(256, 256);
  dibujarFibras(fibras.ctx, 256);
  const texturaFibras = recursos.guardar(repetir(new CanvasTexture(fibras.canvas), 6));
  const malla = lienzo(128, 128);
  dibujarMalla(malla.ctx, 128);
  const texturaMalla = recursos.guardar(repetir(texturaDeColor(malla.canvas, recursos.anisotropia), 1));
  const etiqueta = lienzo(1536, 128);
  dibujarEtiqueta(etiqueta.ctx, 1536, 128);
  const texturaEtiqueta = recursos.guardar(texturaDeColor(etiqueta.canvas, recursos.anisotropia));
  const listo = conFuentes(() => dibujarEtiqueta(etiqueta.ctx, 1536, 128), [texturaEtiqueta]);
  const ruido = recursos.guardar(repetir(crearRuido(29, 50), 4));

  const m = {
    papel: recursos.estandar({ color: '#eee2c2', roughness: 0.93, bumpMap: texturaFibras, bumpScale: 0.8 }),
    pliegues: recursos.estandar({ color: '#d6c294', roughness: 0.96, bumpMap: texturaFibras, bumpScale: 1.4, side: DoubleSide }),
    marco: recursos.fisico({ color: '#1c1d1f', roughness: 0.66, clearcoat: 0.12, clearcoatRoughness: 0.6, bumpMap: ruido, bumpScale: 0.5 }),
    etiqueta: recursos.estandar({ map: texturaEtiqueta, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 }),
    malla: recursos.estandar({ color: '#232427', roughness: 0.55, alphaMap: texturaMalla, alphaTest: 0.5, alphaToCoverage: true, side: DoubleSide }),
  };

  const atras = { desde: -PAQUETE.largo / 2, hasta: CORTE_Z };
  const delante = { desde: CORTE_Z, hasta: PAQUETE.largo / 2 };
  const exterior = PAQUETE.ancho / 2 + MARCO.pared + MARCO.labio;
  const g = {
    papelAtras: recursos.guardar(new ExtrudeGeometry(forma, { depth: atras.hasta - atras.desde, bevelEnabled: false })),
    papelDelante: recursos.guardar(new ExtrudeGeometry(forma, { depth: delante.hasta - delante.desde, bevelEnabled: false })),
    seccion: recursos.guardar(new ShapeGeometry(forma)),
    ladoAtras: recursos.guardar(extrusionMarco(atras.hasta - atras.desde)),
    ladoDelante: recursos.guardar(extrusionMarco(delante.hasta - delante.desde)),
    extremo: recursos.guardar(extrusionMarco(exterior * 2)),
    mallaAtras: recursos.guardar(planoMalla(atras.desde, atras.hasta)),
    mallaDelante: recursos.guardar(planoMalla(delante.desde, delante.hasta)),
    etiqueta: recursos.guardar(new PlaneGeometry(1.44, 0.12)),
  };

  return { g, m, atras, delante, exterior, listo, partes: { papel: [m.papel], marco: [m.marco, m.etiqueta], malla: [m.malla], pliegues: [m.pliegues] } };
}

type Modelo = ReturnType<typeof crear>;

/**
 * Un pedazo del panel entre `desde` y `hasta`: papel, malla, los dos lados del marco y, si toca, el
 * extremo. El extremo cubre las esquinas; los lados van entre los extremos.
 */
function Pedazo({
  modelo,
  eventos,
  tramo,
  extremo,
  cara,
  refCara,
}: {
  modelo: Modelo;
  eventos: ReturnType<typeof useInteraccion<keyof Modelo['partes']>>;
  tramo: 'atras' | 'delante';
  extremo: 'atras' | 'delante';
  cara: 'delante' | 'atras';
  refCara: (grupo: Group | null) => void;
}) {
  const { g, m, exterior } = modelo;
  const { desde, hasta } = modelo[tramo];
  const media = PAQUETE.ancho / 2;
  const zExtremo = extremo === 'atras' ? -PAQUETE.largo / 2 : PAQUETE.largo / 2;
  const zCara = cara === 'delante' ? hasta + 0.0008 : desde - 0.0008;
  return (
    <group>
      <group {...eventos('papel')}>
        <mesh geometry={tramo === 'atras' ? g.papelAtras : g.papelDelante} material={m.papel} position={[0, PAQUETE.base, desde]} />
      </group>
      <group {...eventos('malla')}>
        <mesh geometry={tramo === 'atras' ? g.mallaAtras : g.mallaDelante} material={m.malla} />
      </group>
      <group {...eventos('marco')}>
        {/* Lado derecho: el perfil mira hacia +x y se extiende a lo largo de z. */}
        <mesh geometry={tramo === 'atras' ? g.ladoAtras : g.ladoDelante} material={m.marco} position={[media, 0, desde + MARCO.bisel]} />
        {/* Lado izquierdo: el mismo perfil girado media vuelta. */}
        <mesh geometry={tramo === 'atras' ? g.ladoAtras : g.ladoDelante} material={m.marco} position={[-media, 0, hasta - MARCO.bisel]} rotation={[0, Math.PI, 0]} />
        {extremo === 'atras' ? (
          <mesh geometry={g.extremo} material={m.marco} position={[-exterior + MARCO.bisel, 0, zExtremo]} rotation={[0, Math.PI / 2, 0]} />
        ) : (
          <>
            <mesh geometry={g.extremo} material={m.marco} position={[exterior - MARCO.bisel, 0, zExtremo]} rotation={[0, -Math.PI / 2, 0]} />
            <mesh
              geometry={g.etiqueta}
              material={m.etiqueta}
              position={[0, MARCO.alto + 0.0012, zExtremo + MARCO.pared / 2 + MARCO.labio / 2 + 0.005]}
              rotation={[-Math.PI / 2, 0, 0]}
            />
          </>
        )}
      </group>
      <group ref={refCara} visible={false} {...eventos('pliegues')}>
        <mesh geometry={g.seccion} material={m.pliegues} position={[0, PAQUETE.base, zCara]} scale={[1, 1, cara === 'delante' ? 1 : -1]} />
      </group>
    </group>
  );
}

function FiltroAire(props: PropsModelo) {
  const { alterno, reducido } = props;
  const invalidate = useThree((estado) => estado.invalidate);
  const modelo = useRecursos(crear);
  const eventos = useInteraccion(props, modelo.partes);
  const corte = useAvance(alterno ? 1 : 0, 3.6, reducido);
  const delantero = useRef<Group>(null);
  const caras = useRef<(Group | null)[]>([]);
  const rayosCaras = useRef(true);

  useEffect(() => {
    void modelo.listo.then(() => invalidate());
  }, [modelo, invalidate]);

  useFrame(() => {
    const p = corte.current;
    if (delantero.current) delantero.current.position.z = MathUtils.smootherstep(p, 0, 1) * DESPLAZAMIENTO;
    for (const cara of caras.current) if (cara) cara.visible = p > 0.001;
    if (p > 0.5 !== rayosCaras.current) {
      rayosCaras.current = p > 0.5;
      for (const cara of caras.current) rayos(cara, rayosCaras.current);
    }
  });

  return (
    <group>
      <Pedazo modelo={modelo} eventos={eventos} tramo="atras" extremo="atras" cara="delante" refCara={(cara) => void (caras.current[0] = cara)} />
      <group ref={delantero}>
        <Pedazo modelo={modelo} eventos={eventos} tramo="delante" extremo="delante" cara="atras" refCara={(cara) => void (caras.current[1] = cara)} />
      </group>
    </group>
  );
}

const definicion: DefinicionModelo = {
  Componente: FiltroAire,
  vistas: {
    inicial: { objetivo: [0, 0.18, 0.05], direccion: [0.55, 0.62, 0.72], distancia: 6.3 },
    alterna: { objetivo: [0, 0.18, 0.3], direccion: [0.5, 0.66, 0.74], distancia: 6.9 },
    partes: {
      papel: { objetivo: [0.3, 0.35, 0], direccion: [0.4, 0.8, 0.5], distancia: 4.2 },
      marco: { objetivo: [0.9, 0.3, 0.6], direccion: [0.62, 0.5, 0.62], distancia: 4.4 },
      malla: { objetivo: [0, 0.43, 0], direccion: [0.25, 0.92, 0.3], distancia: 3.4 },
      pliegues: { objetivo: [0.2, 0.22, 0.3], direccion: [0.3, 0.62, 0.72], distancia: 4.4 },
    },
  },
  base: { ancho: PAQUETE.ancho + (MARCO.pared + MARCO.labio) * 2, fondo: PAQUETE.largo + (MARCO.pared + MARCO.labio) * 2, radio: 0.08 },
};

export default definicion;
