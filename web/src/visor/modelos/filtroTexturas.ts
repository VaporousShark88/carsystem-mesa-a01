// Arte de la marca Filtrex (ficticia, como el caso) para el filtro de aceite y el de combustible:
// azul petróleo con acentos amarillos. Se dibuja en un lienzo al abrir la vitrina.

import type { CanvasTexture } from 'three';
import { conFuentes, letra, lienzo, MONO, redondeado, SANS, texturaDeColor, type Pincel } from '../texturas';
import { ajustarEtiqueta, ajustarPerforado } from './revolucionPerfiles';

export const FILTREX = { azul: '#0b4f6c', amarillo: '#f2c230', tinta: '#082f42', claro: '#cfe3ee' } as const;

/** Sello de la marca: cuadro amarillo con una gota azul, la del aceite o la gasolina que se limpia. */
function sello(ctx: Pincel, x: number, y: number, lado: number) {
  ctx.fillStyle = FILTREX.amarillo;
  redondeado(ctx, x, y, lado, lado, lado * 0.24);
  ctx.fill();
  const cx = x + lado / 2;
  ctx.fillStyle = FILTREX.azul;
  ctx.beginPath();
  ctx.moveTo(cx, y + lado * 0.16);
  ctx.bezierCurveTo(cx + lado * 0.1, y + lado * 0.34, cx + lado * 0.3, y + lado * 0.5, cx + lado * 0.3, y + lado * 0.62);
  ctx.arc(cx, y + lado * 0.62, lado * 0.3, 0, Math.PI, false);
  ctx.bezierCurveTo(cx - lado * 0.3, y + lado * 0.5, cx - lado * 0.1, y + lado * 0.34, cx, y + lado * 0.16);
  ctx.fill();
  ctx.fillStyle = FILTREX.amarillo;
  ctx.beginPath();
  ctx.ellipse(cx - lado * 0.1, y + lado * 0.66, lado * 0.05, lado * 0.09, -0.4, 0, Math.PI * 2);
  ctx.fill();
}

/** Dibuja `dibujar` en x y en sus copias a un ancho de distancia: la etiqueta da la vuelta a la lata. */
function alrededor(ancho: number, dibujar: (x: number) => void) {
  for (const desplazamiento of [-ancho, 0, ancho]) dibujar(desplazamiento);
}

// ───────────────────────── Filtro de aceite ─────────────────────────

/** Ángulo (en vueltas) que mira hacia la cámara inicial del filtro de aceite. */
const FRENTE_ACEITE = 0.105;

function dibujarEtiquetaAceite(ctx: Pincel, ancho: number, alto: number) {
  ctx.fillStyle = FILTREX.azul;
  ctx.fillRect(0, 0, ancho, alto);

  // Filete superior y franja inferior con la leyenda repetida.
  ctx.fillStyle = FILTREX.amarillo;
  ctx.fillRect(0, 26, ancho, 7);
  ctx.fillRect(0, alto - 98, ancho, 62);
  ctx.fillStyle = FILTREX.tinta;
  letra(ctx, `760 30px ${SANS}`, 8);
  ctx.textBaseline = 'middle';
  // Un número entero de repeticiones para que la leyenda no se corte donde la etiqueta se une.
  const leyenda = 'FILTREX  ·  FILTRO DE ACEITE';
  const veces = Math.floor(ancho / (ctx.measureText(leyenda).width + 90));
  for (let i = 0; i < veces; i++) ctx.fillText(leyenda, (i * ancho) / veces + 20, alto - 66);
  ctx.textBaseline = 'alphabetic';

  const cx = FRENTE_ACEITE * ancho;
  alrededor(ancho, (d) => {
    const x = cx + d - 290;
    sello(ctx, x, 104, 100);
    ctx.fillStyle = '#ffffff';
    letra(ctx, `820 112px ${SANS}`, -3);
    ctx.fillText('FILTREX', x + 124, 196);
    ctx.fillStyle = FILTREX.claro;
    letra(ctx, `640 30px ${SANS}`, 6);
    ctx.fillText('FILTRO DE ACEITE', x + 4, 260);
    ctx.fillStyle = '#ffffff';
    letra(ctx, `500 46px ${MONO}`, 1);
    ctx.fillText('FX-O3416', x + 4, 330);
    ctx.fillStyle = FILTREX.amarillo;
    letra(ctx, `600 28px ${MONO}`, 1);
    ctx.fillText('3/4-16 UNF', x + 256, 328);
  });

  // Atrás, las instrucciones de instalación.
  const atras = (FRENTE_ACEITE + 0.5) * ancho;
  alrededor(ancho, (d) => {
    const x = atras + d - 280;
    ctx.fillStyle = '#ffffff';
    letra(ctx, `720 34px ${SANS}`, 6);
    ctx.fillText('INSTALACIÓN', x, 118);
    ctx.fillStyle = FILTREX.claro;
    letra(ctx, `500 30px ${SANS}`, 0);
    ctx.fillText('1. Lubrica el empaque con aceite limpio.', x, 176);
    ctx.fillText('2. Enrosca a mano hasta que el empaque toque.', x, 222);
    ctx.fillText('3. Aprieta 3/4 de vuelta más. Sin herramienta.', x, 268);
    ctx.fillStyle = FILTREX.amarillo;
    letra(ctx, `500 28px ${MONO}`, 1);
    ctx.fillText('FX-O3416 · ROSCA 3/4-16 UNF', x, 332);
  });
}

