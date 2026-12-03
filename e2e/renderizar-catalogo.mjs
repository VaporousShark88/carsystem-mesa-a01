// Fotos de estudio del catálogo, sacadas de los modelos 3D de la vitrina.
//
// Abre la vitrina de cada repuesto en la app que está corriendo, deja solo el lienzo con fondo
// transparente y lo captura desde la vista inicial del modelo, con su sombra. Después recorta el
// aire sobrante y exporta dos tamaños a web/public/repuestos/, uno por tema:
//   SKU.webp       720×480, para las tarjetas del catálogo (SKU-oscuro.webp en el tema oscuro)
//   SKU-160.webp   160×160, miniatura para las tablas internas (SKU-oscuro-160.webp)
// No usa la base de datos más allá del catálogo público.
//
// Uso, con la app corriendo:
//   node e2e/renderizar-catalogo.mjs [URL_BASE] [--revision=CARPETA] [--solo=FR-102,EL-401]
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(path.join(RAIZ, 'package.json'))('playwright-core');

const argumentos = process.argv.slice(2);
const BASE = argumentos.find((a) => !a.startsWith('--')) ?? 'http://localhost:3000';
const REVISION = argumentos.find((a) => a.startsWith('--revision='))?.split('=')[1];
const SOLO = argumentos.find((a) => a.startsWith('--solo='))?.split('=')[1]?.split(',');
const SALIDA = path.join(RAIZ, 'web/public/repuestos');
mkdirSync(SALIDA, { recursive: true });
if (REVISION) mkdirSync(REVISION, { recursive: true });

/** Cada tema tiene sus luces en la vitrina: en el oscuro, una luz de contorno separa el repuesto del fondo. */
const TEMAS = [
  { nombre: 'claro', sufijo: '' },
  { nombre: 'oscuro', sufijo: '-oscuro' },
];

/**
 * Formatos de salida: ancho, alto, aire alrededor del repuesto (fracción de cada lado) y desde qué
 * opacidad cuenta un píxel para el encuadre. En la miniatura, la sombra tenue no cuenta: el repuesto
 * se ve más grande.
 */
const FORMATOS = [
  { sufijo: '', ancho: 720, alto: 480, aire: 0.09, umbral: 10, calidad: 0.86 },
  { sufijo: '-160', ancho: 160, alto: 160, aire: 0.06, umbral: 90, calidad: 0.84 },
];

/** Deja visible solo el lienzo del visor, sobre fondo transparente. */
const AISLAR = `
  html, body, dialog.vitrina, .escenario-3d { background: transparent !important; box-shadow: none !important; }
  dialog.vitrina::backdrop { background: transparent !important; }
  body * { visibility: hidden !important; }
  .escenario-3d canvas { visibility: visible !important; }
`;

/** Recorta el aire transparente y centra el repuesto en el formato pedido. */
async function encuadrar(pagina, captura, formato) {
  const datos = await pagina.evaluate(
    async ({ src, ancho, alto, aire, umbral, calidad }) => {
      const imagen = new Image();
      imagen.src = src;
      await imagen.decode();
      const lienzo = document.createElement('canvas');
      lienzo.width = imagen.naturalWidth;
      lienzo.height = imagen.naturalHeight;
      const ctx = lienzo.getContext('2d');
      ctx.drawImage(imagen, 0, 0);
      const { data, width, height } = ctx.getImageData(0, 0, lienzo.width, lienzo.height);
      // Caja del repuesto: lo que pasa del umbral de opacidad.
      let x0 = width;
      let y0 = height;
      let x1 = -1;
      let y1 = -1;
      for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
          if (data[(y * width + x) * 4 + 3] > umbral) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
        }
      }
      if (x1 < 0) throw new Error('La captura quedó vacía');
      const w = x1 - x0 + 1;
      const h = y1 - y0 + 1;
      const escala = Math.min((ancho * (1 - aire * 2)) / w, (alto * (1 - aire * 2)) / h);
      // Se reduce a la mitad por pasos (un solo salto grande deja el borde dentado) y se dibuja la
      // captura entera: así la cola de la sombra sigue hasta el borde en vez de cortarse en la caja.
      let fuente = lienzo;
      while (fuente.width / 2 > width * escala) {
        const paso = document.createElement('canvas');
        paso.width = Math.ceil(fuente.width / 2);
        paso.height = Math.ceil(fuente.height / 2);
        const c = paso.getContext('2d');
        c.imageSmoothingQuality = 'high';
        c.drawImage(fuente, 0, 0, paso.width, paso.height);
        fuente = paso;
      }
      const salida = document.createElement('canvas');
      salida.width = ancho;
      salida.height = alto;
      const destino = salida.getContext('2d');
      destino.imageSmoothingQuality = 'high';
      const x = (ancho - w * escala) / 2 - x0 * escala;
      const y = (alto - h * escala) / 2 - y0 * escala;
      destino.drawImage(fuente, x, y, width * escala, height * escala);
      const blob = await new Promise((r) => salida.toBlob(r, 'image/webp', calidad));
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binario = '';
      for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(binario);
    },
    { src: `data:image/png;base64,${captura.toString('base64')}`, ...formato },
  );
  return Buffer.from(datos, 'base64');
}

