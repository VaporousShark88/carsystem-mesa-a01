// Geometría y materiales de la batería EL-401, hechos con código a partir de las medidas de una
// batería tipo JIS de 60 Ah (unos 232 × 173 × 225 mm). Una unidad de la escena son 100 mm.
// Es un modelo ilustrativo: la posición de los bornes y las medidas cambian según la referencia.

import {
  BoxGeometry,
  CatmullRomCurve3,
  CircleGeometry,
  CylinderGeometry,
  InstancedMesh,
  LatheGeometry,
  Matrix4,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Quaternion,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
  type BufferGeometry,
  type Material,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { crearTexturas, type Texturas } from './bateriaTexturas';

export type Parte = 'positivo' | 'negativo' | 'indicador' | 'tapa' | 'asa' | 'carcasa' | 'celdas';

/** Alturas de referencia: la carcasa llega a 1,70; la tapa, a 1,80, y la meseta central, a 1,92. */
export const ALTURA = { carcasa: 1.7, tapa: 1.8, meseta: 1.92 } as const;
/** Bornes en las esquinas delanteras, sobre los hombros bajos de la tapa. */
export const BORNE = { x: 0.97, z: 0.6 } as const;

const CELDAS = 6;
const PLACAS_POR_CELDA = 13;
const INTERIOR = { desde: -1.1, ancho: 2.2 } as const;
const ANCHO_CELDA = INTERIOR.ancho / CELDAS;
const PASO_PLACA = 0.0235;

function perfil(puntos: [number, number][]): Vector2[] {
  return puntos.map(([radio, altura]) => new Vector2(radio, altura));
}

function geometrias() {
  // Asa plegada: sale de los pivotes (eje x) y se acuesta hacia atrás sobre la meseta.
  const recorridoAsa = new CatmullRomCurve3(
    [
      [-0.7, 0, 0],
      [-0.7, 0, -0.2],
      [-0.64, 0, -0.33],
      [-0.48, 0, -0.38],
      [0.48, 0, -0.38],
      [0.64, 0, -0.33],
      [0.7, 0, -0.2],
      [0.7, 0, 0],
    ].map(([x, y, z]) => new Vector3(x, y, z)),
    false,
    'catmullrom',
    0.2,
  );

  const cupula = new SphereGeometry(0.075, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  cupula.scale(1, 0.38, 1);

  return {
    cuerpo: new RoundedBoxGeometry(2.32, ALTURA.carcasa, 1.73, 5, 0.05),
    pestana: new RoundedBoxGeometry(2.32, 0.06, 0.07, 2, 0.015),
    nervio: new RoundedBoxGeometry(0.035, 1.34, 0.07, 2, 0.012),
    etiquetaFrontal: new PlaneGeometry(2.06, 1.2875),
    etiquetaTrasera: new PlaneGeometry(1.96, 0.98),
    losa: new RoundedBoxGeometry(2.34, 0.1, 1.75, 3, 0.025),
    mesetaTrasera: new RoundedBoxGeometry(2.3, 0.12, 1.17, 3, 0.03),
    mesetaDelantera: new RoundedBoxGeometry(1.52, 0.12, 0.6, 3, 0.03),
    tira: new RoundedBoxGeometry(1.62, 0.03, 0.26, 2, 0.012),
    tapon: new CylinderGeometry(0.066, 0.066, 0.016, 40),
    relieve: new PlaneGeometry(0.88, 0.22),
    trazoLargo: new RoundedBoxGeometry(0.14, 0.014, 0.036, 2, 0.006),
    trazoCorto: new RoundedBoxGeometry(0.036, 0.014, 0.14, 2, 0.006),
    collar: new CylinderGeometry(0.15, 0.158, 0.035, 48),
    borne: new LatheGeometry(
      perfil([
        [0, 0],
        [0.096, 0],
        [0.096, 0.012],
        [0.088, 0.022],
        [0.078, 0.172],
        [0.07, 0.186],
        [0, 0.19],
      ]),
      48,
    ),
    capuchon: new LatheGeometry(
      perfil([
        [0, 0],
        [0.134, 0],
        [0.138, 0.016],
        [0.128, 0.06],
        [0.12, 0.16],
        [0.1, 0.205],
        [0.06, 0.226],
        [0, 0.23],
      ]),
      56,
    ),
    aro: new TorusGeometry(0.08, 0.02, 20, 56),
    ojo: new CircleGeometry(0.075, 40),
    cupula,
    asa: new TubeGeometry(recorridoAsa, 120, 0.026, 14, false),
    agarre: new CylinderGeometry(0.042, 0.042, 0.62, 28),
    pivote: new CylinderGeometry(0.05, 0.05, 0.07, 28),
    caja: new BoxGeometry(1, 1, 1),
  };
}

type Geometrias = ReturnType<typeof geometrias>;

function materiales(texturas: Texturas) {
  const etiqueta = { transparent: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  const plomo = { color: '#a9adb2', metalness: 0.85, roughness: 0.38 };
  return {
    carcasa: new MeshPhysicalMaterial({
      color: '#2a2e33',
      roughness: 0.55,
      clearcoat: 0.3,
      clearcoatRoughness: 0.38,
      bumpMap: texturas.ruido,
      bumpScale: 0.35,
      transparent: true,
    }),
    tapa: new MeshPhysicalMaterial({
      color: '#17191c',
      roughness: 0.52,
      clearcoat: 0.2,
      clearcoatRoughness: 0.5,
      bumpMap: texturas.ruido,
      bumpScale: 0.25,
    }),
    tapones: new MeshPhysicalMaterial({ color: '#25282d', roughness: 0.4, clearcoat: 0.3 }),
    etiquetaFrontal: new MeshPhysicalMaterial({
      map: texturas.frontal,
      roughness: 0.42,
      clearcoat: 0.3,
      clearcoatRoughness: 0.28,
      ...etiqueta,
    }),
    etiquetaTrasera: new MeshStandardMaterial({ map: texturas.trasera, roughness: 0.55, ...etiqueta }),
    relieve: new MeshStandardMaterial({ map: texturas.relieve, roughness: 0.5, depthWrite: false, ...etiqueta }),
    pintura: new MeshStandardMaterial({ color: '#d9dbde', roughness: 0.5 }),
    pinturaRoja: new MeshStandardMaterial({ color: '#d42a3c', roughness: 0.45 }),
    bornePositivo: new MeshStandardMaterial(plomo),
    borneNegativo: new MeshStandardMaterial(plomo),
    capuchonPositivo: new MeshPhysicalMaterial({ color: '#c8102e', roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.3 }),
    capuchonNegativo: new MeshPhysicalMaterial({ color: '#1e2125', roughness: 0.42, clearcoat: 0.45, clearcoatRoughness: 0.3 }),
    aro: new MeshPhysicalMaterial({ color: '#101113', roughness: 0.22, clearcoat: 1 }),
    ojo: new MeshStandardMaterial({ color: '#22c46e', emissive: '#0f8a4a', emissiveIntensity: 0.55, roughness: 0.3 }),
    cupula: new MeshPhysicalMaterial({
      color: '#ffffff',
      roughness: 0.04,
      clearcoat: 1,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
    }),
    asa: new MeshStandardMaterial({ color: '#111215', roughness: 0.5 }),
    agarre: new MeshStandardMaterial({ color: '#1c1e22', roughness: 0.85, bumpMap: texturas.ruido, bumpScale: 0.6 }),
    positiva: new MeshStandardMaterial({ color: '#7a4630', roughness: 0.9, map: texturas.rejilla }),
    negativa: new MeshStandardMaterial({ color: '#b4b9bf', roughness: 0.7, metalness: 0.2, map: texturas.rejilla }),
    separador: new MeshStandardMaterial({ color: '#2c2f34', roughness: 0.9 }),
    plomo: new MeshStandardMaterial(plomo),
    tabique: new MeshStandardMaterial({ color: '#50555c', roughness: 0.6, transparent: true, opacity: 0.38, depthWrite: false }),
  };
}

export type Materiales = ReturnType<typeof materiales>;

/** Cajas instanciadas: muchas piezas iguales en una sola llamada de dibujo. */
function instancias(geometria: BufferGeometry, material: Material, cajas: { centro: [number, number, number]; tamano: [number, number, number] }[]) {
  const malla = new InstancedMesh(geometria, material, cajas.length);
  const matriz = new Matrix4();
  const giro = new Quaternion();
  cajas.forEach(({ centro, tamano }, indice) => {
    matriz.compose(new Vector3(...centro), giro, new Vector3(...tamano));
    malla.setMatrixAt(indice, matriz);
  });
  malla.instanceMatrix.needsUpdate = true;
  malla.computeBoundingSphere();
  return malla;
}

/**
 * Interior: seis celdas con placas alternas y separadores, tabiques entre celdas y las barras de plomo
 * que unen las celdas en serie. Las celdas se alternan para que cada conector cruce recto el tabique.
 */
function interior(caja: BoxGeometry, m: Materiales) {
  const negativas: Parameters<typeof instancias>[2] = [];
  const positivas: Parameters<typeof instancias>[2] = [];
  const separadores: Parameters<typeof instancias>[2] = [];
  const barras: Parameters<typeof instancias>[2] = [];
  const tabiques: Parameters<typeof instancias>[2] = [];
  const mitad = (PLACAS_POR_CELDA - 1) / 2;

  for (let celda = 0; celda < CELDAS; celda++) {
    const x = INTERIOR.desde + (celda + 0.5) * ANCHO_CELDA;
    for (let placa = 0; placa < PLACAS_POR_CELDA; placa++) {
      const pieza = { centro: [x + (placa - mitad) * PASO_PLACA, 0.8, 0] as [number, number, number], tamano: [0.011, 1.28, 1.48] as [number, number, number] };
      (placa % 2 === 0 ? negativas : positivas).push(pieza);
      if (placa < PLACAS_POR_CELDA - 1) {
        separadores.push({ centro: [x + (placa - mitad + 0.5) * PASO_PLACA, 0.79, 0], tamano: [0.004, 1.26, 1.46] });
      }
    }
    const zPositiva = celda % 2 === 0 ? -0.52 : 0.52;
    barras.push({ centro: [x, 1.475, zPositiva], tamano: [0.31, 0.055, 0.13] });
    barras.push({ centro: [x, 1.475, -zPositiva], tamano: [0.31, 0.055, 0.13] });
    if (celda < CELDAS - 1) {
      const xTabique = INTERIOR.desde + (celda + 1) * ANCHO_CELDA;
      tabiques.push({ centro: [xTabique, 0.84, 0], tamano: [0.016, 1.56, 1.66] });
      barras.push({ centro: [xTabique, 1.49, zPositiva], tamano: [0.1, 0.05, 0.1] });
    }
  }
  // Postes que suben de la primera y la última celda hacia los bornes.
  barras.push({ centro: [-0.92, 1.6, 0.52], tamano: [0.07, 0.2, 0.07] });
  barras.push({ centro: [0.92, 1.6, 0.52], tamano: [0.07, 0.2, 0.07] });

  return {
    negativas: instancias(caja, m.negativa, negativas),
    positivas: instancias(caja, m.positiva, positivas),
    separadores: instancias(caja, m.separador, separadores),
    barras: instancias(caja, m.plomo, barras),
    tabiques: instancias(caja, m.tabique, tabiques),
  };
}

export interface Modelo {
  g: Geometrias;
  m: Materiales;
  interior: ReturnType<typeof interior>;
  /** Materiales que se iluminan al señalar cada parte. */
  partes: Record<Parte, MeshStandardMaterial[]>;
  listo: Promise<void>;
  liberar: () => void;
}

export function crearModelo(anisotropia: number): Modelo {
  const texturas = crearTexturas(anisotropia);
  const g = geometrias();
  const m = materiales(texturas);
  const dentro = interior(g.caja, m);

  return {
    g,
    m,
    interior: dentro,
    partes: {
      carcasa: [m.carcasa],
      tapa: [m.tapa, m.tapones],
      positivo: [m.bornePositivo, m.capuchonPositivo],
      negativo: [m.borneNegativo, m.capuchonNegativo],
      indicador: [m.aro],
      asa: [m.asa, m.agarre],
      celdas: [m.positiva, m.negativa, m.separador, m.plomo],
    },
    listo: texturas.listas,
    liberar() {
      for (const geometria of Object.values(g)) geometria.dispose();
      for (const material of Object.values(m)) material.dispose();
      for (const malla of Object.values(dentro)) malla.dispose();
      for (const textura of [texturas.frontal, texturas.trasera, texturas.relieve, texturas.ruido, texturas.rejilla]) textura.dispose();
    },
  };
}
