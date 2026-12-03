// Pastillas de freno FR-101: un par del juego de cuatro. La de la derecha muestra la cara de
// fricción (con su ranura y los extremos achaflanados); la de la izquierda, el dorso: placa de acero
// con orejas, lámina antirruido y el sensor acústico. Escala de vitrina: una unidad son unos 70 mm.

import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import {
  BufferGeometry,
  CanvasTexture,
  ExtrudeGeometry,
  Float32BufferAttribute,
  MathUtils,
  Shape,
  ShapeUtils,
  Vector2,
  Vector3,
  type Group,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { useAvance, useInteraccion, useRecursos, type Recursos } from '../comun';
import { azarCon, conFuentes, letra, lienzo, MONO, repetir, SANS, texturaDeColor, type Pincel } from '../texturas';
import type { DefinicionModelo, PropsModelo } from '../tipos';

/** Las pastillas son sectores de un anillo: su centro es el del disco, debajo de la pastilla. */
const CENTRO_Y = -1.55;
const FRICCION = { interior: 1.66, exterior: 2.34, angulo: 0.36, ranura: 0.0125, chaflan: 0.09 } as const;
const PLACA = { interior: 1.6, exterior: 2.4, angulo: 0.405, oreja: { desde: 1.9, hasta: 2.1, sale: 0.13 } } as const;
const LAMINA = { interior: 1.63, exterior: 2.37, angulo: 0.385 } as const;
const ESPESOR = { lamina: 0.014, placa: 0.085, friccion: 0.16, fondoRanura: 0.03 } as const;
const BISEL_PLACA = 0.01;
const ESCALA = 0.92;
/** Separación de las capas con el interruptor, en el eje del espesor. */
const SEPARACION = { friccion: 0.34, lamina: 0.28 } as const;

function polar(radio: number, angulo: number): Vector2 {
  return new Vector2(radio * Math.sin(angulo), CENTRO_Y + radio * Math.cos(angulo));
}

function arco(radio: number, desde: number, hasta: number, pasos: number): Vector2[] {
  return Array.from({ length: pasos + 1 }, (_, k) => polar(radio, desde + ((hasta - desde) * k) / pasos));
}

/**
 * Prisma con un contorno atrás y otro adelante (mismo número de puntos, en sentido antihorario):
 * así los extremos pueden inclinarse para formar el chaflán. Sin tapa trasera, que queda contra la
 * placa. `incluir` decide qué caras laterales se dibujan (la i-ésima va del punto i al i+1).
 * Las coordenadas de textura se proyectan según la orientación de cada cara.
 */
function prisma(atras: Vector2[], frente: Vector2[], espesor: number, incluir: (cara: number) => boolean, tapa = true): BufferGeometry {
  const posiciones: number[] = [];
  const uv: number[] = [];
  const escala = 1.6;
  const triangulo = (a: Vector3, b: Vector3, c: Vector3) => {
    const normal = new Vector3().subVectors(b, a).cross(new Vector3().subVectors(c, a)).normalize();
    for (const punto of [a, b, c]) {
      posiciones.push(punto.x, punto.y, punto.z);
      if (Math.abs(normal.z) > 0.6) uv.push(punto.x * escala, punto.y * escala);
      else if (Math.abs(normal.x) > Math.abs(normal.y)) uv.push(punto.z * escala, punto.y * escala);
      else uv.push(punto.x * escala, punto.z * escala);
    }
  };
  if (tapa) {
    const caras = ShapeUtils.triangulateShape(frente, []);
    for (const [a, b, c] of caras) {
      const [v0, v1, v2] = [a, b, c].map((indice) => new Vector3(frente[indice!]!.x, frente[indice!]!.y, espesor)) as [Vector3, Vector3, Vector3];
      // La triangulación no garantiza el sentido: la tapa debe mirar hacia +z.
      const haciaAdelante = (v1.x - v0.x) * (v2.y - v0.y) - (v1.y - v0.y) * (v2.x - v0.x) > 0;
      if (haciaAdelante) triangulo(v0, v1, v2);
      else triangulo(v0, v2, v1);
    }
  }
  const n = atras.length;
  for (let i = 0; i < n; i++) {
    if (!incluir(i)) continue;
    const j = (i + 1) % n;
    const a0 = new Vector3(atras[i]!.x, atras[i]!.y, 0);
    const b0 = new Vector3(atras[j]!.x, atras[j]!.y, 0);
    const b1 = new Vector3(frente[j]!.x, frente[j]!.y, espesor);
    const a1 = new Vector3(frente[i]!.x, frente[i]!.y, espesor);
    triangulo(a0, b0, b1);
    triangulo(a0, b1, a1);
  }
  const geometria = new BufferGeometry();
  geometria.setAttribute('position', new Float32BufferAttribute(posiciones, 3));
  geometria.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometria.computeVertexNormals();
  return geometria;
}

/**
 * Media pastilla de fricción, del borde de la ranura al extremo. El extremo es un chaflán: el
 * contorno de adelante termina antes que el de atrás. Devuelve los dos contornos y la cara del chaflán.
 */
function mitadFriccion() {
  const { interior, exterior, angulo, ranura, chaflan } = FRICCION;
  const pasos = 22;
  // El último punto del arco queda antes del chaflán más ancho para que el contorno no se doble.
  const antes = angulo - (chaflan / interior) * 1.08;
  const inferior = arco(interior, ranura, antes, pasos);
  const superior = arco(exterior, antes, ranura, pasos);
  const atras = [...inferior, polar(interior, angulo), polar(exterior, angulo), ...superior];
  const frente = [...inferior, polar(interior, angulo - chaflan / interior), polar(exterior, angulo - chaflan / exterior), ...superior];
  return { atras, frente, caraChaflan: inferior.length };
}

function espejo(puntos: Vector2[]): Vector2[] {
  return puntos.map((punto) => new Vector2(-punto.x, punto.y)).reverse();
}

function formaPlaca(): Shape {
  const { interior, exterior, angulo, oreja } = PLACA;
  const tangente = (lado: 1 | -1) => new Vector2(Math.cos(angulo), -Math.sin(angulo) * lado).multiplyScalar(lado);
  const radial = (lado: 1 | -1) => new Vector2(Math.sin(angulo) * lado, Math.cos(angulo));
  const orejaEn = (lado: 1 | -1, desde: number, hasta: number) => {
    const base = polar(desde, angulo * lado);
    const sale = tangente(lado).multiplyScalar(oreja.sale);
    const sube = radial(lado).multiplyScalar(hasta - desde);
    return [base, base.clone().add(sale), base.clone().add(sale).add(sube), base.clone().add(sube)];
  };
  const derecha = orejaEn(1, oreja.desde, oreja.hasta);
  const izquierda = orejaEn(-1, oreja.desde, oreja.hasta);
  const puntos = [
    ...arco(interior, -angulo, angulo, 28),
    ...derecha,
    ...arco(exterior, angulo, -angulo, 32),
    izquierda[3]!,
    izquierda[2]!,
    izquierda[1]!,
    izquierda[0]!,
  ];
  return new Shape(puntos);
}

function formaLamina(): Shape {
  const { interior, exterior, angulo } = LAMINA;
  return new Shape([...arco(interior, -angulo, angulo, 28), ...arco(exterior, angulo, -angulo, 32)]);
}

/** Compuesto semimetálico: gris grafito con fibras de acero y cobre que brillan al girarlo. */
function dibujarFriccion(ctx: Pincel, lado: number) {
  const azar = azarCon(41);
  const imagen = ctx.createImageData(lado, lado);
  for (let i = 0; i < imagen.data.length; i += 4) {
    const valor = 58 + azar() * 22;
    imagen.data[i] = valor;
    imagen.data[i + 1] = valor;
    imagen.data[i + 2] = valor + 2;
    imagen.data[i + 3] = 255;
  }
  ctx.putImageData(imagen, 0, 0);
  for (let k = 0; k < 900; k++) {
    const x = azar() * lado;
    const y = azar() * lado;
    const largo = 2 + azar() * 7;
    const giro = azar() * Math.PI;
    const tono = azar();
    ctx.strokeStyle = tono < 0.12 ? 'rgba(168, 112, 74, 0.9)' : tono < 0.7 ? 'rgba(170, 174, 178, 0.85)' : 'rgba(34, 34, 36, 0.9)';
    ctx.lineWidth = 0.8 + azar() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(giro) * largo, y + Math.sin(giro) * largo);
    ctx.stroke();
  }
}

