// Auditoría automática de la interfaz en un navegador real.
//
// Recorre cada pantalla en los dos temas y en dos anchos (escritorio y teléfono) y comprueba:
//   - accesibilidad con axe-core (WCAG 2.0, 2.1 y 2.2, niveles A y AA), incluido el contraste;
//   - que nada se desborde hacia los lados;
//   - en teléfono, que cada control mida al menos 44 × 44 px.
//
// Uso (con la aplicación corriendo: `npm run dev` o `npm start`):
//   node e2e/auditoria.mjs [url-base] [carpeta-de-capturas]
//
// Usa el Edge o el Chrome ya instalado en el equipo; no descarga navegadores.
// Las contraseñas de los usuarios de prueba se leen de .env y no se imprimen.

import { AxeBuilder } from '@axe-core/playwright';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const BASE = process.argv[2] ?? 'http://localhost:5173';
const CAPTURAS = process.argv[3] ?? null;
const RAIZ = path.resolve(import.meta.dirname, '..');

function claves() {
  const archivo = path.join(RAIZ, '.env');
  const resultado = {};
  if (!existsSync(archivo)) return resultado;
  for (const linea of readFileSync(archivo, 'utf8').split(/\r?\n/)) {
    const [, nombre, valor] = /^CLAVE_(CLIENTE|ASESOR|GERENCIA)=(.*)$/.exec(linea) ?? [];
    if (nombre && valor) resultado[nombre.toLowerCase()] = valor.trim();
  }
  return resultado;
}

const CLAVES = claves();

/** Código de una cotización para revisar la página que llega por correo. Se asigna al iniciar sesión. */
let CODIGO = 'CS-222222';
const TAMANOS = [
  { nombre: 'escritorio', viewport: { width: 1440, height: 900 }, tactil: false },
  { nombre: 'telefono', viewport: { width: 390, height: 844 }, tactil: true },
];
const TEMAS = ['claro', 'oscuro'];

/** Inicia sesión una sola vez por rol (por la API) y devuelve las cookies para reutilizarlas. */
async function sesionDe(navegador, rol) {
  const contexto = await navegador.newContext();
  const respuesta = await contexto.request.post(`${BASE}/api/sesion`, { data: { usuario: rol, clave: CLAVES[rol] } });
  if (!respuesta.ok()) throw new Error(`No se pudo iniciar sesión como ${rol}: ${respuesta.status()}`);
  const estado = await contexto.storageState();
  await contexto.close();
  return estado;
}

/** Abre la vitrina 3D de un repuesto y espera el lienzo (o el aviso de que no hay WebGL). */
async function abrirVitrina(p, producto = 'Batería 12V 60Ah') {
  await p.goto(BASE);
  await p.getByRole('button', { name: `Ver en 3D: ${producto}` }).click();
  await p.getByRole('heading', { level: 2, name: producto }).waitFor();
  await p.locator('dialog canvas').or(p.getByText('Este navegador no puede mostrar el modelo 3D.')).first().waitFor();
  await p.waitForTimeout(1200);
}

