// Exporta los tableros del lienzo «Nueva imagen» como PNG y los reúne en un PDF para la entrega.
// Uso: node e2e/exportar-piezas.mjs CARPETA_DEL_LIENZO [CARPETA_DE_SALIDA]
import { chromium } from 'playwright-core';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const origen = resolve(process.argv[2] ?? '.');
const salida = resolve(process.argv[3] ?? 'docs/prototipo');

const navegador = await chromium.launch({ channel: 'chrome' });
for (const archivo of readdirSync(origen).filter((a) => a.endsWith('.dc.html')).sort()) {
  const fuente = readFileSync(join(origen, archivo), 'utf8');
  const cabeza = fuente.match(/<helmet>([\s\S]*?)<\/helmet>/)?.[1] ?? '';
  const cuerpo = fuente.match(/<\/helmet>([\s\S]*?)<\/x-dc>/)?.[1] ?? '';
  const { width, height } = JSON.parse(fuente.match(/data-props='([^']+)'/)[1]).$preview;
  const pagina = await navegador.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
  await pagina.setContent(`<!doctype html><html lang="es"><head><meta charset="utf-8">${cabeza}</head><body>${cuerpo}</body></html>`, { waitUntil: 'networkidle' });
  await pagina.evaluate(() => document.fonts.ready);
  const alto = await pagina.evaluate(() => document.documentElement.scrollHeight);
  const nombre = archivo.replace('.dc.html', '.png');
  await pagina.screenshot({ path: join(salida, nombre), fullPage: true });
  console.log(`${nombre}  ${width}×${height}${alto > height ? `  (el contenido mide ${alto}: se desborda)` : ''}`);
  await pagina.close();
}

// Un solo PDF con todo, en el orden de la entrega, para adjuntarlo al formulario.
const ORDEN = ['GuiaEstilo', 'PlantillaTarjeta', 'PantallaCotizacion', 'PantallaBandeja', 'PantallaCampanas', 'PiezaInstagram', 'PiezaHistoria', 'PiezaCorreo'];
const hojas = ORDEN.filter((nombre) => existsSync(join(salida, `${nombre}.png`)))
  .map((nombre) => `<section><img src="data:image/png;base64,${readFileSync(join(salida, `${nombre}.png`)).toString('base64')}" alt="${nombre}"></section>`)
  .join('');
const hoja = await navegador.newPage();
await hoja.setContent(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Carsystem CONNECT · Prototipo y piezas</title><style>
@page { size: 297mm 210mm; margin: 10mm }
body { margin: 0 }
section { height: 190mm; display: flex; align-items: center; justify-content: center; break-after: page }
section:last-child { break-after: auto }
img { max-width: 100%; max-height: 100%; border: 0.3mm solid #E5E5EA }
</style></head><body>${hojas}</body></html>`);
await hoja.pdf({ path: join(salida, 'Carsystem-CONNECT-prototipo.pdf'), preferCSSPageSize: true, printBackground: true });
console.log('Carsystem-CONNECT-prototipo.pdf');
await navegador.close();
