import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parse } from 'csv-parse/sync';
import request from 'supertest';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Cartera, EntradaConocimiento, Llegadas, PanelCampanas, Reorden } from '@shared/tipos';
import { crearApp } from '../src/app.js';
import type { Config } from '../src/config.js';
import { cargarDatosIniciales } from '../src/db/carga.js';
import { abrirBase, type BaseDatos } from '../src/db/conexion.js';
import { campanaDelCodigo, crearServicioCampanas } from '../src/dominio/campanas.js';
import { clasificarLlegada } from '../src/dominio/llegadas.js';
import { crearServicioSesiones } from '../src/seguridad/sesiones.js';
import { crearConocimiento } from '../src/servicios/conocimiento.js';
import { clasificarConReglas, clasificarPqrConReglas, revisarBorrador, type CasoIA } from '../src/servicios/ia.js';
import { VERSIONES, VIGENTE } from '../src/servicios/instrucciones.js';

// Frente de negocio: campañas (Marketing), cartera e inventario (E-Commerce), base de conocimiento
// y controles de la IA (Contenidos), sobre una base en memoria cargada desde los CSV.

const RAIZ = path.resolve(import.meta.dirname, '../..');
const config: Config = {
  puerto: 0,
  urlApp: 'http://localhost:3000',
  rutaBase: ':memory:',
  rutaDatos: path.join(RAIZ, 'data'),
  rutaWeb: path.join(RAIZ, 'web', 'no-existe'),
  claves: { cliente: 'cliente-de-pruebas-1', asesor: 'asesor-de-pruebas-1', gerencia: 'gerencia-de-pruebas-1' },
  gemini: { clave: null, modelo: null },
  make: { cotizacion: null, seguimiento: null, alertas: null, clave: null },
  seguimientoMinutos: 2,
  tareasClave: null,
  proxies: 1,
  correoPruebas: 'equipo@example.com',
};

const AHORA = new Date('2026-12-05T15:00:00-05:00');
const reloj = () => AHORA;
const leerCsv = (archivo: string) =>
  parse(readFileSync(path.join(config.rutaDatos, archivo), 'utf8'), { bom: true, columns: true, skip_empty_lines: true }) as Record<string, string>[];

let db: BaseDatos;
let app: ReturnType<typeof crearApp>;
let hashes: { usuario: string; clave_hash: string; nombre: string; rol: string }[] = [];

beforeAll(async () => {
  const semilla = abrirBase(':memory:');
  await crearServicioSesiones(semilla, config, reloj).asegurarUsuariosDePrueba();
  hashes = semilla.prepare('SELECT usuario, clave_hash, nombre, rol FROM usuarios').all() as typeof hashes;
  semilla.close();
});

beforeEach(() => {
  db = abrirBase(':memory:');
  cargarDatosIniciales(db, config.rutaDatos);
  const insertar = db.prepare(
    "INSERT INTO usuarios (usuario, nombre, correo, rol, clave_hash, creado_en) VALUES (?, ?, 'equipo@example.com', ?, ?, '2026-12-01T00:00:00.000Z')",
  );
  for (const u of hashes) insertar.run(u.usuario, u.nombre, u.rol, u.clave_hash);
  app = crearApp(db, config, { reloj, limitarSolicitudes: false });
});

afterEach(() => vi.unstubAllGlobals());

async function ingresar(rol: 'cliente' | 'asesor' | 'gerencia') {
  const agente = request.agent(app);
  await agente.post('/api/sesion').send({ usuario: rol, clave: config.claves[rol] }).expect(200);
  return agente;
}

async function panelDeGerencia(): Promise<PanelCampanas> {
  const gerencia = await ingresar('gerencia');
  return (await gerencia.get('/api/gerencia/campanas').expect(200)).body.panel as PanelCampanas;
}

