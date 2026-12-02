import path from 'node:path';
import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { CotizacionPublica, DetalleBandeja, Tablero } from '@shared/tipos';
import { crearAplicacion, type Aplicacion } from '../src/app.js';
import type { Config } from '../src/config.js';
import { cargarDatosIniciales } from '../src/db/carga.js';
import { abrirBase, type BaseDatos } from '../src/db/conexion.js';
import { crearServicioSesiones } from '../src/seguridad/sesiones.js';

// Motor de seguimiento: quién recibe qué y cuándo, la baja, la oferta, la encuesta y lo que mide el tablero.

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
  tareasClave: 'clave-de-la-tarea-programada-0001',
  proxies: 1,
  correoPruebas: 'equipo@example.com',
};

// Después de la oferta de inauguración: así el precio de partida es el del segmento y la oferta
// de recuperación tiene margen para bajar.
const INICIO = new Date('2026-12-14T10:00:00-05:00').getTime();
let ahora = INICIO;
const reloj = () => new Date(ahora);
const pasan = (minutos: number) => {
  ahora += minutos * 60_000;
};

const solicitud = {
  nombre: 'Taller de Pruebas',
  correo: 'compras@example.com',
  tipoCliente: 'Taller',
  canal: 'WhatsApp',
  sku: 'FR-102',
  cantidad: 2,
  aceptaTratamiento: true,
  autorizaSeguimiento: true,
};

let db: BaseDatos;
let aplicacion: Aplicacion;
let hashes: { usuario: string; clave_hash: string; nombre: string; rol: string }[] = [];

beforeAll(async () => {
  const semilla = abrirBase(':memory:');
  await crearServicioSesiones(semilla, config, reloj).asegurarUsuariosDePrueba();
  hashes = semilla.prepare('SELECT usuario, clave_hash, nombre, rol FROM usuarios').all() as typeof hashes;
  semilla.close();
});

beforeEach(() => {
  ahora = INICIO;
  db = abrirBase(':memory:');
  cargarDatosIniciales(db, config.rutaDatos);
  const insertar = db.prepare(
    "INSERT INTO usuarios (usuario, nombre, correo, rol, clave_hash, creado_en) VALUES (?, ?, 'equipo@example.com', ?, ?, '2026-12-01T00:00:00.000Z')",
  );
  for (const u of hashes) insertar.run(u.usuario, u.nombre, u.rol, u.clave_hash);
  aplicacion = crearAplicacion(db, config, { reloj, limitarSolicitudes: false });
});

async function cotizar(cambios: Record<string, unknown> = {}): Promise<CotizacionPublica> {
  const respuesta = await request(aplicacion.app).post('/api/cotizaciones').send({ ...solicitud, ...cambios }).expect(201);
  return respuesta.body.cotizacion as CotizacionPublica;
}

async function ingresar(rol: 'asesor' | 'gerencia') {
  const agente = request.agent(aplicacion.app);
  await agente.post('/api/sesion').send({ usuario: rol, clave: config.claves[rol] }).expect(200);
  return agente;
}

async function cerrar(codigo: string, cierre: Record<string, string>): Promise<void> {
  const asesor = await ingresar('asesor');
  await asesor.post(`/api/bandeja/${codigo}/cerrar`).send(cierre).expect(200);
}

const consultar = async (codigo: string): Promise<CotizacionPublica> =>
  (await request(aplicacion.app).get(`/api/cotizaciones/${codigo}`).expect(200)).body.cotizacion as CotizacionPublica;

const mensajesDe = (tipo: string) =>
  db.prepare('SELECT destinatario, asunto, cuerpo FROM mensajes WHERE tipo = ?').all(tipo) as { destinatario: string; asunto: string; cuerpo: string }[];

const tokenDe = (codigo: string): string =>
  (db.prepare('SELECT baja_token AS token FROM cotizaciones WHERE codigo = ?').get(codigo) as { token: string }).token;

describe('Recordatorio', () => {
  it('no sale antes de la espera y sale una sola vez después', async () => {
    await cotizar();
    pasan(1);
    expect(aplicacion.tareas().recordatorios).toBe(0);
    pasan(2);
    expect(aplicacion.tareas().recordatorios).toBe(1);
    expect(aplicacion.tareas().recordatorios).toBe(0);

    const [mensaje] = mensajesDe('recordatorio');
    expect(mensaje?.destinatario).toBe('compras@example.com');
    expect(mensaje?.cuerpo).toMatch(/http:\/\/localhost:3000\/baja\/[\w-]{22}/);
  });

  it('sin la autorización separada no se escribe', async () => {
    await cotizar({ autorizaSeguimiento: false });
    pasan(5);
    expect(aplicacion.tareas()).toEqual({ recordatorios: 0, ofertas: 0, encuestas: 0 });
    expect(mensajesDe('recordatorio')).toHaveLength(0);
  });

  it('no se recuerda una cotización vencida ni una que espera al asesor', async () => {
    await cotizar();
    await cotizar({ cantidad: 40 });
    pasan(60 * 49);
    expect(aplicacion.tareas().recordatorios).toBe(0);
  });

  it('alterna las versiones A y B', async () => {
    await cotizar();
    await cotizar({ correo: 'otro@example.com' });
    pasan(3);
    aplicacion.tareas();
    const versiones = db.prepare("SELECT version FROM seguimientos WHERE tipo = 'recordatorio' ORDER BY id").all() as { version: string }[];
    expect(versiones.map((v) => v.version)).toEqual(['A', 'B']);
    const asuntos = mensajesDe('recordatorio').map((m) => m.asunto);
    expect(asuntos[0]).toMatch(/vence pronto/);
    expect(asuntos[1]).toMatch(/sigue disponible/);
  });
});