const navegador = await chromium.launch({ channel: 'chrome' });
try {
  for (const tema of TEMAS) {
    const contexto = await navegador.newContext({
      viewport: { width: 1500, height: 1000 },
      deviceScaleFactor: 2,
      reducedMotion: 'reduce',
      colorScheme: tema.nombre === 'oscuro' ? 'dark' : 'light',
    });
    // El tema de la vitrina cambia las luces; la presentación de la marca taparía la página.
    await contexto.addInitScript((nombre) => {
      localStorage.setItem('carsystem-tema', nombre);
      sessionStorage.setItem('carsystem-carga', 'vista');
    }, tema.nombre);
    const pagina = await contexto.newPage();
    await pagina.goto(BASE + '/');
    await pagina.getByRole('heading').first().waitFor();

    const tarjetas = pagina.locator('li').filter({ has: pagina.getByRole('button', { name: /^Ver en 3D: / }) });
    await tarjetas.first().waitFor();
    const lista = [];
    for (const tarjeta of await tarjetas.all()) {
      const sku = (await tarjeta.locator('.font-mono').first().textContent())?.trim();
      const boton = await tarjeta.getByRole('button', { name: /^Ver en 3D: / }).getAttribute('aria-label');
      if (sku && (!SOLO || SOLO.includes(sku))) lista.push({ sku, boton });
    }
    if (!lista.length) throw new Error('No encontré repuestos con modelo 3D en el catálogo');

    for (const { sku, boton } of lista) {
      await pagina.getByRole('button', { name: boton, exact: true }).click();
      await pagina.getByRole('application', { name: /Modelo 3D/ }).waitFor();
      const lienzo = pagina.locator('.escenario-3d canvas');
      await lienzo.waitFor();
      const estilo = await pagina.addStyleTag({ content: AISLAR });
      // El lienzo aparece con un fundido de 500 ms y dibuja solo cuando algo cambia.
      await pagina.waitForTimeout(1500);
      const captura = await lienzo.screenshot({ omitBackground: true, animations: 'disabled' });
      if (REVISION) writeFileSync(path.join(REVISION, `${sku}${tema.sufijo}.png`), captura);
      for (const formato of FORMATOS) {
        const archivo = path.join(SALIDA, `${sku}${tema.sufijo}${formato.sufijo}.webp`);
        const webp = await encuadrar(pagina, captura, formato);
        writeFileSync(archivo, webp);
        console.log(`${path.relative(RAIZ, archivo)}  ${(webp.length / 1024).toFixed(1)} KB`);
      }
      await estilo.evaluate((nodo) => nodo.remove());
      await pagina.keyboard.press('Escape');
      await pagina.locator('dialog.vitrina').waitFor({ state: 'detached' }).catch(() => undefined);
      await pagina.waitForTimeout(300);
    }
    await contexto.close();
  }
} finally {
  await navegador.close();
}