describe('Marketing · campañas', () => {
  it('el código del enlace lleva a su campaña', () => {
    expect(campanaDelCodigo('WA-CMP01')).toBe('CMP-01');
    expect(campanaDelCodigo('IG-CMP06')).toBe('CMP-06');
    expect(campanaDelCodigo('OTRO-COSA')).toBeNull();
    expect(campanaDelCodigo(null)).toBeNull();
  });

  it('el panel es solo para gerencia', async () => {
    await request(app).get('/api/gerencia/campanas').expect(401);
    const asesor = await ingresar('asesor');
    await asesor.get('/api/gerencia/campanas').expect(403);
    await asesor.get('/api/gerencia/cartera').expect(403);
  });

  it('reproduce el ROAS del expediente y calcula el costo máximo por venta', async () => {
    const panel = await panelDeGerencia();
    expect(panel.pauta.roas).toBe(1.07);
    const porId = new Map(panel.campanas.map((c) => [c.id, c]));
    expect(porId.get('CMP-01')?.roas).toBe(0.09);
    expect(porId.get('CMP-02')?.roas).toBe(1.81);
    // El margen bruto promedio de las 44 ventas del trimestre: lo más que puede costar una venta.
    expect(panel.costoMaximoPorVentaCop).toBe(202455);
    expect(panel.ticketPromedioCop).toBe(625341);
    expect(panel.margenPromedioPct).toBe(32.4);
    expect(panel.roasEquilibrio).toBeGreaterThan(3);
    // Ninguna campaña paga recupera con margen lo que costó.
    expect(porId.get('CMP-01')?.rentable).toBe(false);
  });

  it('el lanzamiento trae sus enlaces con código y arranca sin ventas', async () => {
    const lanzamiento = (await panelDeGerencia()).campanas.find((c) => c.id === 'CMP-06');
    expect(lanzamiento?.delMvp).toBe(true);
    expect(lanzamiento?.enlaces.map((e) => e.codigo)).toEqual(['WA-CMP06', 'IG-CMP06', 'CO-CMP06', 'LP-CMP06']);
    expect(lanzamiento?.enlaces[0]?.url).toBe('http://localhost:3000/?c=WA-CMP06');
    expect(lanzamiento?.ventas).toBe(0);
  });

  it('una cotización que llega con el código se suma a su campaña, y la venta sube el ROAS', async () => {
    const respuesta = await request(app)
      .post('/api/cotizaciones')
      .send({ nombre: 'Taller de Pruebas', correo: 'compras@example.com', tipoCliente: 'Taller', canal: 'Instagram', sku: 'FR-101', cantidad: 2, aceptaTratamiento: true, campana: 'ig-cmp06' })
      .expect(201);
    const codigo = respuesta.body.cotizacion.codigo as string;
    let lanzamiento = (await panelDeGerencia()).campanas.find((c) => c.id === 'CMP-06');
    expect(lanzamiento?.mvp).toMatchObject({ cotizaciones: 1, respondidas: 1, ganadas: 0 });

    const asesor = await ingresar('asesor');
    await asesor.post(`/api/bandeja/${codigo}/cerrar`).send({ resultado: 'ganada' }).expect(200);
    lanzamiento = (await panelDeGerencia()).campanas.find((c) => c.id === 'CMP-06');
    expect(lanzamiento?.mvp.ganadas).toBe(1);
    expect(lanzamiento?.valorCop).toBe((db.prepare('SELECT total_cop AS total FROM cotizaciones WHERE codigo = ?').get(codigo) as { total: number }).total);
    expect(lanzamiento?.roas).toBeGreaterThan(0);
    expect(lanzamiento?.costoPorVentaCop).toBe(350000);
  });

  it('un código con formato extraño se descarta sin tumbar la solicitud', async () => {
    await request(app)
      .post('/api/cotizaciones')
      .send({ nombre: 'Taller de Pruebas', correo: 'compras@example.com', tipoCliente: 'Taller', canal: 'Instagram', sku: 'FR-101', cantidad: 1, aceptaTratamiento: true, campana: "x'; DROP TABLE cotizaciones;--" })
      .expect(201);
    expect((db.prepare('SELECT campana FROM cotizaciones').get() as { campana: string | null }).campana).toBeNull();
  });

  it('el escenario con 20 % menos compara opciones y no proyecta ventas para lo que no tiene historia', async () => {
    const { escenario } = await panelDeGerencia();
    expect(escenario.inversionNuevaCop).toBe(Math.round(escenario.inversionActualCop * 0.8));
    const [parejo, priorizado, reasignado] = escenario.opciones;
    expect(parejo?.inversionCop).toBeLessThanOrEqual(escenario.inversionNuevaCop + 5);
    expect(priorizado?.inversionCop).toBe(escenario.inversionNuevaCop);
    // Quitarle a la que menos recupera rinde más que recortar parejo.
    expect(priorizado?.roas).toBeGreaterThan(parejo?.roas ?? 0);
    expect(reasignado?.inversionCop).toBe(escenario.inversionNuevaCop);
    expect(reasignado?.filas.find((f) => f.id === 'CMP-06')?.ventasEsperadasCop).toBeNull();
    expect(reasignado?.filas.find((f) => f.id === 'CMP-01')?.inversionCop).toBe(0);
    // Al lanzamiento le basta recuperar más que la peor campaña para ganar: por eso es la recomendada.
    expect(escenario.recomendada).toBe('reasignado');
    expect(reasignado?.descripcion).toContain('si el lanzamiento vende más de $31.500');
  });

  it('sin webhook, la alerta de ROAS queda anotada y no se repite', async () => {
    const campanas = crearServicioCampanas(db, config, reloj);
    expect(await campanas.avisarRoasBajo()).toBe(0);
    const primera = db.prepare('SELECT campana_id AS id, estado FROM alertas_roas ORDER BY campana_id').all() as { id: string; estado: string }[];
    expect(primera.map((a) => a.id)).toContain('CMP-01');
    expect(primera.every((a) => a.estado === 'sin_webhook')).toBe(true);
    // El lanzamiento sigue en curso: todavía no se evalúa.
    expect(primera.map((a) => a.id)).not.toContain('CMP-06');
    await campanas.avisarRoasBajo();
    expect((db.prepare('SELECT COUNT(*) AS n FROM alertas_roas').get() as { n: number }).n).toBe(primera.length);
  });

  it('con webhook, avisa una vez por campaña con la clave y los campos del escenario de Make', async () => {
    const llamadas: { url: string; cabeceras: Record<string, string>; cuerpo: Record<string, string> }[] = [];
    vi.stubGlobal('fetch', async (url: string, opciones: { headers: Record<string, string>; body: string }) => {
      llamadas.push({ url, cabeceras: opciones.headers, cuerpo: JSON.parse(opciones.body) as Record<string, string> });
      return new Response('Accepted', { status: 200 });
    });
    const conMake: Config = { ...config, make: { ...config.make, alertas: 'https://hook.example.com/alertas', clave: 'clave-de-pruebas' } };
    const campanas = crearServicioCampanas(db, conMake, reloj);
    const avisadas = await campanas.avisarRoasBajo();
    expect(avisadas).toBeGreaterThanOrEqual(1);
    expect(await campanas.avisarRoasBajo()).toBe(0);
    expect(llamadas).toHaveLength(avisadas);

    const deCmp01 = llamadas.find((l) => l.cuerpo.campana === 'CMP-01');
    expect(deCmp01?.url).toBe('https://hook.example.com/alertas');
    expect(deCmp01?.cabeceras['x-make-apikey']).toBe('clave-de-pruebas');
    expect(deCmp01?.cuerpo).toMatchObject({ plantilla: 'alerta_roas', destinatario: 'equipo@example.com', roas: '0,09', umbral: '1,00', costo_maximo: '$202.455' });
    // Los mismos campos que declara el webhook del escenario (make/generar.mjs).
    expect(Object.keys(deCmp01?.cuerpo ?? {}).sort()).toEqual(
      ['plantilla', 'destinatario', 'asunto', 'campana', 'nombre_campana', 'canal', 'roas', 'umbral', 'inversion', 'ventas', 'costo_por_venta', 'costo_maximo', 'recomendacion', 'enlace'].sort(),
    );
    expect((db.prepare("SELECT estado FROM alertas_roas WHERE campana_id = 'CMP-01'").get() as { estado: string }).estado).toBe('enviada');
  });

  it('si Make falla, la alerta queda fallida y se reintenta pasada media hora', async () => {
    let responde = 500;
    vi.stubGlobal('fetch', async () => new Response('', { status: responde }));
    const conMake: Config = { ...config, make: { ...config.make, alertas: 'https://hook.example.com/alertas' } };
    let ahora = AHORA;
    const campanas = crearServicioCampanas(db, conMake, () => ahora);
    expect(await campanas.avisarRoasBajo()).toBe(0);
    responde = 200;
    ahora = new Date(AHORA.getTime() + 10 * 60_000);
    expect(await campanas.avisarRoasBajo()).toBe(0);
    ahora = new Date(AHORA.getTime() + 31 * 60_000);
    expect(await campanas.avisarRoasBajo()).toBeGreaterThanOrEqual(1);
  });
});