/** Dorso de la lámina antirruido: acero inoxidable cepillado con la marca impresa. */
const LAMINA_LIENZO = { ancho: 2.0, alto: 1.0, abajo: -0.12 } as const;

function dibujarLamina(ctx: Pincel, ancho: number, alto: number) {
  const fondo = ctx.createLinearGradient(0, 0, ancho, alto);
  fondo.addColorStop(0, '#c9cccf');
  fondo.addColorStop(1, '#b4b8bc');
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, ancho, alto);
  const azar = azarCon(5);
  for (let y = 0; y < alto; y += 2) {
    const valor = Math.round(185 + azar() * 40);
    ctx.fillStyle = `rgba(${valor}, ${valor}, ${valor + 4}, 0.35)`;
    ctx.fillRect(0, y, ancho, 1);
  }
  ctx.fillStyle = '#1d1f22';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  letra(ctx, `820 92px ${SANS}`, 10);
  ctx.fillText('FRENOTEC', ancho / 2, alto * 0.5);
  letra(ctx, `500 40px ${MONO}`, 4);
  ctx.fillStyle = '#3a3d41';
  ctx.fillText('FT-D1729 · SEMIMETÁLICO', ancho / 2, alto * 0.5 + 66);
}

function crear(recursos: Recursos) {
  const friccionLienzo = lienzo(512, 512);
  dibujarFriccion(friccionLienzo.ctx, 512);
  const texturaFriccion = recursos.guardar(repetir(texturaDeColor(friccionLienzo.canvas, recursos.anisotropia), 1));
  const laminaLienzo = lienzo(1024, 512);
  dibujarLamina(laminaLienzo.ctx, 1024, 512);
  const texturaLamina = recursos.guardar(texturaDeColor(laminaLienzo.canvas, recursos.anisotropia));
  // La tapa de la extrusión usa las coordenadas de la forma; se ve desde atrás, así que se refleja.
  texturaLamina.repeat.set(-1 / LAMINA_LIENZO.ancho, 1 / LAMINA_LIENZO.alto);
  texturaLamina.offset.set(0.5, -LAMINA_LIENZO.abajo / LAMINA_LIENZO.alto);
  const listo = conFuentes(() => dibujarLamina(laminaLienzo.ctx, 1024, 512), [texturaLamina]);

  const m = {
    friccion: recursos.fisico({ map: texturaFriccion, roughness: 0.78, metalness: 0.3, bumpMap: texturaFriccion, bumpScale: 0.6 }),
    ranura: recursos.fisico({ map: texturaFriccion, roughness: 0.8, metalness: 0.3, bumpMap: texturaFriccion, bumpScale: 0.6 }),
    placa: recursos.fisico({ color: '#1f2124', roughness: 0.42, metalness: 0.2, clearcoat: 0.45, clearcoatRoughness: 0.3 }),
    lamina: recursos.fisico({ map: texturaLamina, roughness: 0.34, metalness: 0.85 }),
    sensor: recursos.fisico({ color: '#cfa94a', roughness: 0.3, metalness: 1, clearcoat: 0.3 }),
  };

  // Fricción: dos mitades con la ranura entre ellas y el chaflán en cada extremo.
  const mitad = mitadFriccion();
  const sinChaflan = (cara: number) => cara !== mitad.caraChaflan;
  const soloChaflan = (cara: number) => cara === mitad.caraChaflan;
  const n = mitad.atras.length;
  const izquierda = { atras: espejo(mitad.atras), frente: espejo(mitad.frente), caraChaflan: n - 2 - mitad.caraChaflan };
  const g = {
    friccionDerecha: recursos.guardar(prisma(mitad.atras, mitad.frente, ESPESOR.friccion, sinChaflan)),
    friccionIzquierda: recursos.guardar(prisma(izquierda.atras, izquierda.frente, ESPESOR.friccion, (cara) => cara !== izquierda.caraChaflan)),
    chaflanDerecho: recursos.guardar(prisma(mitad.atras, mitad.frente, ESPESOR.friccion, soloChaflan, false)),
    chaflanIzquierdo: recursos.guardar(prisma(izquierda.atras, izquierda.frente, ESPESOR.friccion, (cara) => cara === izquierda.caraChaflan, false)),
    // Fondo de la ranura: queda un poco de material entre las dos mitades.
    fondo: recursos.guardar(
      (() => {
        const { interior, exterior, ranura } = FRICCION;
        const contorno = [polar(interior, -ranura), polar(interior, ranura), polar(exterior, ranura), polar(exterior, -ranura)];
        return prisma(contorno, contorno, ESPESOR.fondoRanura, () => true);
      })(),
    ),
    placa: recursos.guardar(
      new ExtrudeGeometry(formaPlaca(), {
        depth: ESPESOR.placa - BISEL_PLACA * 2,
        bevelEnabled: true,
        bevelThickness: BISEL_PLACA,
        bevelSize: BISEL_PLACA,
        bevelSegments: 3,
      }),
    ),
    lamina: recursos.guardar(new ExtrudeGeometry(formaLamina(), { depth: ESPESOR.lamina, bevelEnabled: false })),
    // Sensor acústico: lengüeta de acero de resorte que abraza el borde superior de la placa y baja
    // junto a la fricción. Cuando la pastilla se gasta, la punta roza el disco y chilla.
    sensorTramo: recursos.guardar(new RoundedBoxGeometry(0.075, 0.2, 0.012, 2, 0.004)),
    sensorPuente: recursos.guardar(new RoundedBoxGeometry(0.075, 0.012, ESPESOR.lamina + ESPESOR.placa + 0.03, 2, 0.004)),
    sensorBajada: recursos.guardar(new RoundedBoxGeometry(0.075, 0.068, 0.012, 2, 0.004)),
    sensorPunta: recursos.guardar(new RoundedBoxGeometry(0.075, 0.012, ESPESOR.friccion - 0.03, 2, 0.004)),
  };

  g.placa.computeBoundingBox();
  const apoyo = -(g.placa.boundingBox?.min.y ?? 0);

  return {
    g,
    m,
    apoyo,
    listo,
    partes: { friccion: [m.friccion], ranura: [m.ranura], placa: [m.placa], lamina: [m.lamina], sensor: [m.sensor] },
  };
}

