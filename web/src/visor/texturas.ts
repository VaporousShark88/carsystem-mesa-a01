// Texturas del modelo, dibujadas en un lienzo 2D al abrir el visor: no se descarga ninguna imagen
// y el texto sale con las mismas fuentes de la aplicación. La marca Voltara es ficticia, como el caso.

import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three';

const SANS = '"Inter Variable", Inter, system-ui, sans-serif';
const MONO = '"IBM Plex Mono", ui-monospace, monospace';
/** Azul de la marca del fabricante. Es arte del producto, no un color de la interfaz. */
const AZUL = '#1f6bff';

type Pincel = CanvasRenderingContext2D;

function lienzo(ancho: number, alto: number): { canvas: HTMLCanvasElement; ctx: Pincel } {
  const canvas = document.createElement('canvas');
  canvas.width = ancho;
  canvas.height = alto;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('El navegador no ofrece un lienzo 2D.');
  return { canvas, ctx };
}

function letra(ctx: Pincel, fuente: string, espaciado = 0) {
  ctx.font = fuente;
  ctx.letterSpacing = `${espaciado}px`;
}

function redondeado(ctx: Pincel, x: number, y: number, ancho: number, alto: number, radio: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, ancho, alto, radio);
}

/** Cifra grande con su unidad pequeña al lado, reducida si no cabe en la columna. */
function cifra(ctx: Pincel, valor: string, unidad: string, nombre: string, x: number, base: number, ancho: number) {
  letra(ctx, `760 230px ${SANS}`, -8);
  const anchoValor = ctx.measureText(valor).width;
  letra(ctx, `640 100px ${SANS}`, -2);
  const anchoUnidad = ctx.measureText(unidad).width;
  const escala = Math.min(1, ancho / (anchoValor + 18 + anchoUnidad));

  ctx.save();
  ctx.translate(x, base);
  ctx.scale(escala, escala);
  ctx.fillStyle = '#ffffff';
  letra(ctx, `760 230px ${SANS}`, -8);
  ctx.fillText(valor, 0, 0);
  ctx.fillStyle = '#c3c9d2';
  letra(ctx, `640 100px ${SANS}`, -2);
  ctx.fillText(unidad, anchoValor + 18, 0);
  ctx.restore();

  ctx.fillStyle = '#8b929c';
  letra(ctx, `600 46px ${SANS}`, 6);
  ctx.fillText(nombre, x + 4, base + 92);
}

function rayo(ctx: Pincel, x: number, y: number, lado: number) {
  ctx.fillStyle = AZUL;
  redondeado(ctx, x, y, lado, lado, lado * 0.24);
  ctx.fill();
  const puntos: [number, number][] = [
    [0.58, 0.12],
    [0.27, 0.56],
    [0.47, 0.56],
    [0.4, 0.88],
    [0.74, 0.42],
    [0.53, 0.42],
    [0.62, 0.12],
  ];
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  for (const [u, v] of puntos) ctx.lineTo(x + u * lado, y + v * lado);
  ctx.closePath();
  ctx.fill();
}

function dibujarFrontal(ctx: Pincel, ancho: number, alto: number) {
  ctx.clearRect(0, 0, ancho, alto);
  ctx.save();
  redondeado(ctx, 0, 0, ancho, alto, 46);
  ctx.clip();
  const fondo = ctx.createLinearGradient(0, 0, ancho * 0.3, alto);
  fondo.addColorStop(0, '#1b1e22');
  fondo.addColorStop(1, '#0d0e10');
  ctx.fillStyle = fondo;
  ctx.fillRect(0, 0, ancho, alto);
  ctx.fillStyle = AZUL;
  ctx.fillRect(0, alto - 236, ancho, 236);
  ctx.restore();

  const margen = 124;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  letra(ctx, `820 200px ${SANS}`, -6);
  ctx.fillText('VOLTARA', margen, 318);
  rayo(ctx, ancho - margen - 184, 150, 184);

  ctx.fillStyle = '#2c3036';
  ctx.fillRect(margen, 424, ancho - margen * 2, 4);

  const columnas: [string, string, string][] = [
    ['12', 'V', 'VOLTAJE'],
    ['60', 'Ah', 'CAPACIDAD'],
    ['500', 'CCA', 'ARRANQUE EN FRÍO'],
  ];
  const anchoColumna = (ancho - margen * 2) / 3;
  columnas.forEach(([valor, unidad, nombre], indice) => {
    const x = margen + indice * anchoColumna + (indice > 0 ? 48 : 0);
    cifra(ctx, valor, unidad, nombre, x, 726, anchoColumna - 84);
    if (indice > 0) {
      ctx.fillStyle = '#2c3036';
      ctx.fillRect(x - 48, 520, 4, 310);
    }
  });

  ctx.fillStyle = '#ffffff';
  letra(ctx, `720 62px ${SANS}`, 9);
  ctx.fillText('LIBRE DE MANTENIMIENTO', margen, alto - 96);
  ctx.textAlign = 'right';
  letra(ctx, `500 62px ${MONO}`, 2);
  ctx.fillText('VT-60-NS', ancho - margen, alto - 96);
  ctx.textAlign = 'left';
}

