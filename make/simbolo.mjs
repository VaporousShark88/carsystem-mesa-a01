// Dibuja el símbolo de la marca para los correos: web/public/correo/simbolo.png.
//
// Gmail y Outlook no muestran SVG, así que el correo enlaza un PNG publicado en el sitio. Lleva su
// propio fondo oscuro con las esquinas redondeadas dentro de la imagen (Outlook ignora
// border-radius) y los colores del tema oscuro, como el ícono del iPhone: así se ve igual si el
// cliente de correo invierte los colores. La geometría es la de web/public/icono.svg.
//
//   node make/simbolo.mjs

import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const { chromium } = createRequire(`${raiz}package.json`)('playwright-core');

/** 32 px en el correo, a 3x para pantallas densas. */
const LADO = 96;
const destino = `${raiz}web/public/correo/simbolo.png`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="${LADO}" height="${LADO}">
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

mkdirSync(`${raiz}web/public/correo`, { recursive: true });
const navegador = await chromium.launch({ channel: 'chrome' });
const pagina = await navegador.newPage({ viewport: { width: LADO, height: LADO } });
await pagina.setContent(`<body style="margin:0;background:transparent">${svg}</body>`);
await pagina.locator('svg').screenshot({ path: destino, omitBackground: true });
await navegador.close();
console.log(`  web/public/correo/simbolo.png (${LADO}×${LADO})`);