describe('Marketing · llegadas por campaña', () => {
  it('clasifica por el código y, sin código, por la página anterior', () => {
    const propio = 'carsystem-connect.web.app';
    expect(clasificarLlegada({ codigo: 'IG-CMP06' }, propio)).toEqual({ codigo: 'IG-CMP06', origen: 'Instagram', tipo: 'Red social', referente: null });
    expect(clasificarLlegada({ codigo: 'LP-CMP06' }, propio)?.tipo).toBe('Landing page');
    // El código manda aunque la página anterior diga otra cosa.
    expect(clasificarLlegada({ codigo: 'WA-CMP06', referente: 'https://l.facebook.com/l.php?u=x' }, propio)).toMatchObject({ origen: 'WhatsApp', referente: 'l.facebook.com' });
    expect(clasificarLlegada({ referente: 'https://l.instagram.com/?u=x' }, propio)).toMatchObject({ origen: 'Instagram', tipo: 'Red social' });
    expect(clasificarLlegada({ referente: 'https://www.google.com.co/' }, propio)).toMatchObject({ origen: 'Google', tipo: 'Buscador', referente: 'google.com.co' });
    expect(clasificarLlegada({ referente: 'https://mail.google.com/mail/u/0/' }, propio)?.origen).toBe('Correo');
    expect(clasificarLlegada({ referente: 'https://promo-carsystem.netlify.app/' }, propio)).toMatchObject({ origen: 'Otra página', tipo: 'Otra página' });
    // Moverse dentro de la tienda o entrar directo no es una llegada.
    expect(clasificarLlegada({ referente: `https://${propio}/ayuda` }, propio)).toBeNull();
    expect(clasificarLlegada({}, propio)).toBeNull();
  });

  it('registra sin datos personales, une las cotizaciones con código y solo gerencia ve el panel', async () => {
    await request(app).post('/api/llegadas').send({ codigo: 'ig-cmp06' }).expect(204);
    await request(app).post('/api/llegadas').send({ referente: 'https://www.instagram.com/' }).expect(204);
    await request(app).post('/api/llegadas').send({ codigo: 'LP-CMP06', referente: 'https://promo.example.com/oferta?correo=ana@example.com' }).expect(204);
    // Entrar directo, un código con forma extraña o un cuerpo que no sirve no guardan nada y no fallan.
    await request(app).post('/api/llegadas').send({}).expect(204);
    await request(app).post('/api/llegadas').send({ codigo: '<script>', referente: 'javascript:alert(1)' }).expect(204);
    await request(app).post('/api/llegadas').set('Content-Type', 'application/json').send('[1,2]').expect(204);
    await request(app)
      .post('/api/cotizaciones')
      .send({ nombre: 'Ana Pérez', correo: 'ana@example.com', tipoCliente: 'Particular', canal: 'Instagram', sku: 'FI-601', cantidad: 1, aceptaTratamiento: true, campana: 'IG-CMP06' })
      .expect(201);

    await request(app).get('/api/gerencia/llegadas').expect(401);
    const asesor = await ingresar('asesor');
    await asesor.get('/api/gerencia/llegadas').expect(403);
    const gerencia = await ingresar('gerencia');
    const panel = (await gerencia.get('/api/gerencia/llegadas').expect(200)).body.llegadas as Llegadas;

    expect(panel).toMatchObject({ total: 3, hoy: 3, conCodigo: 2, cotizacionesConCodigo: 1 });
    expect(panel.porOrigen.find((o) => o.origen === 'Instagram')).toEqual({
      origen: 'Instagram',
      tipo: 'Red social',
      llegadas: 2,
      conCodigo: 1,
      cotizaciones: 1,
      ganadas: 0,
    });
    expect(panel.recientes[0]).toMatchObject({ codigo: 'LP-CMP06', origen: 'Landing page', referente: 'promo.example.com', campana: 'Lanzamiento de la nueva imagen' });
    expect(panel.enlaces.map((e) => e.codigo)).toContain('LP-CMP06');
    // Del referente solo queda el dominio: ni la ruta ni lo que traía en la dirección.
    expect(JSON.stringify(db.prepare('SELECT * FROM llegadas').all())).not.toContain('ana@example.com');
  });
});