function dibujarTrasera(ctx: Pincel, ancho: number, alto: number) {
  ctx.clearRect(0, 0, ancho, alto);
  ctx.fillStyle = '#ebeae5';
  redondeado(ctx, 0, 0, ancho, alto, 40);
  ctx.fill();

  const margen = 112;
  ctx.fillStyle = '#16171a';
  letra(ctx, `760 74px ${SANS}`, 7);
  ctx.fillText('PRECAUCIONES', margen, 176);

  const lineas = [
    'Usa gafas y guantes: contiene ácido sulfúrico.',
    'Sin chispas ni llamas cerca: libera gases inflamables.',
    'Mantenla fuera del alcance de los niños.',
    'Contiene plomo: entrégala usada para reciclarla.',
  ];
  letra(ctx, `520 50px ${SANS}`, 0);
  lineas.forEach((linea, indice) => {
    const y = 300 + indice * 104;
    ctx.fillStyle = '#16171a';
    ctx.fillRect(margen, y - 30, 16, 16);
    ctx.fillStyle = '#2b2d31';
    ctx.fillText(linea, margen + 44, y, 1300);
  });

  const cx = ancho - 290;
  const cy = 430;
  ctx.strokeStyle = '#16171a';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx, cy, 168, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#16171a';
  ctx.textAlign = 'center';
  letra(ctx, `760 150px ${SANS}`, -2);
  ctx.fillText('Pb', cx, cy + 54);
  letra(ctx, `640 42px ${SANS}`, 6);
  ctx.fillText('RECICLABLE', cx, cy + 262);
  ctx.textAlign = 'left';

  ctx.fillStyle = '#c9c7c0';
  ctx.fillRect(margen, alto - 160, ancho - margen * 2, 3);
  ctx.fillStyle = '#5f6268';
  letra(ctx, `500 40px ${MONO}`, 1);
  ctx.fillText('VOLTARA · VT-60-NS · 12V 60Ah 500CCA', margen, alto - 88);
}

/** «VOLTARA» moldeado en la tapa: una sombra corrida debajo y el texto un tono más claro que el plástico. */
function dibujarRelieve(ctx: Pincel, ancho: number, alto: number) {
  ctx.clearRect(0, 0, ancho, alto);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  letra(ctx, `820 150px ${SANS}`, 10);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.75)';
  ctx.fillText('VOLTARA', ancho / 2, alto / 2 + 6);
  ctx.fillStyle = '#3d4148';
  ctx.fillText('VOLTARA', ancho / 2, alto / 2);
}

/** Grano fino del plástico, para el relieve de la carcasa y la tapa. */
function dibujarRuido(ctx: Pincel, lado: number) {
  const imagen = ctx.createImageData(lado, lado);
  let semilla = 7;
  const azar = () => {
    semilla = (semilla * 16807) % 2147483647;
    return semilla / 2147483647;
  };
  for (let i = 0; i < imagen.data.length; i += 4) {
    const valor = 110 + azar() * 60;
    imagen.data[i] = valor;
    imagen.data[i + 1] = valor;
    imagen.data[i + 2] = valor;
    imagen.data[i + 3] = 255;
  }
  ctx.putImageData(imagen, 0, 0);
}

