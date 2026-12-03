// Herramientas para dibujar texturas en un lienzo 2D al abrir el visor: no se descarga ninguna imagen
// y el texto sale con las mismas fuentes de la aplicación. Las marcas de los repuestos son ficticias,
// como el caso.

import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

export const SANS = '"Inter Variable", Inter, system-ui, sans-serif';
export const MONO = '"IBM Plex Mono", ui-monospace, monospace';

export type Pincel = CanvasRenderingContext2D;

export function lienzo(ancho: number, alto: number): { canvas: HTMLCanvasElement; ctx: Pincel } {
  const canvas = document.createElement('canvas');
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('El navegador no ofrece un lienzo 2D.');
  return { canvas, ctx };
}

export function letra(ctx: Pincel, fuente: string, espaciado = 0): void {
  ctx.font = fuente;
  ctx.letterSpacing = `${espaciado}px`;
}

export function redondeado(ctx: Pincel, x: number, y: number, ancho: number, alto: number, radio: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, ancho, alto, radio);
}

/** Textura de color (etiquetas, pintura): espacio sRGB y filtrado anisótropo para verla de lado. */
export function texturaDeColor(canvas: HTMLCanvasElement, anisotropia: number): CanvasTexture {
  const textura = new CanvasTexture(canvas);
  textura.colorSpace = SRGBColorSpace;
  textura.anisotropy = anisotropia;
  return textura;
}

/** Hace que una textura se repita; `veces` es cuántas copias caben en la pieza. */
export function repetir<T extends CanvasTexture>(textura: T, vecesX: number, vecesY = vecesX): T {
  textura.wrapS = textura.wrapT = RepeatWrapping;
  textura.repeat.set(vecesX, vecesY);
  return textura;
}

/** Azar con semilla: la misma textura en cada apertura. */
export function azarCon(semilla: number): () => number {
  let estado = semilla;
  return () => {
    estado = (estado * 16807) % 2147483647;
    return estado / 2147483647;
  };
}

/** Grano fino para el relieve del plástico, el caucho o el metal fundido. */
export function crearRuido(semilla = 7, contraste = 60, lado = 256): CanvasTexture {
  const { canvas, ctx } = lienzo(lado, lado);
  const imagen = ctx.createImageData(lado, lado);
  const azar = azarCon(semilla);
  for (let i = 0; i < imagen.data.length; i += 4) {
    const valor = 140 - contraste / 2 + azar() * contraste;
    imagen.data[i] = valor;
    imagen.data[i + 1] = valor;
    imagen.data[i + 2] = valor;
    imagen.data[i + 3] = 255;
  }
  ctx.putImageData(imagen, 0, 0);
  return new CanvasTexture(canvas);
}

/**
 * Espera las fuentes de la aplicación y vuelve a dibujar las etiquetas. Suelen estar en caché porque
 * la página ya las usa; si tardan, el texto se corrige al llegar.
 */
export function conFuentes(redibujar: () => void, texturas: CanvasTexture[]): Promise<void> {
  return Promise.all([document.fonts.load(`820 100px ${SANS}`), document.fonts.load(`500 100px ${MONO}`)])
    .then(() => {
      redibujar();
      for (const textura of texturas) textura.needsUpdate = true;
    })
    .catch(() => undefined);
}

export interface Huella {
  ancho: number;
  fondo: number;
  /** Radio de las esquinas; si es la mitad del lado, la huella es redonda u ovalada. */
  radio?: number;
}

/** Margen de la sombra alrededor de la huella, en unidades de la escena. */
export const MARGEN_SOMBRA = 0.95;

/**
 * Sombra de contacto: la huella del repuesto difuminada en una textura fija, sin calcular sombras en
 * tiempo real. El plano mide la huella más el margen a cada lado.
 */
export function crearSombra(huella: Huella): CanvasTexture {
  const plano = { ancho: huella.ancho + MARGEN_SOMBRA * 2, fondo: huella.fondo + MARGEN_SOMBRA * 2 };
  const escala = 1024 / Math.max(plano.ancho, plano.fondo);
  const ancho = Math.round(plano.ancho * escala);
  const alto = Math.round(plano.fondo * escala);
  const { canvas, ctx } = lienzo(ancho, alto);
  const capas = [
    { desenfoque: 90, opacidad: 0.32, crecer: 1.12 },
    { desenfoque: 26, opacidad: 0.55, crecer: 1.0 },
  ];
  for (const capa of capas) {
    const w = huella.ancho * escala * capa.crecer;
    const h = huella.fondo * escala * capa.crecer;
    const radio = Math.min((huella.radio ?? 0.1) * escala * capa.crecer, w / 2, h / 2);
    ctx.save();
    ctx.shadowColor = `rgba(0, 0, 0, ${capa.opacidad})`;
    ctx.shadowBlur = capa.desenfoque;
    ctx.shadowOffsetX = ancho * 2;
    ctx.fillStyle = '#000';
    redondeado(ctx, (ancho - w) / 2 - ancho * 2, (alto - h) / 2, w, h, radio);
    ctx.fill();
    ctx.restore();
  }
  return new CanvasTexture(canvas);
}