type Modelo = ReturnType<typeof crear>;

/** Ángulo del sensor sobre el borde superior de la placa, cerca de un extremo. */
const ANGULO_SENSOR = 0.27;

function Pastilla({ modelo, eventos, capas }: { modelo: Modelo; eventos: ReturnType<typeof useInteraccion<keyof Modelo['partes']>>; capas: { friccion: (grupo: Group | null) => void; lamina: (grupo: Group | null) => void } }) {
  const { g, m } = modelo;
  const borde = polar(PLACA.exterior, ANGULO_SENSOR);
  const zPlaca = ESPESOR.placa;
  return (
    <group>
      <group ref={capas.lamina} {...eventos('lamina')}>
        <mesh geometry={g.lamina} material={m.lamina} position={[0, 0, -ESPESOR.lamina]} />
      </group>
      <group {...eventos('placa')}>
        <mesh geometry={g.placa} material={m.placa} position={[0, 0, BISEL_PLACA]} />
      </group>
      <group ref={capas.friccion} position={[0, 0, zPlaca]}>
        <group {...eventos('friccion')}>
          <mesh geometry={g.friccionDerecha} material={m.friccion} />
          <mesh geometry={g.friccionIzquierda} material={m.friccion} />
        </group>
        <group {...eventos('ranura')}>
          <mesh geometry={g.chaflanDerecho} material={m.ranura} />
          <mesh geometry={g.chaflanIzquierdo} material={m.ranura} />
          <mesh geometry={g.fondo} material={m.ranura} />
        </group>
      </group>
      {/* El sensor se arma en un marco local: y hacia afuera del borde y z a lo largo del espesor. */}
      <group position={[borde.x, borde.y, 0]} rotation={[0, 0, -ANGULO_SENSOR]} {...eventos('sensor')}>
        <mesh geometry={g.sensorTramo} material={m.sensor} position={[0, -0.08, -ESPESOR.lamina - 0.007]} />
        <mesh geometry={g.sensorPuente} material={m.sensor} position={[0, 0.017, (zPlaca - ESPESOR.lamina) / 2]} />
        <mesh geometry={g.sensorBajada} material={m.sensor} position={[0, -0.011, zPlaca + 0.009]} />
        <mesh geometry={g.sensorPunta} material={m.sensor} position={[0, -0.039, zPlaca + (ESPESOR.friccion - 0.03) / 2 + 0.003]} />
      </group>
    </group>
  );
}

