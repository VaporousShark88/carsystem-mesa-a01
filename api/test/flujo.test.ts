import path from 'node:path';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import type { CotizacionPublica, Referencia } from '@shared/tipos';
import { crearApp } from '../src/app.js';
import type { Config } from '../src/config.js';
import { cargarDatosIniciales } from '../src/db/carga.js';
import { abrirBase, type BaseDatos } from '../src/db/conexion.js';

// Pruebas de punta a punta sobre la API con una base en memoria cargada desde los CSV reales.

const RAIZ = path.resolve(import.meta.dirname, '../..');
const config: Config = {
  puerto: 0,
  urlApp: 'http://localhost:3000',
  rutaBase: ':memory:',
  rutaDatos: path.join(RAIZ, 'data'),
  rutaWeb: path.join(RAIZ, 'web', 'no-existe'),
  claves: { cliente: null, asesor: null, gerencia: null },
  gemini: { clave: null, modelo: null },
  make: { cotizacion: null, seguimiento: null, alertas: null, clave: null },
  seguimientoMinutos: 2,
  tareasClave: null,
  proxies: 1,
  correoPruebas: 'equipo@example.com',
};

const EN_LA_OFERTA = new Date('2026-12-05T15:00:00-05:00');

const solicitud = {
  nombre: 'Taller de Pruebas',
  correo: 'Compras@Example.com',
  tipoCliente: 'Taller',
  canal: 'WhatsApp',
  sku: 'FR-101',
  cantidad: 3,
  vehiculo: { marca: 'Mazda', linea: 'Mazda 3', anio: 2017 },
  aceptaTratamiento: true,
  autorizaSeguimiento: false,
};

let db: BaseDatos;
let app: ReturnType<typeof crearApp>;

beforeEach(() => {
  db = abrirBase(':memory:');
  cargarDatosIniciales(db, config.rutaDatos);
  app = crearApp(db, config, { reloj: () => EN_LA_OFERTA, limitarSolicitudes: false });
});

describe('Catálogo y búsqueda', () => {
  it('el arranque deja las 12 referencias cargadas', async () => {
    const respuesta = await request(app).get('/api/salud').expect(200);
    expect(respuesta.body).toMatchObject({ ok: true, referencias: 12 });
  });

  it('busca por marca, línea y año', async () => {
    const respuesta = await request(app)
      .get('/api/referencias')
      .query({ marca: 'Mazda', linea: 'Mazda 3', anio: 2017 })
      .expect(200);
    const referencias = respuesta.body.referencias as Referencia[];
    expect(referencias.map((r) => r.sku)).toEqual(['EL-401', 'FR-101']);
    expect(referencias.find((r) => r.sku === 'FR-101')?.coincidencia).toMatchObject({ tipo: 'modelo', anioConfirmado: true });
    expect(referencias.find((r) => r.sku === 'EL-401')?.coincidencia?.tipo).toBe('universal');
  });

  it('un año fuera del rango de la ficha no devuelve la referencia', async () => {
    const respuesta = await request(app)
      .get('/api/referencias')
      .query({ marca: 'Mazda', linea: 'Mazda 3', anio: 2022 })
      .expect(200);
    expect((respuesta.body.referencias as Referencia[]).map((r) => r.sku)).toEqual(['EL-401']);
  });

  it('las compatibilidades por motor aplican a cualquier línea de la marca', async () => {
    const respuesta = await request(app)
      .get('/api/referencias')
      .query({ marca: 'Renault', linea: 'Logan', anio: 2015 })
      .expect(200);
    const referencias = respuesta.body.referencias as Referencia[];
    expect(referencias.map((r) => r.sku)).toEqual(['EL-401', 'FI-601', 'FR-102', 'MO-201', 'RE-502', 'SU-301']);
    expect(referencias.find((r) => r.sku === 'RE-502')?.coincidencia?.tipo).toBe('motor');
    expect(referencias.find((r) => r.sku === 'FI-601')?.coincidencia?.anioConfirmado).toBe(false);
  });

  it('el texto libre ignora tildes y mayúsculas', async () => {
    const respuesta = await request(app).get('/api/referencias').query({ q: 'BATERIA' }).expect(200);
    expect((respuesta.body.referencias as Referencia[]).map((r) => r.sku)).toEqual(['EL-401']);
  });

  it('un texto malicioso en el buscador no altera la base (control 3)', async () => {
    for (const q of ["'; DROP TABLE referencias; --", "' OR '1'='1", '%', '_']) {
      const respuesta = await request(app).get('/api/referencias').query({ q }).expect(200);
      expect(respuesta.body.referencias).toEqual([]);
    }
    const { total } = db.prepare('SELECT COUNT(*) AS total FROM referencias').get() as { total: number };
    expect(total).toBe(12);
  });

  it('la API pública no expone costos ni márgenes', async () => {
    const respuesta = await request(app).get('/api/referencias').expect(200);
    expect(JSON.stringify(respuesta.body)).not.toMatch(/costo|margen/i);
  });

  it('lista las marcas y líneas del catálogo', async () => {
    const respuesta = await request(app).get('/api/referencias/vehiculos').expect(200);
    const marcas = respuesta.body.marcas as { marca: string; lineas: { linea: string }[] }[];
    expect(marcas.map((m) => m.marca)).toEqual(['Chevrolet', 'Mazda', 'Renault']);
    expect(marcas.find((m) => m.marca === 'Mazda')?.lineas.map((l) => l.linea)).toEqual(['CX-30', 'Mazda 2', 'Mazda 3']);
  });
});

