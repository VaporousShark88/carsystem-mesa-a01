// Ayudantes para dibujar perfiles de sólidos de revolución (latas, tubos, fuelles, roscas) y piezas
// repetidas alrededor del eje. Los usan los filtros, el amortiguador y la rótula.

import { BoxGeometry, CatmullRomCurve3, ClampToEdgeWrapping, Euler, Matrix4, Quaternion, RepeatWrapping, Vector3, type CanvasTexture, type Material } from 'three';
import { AnilloDePiezas, anguloDe, CENTRO_CORTE, Revolucion, type PuntoPerfil, type Recursos } from '../comun';

const SUAVE = 1 as const;

/** Arco de circunferencia (o de elipse) en el plano del perfil, de `desde` a `hasta` grados. */
export function arco(centroR: number, centroY: number, radio: number, desde: number, hasta: number, pasos = 8, radioY = radio): PuntoPerfil[] {
  const puntos: PuntoPerfil[] = [];
  for (let i = 0; i <= pasos; i++) {
    const angulo = ((desde + ((hasta - desde) * i) / pasos) * Math.PI) / 180;
    puntos.push([centroR + radio * Math.cos(angulo), centroY + radioY * Math.sin(angulo), SUAVE]);
  }
  return puntos;
}

/** Curva suave que pasa por los puntos de control: fuelles, cúpulas, labios. */
export function curva(control: [number, number][], pasos = 40): PuntoPerfil[] {
  const spline = new CatmullRomCurve3(
    control.map(([radio, altura]) => new Vector3(radio, altura, 0)),
    false,
    'centripetal',
  );
  return spline.getPoints(pasos).map((punto) => [punto.x, punto.y, SUAVE] as PuntoPerfil);
}

/** Rectángulo de esquinas redondeadas en sentido antihorario: anillos, empaques, cordones. */
export function rectanguloRedondeado(r0: number, y0: number, r1: number, y1: number, radio: number, pasos = 5): PuntoPerfil[] {
  const r = Math.min(radio, (r1 - r0) / 2, (y1 - y0) / 2);
  return limpiar([
    ...arco(r0 + r, y0 + r, r, 180, 270, pasos),
    ...arco(r1 - r, y0 + r, r, 270, 360, pasos),
    ...arco(r1 - r, y1 - r, r, 0, 90, pasos),
    ...arco(r0 + r, y1 - r, r, 90, 180, pasos),
  ]);
}

/** Dientes de rosca vistos de perfil: un zigzag entre dos radios con el paso dado. */
export function rosca(radioA: number, radioB: number, desde: number, hasta: number, paso: number): PuntoPerfil[] {
  const puntos: PuntoPerfil[] = [];
  const vueltas = Math.max(1, Math.round(Math.abs(hasta - desde) / paso));
  const signo = Math.sign(hasta - desde);
  for (let i = 0; i <= vueltas * 2; i++) {
    puntos.push([i % 2 === 0 ? radioA : radioB, desde + (signo * i * Math.abs(hasta - desde)) / (vueltas * 2)]);
  }
  return puntos;
}

/** Quita puntos repetidos seguidos: la triangulación de las caras del corte los rechaza. */
export function limpiar(perfil: PuntoPerfil[]): PuntoPerfil[] {
  const salida: PuntoPerfil[] = [];
  for (const punto of perfil) {
    const anterior = salida[salida.length - 1];
    if (anterior && Math.hypot(anterior[0] - punto[0], anterior[1] - punto[1]) < 1e-5) {
      if (punto.length === 2) salida[salida.length - 1] = [punto[0], punto[1]];
      continue;
    }
    salida.push(punto);
  }
  const primero = salida[0];
  const ultimo = salida[salida.length - 1];
  if (primero && ultimo && salida.length > 1 && Math.hypot(primero[0] - ultimo[0], primero[1] - ultimo[1]) < 1e-5) salida.pop();
  return salida;
}

/** Desplaza un contorno abierto hacia su izquierda (el interior de la pared) con inglete en las esquinas. */
function desplazar(contorno: PuntoPerfil[], distancia: number): PuntoPerfil[] {
  if (distancia === 0) return contorno.map((punto) => [...punto] as PuntoPerfil);
  const normal = (a: PuntoPerfil, b: PuntoPerfil) => {
    const dr = b[0] - a[0];
    const dy = b[1] - a[1];
    const largo = Math.hypot(dr, dy) || 1;
    return [-dy / largo, dr / largo] as const;
  };
  return contorno.map((punto, indice) => {
    const previo = contorno[indice - 1];
    const siguiente = contorno[indice + 1];
    const n1 = previo ? normal(previo, punto) : null;
    const n2 = siguiente ? normal(punto, siguiente) : null;
    let nr: number;
    let ny: number;
    let escala = 1;
    if (n1 && n2) {
      const sr = n1[0] + n2[0];
      const sy = n1[1] + n2[1];
      const largo = Math.hypot(sr, sy) || 1;
      nr = sr / largo;
      ny = sy / largo;
      escala = 1 / Math.max(0.35, nr * n1[0] + ny * n1[1]);
    } else {
      [nr, ny] = (n1 ?? n2)!;
    }
    const r = Math.max(0, punto[0] + nr * distancia * escala);
    const y = punto[1] + ny * distancia * escala;
    return punto.length === 3 ? [r, y, SUAVE] : [r, y];
  });
}