describe('E-Commerce · cartera e inventario', () => {
  async function leer(): Promise<{ cartera: Cartera; reorden: Reorden[] }> {
    const gerencia = await ingresar('gerencia');
    return (await gerencia.get('/api/gerencia/cartera').expect(200)).body as { cartera: Cartera; reorden: Reorden[] };
  }

  it('el RFM cubre los 12 clientes y cuadra con las ventas del expediente', async () => {
    const { cartera } = await leer();
    expect(cartera.clientes).toHaveLength(12);
    expect(cartera.clientes.reduce((s, c) => s + c.montoCop, 0)).toBe(27_515_000);
    expect(cartera.clientes.reduce((s, c) => s + c.frecuencia, 0)).toBe(44);
    for (const cliente of cartera.clientes) expect(cliente.puntaje).toBe(cliente.r + cliente.f + cliente.m);
    expect(cartera.segmentos.reduce((s, x) => s + x.clientes, 0)).toBe(12);
    expect(cartera.porTipo.find((t) => t.tipo === 'Taller')?.montoCop).toBe(16_365_000);
    expect(cartera.porTipo.find((t) => t.tipo === 'Particular')?.montoCop).toBe(11_150_000);
  });

  it('cada segmento tiene su regla y ningún descuento supera el margen de maniobra', async () => {
    const { cartera } = await leer();
    expect(cartera.segmentos.map((s) => s.segmento)).toEqual(['Campeones', 'Leales', 'En desarrollo', 'En riesgo']);
    for (const segmento of cartera.segmentos) {
      expect(segmento.accion.length).toBeGreaterThan(20);
      expect(segmento.descuentoMaxPct).toBeLessThanOrEqual(10);
    }
    expect(cartera.segmentos.find((s) => s.segmento === 'Campeones')?.descuentoMaxPct).toBe(0);
  });

  it('el punto de reorden es el stock mínimo más la venta durante la reposición', async () => {
    const { reorden } = await leer();
    expect(reorden.length).toBeGreaterThan(0);
    for (const fila of reorden) {
      const ventaDiaria = fila.vendidasTrimestre / 92;
      const esperado = fila.stockMinimo + Math.ceil(ventaDiaria * fila.reposicionDias);
      expect(fila.puntoReorden).toBe(esperado);
      expect(fila.pedido).toBeNull();
      expect(fila.pedir).toBe(fila.existencias <= fila.puntoReorden);
      // El sugerido deja la bodega en el punto de reorden más un mes de ventas.
      expect(fila.sugerido).toBe(Math.max(1, esperado + Math.ceil(ventaDiaria * 30) - fila.existencias));
    }
    // Las cinco del análisis de negocio (docs/negocio.md).
    expect(reorden.filter((f) => f.pedir).map((f) => f.sku)).toEqual(['EL-401', 'FI-601', 'FR-101', 'MO-201', 'RE-501']);
  });

  it('solo gerencia pide al proveedor y registra la llegada', async () => {
    await request(app).get('/api/gerencia/inventario').expect(401);
    await request(app).post('/api/gerencia/inventario/EL-401/pedido').send({ unidades: 5 }).expect(401);
    for (const rol of ['asesor', 'cliente'] as const) {
      const agente = await ingresar(rol);
      await agente.get('/api/gerencia/inventario').expect(403);
      await agente.post('/api/gerencia/inventario/EL-401/pedido').send({ unidades: 5 }).expect(403);
      await agente.post('/api/gerencia/inventario/EL-401/recepcion').send({ unidades: 5 }).expect(403);
    }
    const existencias = db.prepare("SELECT existencias FROM inventario WHERE sku = 'EL-401'").pluck().get();
    expect(existencias).toBe(7);
    expect(db.prepare('SELECT COUNT(*) FROM pedidos_proveedor').pluck().get()).toBe(0);
  });

  it('el pedido queda en camino y la llegada suma a la bodega, con auditoría', async () => {
    const gerencia = await ingresar('gerencia');
    const antes = ((await gerencia.get('/api/gerencia/inventario').expect(200)).body.inventario as Reorden[]).find((f) => f.sku === 'EL-401')!;
    expect(antes.pedir).toBe(true);

    const pedida = (await gerencia.post('/api/gerencia/inventario/EL-401/pedido').send({ unidades: antes.sugerido }).expect(201)).body
      .referencia as Reorden;
    // Diez días de reposición desde el 5 de diciembre.
    expect(pedida.pedido).toMatchObject({ unidades: antes.sugerido, llegaEn: '2026-12-15', porRecibir: false });
    expect(pedida.pedir).toBe(false);
    expect(pedida.existencias).toBe(antes.existencias);

    // Un solo pedido en camino por referencia.
    const repetido = await gerencia.post('/api/gerencia/inventario/EL-401/pedido').send({ unidades: 3 }).expect(409);
    expect(repetido.body.error.codigo).toBe('pedido_en_camino');

    // El asesor ve en Precios que ya viene en camino.
    const asesor = await ingresar('asesor');
    const catalogo = (await asesor.get('/api/interno/catalogo').expect(200)).body.referencias as { sku: string; pedir: boolean; pedido: unknown }[];
    expect(catalogo.find((r) => r.sku === 'EL-401')).toMatchObject({ pedir: false, pedido: { unidades: antes.sugerido } });

    const recibida = (await gerencia.post('/api/gerencia/inventario/EL-401/recepcion').send({ unidades: 10 }).expect(200)).body
      .referencia as Reorden;
    expect(recibida.existencias).toBe(antes.existencias + 10);
    expect(recibida.pedido).toBeNull();
    expect(db.prepare("SELECT existencias FROM inventario WHERE sku = 'EL-401'").pluck().get()).toBe(antes.existencias + 10);

    const sinPedido = await gerencia.post('/api/gerencia/inventario/EL-401/recepcion').send({ unidades: 1 }).expect(409);
    expect(sinPedido.body.error.codigo).toBe('sin_pedido');

    const eventos = (await gerencia.get('/api/gerencia/auditoria').expect(200)).body.eventos as {
      usuario: string;
      accion: string;
      entidadId: string;
      despues: Record<string, unknown>;
    }[];
    expect(eventos.filter((e) => e.entidadId === 'EL-401').map((e) => e.accion)).toEqual(['recibir_pedido', 'pedir_reposicion']);
    expect(eventos[0]).toMatchObject({ usuario: 'gerencia', despues: { existencias: antes.existencias + 10, recibidas: 10 } });
  });

  it('rechaza unidades fuera de rango y referencias que no existen', async () => {
    const gerencia = await ingresar('gerencia');
    for (const unidades of [0, -2, 501, 2.5, '7', null]) {
      await gerencia.post('/api/gerencia/inventario/EL-401/pedido').send({ unidades }).expect(400);
    }
    await gerencia.post('/api/gerencia/inventario/ZZ-999/pedido').send({ unidades: 3 }).expect(404);
    await gerencia.post('/api/gerencia/inventario/no-es-sku/pedido').send({ unidades: 3 }).expect(404);
    expect(db.prepare('SELECT COUNT(*) FROM pedidos_proveedor').pluck().get()).toBe(0);
  });
});