describe('Cotización con respuesta automática', () => {
  it('con existencias responde con precio y vigencia en la misma solicitud', async () => {
    const respuesta = await request(app).post('/api/cotizaciones').send(solicitud).expect(201);
    const cotizacion = respuesta.body.cotizacion as CotizacionPublica;

    expect(cotizacion.codigo).toMatch(/^CS-[A-Z2-9]{6}$/);
    expect(cotizacion).toMatchObject({ rama: 'automatica', estado: 'respondida', producto: 'Pastillas de freno delanteras' });
    // Taller 5 % + inauguración 8 % sobre $128.000 = $111.400; por 3 unidades = $334.200.
    expect(cotizacion.precio).toMatchObject({ lista: 128_000, unitario: 111_400, total: 334_200 });
    expect(cotizacion.precio?.reglas.map((r) => r.codigo)).toEqual(['TALLER', 'INAUGURACION']);
    expect(new Date(cotizacion.precio?.vigenteHasta ?? 0).getTime()).toBeGreaterThan(EN_LA_OFERTA.getTime());
    expect(cotizacion.segundosRespuesta).toBeLessThan(5);
  });

  it('sin existencias suficientes pasa al asesor y no promete precio', async () => {
    // FR-101 tiene 12 unidades en el conteo físico.
    const respuesta = await request(app).post('/api/cotizaciones').send({ ...solicitud, cantidad: 13 }).expect(201);
    const cotizacion = respuesta.body.cotizacion as CotizacionPublica;
    expect(cotizacion).toMatchObject({ rama: 'asesor', estado: 'pendiente_asesor', precio: null, segundosRespuesta: null });
  });

  it('la cotización no descuenta existencias: eso ocurre en la venta', async () => {
    await request(app).post('/api/cotizaciones').send(solicitud).expect(201);
    const { existencias } = db.prepare("SELECT existencias FROM inventario WHERE sku = 'FR-101'").get() as { existencias: number };
    expect(existencias).toBe(12);
  });

  it('el cliente consulta su cotización con el código', async () => {
    const creada = await request(app).post('/api/cotizaciones').send(solicitud).expect(201);
    const codigo = (creada.body.cotizacion as CotizacionPublica).codigo;
    const consulta = await request(app).get(`/api/cotizaciones/${codigo.toLowerCase()}`).expect(200);
    expect(consulta.body.cotizacion).toEqual(creada.body.cotizacion);
    expect(JSON.stringify(consulta.body)).not.toContain('example.com');
  });

  it('un código que no existe responde 404 con un mensaje claro', async () => {
    const respuesta = await request(app).get('/api/cotizaciones/CS-ZZZZZZ').expect(404);
    expect(respuesta.body.error.codigo).toBe('cotizacion_no_encontrada');
  });

  it('guarda el canal, el código de campaña y deja registro del correo', async () => {
    const respuesta = await request(app).post('/api/cotizaciones').send({ ...solicitud, campana: 'wa-cmp01' }).expect(201);
    const codigo = (respuesta.body.cotizacion as CotizacionPublica).codigo;
    const fila = db.prepare('SELECT id, canal, campana, correo FROM cotizaciones WHERE codigo = ?').get(codigo) as {
      id: number; canal: string; campana: string; correo: string;
    };
    expect(fila).toMatchObject({ canal: 'WhatsApp', campana: 'WA-CMP01', correo: 'compras@example.com' });
    const mensajes = db.prepare('SELECT tipo, destinatario, estado FROM mensajes WHERE cotizacion_id = ?').all(fila.id);
    expect(mensajes).toEqual([{ tipo: 'cotizacion', destinatario: 'compras@example.com', estado: 'sin_webhook' }]);
  });

  it('todo correo al cliente lleva su enlace de baja, también el de la cotización', async () => {
    const respuesta = await request(app).post('/api/cotizaciones').send(solicitud).expect(201);
    const codigo = (respuesta.body.cotizacion as CotizacionPublica).codigo;
    const { cuerpo, token } = db
      .prepare('SELECT m.cuerpo, c.baja_token AS token FROM mensajes m JOIN cotizaciones c ON c.id = m.cotizacion_id WHERE c.codigo = ?')
      .get(codigo) as { cuerpo: string; token: string };
    expect(cuerpo).toContain(`/baja/${token}`);
  });

  it('un código de campaña con formato extraño se descarta sin bloquear la cotización', async () => {
    const respuesta = await request(app).post('/api/cotizaciones').send({ ...solicitud, campana: '<script>' }).expect(201);
    const codigo = (respuesta.body.cotizacion as CotizacionPublica).codigo;
    const fila = db.prepare('SELECT campana FROM cotizaciones WHERE codigo = ?').get(codigo) as { campana: string | null };
    expect(fila.campana).toBeNull();
  });
});

