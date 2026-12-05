// Dibuja las versiones en mapa de bits del símbolo de la marca:
//
//   web/public/correo/simbolo.png   encabezado de los correos (Gmail y Outlook no muestran SVG)
//   web/public/favicon.ico          respaldo del favicon para los navegadores que piden /favicon.ico
//
// Las dos llevan su propio fondo oscuro con las esquinas redondeadas dentro de la imagen (Outlook
// ignora border-radius) y los colores del tema oscuro, como apple-touch-icon.png: así se ven igual
// sobre fondo claro u oscuro. La geometría es la de web/public/insignia.svg y la de Insignia en Marca.tsx.
//
//   node scripts/iconos.mjs

import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const { chromium } = createRequire(`${raiz}package.json`)('playwright-core');

const svg = (lado) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="${lado}" height="${lado}">
  <rect width="48" height="48" rx="11" fill="#0b0b0f" />
  <g transform="translate(24 24) scale(0.7) translate(-24 -24)">
    <path d="M39 23.74A15 15 0 1 1 29.38 10" fill="none" stroke="#f2f4f5" stroke-width="7.5" />
    <g transform="rotate(325 24 24)">
      <line x1="24" y1="24" x2="39" y2="24" stroke="#ff5b1f" stroke-width="3.8" stroke-linecap="round" />
      <circle cx="39" cy="24" r="5" fill="#ff5b1f" />
    </g>
    <circle cx="24" cy="24" r="3.6" fill="#f2f4f5" />
  </g>
</svg>`;

const navegador = await chromium.launch({ channel: 'chrome' });
const pagina = await navegador.newPage();

async function png(lado) {
  await pagina.setViewportSize({ width: lado, height: lado });
  await pagina.setContent(`<body style="margin:0;background:transparent">${svg(lado)}</body>`);
  return pagina.locator('svg').screenshot({ omitBackground: true });
}

/** Un .ico con PNG adentro: cabecera, una entrada de 16 bytes por tamaño y las imágenes. */
function ico(imagenes) {
  const cabecera = Buffer.alloc(6);
  cabecera.writeUInt16LE(0, 0);
  cabecera.writeUInt16LE(1, 2);
  cabecera.writeUInt16LE(imagenes.length, 4);
  let desplazamiento = 6 + 16 * imagenes.length;
  const entradas = imagenes.map(({ lado, datos }) => {
    const entrada = Buffer.alloc(16);
    entrada.writeUInt8(lado >= 256 ? 0 : lado, 0);
    entrada.writeUInt8(lado >= 256 ? 0 : lado, 1);
    entrada.writeUInt16LE(1, 4);
    entrada.writeUInt16LE(32, 6);
    entrada.writeUInt32LE(datos.length, 8);
    entrada.writeUInt32LE(desplazamiento, 12);
    desplazamiento += datos.length;
    return entrada;
  });
  return Buffer.concat([cabecera, ...entradas, ...imagenes.map((imagen) => imagen.datos)]);
}

// Correo: 32 px en pantalla, a 3x para pantallas densas.
mkdirSync(`${raiz}web/public/correo`, { recursive: true });
writeFileSync(`${raiz}web/public/correo/simbolo.png`, await png(96));
console.log('  web/public/correo/simbolo.png (96×96)');

const tamanos = [16, 32, 48];
const imagenes = [];
for (const lado of tamanos) imagenes.push({ lado, datos: await png(lado) });
writeFileSync(`${raiz}web/public/favicon.ico`, ico(imagenes));
console.log(`  web/public/favicon.ico (${tamanos.join(', ')} px)`);

await navegador.close();
