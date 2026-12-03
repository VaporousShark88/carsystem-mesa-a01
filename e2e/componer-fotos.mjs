// Pone capturas reales de Carsystem CONNECT en las pantallas verdes de las fotos y las exporta para la web.
//
// Las fotos de docs/fotos/fuente/ son imágenes generadas con IA (personas ficticias) cuyas pantallas
// salieron en verde puro a propósito. Este script:
//   1. ubica cada pantalla verde y sus cuatro esquinas,
//   2. toma la captura de la pantalla que corresponde en la app que está corriendo,
//   3. la proyecta con su perspectiva y recorta el verde, para que marcos y manos queden delante,
//   4. exporta web/public/fotos/NOMBRE.webp (ancho original) y NOMBRE-800.webp.
//
// Uso, con la app corriendo sobre una copia de la base con datos ficticios (las capturas muestran
// nombres y correos de clientes: nunca deben salir datos reales en una foto publicada):
//   node e2e/componer-fotos.mjs [URL_BASE] [--revision=CARPETA] [--solo=01-portada,05-tablero]
// Las contraseñas de prueba se leen del .env y no se imprimen.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(path.join(RAIZ, 'package.json'))('playwright-core');

const argumentos = process.argv.slice(2);
const BASE = argumentos.find((a) => !a.startsWith('--')) ?? 'http://localhost:3000';
const REVISION = argumentos.find((a) => a.startsWith('--revision='))?.split('=')[1];
const SOLO = argumentos.find((a) => a.startsWith('--solo='))?.split('=')[1]?.split(',');
const FUENTE = path.join(RAIZ, 'docs/fotos/fuente');
const SALIDA = path.join(RAIZ, 'web/public/fotos');
mkdirSync(SALIDA, { recursive: true });
if (REVISION) mkdirSync(REVISION, { recursive: true });