describe('Validación y Ley 1581', () => {
  it('la API rechaza la solicitud sin autorización de tratamiento de datos', async () => {
    const respuesta = await request(app).post('/api/cotizaciones').send({ ...solicitud, aceptaTratamiento: false }).expect(400);
    expect(respuesta.body.error.codigo).toBe('datos_invalidos');
    expect(respuesta.body.error.campos.aceptaTratamiento).toContain('Ley 1581');
    const { total } = db.prepare('SELECT COUNT(*) AS total FROM cotizaciones').get() as { total: number };
    expect(total).toBe(0);
  });

  it('la base también la rechaza aunque no pase por la API', () => {
    const insertar = db.prepare(`
      INSERT INTO cotizaciones (codigo, creada_en, nombre, correo, tipo_cliente, canal, sku, cantidad,
                                acepta_tratamiento, rama, estado, precio_lista_cop, baja_token)
      VALUES ('CS-ABCDEF', '2026-12-05T20:00:00.000Z', 'Sin permiso', 'a@b.co', 'Taller', 'WhatsApp', 'FR-101', 1,
              0, 'asesor', 'pendiente_asesor', 128000, 'AAAAAAAAAAAAAAAAAAAAAA')
    `);
    expect(() => insertar.run()).toThrow(/CHECK constraint failed/);
  });

  it('devuelve un mensaje por cada campo inválido', async () => {
    const respuesta = await request(app)
      .post('/api/cotizaciones')
      .send({ ...solicitud, nombre: ' ', correo: 'no-es-correo', tipoCliente: 'Flota', cantidad: 0 })
      .expect(400);
    expect(Object.keys(respuesta.body.error.campos).sort()).toEqual(['cantidad', 'correo', 'nombre', 'tipoCliente']);
  });

  it('una referencia que no existe responde 404', async () => {
    const respuesta = await request(app).post('/api/cotizaciones').send({ ...solicitud, sku: 'ZZ-999' }).expect(404);
    expect(respuesta.body.error.codigo).toBe('referencia_no_encontrada');
  });

  it('un cuerpo que no es JSON responde 400 sin tumbar la API', async () => {
    const respuesta = await request(app)
      .post('/api/cotizaciones')
      .set('Content-Type', 'application/json')
      .send('{mal')
      .expect(400);
    expect(respuesta.body.error.codigo).toBe('solicitud_invalida');
  });
});