/** Hueco de un orificio de entrada: oscuro al centro y con el borde iluminado, para que se lea hondo. */
function dibujarHueco(ctx: Pincel, lado: number) {
  const degradado = ctx.createRadialGradient(lado / 2, lado / 2, lado * 0.05, lado / 2, lado / 2, lado / 2);
  degradado.addColorStop(0, '#0c0d0e');
  degradado.addColorStop(0.62, '#141517');
  degradado.addColorStop(0.86, '#3a3d41');
  degradado.addColorStop(1, '#6b7076');
  ctx.fillStyle = degradado;
  ctx.fillRect(0, 0, lado, lado);
}

/** Perforaciones del tubo central: blanco opaco, negro hueco (se usa como mapa de transparencia). */
function dibujarPerforacion(ctx: Pincel, lado: number) {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, lado, lado);
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(lado / 2, lado / 2, lado * 0.27, 0, Math.PI * 2);
  ctx.fill();
}

export interface TexturasAceite {
  etiqueta: CanvasTexture;
  hueco: CanvasTexture;
  perforacion: CanvasTexture;
  listas: Promise<void>;
}

export function texturasAceite(anisotropia: number): TexturasAceite {
  const etiqueta = lienzo(2048, 468);
  const hueco = lienzo(128, 128);
  const perforacion = lienzo(64, 64);
  const dibujar = () => dibujarEtiquetaAceite(etiqueta.ctx, 2048, 468);
  dibujar();
  dibujarHueco(hueco.ctx, 128);
  dibujarPerforacion(perforacion.ctx, 64);
  const texturas = {
    etiqueta: ajustarEtiqueta(texturaDeColor(etiqueta.canvas, anisotropia)),
    hueco: texturaDeColor(hueco.canvas, anisotropia),
    perforacion: ajustarPerforado(texturaDeColor(perforacion.canvas, anisotropia), 12, 9),
  };
  return { ...texturas, listas: conFuentes(dibujar, [texturas.etiqueta]) };
}

// ─────────────────────── Filtro de combustible ───────────────────────

/** Flecha de flujo que corre a lo largo de la lata, de la entrada a la salida. */
function flecha(ctx: Pincel, x0: number, x1: number, y: number, grueso: number) {
  const punta = grueso * 1.9;
  ctx.beginPath();
  ctx.moveTo(x0, y - grueso / 2);
  ctx.lineTo(x1 - punta, y - grueso / 2);
  ctx.lineTo(x1 - punta, y - grueso * 1.25);
  ctx.lineTo(x1, y);
  ctx.lineTo(x1 - punta, y + grueso * 1.25);
  ctx.lineTo(x1 - punta, y + grueso / 2);
  ctx.lineTo(x0, y + grueso / 2);
  ctx.closePath();
  ctx.fill();
}

/**
 * La etiqueta envuelve la lata acostada: el lienzo va alrededor (x) y a lo largo (y, de arriba hacia
 * abajo = de la salida a la entrada). El texto se gira para leerse a lo largo de la lata.
 */
function dibujarEtiquetaCombustible(ctx: Pincel, ancho: number, alto: number, frente: number) {
  ctx.fillStyle = FILTREX.azul;
  ctx.fillRect(0, 0, ancho, alto);
  ctx.fillStyle = FILTREX.amarillo;
  ctx.fillRect(0, 0, ancho, 14);
  ctx.fillRect(0, alto - 14, ancho, 14);

  const bloque = (cx: number, principal: boolean) => {
    ctx.save();
    ctx.translate(cx, alto / 2);
    ctx.rotate(-Math.PI / 2);
    // En este marco, x corre a lo largo de la lata (hacia la salida) e y hacia abajo de la lata.
    if (principal) {
      sello(ctx, -430, -250, 104);
      ctx.fillStyle = '#ffffff';
      letra(ctx, `820 116px ${SANS}`, -3);
      ctx.fillText('FILTREX', -306, -160);
      ctx.fillStyle = FILTREX.claro;
      letra(ctx, `640 32px ${SANS}`, 6);
      ctx.fillText('FILTRO DE COMBUSTIBLE', -428, -96);
      ctx.fillStyle = '#ffffff';
      letra(ctx, `500 48px ${MONO}`, 1);
      ctx.fillText('FX-C0710', -428, -30);
    }
    ctx.fillStyle = FILTREX.amarillo;
    flecha(ctx, -430, 430, principal ? 60 : -20, 34);
    ctx.fillStyle = '#ffffff';
    letra(ctx, `720 30px ${SANS}`, 6);
    ctx.textBaseline = 'top';
    ctx.fillText('ENTRADA', -430, principal ? 112 : 32);
    ctx.textAlign = 'right';
    ctx.fillText('SALIDA', 430, principal ? 112 : 32);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.restore();
  };
  alrededor(ancho, (d) => {
    bloque(frente * ancho + d, true);
    bloque((frente + 0.5) * ancho + d, false);
  });
}

export interface TexturasCombustible {
  etiqueta: CanvasTexture;
  perforacion: CanvasTexture;
  listas: Promise<void>;
}

/** `frente`: vuelta de la lata que mira a la cámara inicial. */
export function texturasCombustible(anisotropia: number, frente: number): TexturasCombustible {
  const etiqueta = lienzo(2048, 1000);
  const perforacion = lienzo(64, 64);
  const dibujar = () => dibujarEtiquetaCombustible(etiqueta.ctx, 2048, 1000, frente);
  dibujar();
  dibujarPerforacion(perforacion.ctx, 64);
  const texturas = {
    etiqueta: ajustarEtiqueta(texturaDeColor(etiqueta.canvas, anisotropia)),
    perforacion: ajustarPerforado(texturaDeColor(perforacion.canvas, anisotropia), 10, 12),
  };
  return { ...texturas, listas: conFuentes(dibujar, [texturas.etiqueta]) };
}