describe('Baja', () => {
  it('consultar el enlace no da de baja; confirmar sí, y vale para todo el correo', async () => {
    const primera = await cotizar();
    await cotizar({ sku: 'FR-101' });
    const token = tokenDe(primera.codigo);

    const estado = await request(aplicacion.app).get(`/api/bajas/${token}`).expect(200);
    expect(estado.body.baja).toEqual({ correo: 'co•••@example.com', deBaja: false });

    const baja = await request(aplicacion.app).post(`/api/bajas/${token}`).expect(200);
    expect(baja.body.baja.deBaja).toBe(true);

    pasan(5);
    expect(aplicacion.tareas().recordatorios).toBe(0);
    const evento = db.prepare("SELECT usuario FROM auditoria WHERE accion = 'baja_seguimiento'").get() as { usuario: string };
    expect(evento.usuario).toBe('cliente');
  });

  it('un enlace inventado responde 404', async () => {
    await request(aplicacion.app).get('/api/bajas/AAAAAAAAAAAAAAAAAAAAAA').expect(404);
    await request(aplicacion.app).post('/api/bajas/no-es-un-token').expect(404);
  });
});

describe('Oferta por precio', () => {
  it('llega tras perder por precio, respeta el margen mínimo y se puede aceptar una vez', async () => {
    const cotizacion = await cotizar();
    await cerrar(cotizacion.codigo, { resultado: 'perdida', motivo: 'Precio' });
    pasan(3);
    expect(aplicacion.tareas().ofertas).toBe(1);

    const conOferta = await consultar(cotizacion.codigo);
    const unitarioAntes = cotizacion.precio!.unitario;
    expect(conOferta.oferta!.unitario).toBeLessThan(unitarioAntes);
    // FR-102 cuesta $127.000: con margen mínimo del 20 % el piso es $158.800.
    expect(conOferta.oferta!.unitario).toBeGreaterThanOrEqual(158_800);

    const aceptada = await request(aplicacion.app).post(`/api/cotizaciones/${cotizacion.codigo}/oferta`).expect(201);
    const nueva = aceptada.body.cotizacion as CotizacionPublica;
    expect(nueva.estado).toBe('respondida');
    expect(nueva.precio!.total).toBe(conOferta.oferta!.total);
    expect((await consultar(cotizacion.codigo)).oferta!.aceptadaComo).toBe(nueva.codigo);

    const repetida = await request(aplicacion.app).post(`/api/cotizaciones/${cotizacion.codigo}/oferta`).expect(409);
    expect(repetida.body.error.codigo).toBe('oferta_aceptada');
  });

  it('una pérdida por otro motivo no recibe oferta', async () => {
    const cotizacion = await cotizar();
    await cerrar(cotizacion.codigo, { resultado: 'perdida', motivo: 'Compró a competidor' });
    pasan(3);
    expect(aplicacion.tareas().ofertas).toBe(0);
  });

  it('una oferta vencida no se puede aceptar', async () => {
    const cotizacion = await cotizar();
    await cerrar(cotizacion.codigo, { resultado: 'perdida', motivo: 'Precio' });
    pasan(3);
    aplicacion.tareas();
    pasan(60 * 49);
    const respuesta = await request(aplicacion.app).post(`/api/cotizaciones/${cotizacion.codigo}/oferta`).expect(409);
    expect(respuesta.body.error.codigo).toBe('oferta_vencida');
  });
});

describe('Encuesta y recompra', () => {
  it('llega tras la compra con la fecha de recompra, se responde una vez y sugiere otras referencias', async () => {
    const cotizacion = await cotizar();
    await cerrar(cotizacion.codigo, { resultado: 'ganada' });
    pasan(3);
    expect(aplicacion.tareas().encuestas).toBe(1);

    const conEncuesta = await consultar(cotizacion.codigo);
    // Frenos: 12 meses después de la compra.
    expect(conEncuesta.encuesta).toMatchObject({ calificacion: null, fechaRecompra: 'diciembre de 2027' });
    expect(conEncuesta.encuesta!.sugeridas.map((s) => s.sku)).toContain('SU-301');

    await request(aplicacion.app).post(`/api/cotizaciones/${cotizacion.codigo}/encuesta`).send({ calificacion: 9 }).expect(400);
    const respondida = await request(aplicacion.app)
      .post(`/api/cotizaciones/${cotizacion.codigo}/encuesta`)
      .send({ calificacion: 5, comentario: 'Llegó a tiempo.' })
      .expect(200);
    expect((respondida.body.cotizacion as CotizacionPublica).encuesta!.calificacion).toBe(5);
    await request(aplicacion.app).post(`/api/cotizaciones/${cotizacion.codigo}/encuesta`).send({ calificacion: 1 }).expect(409);
  });
});