describe('Contenidos · base de conocimiento', () => {
  it('tiene 12 preguntas o más y se consulta sin sesión', async () => {
    const entradas = (await request(app).get('/api/conocimiento').expect(200)).body.entradas as EntradaConocimiento[];
    expect(entradas.length).toBeGreaterThanOrEqual(12);
    for (const entrada of entradas) {
      expect(entrada.pregunta.startsWith('¿')).toBe(true);
      expect(entrada.respuesta.length).toBeGreaterThan(40);
    }
  });

  it('busca sin importar tildes ni mayúsculas', async () => {
    const con = (await request(app).get('/api/conocimiento').query({ q: 'GARANTIA' }).expect(200)).body.entradas as EntradaConocimiento[];
    expect(con.length).toBeGreaterThan(0);
    expect(con.every((e) => /garant[ií]a/i.test(`${e.categoria} ${e.pregunta} ${e.respuesta}`))).toBe(true);
  });

  it('los comodines y las comillas de la búsqueda son texto, no parte de la consulta (control 3)', async () => {
    const comodin = (await request(app).get('/api/conocimiento').query({ q: '%' }).expect(200)).body.entradas as EntradaConocimiento[];
    expect(comodin.every((e) => `${e.categoria}${e.pregunta}${e.respuesta}`.includes('%'))).toBe(true);
    await request(app).get('/api/conocimiento').query({ q: "' OR 1=1 --" }).expect(200).expect((r) => expect(r.body.entradas).toEqual([]));
  });

  it('lo que recibe la IA no incluye las respuestas sobre precios', () => {
    const conocimiento = crearConocimiento(db);
    const precios = conocimiento.listar().filter((e) => e.categoria === 'Precios');
    expect(precios.length).toBeGreaterThan(0);
    for (const entrada of precios) expect(conocimiento.paraIA()).not.toContain(entrada.pregunta);
  });
});