/** Las dos pastillas, como abiertas en un libro: una muestra la fricción y la otra el dorso. */
const POSES = [
  { posicion: [0.9, 0, -0.38] as const, giro: 0.32 },
  { posicion: [-0.92, 0, 0.32] as const, giro: Math.PI + 0.98 },
];

function Pastillas(props: PropsModelo) {
  const { alterno, reducido } = props;
  const invalidate = useThree((estado) => estado.invalidate);
  const modelo = useRecursos(crear);
  const eventos = useInteraccion(props, modelo.partes);
  const separacion = useAvance(alterno ? 1 : 0, 4, reducido);
  const friccion = useRef<(Group | null)[]>([]);
  const lamina = useRef<(Group | null)[]>([]);

  useEffect(() => {
    void modelo.listo.then(() => invalidate());
  }, [modelo, invalidate]);

  useFrame(() => {
    const p = MathUtils.smootherstep(separacion.current, 0, 1);
    for (const grupo of friccion.current) if (grupo) grupo.position.z = ESPESOR.placa + p * SEPARACION.friccion;
    for (const grupo of lamina.current) if (grupo) grupo.position.z = -p * SEPARACION.lamina;
  });

  return (
    <group scale={ESCALA}>
      {POSES.map((pose, indice) => (
        <group key={indice} position={[pose.posicion[0], modelo.apoyo, pose.posicion[2]]} rotation={[0, pose.giro, 0]}>
          <Pastilla
            modelo={modelo}
            eventos={eventos}
            capas={{
              friccion: (grupo) => {
                friccion.current[indice] = grupo;
              },
              lamina: (grupo) => {
                lamina.current[indice] = grupo;
              },
            }}
          />
        </group>
      ))}
    </group>
  );
}

const definicion: DefinicionModelo = {
  Componente: Pastillas,
  vistas: {
    inicial: { objetivo: [0, 0.42, 0], direccion: [0.56, 0.36, 0.74], distancia: 5.9 },
    alterna: { objetivo: [0, 0.42, 0], direccion: [0.5, 0.42, 0.76], distancia: 6.8 },
    partes: {
      friccion: { objetivo: [0.75, 0.4, -0.3], direccion: [0.42, 0.3, 0.86], distancia: 4.4 },
      ranura: { objetivo: [0.75, 0.45, -0.3], direccion: [0.5, 0.45, 0.74], distancia: 3.6 },
      placa: { objetivo: [-0.75, 0.4, 0.25], direccion: [0.15, 0.35, 0.92], distancia: 4.4 },
      lamina: { objetivo: [-0.75, 0.4, 0.25], direccion: [-0.05, 0.3, 0.95], distancia: 4.2 },
      sensor: { objetivo: [-0.95, 0.75, 0.2], direccion: [0.1, 0.55, 0.83], distancia: 3.2 },
    },
  },
  base: { ancho: 3.0, fondo: 1.25, radio: 0.5 },
};

export default definicion;