// Cada escena deja la página en un estado que vale la pena revisar.
const ESCENAS = [
  { nombre: 'catalogo', preparar: async (p) => { await p.goto(BASE); await p.getByRole('heading', { level: 3 }).first().waitFor(); } },
  {
    nombre: 'catalogo-vehiculo',
    preparar: async (p) => {
      await p.goto(BASE);
      await p.getByText('Mazda', { exact: true }).click();
      await p.getByText('Mazda 3', { exact: true }).click();
      await p.getByText('2017', { exact: true }).click();
      await p.getByRole('heading', { name: /repuestos? para tu Mazda 3 2017/ }).waitFor();
    },
  },
  {
    nombre: 'cotizacion-con-errores',
    preparar: async (p) => {
      await p.goto(BASE);
      await p.getByRole('button', { name: /^Cotizar / }).first().click();
      await p.getByRole('button', { name: 'Recibir mi cotización' }).click();
      await p.getByText('Indica si eres taller o particular.').waitFor();
    },
  },
  {
    nombre: 'cotizacion-sin-existencias',
    preparar: async (p) => {
      await p.goto(BASE);
      await p.getByRole('button', { name: /^Cotizar / }).first().click();
      const asesor = p.getByText('Te responde un asesor.', { exact: false });
      const agregar = p.getByRole('button', { name: 'Agregar una unidad' });
      while (!(await asesor.isVisible()) && (await agregar.isEnabled())) await agregar.click();
      await p.getByLabel(/Mensaje para el asesor/).fill('La necesito para hoy, tengo un carro varado.');
    },
  },
  {
    nombre: 'asistente',
    preparar: async (p) => {
      await p.goto(BASE);
      await p.getByRole('button', { name: 'Abrir el asesor virtual' }).click();
      await p.getByRole('dialog', { name: 'Asesor virtual de Carsystem' }).waitFor();
      await p.getByLabel('Escribe tu pregunta').fill('Quiero cotizar 2 filtros de aceite');
      await p.keyboard.press('Enter');
      await p.getByRole('button', { name: 'Abrir la cotización' }).waitFor();
      await p.waitForTimeout(500);
    },
  },
  {
    nombre: 'vitrina-3d',
    preparar: async (p) => {
      await abrirVitrina(p);
    },
  },
  {
    nombre: 'vitrina-3d-por-dentro',
    preparar: async (p) => {
      await abrirVitrina(p);
      const interruptor = p.getByRole('switch', { name: /Ver por dentro/ });
      // Sin WebGL el visor muestra la ficha sola y el interruptor queda deshabilitado.
      if (await interruptor.isEnabled()) {
        await p.getByRole('button', { name: 'Seis celdas' }).click();
        await p.waitForTimeout(1500);
      }
    },
  },
  {
    // Otro repuesto, con el interruptor de otra clase: los textos de cada ficha cambian de largo.
    nombre: 'vitrina-3d-distribucion',
    preparar: async (p) => {
      await abrirVitrina(p, 'Kit de distribución');
      const interruptor = p.getByRole('switch', { name: /Ver en el motor/ });
      if (await interruptor.isEnabled()) {
        await interruptor.click();
        await p.getByRole('button', { name: 'Tensor' }).click();
        await p.waitForTimeout(1500);
      }
    },
  },
  {
    nombre: 'cotizacion-por-codigo',
    preparar: async (p) => {
      await p.goto(`${BASE}/cotizacion/${CODIGO}`);
      await p.getByRole('heading', { level: 1 }).waitFor();
      await p.getByText(CODIGO).first().waitFor();
    },
  },
  {
    nombre: 'cotizacion-no-encontrada',
    preparar: async (p) => {
      await p.goto(`${BASE}/cotizacion/CS-222222`);
      await p.getByRole('heading', { name: 'No encontramos esa cotización.' }).waitFor();
    },
  },
  {
    nombre: 'baja-enlace-invalido',
    preparar: async (p) => {
      await p.goto(`${BASE}/baja/AAAAAAAAAAAAAAAAAAAAAA`);
      await p.getByRole('heading', { name: 'No pudimos abrir este enlace.' }).waitFor();
    },
  },
  {
    nombre: 'ingreso-con-error',
    preparar: async (p) => {
      await p.goto(`${BASE}/ingresar`);
      await p.getByLabel('Usuario').fill('asesor');
      await p.getByLabel('Contraseña', { exact: true }).fill('clave-equivocada');
      await p.getByRole('button', { name: 'Ingresar' }).click();
      await p.getByRole('alert').waitFor();
    },
  },
  { nombre: 'bandeja', rol: 'asesor', preparar: async (p) => { await p.goto(`${BASE}/app/bandeja`); await p.getByRole('heading', { name: 'Bandeja' }).waitFor(); await p.locator('a[href^="/app/bandeja/"]').first().waitFor(); } },
  {
    nombre: 'bandeja-detalle',
    rol: 'asesor',
    preparar: async (p) => {
      await p.goto(`${BASE}/app/bandeja`);
      await p.locator('a[href^="/app/bandeja/"]').first().click();
      await p.getByRole('heading', { name: '¿Cómo terminó?' }).or(p.getByText('Se perdió por')).or(p.getByText('Total cotizado')).first().waitFor();
    },
  },
  {
    // Una solicitud del asesor ya cerrada conserva la urgencia y el borrador de la IA.
    nombre: 'bandeja-cerrada-con-ia',
    rol: 'asesor',
    preparar: async (p) => {
      await p.goto(`${BASE}/app/bandeja`);
      await p.getByRole('button', { name: 'Cerradas' }).click();
      const enlaces = p.locator('a[href^="/app/bandeja/"]');
      await enlaces.first().waitFor();
      const propuesta = p.getByRole('heading', { name: 'Lo que propuso la IA' });
      for (let i = 0; i < (await enlaces.count()); i++) {
        await enlaces.nth(i).click();
        if (await propuesta.waitFor({ timeout: 3000 }).then(() => true, () => false)) return;
      }
      throw new Error('No hay una solicitud del asesor cerrada para revisar.');
    },
  },
  {
    nombre: 'precios-gerencia',
    rol: 'gerencia',
    preparar: async (p) => {
      await p.goto(`${BASE}/app/precios`);
      await p.getByRole('button', { name: /^Cambiar el precio de / }).first().click();
      await p.getByLabel('Nuevo precio de lista').waitFor();
    },
  },
  { nombre: 'precios-asesor', rol: 'asesor', preparar: async (p) => { await p.goto(`${BASE}/app/precios`); await p.getByRole('table').waitFor(); } },
  {
    nombre: 'tablero',
    rol: 'gerencia',
    preparar: async (p) => {
      await p.goto(`${BASE}/app/tablero`);
      await p.getByRole('heading', { name: 'Todos los indicadores frente a línea base y meta' }).waitFor();
      await p.getByText('Cada $100 cotizados', { exact: true }).waitFor();
      await p.getByText(/Pruébalo: abre un enlace/).waitFor();
    },
  },
  // Las otras dos vistas de los indicadores y las variaciones de las últimas tarjetas.
  ...['Red', 'Barras'].map((vista) => ({
    nombre: `tablero-${vista.toLowerCase()}`,
    rol: 'gerencia',
    preparar: async (p) => {
      await p.goto(`${BASE}/app/tablero`);
      await p.getByRole('group', { name: 'Cómo ver los indicadores' }).getByRole('button', { name: vista }).click();
      await p.getByText('Cumplen la meta hoy').waitFor();
      await p.waitForTimeout(600);
    },
  })),
  {
    nombre: 'tablero-variaciones',
    rol: 'gerencia',
    preparar: async (p) => {
      await p.goto(`${BASE}/app/tablero`);
      await p.getByRole('heading', { name: 'Todos los indicadores frente a línea base y meta' }).waitFor();
      for (const [grupo, opcion] of [['Vista del embudo', 'Conversión'], ['Vista de los motivos', 'Proporción'], ['Vista de los canales', 'Red']]) {
        await p.getByRole('group', { name: grupo }).getByRole('button', { name: opcion }).click();
      }
      await p.waitForTimeout(600);
    },
  },
  { nombre: 'auditoria', rol: 'gerencia', preparar: async (p) => { await p.goto(`${BASE}/app/auditoria`); await p.getByRole('heading', { name: 'Auditoría' }).waitFor(); await p.waitForTimeout(400); } },
  // Ganancias y pérdidas: el MVP frente al expediente y cada cierre con su resultado.
  {
    nombre: 'auditoria-resultados',
    rol: 'gerencia',
    preparar: async (p) => {
      await p.goto(`${BASE}/app/auditoria?vista=resultados`);
      await p.getByRole('heading', { name: 'Cada cierre' }).waitFor();
      await p.waitForTimeout(400);
    },
  },
  { nombre: 'campanas', rol: 'gerencia', preparar: async (p) => { await p.goto(`${BASE}/app/campanas`); await p.getByRole('heading', { name: 'Enlaces con código' }).waitFor(); } },
  { nombre: 'cartera', rol: 'gerencia', preparar: async (p) => { await p.goto(`${BASE}/app/cartera`); await p.getByRole('heading', { name: 'Inventario y pedidos' }).waitFor(); } },
  // Pedido al proveedor: el formulario de la fila más urgente, abierto sin enviarlo.
  {
    nombre: 'cartera-pedido',
    rol: 'gerencia',
    preparar: async (p) => {
      await p.goto(`${BASE}/app/cartera#inventario`);
      await p.getByRole('heading', { name: 'Inventario y pedidos' }).waitFor();
      await p.getByRole('region', { name: 'Inventario y pedidos' }).getByRole('button').first().click();
      await p.getByRole('button', { name: /^Registrar (pedido|llegada)$/ }).waitFor();
      await p.waitForTimeout(400);
    },
  },
  // La campana de gerencia con el panel de lo que toca pedir.
  {
    nombre: 'avisos-inventario',
    rol: 'gerencia',
    preparar: async (p) => {
      await p.goto(`${BASE}/app/tablero`);
      await p.getByRole('button', { name: /^Inventario (\d+ avisos?|sin avisos)$/ }).click();
      await p.getByRole('dialog', { name: 'Inventario' }).getByRole('link', { name: 'Ver todo el inventario' }).waitFor();
      await p.waitForTimeout(400);
    },
  },
  {
    nombre: 'ayuda',
    preparar: async (p) => {
      await p.goto(`${BASE}/ayuda`);
      await p.locator('summary').first().waitFor();
      await p.locator('summary').first().click();
    },
  },
  {
    nombre: 'nosotros',
    preparar: async (p) => {
      await p.goto(`${BASE}/nosotros`);
      await p.getByRole('heading', { level: 1 }).waitFor();
    },
  },
  {
    nombre: 'privacidad',
    preparar: async (p) => {
      await p.goto(`${BASE}/privacidad`);
      await p.getByRole('heading', { level: 1 }).waitFor();
    },
  },
  {
    nombre: 'menu-publico',
    preparar: async (p) => {
      await p.goto(`${BASE}/nosotros`);
      const menu = p.getByRole('button', { name: 'Abrir el menú' });
      // En el escritorio el menú está siempre a la vista: no hay botón que abrir.
      if (await menu.isVisible()) {
        await menu.click();
        await p.getByRole('link', { name: 'Preguntas frecuentes' }).first().waitFor();
      }
    },
  },
  {
    nombre: 'ayuda-sin-resultados',
    preparar: async (p) => {
      await p.goto(`${BASE}/ayuda`);
      await p.getByRole('searchbox').fill('zzzz');
      await p.getByText('No encontramos nada sobre').waitFor();
    },
  },
  { nombre: 'mis-cotizaciones', rol: 'cliente', preparar: async (p) => { await p.goto(`${BASE}/app/mis-cotizaciones`); await p.getByRole('heading', { name: 'Mis cotizaciones' }).waitFor(); await p.waitForTimeout(400); } },
];

