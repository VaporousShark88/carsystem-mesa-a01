import { timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { type Express, type RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import { esquemaConversacion, esquemaLlegada } from '@shared/esquemas';
import type { ErrorApi, RespuestaSalud } from '@shared/tipos';
import type { Config } from './config.js';
import type { BaseDatos } from './db/conexion.js';
import { crearServicioBandeja } from './dominio/bandeja.js';
import { crearServicioCampanas } from './dominio/campanas.js';
import { crearCartera } from './dominio/cartera.js';
import { crearCatalogo } from './dominio/catalogo.js';
import { crearInventario } from './dominio/inventario.js';
import { crearServicioCotizaciones } from './dominio/cotizaciones.js';
import { crearServicioLlegadas } from './dominio/llegadas.js';
import { crearServicioSeguimiento, type ResultadoSeguimiento } from './dominio/seguimiento.js';
import { crearResultados } from './dominio/resultados.js';
import { crearTablero } from './dominio/tablero.js';
import { crearTarifas } from './dominio/tarifas.js';
import { ErrorHttp, manejarErrores } from './errores.js';
import { rutasBajas, rutasCotizaciones } from './rutas/cotizaciones.js';
import { rutasBandeja, rutasCatalogoInterno, rutasCliente, rutasGerencia, rutasSesion } from './rutas/interno.js';
import { rutasReferencias } from './rutas/referencias.js';
import { crearServicioSesiones, exigirRol } from './seguridad/sesiones.js';
import { crearAsistente } from './servicios/asistente.js';
import { crearAuditoria } from './servicios/auditoria.js';
import { crearConocimiento } from './servicios/conocimiento.js';
import { crearServicioIA } from './servicios/ia.js';
import { crearServicioMensajes } from './servicios/mensajes.js';

export const VERSION = '0.6.0';

export interface OpcionesApp {
  /** Reloj inyectable para probar vigencias y ofertas. */
  reloj?: () => Date;
  /** Las pruebas apagan el límite de solicitudes. */
  limitarSolicitudes?: boolean;
  /**
   * Recibe el trabajo que sigue después de responder (el aviso a Make, el borrador de la IA).
   * En la nube sirve para no cerrar la petición mientras ese trabajo siga en curso.
   */
  enSegundoPlano?: (tarea: Promise<unknown>) => void;
}

/** Lo que el punto de entrada necesita además de la aplicación: el reloj local llama a `tareas`. */
export interface Aplicacion {
  app: Express;
  /** Una pasada de las tareas de fondo (hoy, el motor de seguimiento). */
  tareas: () => ResultadoSeguimiento;
}

/** Arma la aplicación: la API bajo /api y, en el mismo proceso, la interfaz compilada. */
export function crearApp(db: BaseDatos, config: Config, opciones: OpcionesApp = {}): Express {
  return crearAplicacion(db, config, opciones).app;
}

export function crearAplicacion(db: BaseDatos, config: Config, opciones: OpcionesApp = {}): Aplicacion {
  const reloj = opciones.reloj ?? (() => new Date());
  const enSegundoPlano = opciones.enSegundoPlano ?? ((tarea: Promise<unknown>) => void tarea);
  const app = express();
  app.disable('x-powered-by');
  // Detrás de Firebase Hosting la IP real del cliente llega en X-Forwarded-For.
  app.set('trust proxy', config.proxies);
  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));

  const sinLimite: RequestHandler = (_req, _res, next) => next();
  /**
   * Límite por conexión (la IP real, ver `trust proxy`). Por omisión cuenta todo en una ventana de un
   * minuto; `soloFallos` cuenta solo las respuestas con error, para frenar a quien adivina claves.
   */
  const limitar = (
    porVentana: number,
    mensaje: string,
    { ventanaMs = 60_000, soloFallos = false }: { ventanaMs?: number; soloFallos?: boolean } = {},
  ): RequestHandler =>
    opciones.limitarSolicitudes === false
      ? sinLimite
      : rateLimit({
          windowMs: ventanaMs,
          limit: porVentana,
          skipSuccessfulRequests: soloFallos,
          standardHeaders: 'draft-8',
          legacyHeaders: false,
          handler: (_req, _res, next) => next(new ErrorHttp(429, 'demasiadas_solicitudes', mensaje)),
        });
  const limiteSolicitudes = limitar(20, 'Recibimos muchas solicitudes seguidas. Espera un minuto e intenta de nuevo.');
  const limiteLlegadas = limitar(30, 'Demasiadas visitas seguidas desde la misma conexión.');
  // Consulta pública de una cotización por su código: la página la pide una vez por visita, así que 60
  // por minuto alcanza aunque un taller entero comparta la conexión, y frena a quien prueba códigos.
  const limiteConsultas = limitar(60, 'Consultaste muchas cotizaciones seguidas. Espera un minuto e intenta de nuevo.');
  // El asistente llama a Gemini: 12 preguntas por minuto y 60 por hora desde una misma conexión, para
  // que nadie agote solo el tope diario de respuestas con IA (después responde el respaldo por reglas).
  const limiteAsistente: RequestHandler[] = [
    limitar(12, 'Hiciste muchas preguntas seguidas. Espera un minuto y vuelve a escribir.'),
    limitar(60, 'Llegaste al máximo de preguntas por hora desde esta conexión. Vuelve a intentarlo más tarde.', {
      ventanaMs: 60 * 60_000,
    }),
  ];
  // Frena los intentos de adivinar contraseñas: 8 intentos por minuto y, además, 10 intentos fallidos
  // en 15 minutos bloquean la conexión hasta que pase la ventana. Un ingreso correcto no cuenta.
  const limiteIngreso: RequestHandler[] = [
    limitar(8, 'Demasiados intentos de ingreso. Espera un minuto e intenta de nuevo.'),
    limitar(10, 'Demasiados intentos fallidos desde esta conexión. Espera 15 minutos e intenta de nuevo.', {
      ventanaMs: 15 * 60_000,
      soloFallos: true,
    }),
  ];

  const mensajes = crearServicioMensajes(db, config, reloj, enSegundoPlano);
  const auditoria = crearAuditoria(db, reloj);
  const tarifas = crearTarifas(db);
  const sesiones = crearServicioSesiones(db, config, reloj);
  const conocimiento = crearConocimiento(db);
  const campanas = crearServicioCampanas(db, config, reloj);
  const cartera = crearCartera(db, tarifas);
  const inventario = crearInventario(db, reloj, auditoria);
  const bandeja = crearServicioBandeja(db, config, tarifas, crearServicioIA(config, conocimiento.paraIA), mensajes, auditoria, reloj);
  const cotizaciones = crearServicioCotizaciones(db, config, mensajes, tarifas, reloj, (id) => {
    // La IA trabaja en segundo plano: el cliente no espera por ella.
    enSegundoPlano(bandeja.prepararBorrador(id).catch((error: unknown) => console.error(error)));
  });

  const seguimiento = crearServicioSeguimiento(db, config, tarifas, mensajes, auditoria, reloj);
  const tareas = (): ResultadoSeguimiento => {
    // La alerta de ROAS viaja a Make en segundo plano, como los demás avisos.
    enSegundoPlano(campanas.avisarRoasBajo().catch((error: unknown) => console.error(error)));
    return seguimiento.procesar();
  };

  // Las respuestas de la API llevan datos de cada persona: ningún intermediario las guarda.
  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  app.use(sesiones.cargarSesion);
  const contarReferencias = db.prepare('SELECT COUNT(*) AS total FROM referencias');

  app.get('/api/salud', (_req, res) => {
    const { total } = contarReferencias.get() as { total: number };
    const cuerpo: RespuestaSalud = { ok: true, referencias: total, version: VERSION };
    res.json(cuerpo);
  });

  const catalogo = crearCatalogo(db);
  app.use('/api/referencias', rutasReferencias(catalogo));
  // Preguntas frecuentes: la base de conocimiento, pública y de solo lectura.
  app.get('/api/conocimiento', (req, res) => {
    const texto = typeof req.query.q === 'string' ? req.query.q.slice(0, 60) : undefined;
    res.json({ entradas: conocimiento.listar(texto) });
  });
  // Asistente del catálogo: público, con su propio límite y sin guardar la conversación. Responde con
  // Gemini y, si no está o su respuesta no pasa los controles, con reglas (control 8).
  const asistente = crearAsistente(config, catalogo, conocimiento, reloj);
  app.post('/api/asistente', ...limiteAsistente, async (req, res) => {
    const { mensajes } = esquemaConversacion.parse(req.body ?? {});
    res.json({ respuesta: await asistente.responder(mensajes) });
  });
  app.use('/api/cotizaciones', rutasCotizaciones(cotizaciones, seguimiento, limiteSolicitudes, limiteConsultas));
  app.use('/api/bajas', rutasBajas(seguimiento, limiteSolicitudes));
  // Llegadas por enlace de campaña o desde otra página. Pública, con su propio límite, y siempre
  // responde 204: lo que no trae código ni viene de otra página simplemente no se guarda.
  const llegadas = crearServicioLlegadas(db, config, reloj, campanas);
  app.post('/api/llegadas', limiteLlegadas, (req, res) => {
    const llegada = esquemaLlegada.safeParse(req.body ?? {});
    if (llegada.success) llegadas.registrar(llegada.data);
    res.status(204).end();
  });

  // La función de la nube no tiene reloj: una tarea programada llama aquí cada minuto con la clave.
  // Sin clave configurada la ruta no existe.
  app.post('/api/tareas/reloj', (req, res) => {
    const recibida = Buffer.from(String(req.headers['x-tareas-clave'] ?? ''));
    const esperada = Buffer.from(config.tareasClave ?? '');
    if (esperada.length === 0 || recibida.length !== esperada.length || !timingSafeEqual(recibida, esperada)) {
      throw new ErrorHttp(404, 'no_encontrado', 'Esta ruta de la API no existe.');
    }
    res.json({ seguimiento: tareas() });
  });
  app.use('/api/sesion', rutasSesion(sesiones, config, limiteIngreso));
  app.use('/api/bandeja', rutasBandeja(bandeja));
  // Tablero de solo lectura: lo consulta la interfaz y solo responde a gerencia.
  const tablero = crearTablero(db, reloj, campanas);
  app.get('/api/gerencia/tablero', exigirRol('gerencia'), (_req, res) => {
    res.json({ tablero: tablero() });
  });
  // Ganancias y pérdidas: la consultan la auditoría y el tablero; solo gerencia.
  const resultados = crearResultados(db, reloj);
  app.get('/api/gerencia/resultados', exigirRol('gerencia'), (_req, res) => {
    res.json({ resultados: resultados() });
  });
  app.get('/api/gerencia/llegadas', exigirRol('gerencia'), (_req, res) => {
    res.json({ llegadas: llegadas.panel() });
  });
  // Paneles de negocio, solo para gerencia: campañas (Marketing) y cartera e inventario (E-Commerce).
  app.get('/api/gerencia/campanas', exigirRol('gerencia'), (_req, res) => {
    res.json({ panel: campanas.panel() });
  });
  app.get('/api/gerencia/cartera', exigirRol('gerencia'), (_req, res) => {
    res.json({ cartera: cartera.cartera(), reorden: inventario.estado() });
  });
  app.use('/api/gerencia', rutasGerencia(db, tarifas, auditoria, inventario));
  app.use('/api/mis-cotizaciones', rutasCliente(db, cotizaciones));
  app.use('/api/interno/catalogo', rutasCatalogoInterno(db, tarifas, inventario));

  // Cualquier otra ruta de la API responde con un error claro, no con la interfaz.
  app.use('/api', (_req, res) => {
    const cuerpo: ErrorApi = {
      error: { codigo: 'no_encontrado', mensaje: 'Esta ruta de la API no existe.' },
    };
    res.status(404).json(cuerpo);
  });

  // La interfaz la sirve la propia API. Las rutas del navegador caen en index.html.
  const indice = path.join(config.rutaWeb, 'index.html');
  if (existsSync(indice)) {
    app.use(express.static(config.rutaWeb, { index: false, maxAge: '1h' }));
    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      res.sendFile(indice);
    });
  }

  app.use(manejarErrores);

  return { app, tareas };
}