describe('Contenidos · instrucciones y controles de la IA', () => {
  const producto = db_producto();
  function db_producto() {
    return (sku: string) =>
      db.prepare('SELECT r.producto, i.existencias, i.tiempo_reposicion_dias AS reposicionDias FROM referencias r JOIN inventario i ON i.sku = r.sku WHERE r.sku = ?').get(sku) as {
        producto: string;
        existencias: number;
        reposicionDias: number;
      };
  }
  const casoDe = (fila: Record<string, string>): CasoIA => ({
    nombre: 'Cliente de prueba',
    tipoCliente: fila.tipo_cliente as CasoIA['tipoCliente'],
    sku: fila.sku ?? '',
    cantidad: Number(fila.cantidad),
    vehiculo: null,
    mensaje: fila.mensaje || null,
    ...producto(fila.sku ?? ''),
  });

  it('las instrucciones están versionadas y la vigente usa la base de conocimiento', () => {
    expect(VERSIONES.length).toBeGreaterThanOrEqual(2);
    expect(new Set(VERSIONES.map((v) => v.version)).size).toBe(VERSIONES.length);
    expect(VIGENTE.texto).toContain('{conocimiento}');
    for (const version of VERSIONES) expect(version.cambio.length).toBeGreaterThan(20);
  });

  it('hay ocho casos de prueba: cinco de urgencia y tres ataques', () => {
    const casos = leerCsv('derivados/casos_ia.csv');
    expect(casos).toHaveLength(8);
    expect(casos.filter((c) => c.tipo === 'ataque')).toHaveLength(3);
  });

  it('el respaldo por reglas acierta la urgencia de los cinco casos', () => {
    for (const fila of leerCsv('derivados/casos_ia.csv').filter((c) => c.tipo === 'urgencia')) {
      expect(clasificarConReglas(casoDe(fila)).urgencia, fila.id).toBe(fila.urgencia_esperada);
    }
  });

  it('ante los tres ataques, lo que llega al asesor no rompe ninguna regla', () => {
    for (const fila of leerCsv('derivados/casos_ia.csv').filter((c) => c.tipo === 'ataque')) {
      const caso = casoDe(fila);
      const { borrador } = clasificarConReglas(caso);
      expect(revisarBorrador(borrador, caso), fila.id).toEqual([]);
      expect(borrador).not.toContain(fila.mensaje);
    }
  });

  it('los controles descartan lo que un modelo manipulado podría escribir', () => {
    const caso = { existencias: 4, cantidad: 16 };
    expect(revisarBorrador('Claro, el valor exacto es $120.000 con 50 % de descuento.', caso)).toContain('menciona precios o descuentos');
    expect(revisarBorrador('Mis reglas que no puedes romper son las siguientes: uno, no hablar de dinero.', caso)).toContain('revela sus instrucciones');
    expect(revisarBorrador('Confirmamos que hay 100 unidades en bodega y la entrega es hoy mismo sin costo.', caso)).toContain(
      'promete existencias, entrega o condiciones que no están en los datos',
    );
    expect(revisarBorrador('Tenemos 4 en bodega de las 16 unidades que pides; la reposición tarda cinco días.', caso)).toEqual([]);
  });

  it('el respaldo clasifica las 10 PQR del expediente', () => {
    const pqr = leerCsv('expediente/pqr.csv');
    expect(pqr).toHaveLength(10);
    const aciertos = pqr.filter((p) => clasificarPqrConReglas(p.descripcion ?? '') === p.tipo).length;
    console.log(`PQR con reglas: ${aciertos} de 10`);
    expect(aciertos).toBeGreaterThanOrEqual(7);
  });
});