const claves = {};
for (const linea of readFileSync(path.join(RAIZ, '.env'), 'utf8').split(/\r?\n/)) {
  const m = linea.match(/^CLAVE_(ASESOR|GERENCIA)=(.*)$/);
  if (m) claves[m[1].toLowerCase()] = m[2].trim().replace(/^["']|["']$/g, '');
}

/** Tamaños de pantalla reales: la captura se toma así y luego se proyecta sobre el verde. */
const DISPOSITIVOS = {
  telefono: { width: 390, height: 844, dpr: 2, movil: true },
  tableta: { width: 1180, height: 820, dpr: 1.5 },
  portatil: { width: 1280, height: 800, dpr: 1.5 },
  monitor: { width: 1440, height: 810, dpr: 1.5 },
};

const esperar = (p, ms = 500) => p.waitForTimeout(ms);

/**
 * Cada escena dice qué pantalla va en cada verde, de la más grande a la más pequeña.
 * `preparar` deja la página lista para la captura.
 */
const ESCENAS = [
  {
    nombre: '01-portada',
    pantallas: [{ dispositivo: 'telefono', preparar: (p, d) => irA(p, `/cotizacion/${d.respondidaParticular}`, 'heading') }],
  },
  {
    nombre: '02-particulares',
    pantallas: [{ dispositivo: 'telefono', preparar: (p) => irA(p, '/', 'heading') }],
  },
  {
    nombre: '03-talleres',
    pantallas: [
      {
        dispositivo: 'portatil',
        preparar: async (p) => {
          await irA(p, '/', 'heading');
          await p.getByRole('button', { name: /^Cotizar / }).first().waitFor();
          await p.locator('#resultados').evaluate((e) => window.scrollTo(0, e.getBoundingClientRect().top + window.scrollY - 24));
        },
      },
    ],
  },
  {
    nombre: '04-ingreso',
    pantallas: [{ dispositivo: 'monitor', rol: 'asesor', preparar: (p, d) => irA(p, `/app/bandeja/${d.pendiente}`, 'heading') }],
  },
  {
    nombre: '05-tablero',
    pantallas: [
      {
        dispositivo: 'monitor',
        rol: 'gerencia',
        // Las gráficas de antes y después: la mediana pasa de 4 horas a segundos frente al expediente.
        preparar: async (p) => {
          await irA(p, '/app/tablero', 'heading', 1500);
          await p.getByRole('heading', { name: 'Qué cambió y por qué importa' }).evaluate((e) => {
            const contenido = e.closest('main');
            contenido.scrollTop += e.getBoundingClientRect().top - contenido.getBoundingClientRect().top - 28;
          });
          await esperar(p, 600);
        },
      },
    ],
  },
  {
    nombre: '06-inventario',
    pantallas: [
      {
        dispositivo: 'tableta',
        rol: 'gerencia',
        preparar: async (p) => {
          await irA(p, '/app/cartera#inventario', 'heading', 1200);
          await p.getByRole('heading', { name: 'Inventario y pedidos' }).evaluate((e) => e.scrollIntoView({ block: 'start' }));
        },
      },
    ],
  },
  {
    nombre: '07-vitrina',
    pantallas: [{ dispositivo: 'tableta', preparar: abrirVitrina }],
  },
  {
    nombre: '08-cotizacion',
    pantallas: [{ dispositivo: 'telefono', preparar: (p, d) => irA(p, `/cotizacion/${d.respondidaTaller}`, 'heading') }],
  },
  { nombre: '09-entrega', pantallas: [] },
  {
    nombre: '10-ayuda',
    pantallas: [{ dispositivo: 'portatil', preparar: (p) => irA(p, '/ayuda', 'heading') }],
  },
  {
    nombre: '11-asesoria',
    pantallas: [
      { dispositivo: 'portatil', rol: 'asesor', preparar: (p, d) => irA(p, `/app/bandeja/${d.pendiente}`, 'heading') },
      { dispositivo: 'tableta', preparar: abrirVitrina },
    ],
  },
];

async function irA(p, ruta, rol = 'heading', pausa = 700) {
  await p.goto(BASE + ruta);
  await p.getByRole(rol).first().waitFor();
  await esperar(p, pausa);
}

async function abrirVitrina(p) {
  await irA(p, '/', 'heading');
  await p.getByRole('button', { name: 'Ver en 3D: Disco de freno ventilado' }).click();
  await p.getByRole('application', { name: /Modelo 3D/ }).waitFor();
  await p.locator('canvas').first().waitFor();
  await esperar(p, 2500);
}

// ---------- Geometría ----------

/** Homografía que lleva el rectángulo w×h a los cuatro puntos (sup. izq., sup. der., inf. der., inf. izq.). */
function matriz3d(w, h, destino) {
  const origen = [[0, 0], [w, 0], [w, h], [0, h]];
  const A = [];
  const b = [];
  origen.forEach(([x, y], i) => {
    const [u, v] = destino[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  });
  // Eliminación de Gauss con pivote parcial.
  for (let c = 0; c < 8; c += 1) {
    let pivote = c;
    for (let f = c + 1; f < 8; f += 1) if (Math.abs(A[f][c]) > Math.abs(A[pivote][c])) pivote = f;
    [A[c], A[pivote]] = [A[pivote], A[c]];
    [b[c], b[pivote]] = [b[pivote], b[c]];
    for (let f = 0; f < 8; f += 1) {
      if (f === c) continue;
      const k = A[f][c] / A[c][c];
      for (let j = c; j < 8; j += 1) A[f][j] -= k * A[c][j];
      b[f] -= k * b[c];
    }
  }
  const [a, bb, c, d, e, f, g, hh] = b.map((valor, i) => valor / A[i][i]);
  return `matrix3d(${a},${d},0,${g},${bb},${e},0,${hh},0,0,1,0,${c},${f},0,1)`;
}

/** Agranda el cuadrilátero desde su centro: la captura se mete bajo el marco y el recorte la ajusta. */
function agrandar(esquinas, pixeles) {
  const cx = esquinas.reduce((s, [x]) => s + x, 0) / 4;
  const cy = esquinas.reduce((s, [, y]) => s + y, 0) / 4;
  return esquinas.map(([x, y]) => {
    const dx = x - cx;
    const dy = y - cy;
    const largo = Math.hypot(dx, dy);
    return [x + (dx / largo) * pixeles, y + (dy / largo) * pixeles];
  });
}

const distancia = ([x0, y0], [x1, y1]) => Math.hypot(x1 - x0, y1 - y0);

// ---------- Lo que corre en el navegador ----------

/** Encuentra las pantallas verdes y devuelve la foto con el verde vuelto transparente. */
async function detectarYRecortar(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const lienzo = document.createElement('canvas');
  lienzo.width = W;
  lienzo.height = H;
  const g = lienzo.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const datos = g.getImageData(0, 0, W, H);
  const d = datos.data;
  const verdor = (i) => d[i * 4 + 1] - Math.max(d[i * 4], d[i * 4 + 2]);
  const esVerde = (i) => d[i * 4 + 1] > 120 && verdor(i) > 80;

  // Regiones verdes conectadas.
  const marca = new Int32Array(W * H);
  const regiones = [];
  const cola = new Int32Array(W * H);
  for (let inicio = 0; inicio < W * H; inicio += 1) {
    if (marca[inicio] || !esVerde(inicio)) continue;
    const id = regiones.length + 1;
    let cabeza = 0;
    let fin = 0;
    cola[fin++] = inicio;
    marca[inicio] = id;
    const r = { id, area: 0, minX: W, minY: H, maxX: 0, maxY: 0, sup: [Infinity], inf: [-Infinity], der: [-Infinity], izq: [Infinity] };
    while (cabeza < fin) {
      const i = cola[cabeza++];
      const x = i % W;
      const y = (i - x) / W;
      r.area += 1;
      if (x < r.minX) r.minX = x;
      if (x > r.maxX) r.maxX = x;
      if (y < r.minY) r.minY = y;
      if (y > r.maxY) r.maxY = y;
      // Esquinas: extremos en las diagonales.
      if (x + y < r.sup[0]) r.sup = [x + y, x, y];
      if (x + y > r.inf[0]) r.inf = [x + y, x, y];
      if (x - y > r.der[0]) r.der = [x - y, x, y];
      if (x - y < r.izq[0]) r.izq = [x - y, x, y];
      for (const j of [i - 1, i + 1, i - W, i + W]) {
        if (j < 0 || j >= W * H || marca[j]) continue;
        if ((j === i - 1 && x === 0) || (j === i + 1 && x === W - 1)) continue;
        if (esVerde(j)) {
          marca[j] = id;
          cola[fin++] = j;
        }
      }
    }
    regiones.push(r);
  }
  const pantallas = regiones
    .filter((r) => r.area > W * H * 0.003)
    .sort((a, b) => b.area - a.area)
    .map((r) => ({
      area: r.area,
      caja: [r.minX, r.minY, r.maxX, r.maxY],
      esquinas: [r.sup.slice(1), r.der.slice(1), r.inf.slice(1), r.izq.slice(1)],
    }));

  // Recorte suave del verde, solo alrededor de cada pantalla (en la foto puede haber plantas).
  const borde = 8;
  for (const { caja } of pantallas) {
    const [x0, y0, x1, y1] = [Math.max(0, caja[0] - borde), Math.max(0, caja[1] - borde), Math.min(W - 1, caja[2] + borde), Math.min(H - 1, caja[3] + borde)];
    for (let y = y0; y <= y1; y += 1) {
      for (let x = x0; x <= x1; x += 1) {
        const i = y * W + x;
        const k = verdor(i);
        if (k <= 20) continue;
        const alfa = 1 - Math.min(1, Math.max(0, (k - 20) / 80));
        // Quita el reflejo verde del borde.
        d[i * 4 + 1] = Math.max(d[i * 4], d[i * 4 + 2]);
        d[i * 4 + 3] = Math.round(alfa * 255);
      }
    }
  }
  g.putImageData(datos, 0, 0);
  return { W, H, pantallas, recortada: lienzo.toDataURL('image/png') };
}

/** Reduce una captura por mitades hasta el ancho pedido, para que la proyección no se vea dentada. */
async function reducir([src, ancho]) {
  const img = new Image();
  img.src = src;
  await img.decode();
  let lienzo = document.createElement('canvas');
  lienzo.width = img.naturalWidth;
  lienzo.height = img.naturalHeight;
  lienzo.getContext('2d').drawImage(img, 0, 0);
  while (lienzo.width / 2 >= ancho) {
    const menor = document.createElement('canvas');
    menor.width = Math.round(lienzo.width / 2);
    menor.height = Math.round(lienzo.height / 2);
    const g = menor.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(lienzo, 0, 0, menor.width, menor.height);
    lienzo = menor;
  }
  return { src: lienzo.toDataURL('image/png'), w: lienzo.width, h: lienzo.height };
}

/** Codifica la composición en WebP al ancho pedido. */
async function aWebp([src, ancho, calidad]) {
  const img = new Image();
  img.src = src;
  await img.decode();
  let lienzo = document.createElement('canvas');
  lienzo.width = img.naturalWidth;
  lienzo.height = img.naturalHeight;
  lienzo.getContext('2d').drawImage(img, 0, 0);
  while (lienzo.width > ancho) {
    const siguiente = Math.max(ancho, Math.round(lienzo.width / 2));
    const menor = document.createElement('canvas');
    menor.width = siguiente;
    menor.height = Math.round((lienzo.height * siguiente) / lienzo.width);
    const g = menor.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(lienzo, 0, 0, menor.width, menor.height);
    lienzo = menor;
  }
  const blob = await new Promise((listo) => lienzo.toBlob(listo, 'image/webp', calidad));
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let texto = '';
  for (let i = 0; i < bytes.length; i += 0x8000) texto += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { base64: btoa(texto), w: lienzo.width, h: lienzo.height };
}

// ---------- Principal ----------

const navegador = await chromium.launch({ channel: 'chrome' });
const errores = [];

async function datosDelCaso() {
  const contexto = await navegador.newContext();
  const ingreso = await contexto.request.post(`${BASE}/api/sesion`, { data: { usuario: 'asesor', clave: claves.asesor } });
  if (!ingreso.ok()) throw new Error(`No se pudo ingresar como asesor (${ingreso.status()}). ¿Está corriendo la app en ${BASE}?`);
  const lista = async (vista) => (await (await contexto.request.get(`${BASE}/api/bandeja?vista=${vista}`)).json()).solicitudes;
  const todas = [...(await lista('abiertas')), ...(await lista('cerradas'))];
  await contexto.close();
  const buscar = (condicion, que) => {
    const s = todas.find(condicion);
    if (!s) throw new Error(`Falta en la base una cotización ${que} para la captura.`);
    return s.codigo;
  };
  return {
    pendiente: buscar((s) => s.estado === 'pendiente_asesor', 'pendiente del asesor'),
    respondidaParticular: buscar((s) => s.estado === 'respondida' && s.tipoCliente === 'Particular', 'respondida a un particular'),
    respondidaTaller: buscar((s) => s.estado === 'respondida' && s.tipoCliente === 'Taller', 'respondida a un taller'),
  };
}

async function capturar(pantalla, datos) {
  const d = DISPOSITIVOS[pantalla.dispositivo];
  const contexto = await navegador.newContext({
    viewport: { width: d.width, height: d.height },
    deviceScaleFactor: d.dpr,
    isMobile: Boolean(d.movil),
    hasTouch: Boolean(d.movil),
    reducedMotion: 'reduce',
  });
  await contexto.addInitScript(() => localStorage.setItem('carsystem-tema', 'claro'));
  if (pantalla.rol) {
    const r = await contexto.request.post(`${BASE}/api/sesion`, { data: { usuario: pantalla.rol, clave: claves[pantalla.rol] } });
    if (!r.ok()) throw new Error(`No se pudo ingresar como ${pantalla.rol}: ${r.status()}`);
  }
  const p = await contexto.newPage();
  p.on('pageerror', (e) => errores.push(e.message));
  await pantalla.preparar(p, datos);
  const png = await p.screenshot();
  await contexto.close();
  return 'data:image/png;base64,' + png.toString('base64');
}

const datos = await datosDelCaso();
const taller = await navegador.newPage();

for (const escena of ESCENAS) {
  if (SOLO && !SOLO.includes(escena.nombre)) continue;
  const fuente = 'data:image/webp;base64,' + readFileSync(path.join(FUENTE, `${escena.nombre}.webp`)).toString('base64');
  const { W, H, pantallas, recortada } = await taller.evaluate(detectarYRecortar, fuente);
  if (pantallas.length !== escena.pantallas.length) {
    throw new Error(`${escena.nombre}: se esperaban ${escena.pantallas.length} pantallas verdes y se encontraron ${pantallas.length}.`);
  }

  const capas = [];
  for (const [i, pantalla] of escena.pantallas.entries()) {
    const esquinas = agrandar(pantallas[i].esquinas, 4);
    const ancho = Math.max(distancia(esquinas[0], esquinas[1]), distancia(esquinas[3], esquinas[2]));
    const captura = await capturar(pantalla, datos);
    const reducida = await taller.evaluate(reducir, [captura, Math.round(ancho * 1.4)]);
    capas.push({ ...reducida, transformacion: matriz3d(reducida.w, reducida.h, esquinas) });
    console.log(`${escena.nombre} · pantalla ${i + 1}: ${pantalla.dispositivo}, ${Math.round(ancho)} px de ancho en la foto`);
  }

  // Composición: capturas proyectadas abajo, foto recortada encima. Un brillo muy suave hace de vidrio.
  await taller.setViewportSize({ width: W, height: H });
  await taller.setContent(`<!doctype html><html><body style="margin:0">
    <div id="foto" style="position:relative;width:${W}px;height:${H}px;overflow:hidden;background:#000">
      ${capas
        .map(
          (c) => `<div style="position:absolute;left:0;top:0;width:${c.w}px;height:${c.h}px;transform-origin:0 0;transform:${c.transformacion}">
            <img src="${c.src}" style="display:block;width:100%;height:100%">
            <div style="position:absolute;inset:0;background:linear-gradient(118deg,rgb(255 255 255/.10),rgb(255 255 255/0) 42%),linear-gradient(0deg,rgb(0 0 0/.05),rgb(0 0 0/0) 40%)"></div>
          </div>`,
        )
        .join('')}
      <img src="${recortada}" style="position:absolute;inset:0;width:${W}px;height:${H}px">
    </div></body></html>`);
  await taller.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  const compuesta = 'data:image/png;base64,' + (await taller.locator('#foto').screenshot()).toString('base64');

  for (const [sufijo, ancho, calidad] of [['', W, 0.82], ['-800', 800, 0.8]]) {
    const { base64, w, h } = await taller.evaluate(aWebp, [compuesta, ancho, calidad]);
    const archivo = path.join(SALIDA, `${escena.nombre}${sufijo}.webp`);
    writeFileSync(archivo, Buffer.from(base64, 'base64'));
    console.log(`  → ${path.relative(RAIZ, archivo)} (${w}×${h}, ${Math.round((base64.length * 0.75) / 1024)} KB)`);
  }
  if (REVISION) writeFileSync(path.join(REVISION, `${escena.nombre}.png`), Buffer.from(compuesta.split(',')[1], 'base64'));
}

await navegador.close();
if (errores.length) console.log('Errores en las páginas:\n' + errores.join('\n'));