/**
 * Pared delgada (chapa, caucho) a partir del contorno de su cara exterior, recorrido en el sentido
 * del perfil (antihorario): la pared crece hacia la izquierda del recorrido. `desfase` la corre hacia
 * adentro, para poner una segunda capa (el interior sin pintar de una lata) pegada a la primera.
 */
export function paredDelgada(contorno: PuntoPerfil[], grosor: number, desfase = 0): PuntoPerfil[] {
  const exterior = desplazar(contorno, desfase);
  const interior = desplazar(contorno, desfase + grosor).reverse();
  return limpiar([...exterior, ...interior]);
}

/** Sólido de revolución registrado para liberarse al cerrar la vitrina. */
export function revolucion(
  recursos: Recursos,
  perfil: PuntoPerfil[],
  material: Material,
  opciones: { segmentos?: number; materialCorte?: Material; centro?: number } = {},
): Revolucion {
  return recursos.guardar(new Revolucion(limpiar(perfil), material, opciones));
}

/**
 * Anillo delgado para una etiqueta impresa alrededor de una lata. Su cara exterior es el segundo de
 * los cuatro lados del perfil, que en `LatheGeometry` ocupa v ∈ [2/7, 3/7]; `ajustarEtiqueta` estira
 * la textura a ese tramo.
 */
export function anilloEtiqueta(recursos: Recursos, radio: number, desde: number, hasta: number, material: Material, centro?: number): Revolucion {
  const perfil: PuntoPerfil[] = [
    [radio - 0.006, desde],
    [radio, desde],
    [radio, hasta],
    [radio - 0.006, hasta],
  ];
  return recursos.guardar(new Revolucion(perfil, material, { centro, segmentos: 128 }));
}

export function ajustarEtiqueta<T extends CanvasTexture>(textura: T): T {
  textura.wrapS = RepeatWrapping;
  textura.wrapT = ClampToEdgeWrapping;
  textura.repeat.set(1, 7);
  textura.offset.set(0, -2);
  return textura;
}

/**
 * Perforaciones para un tubo de cuatro lados (mismo orden que `anilloEtiqueta`): la cara exterior y
 * la interior quedan con `filas` hileras de agujeros cada una.
 */
export function ajustarPerforado<T extends CanvasTexture>(textura: T, alrededor: number, filas: number): T {
  textura.wrapS = textura.wrapT = RepeatWrapping;
  textura.repeat.set(alrededor, 7 * filas);
  return textura;
}

/** Tubo hueco de cuatro lados: radio interior y exterior entre dos alturas. */
export function tubo(radioInterior: number, radioExterior: number, desde: number, hasta: number): PuntoPerfil[] {
  return [
    [radioInterior, desde],
    [radioExterior, desde],
    [radioExterior, hasta],
    [radioInterior, hasta],
  ];
}

/** Coloca una pieza en coordenadas de revolución: ángulo alrededor del eje, radio y altura. */
export function enAnillo(angulo: number, radio: number, altura: number, giro = new Euler(), escala = new Vector3(1, 1, 1)): Matrix4 {
  return new Matrix4().compose(new Vector3(radio * Math.sin(angulo), altura, radio * Math.cos(angulo)), new Quaternion().setFromEuler(giro), escala);
}

/**
 * Papel plisado en zigzag alrededor de un tubo central: cada pliegue son dos paneles delgados que van
 * del radio interior al exterior y vuelven. Una sola llamada de dibujo; los paneles de la cuña abierta
 * se esconden.
 */
export function pliegues(
  recursos: Recursos,
  material: Material,
  { radioInterior, radioExterior, desde, hasta, cantidad, grosor = 0.012, centro = CENTRO_CORTE }: {
    radioInterior: number;
    radioExterior: number;
    desde: number;
    hasta: number;
    cantidad: number;
    grosor?: number;
    centro?: number;
  },
): AnilloDePiezas {
  const caja = recursos.guardar(new BoxGeometry(1, 1, 1));
  const punto = (angulo: number, radio: number) => new Vector3(radio * Math.sin(angulo), 0, radio * Math.cos(angulo));
  const piezas: { matriz: Matrix4; angulo: number }[] = [];
  const paso = (Math.PI * 2) / cantidad;
  for (let k = 0; k < cantidad; k++) {
    const adentro = punto(k * paso, radioInterior);
    const afuera = punto(k * paso + paso / 2, radioExterior);
    const siguiente = punto((k + 1) * paso, radioInterior);
    for (const [a, b] of [
      [adentro, afuera],
      [afuera, siguiente],
    ] as const) {
      const medio = a.clone().add(b).multiplyScalar(0.5);
      const direccion = b.clone().sub(a);
      const largo = direccion.length();
      const giro = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(-direccion.z, direccion.x));
      medio.y = (desde + hasta) / 2;
      piezas.push({
        matriz: new Matrix4().compose(medio, giro, new Vector3(largo + grosor * 0.6, hasta - desde, grosor)),
        angulo: anguloDe(medio.x, medio.z),
      });
    }
  }
  return recursos.guardar(new AnilloDePiezas(caja, material, piezas, centro));
}