/** Rejilla de plomo con pasta activa: se multiplica por el color de cada placa. */
function dibujarRejilla(ctx: Pincel, lado: number) {
  ctx.fillStyle = '#cfcfcf';
  ctx.fillRect(0, 0, lado, lado);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  for (let x = 0; x <= lado; x += 32) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 10, lado);
    ctx.stroke();
  }
  for (let y = 0; y <= lado; y += 22) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(lado, y);
    ctx.stroke();
  }
}

export interface Texturas {
  frontal: CanvasTexture;
  trasera: CanvasTexture;
  relieve: CanvasTexture;
  ruido: CanvasTexture;
  rejilla: CanvasTexture;
  /** Se cumple cuando las etiquetas quedaron dibujadas con las fuentes de la aplicación. */
  listas: Promise<void>;
}

export function crearTexturas(anisotropia: number): Texturas {
  const frontal = lienzo(2048, 1280);
  const trasera = lienzo(2048, 1024);
  const relieve = lienzo(1024, 256);
  const ruido = lienzo(256, 256);
  const rejilla = lienzo(256, 256);

  const dibujarTodo = () => {
    dibujarFrontal(frontal.ctx, 2048, 1280);
    dibujarTrasera(trasera.ctx, 2048, 1024);
    dibujarRelieve(relieve.ctx, 1024, 256);
  };
  dibujarTodo();
  dibujarRuido(ruido.ctx, 256);
  dibujarRejilla(rejilla.ctx, 256);

  const color = (canvas: HTMLCanvasElement) => {
    const textura = new CanvasTexture(canvas);
    textura.colorSpace = SRGBColorSpace;
    textura.anisotropy = anisotropia;
    return textura;
  };
  const texturas = {
    frontal: color(frontal.canvas),
    trasera: color(trasera.canvas),
    relieve: color(relieve.canvas),
    ruido: new CanvasTexture(ruido.canvas),
    rejilla: color(rejilla.canvas),
  };
  texturas.ruido.wrapS = texturas.ruido.wrapT = RepeatWrapping;
  texturas.ruido.repeat.set(5, 5);
  texturas.rejilla.wrapS = texturas.rejilla.wrapT = RepeatWrapping;
  texturas.rejilla.repeat.set(7, 6);

  // Las fuentes ya suelen estar en caché (la página las usa). Si tardan, se redibuja al llegar.
  const listas = Promise.all([
    document.fonts.load(`820 100px ${SANS}`),
    document.fonts.load(`500 100px ${MONO}`),
  ])
    .then(() => {
      dibujarTodo();
      texturas.frontal.needsUpdate = true;
      texturas.trasera.needsUpdate = true;
      texturas.relieve.needsUpdate = true;
    })
    .catch(() => undefined);

  return { ...texturas, listas };
}

/** Sombra de contacto: un rectángulo difuminado del tamaño de la base, sin calcular sombras en tiempo real. */
export function crearSombra(): CanvasTexture {
  const ancho = 1024;
  const alto = 832;
  const { canvas, ctx } = lienzo(ancho, alto);
  const escala = ancho / 4.2;
  const base = { ancho: 2.32 * escala, alto: 1.73 * escala };
  const capas = [
    { desenfoque: 90, opacidad: 0.32, crecer: 1.12 },
    { desenfoque: 26, opacidad: 0.55, crecer: 1.0 },
  ];
  for (const capa of capas) {
    const w = base.ancho * capa.crecer;
    const h = base.alto * capa.crecer;
    ctx.save();
    ctx.shadowColor = `rgba(0, 0, 0, ${capa.opacidad})`;
    ctx.shadowBlur = capa.desenfoque;
    ctx.shadowOffsetX = ancho * 2;
    ctx.fillStyle = '#000';
    redondeado(ctx, (ancho - w) / 2 - ancho * 2, (alto - h) / 2, w, h, 24);
    ctx.fill();
    ctx.restore();
  }
  return new CanvasTexture(canvas);
}