describe('Límites del seguimiento', () => {
  it('nunca van más de dos mensajes por cotización, ni desde la API ni escribiendo en la base', async () => {
    const cotizacion = await cotizar();
    pasan(3);
    aplicacion.tareas();
    await cerrar(cotizacion.codigo, { resultado: 'ganada' });
    pasan(3);
    expect(aplicacion.tareas()).toEqual({ recordatorios: 0, ofertas: 0, encuestas: 1 });

    const { id } = db.prepare('SELECT id FROM cotizaciones WHERE codigo = ?').get(cotizacion.codigo) as { id: number };
    expect(() =>
      db
        .prepare("INSERT INTO seguimientos (cotizacion_id, tipo, enviado_en, precio_unitario_cop, total_cop, vigente_hasta) VALUES (?, 'oferta', 'x', 1, 1, 'x')")
        .run(id),
    ).toThrow(/Máximo dos mensajes/);
  });

  it('la base rechaza un seguimiento sin autorización', async () => {
    const cotizacion = await cotizar({ autorizaSeguimiento: false });
    const { id } = db.prepare('SELECT id FROM cotizaciones WHERE codigo = ?').get(cotizacion.codigo) as { id: number };
    expect(() =>
      db.prepare("INSERT INTO seguimientos (cotizacion_id, tipo, version, enviado_en) VALUES (?, 'recordatorio', 'A', 'x')").run(id),
    ).toThrow(/no autorizó/);
  });

  it('el asesor ve en el detalle los mensajes enviados', async () => {
    const cotizacion = await cotizar();
    pasan(3);
    aplicacion.tareas();
    const asesor = await ingresar('asesor');
    const detalle = (await asesor.get(`/api/bandeja/${cotizacion.codigo}`).expect(200)).body.solicitud as DetalleBandeja;
    expect(detalle.seguimientos).toMatchObject([{ tipo: 'recordatorio', version: 'A' }]);
    expect(detalle.historial.map((e) => e.accion)).toContain('seguimiento_recordatorio');
  });
});

describe('Tarea programada', () => {
  it('exige la clave y sin ella la ruta no existe', async () => {
    await cotizar();
    pasan(3);
    await request(aplicacion.app).post('/api/tareas/reloj').expect(404);
    await request(aplicacion.app).post('/api/tareas/reloj').set('x-tareas-clave', 'otra-clave').expect(404);
    const respuesta = await request(aplicacion.app).post('/api/tareas/reloj').set('x-tareas-clave', config.tareasClave!).expect(200);
    expect(respuesta.body.seguimiento.recordatorios).toBe(1);
  });
});

describe('Indicadores de seguimiento en el tablero', () => {
  it('mide recuperadas, la prueba A/B y la venta cruzada', async () => {
    const gerencia = await ingresar('gerencia');
    const leer = async () => (await gerencia.get('/api/gerencia/tablero').expect(200)).body.tablero as Tablero;
    const indicador = (tablero: Tablero, clave: string) => tablero.indicadores.find((i) => i.clave === clave)!;

    expect(indicador(await leer(), 'recuperadas').actual).toBeNull();

    const primera = await cotizar();
    await cotizar({ correo: 'otro@example.com' });
    pasan(3);
    aplicacion.tareas();
    await cerrar(primera.codigo, { resultado: 'ganada' });
    pasan(3);
    aplicacion.tareas();

    // Desde la encuesta, el cliente cotiza otra referencia y la compra.
    const cruzada = await cotizar({ sku: 'SU-301', cantidad: 1, origen: primera.codigo, autorizaSeguimiento: false });
    await cerrar(cruzada.codigo, { resultado: 'ganada' });

    const tablero = await leer();
    expect(indicador(tablero, 'recuperadas')).toMatchObject({ actual: 50, muestra: 2 });
    expect(indicador(tablero, 'ab')).toMatchObject({ actual: 100 });
    expect(indicador(tablero, 'ab').detalle).toMatch(/Gana la versión A/);
    expect(indicador(tablero, 'venta_cruzada')).toMatchObject({ actual: 100, muestra: 1 });
    expect(tablero.seguimiento).toMatchObject({ autorizadas: 2, recordatorios: 2, ganadasTrasRecordatorio: 1, encuestas: 1, bajas: 0 });
    expect(tablero.seguimiento.ab).toEqual([
      { version: 'A', enviados: 1, ganadas: 1, pct: 100 },
      { version: 'B', enviados: 1, ganadas: 0, pct: 0 },
    ]);
  });
});