/** Controles visibles que miden menos de 44 px en alguna dimensión (se excluyen los enlaces dentro de un párrafo). */
function controlesPequenos() {
  const pequenos = [];
  for (const elemento of document.querySelectorAll('a[href], button, select, textarea, input:not([type="hidden"])')) {
    const objetivo = elemento.matches('input.sr-only') ? elemento.closest('label') : elemento;
    if (!objetivo || objetivo.closest('[inert]') || objetivo.closest('p, li > span')?.contains(objetivo) && objetivo.tagName === 'A') continue;
    const caja = objetivo.getBoundingClientRect();
    if (caja.width === 0 || caja.height === 0) continue;
    const estilo = getComputedStyle(objetivo);
    if (estilo.visibility === 'hidden' || estilo.display === 'none') continue;
    if (objetivo.classList.contains('sr-only')) continue;
    if (caja.width < 43.5 || caja.height < 43.5) {
      const nombre = (objetivo.getAttribute('aria-label') ?? objetivo.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
      pequenos.push(`${objetivo.tagName.toLowerCase()} «${nombre}» ${Math.round(caja.width)}×${Math.round(caja.height)}`);
    }
  }
  return [...new Set(pequenos)];
}

const navegador = await chromium.launch({ channel: existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe') ? 'msedge' : 'chrome' });
const SESIONES = {};
for (const rol of Object.keys(CLAVES)) SESIONES[rol] = await sesionDe(navegador, rol);

// La página pública de una cotización se revisa con una que ya exista: así la auditoría no envía correos.
if (SESIONES.asesor) {
  const contexto = await navegador.newContext({ storageState: SESIONES.asesor });
  for (const vista of ['abiertas', 'cerradas']) {
    const respuesta = await contexto.request.get(`${BASE}/api/bandeja?vista=${vista}`);
    const { solicitudes } = respuesta.ok() ? await respuesta.json() : { solicitudes: [] };
    const conPrecio = solicitudes.find((solicitud) => solicitud.total !== null) ?? solicitudes[0];
    if (conPrecio) {
      CODIGO = conPrecio.codigo;
      break;
    }
  }
  await contexto.close();
}
const hallazgos = [];
let revisadas = 0;
let omitidas = 0;

for (const tamano of TAMANOS) {
  for (const tema of TEMAS) {
    const sesiones = new Map();
    for (const escena of ESCENAS) {
      if (escena.rol && !CLAVES[escena.rol]) {
        omitidas += 1;
        continue;
      }
      // Un contexto por rol: la sesión se reutiliza entre escenas del mismo rol.
      const clave = escena.rol ?? 'publico';
      if (!sesiones.has(clave)) {
        const contexto = await navegador.newContext({
          viewport: tamano.viewport,
          hasTouch: tamano.tactil,
          isMobile: tamano.tactil,
          locale: 'es-CO',
          storageState: escena.rol ? SESIONES[escena.rol] : undefined,
        });
        // La presentación del loader (primera carga de la pestaña) taparía la página: se da por vista.
        await contexto.addInitScript((elegido) => {
          localStorage.setItem('carsystem-tema', elegido);
          sessionStorage.setItem('carsystem-carga', 'vista');
        }, tema);
        const pagina = await contexto.newPage();
        pagina.setDefaultTimeout(12_000);
        sesiones.set(clave, { contexto, pagina });
      }
      const { pagina } = sesiones.get(clave);
      const donde = `${escena.nombre} · ${tema} · ${tamano.nombre}`;
      try {
        await escena.preparar(pagina);
        // Se espera a que terminen las animaciones de entrada: a mitad de camino el contraste se mide mal.
        await pagina.waitForTimeout(900);
        revisadas += 1;

        const axe = await new AxeBuilder({ page: pagina }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
        for (const violacion of axe.violations) {
          const ejemplo = violacion.nodes[0];
          hallazgos.push(`[accesibilidad] ${donde}: ${violacion.id} (${violacion.nodes.length}) ${ejemplo?.target?.join(' ') ?? ''} — ${ejemplo?.failureSummary?.split('\n')[1]?.trim() ?? violacion.help}`);
        }

        const desborde = await pagina.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        if (desborde > 1) hallazgos.push(`[desborde] ${donde}: la página se pasa ${desborde}px hacia el lado`);

        if (tamano.tactil) {
          for (const control of await pagina.evaluate(controlesPequenos)) hallazgos.push(`[tactil] ${donde}: ${control}`);
        }

        if (CAPTURAS) {
          mkdirSync(CAPTURAS, { recursive: true });
          await pagina.screenshot({ path: path.join(CAPTURAS, `${escena.nombre}-${tema}-${tamano.nombre}.png`) });
        }
      } catch (error) {
        hallazgos.push(`[no se pudo revisar] ${donde}: ${String(error.message).split('\n')[0]}`);
      }
    }
    for (const { contexto } of sesiones.values()) await contexto.close();
  }
}
await navegador.close();

const unicos = [...new Set(hallazgos)];
console.log(`Escenas revisadas: ${revisadas}${omitidas ? ` (omitidas por falta de contraseña en .env: ${omitidas})` : ''}`);
console.log(unicos.length === 0 ? 'Sin hallazgos.' : `Hallazgos: ${unicos.length}\n${unicos.join('\n')}`);
process.exit(unicos.length === 0 ? 0 : 1);
