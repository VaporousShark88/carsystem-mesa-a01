import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { type Express, type RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { ErrorApi, RespuestaSalud } from '@shared/tipos';
import type { Config } from './config.js';
import type { BaseDatos } from './db/conexion.js';
import { crearServicioBandeja } from './dominio/bandeja.js';
import { crearServicioCotizaciones } from './dominio/cotizaciones.js';
import { crearTablero } from './dominio/tablero.js';
import { crearTarifas } from './dominio/tarifas.js';
import { ErrorHttp, manejarErrores } from './errores.js';
import { rutasCotizaciones } from './rutas/cotizaciones.js';
import { rutasBandeja, rutasCatalogoInterno, rutasCliente, rutasGerencia, rutasSesion } from './rutas/interno.js';
import { rutasReferencias } from './rutas/referencias.js';
import { crearServicioSesiones, exigirRol } from './seguridad/sesiones.js';
import { crearAuditoria } from './servicios/auditoria.js';
import { crearServicioIA } from './servicios/ia.js';
import { crearServicioMensajes } from './servicios/mensajes.js';

export const VERSION = '0.4.0';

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

/** Arma la aplicación: la API bajo /api y, en el mismo proceso, la interfaz compilada. */
export function crearApp(db: BaseDatos, config: Config, opciones: OpcionesApp = {}): Express {
  const reloj = opciones.reloj ?? (() => new Date());
  const enSegundoPlano = opciones.enSegundoPlano ?? ((tarea: Promise<unknown>) => void tarea);
  const app = express();
  app.disable('x-powered-by');
  // Detrás de Firebase Hosting la IP real del cliente llega en X-Forwarded-For.
  app.set('trust proxy', config.proxies);
  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));

  const sinLimite: RequestHandler = (_req, _res, next) => next();
  const limitar = (porMinuto: number, mensaje: string): RequestHandler =>
    opciones.limitarSolicitudes === false
      ? sinLimite
      : rateLimit({
          windowMs: 60_000,
          limit: porMinuto,
          standardHeaders: 'draft-8',
          legacyHeaders: false,
          handler: (_req, _res, next) => next(new ErrorHttp(429, 'demasiadas_solicitudes', mensaje)),
        });
  const limiteSolicitudes = limitar(20, 'Recibimos muchas solicitudes seguidas. Espera un minuto e intenta de nuevo.');
  // Frena los intentos de adivinar contraseñas.
  const limiteIngreso = limitar(8, 'Demasiados intentos de ingreso. Espera un minuto e intenta de nuevo.');

  const mensajes = crearServicioMensajes(db, config, reloj, enSegundoPlano);
  const auditoria = crearAuditoria(db, reloj);
  const tarifas = crearTarifas(db);
  const sesiones = crearServicioSesiones(db, config, reloj);
  const bandeja = crearServicioBandeja(db, config, tarifas, crearServicioIA(config), mensajes, auditoria, reloj);
  const cotizaciones = crearServicioCotizaciones(db, config, mensajes, tarifas, reloj, (id) => {
    // La IA trabaja en segundo plano: el cliente no espera por ella.
    enSegundoPlano(bandeja.prepararBorrador(id).catch((error: unknown) => console.error(error)));
  });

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

  app.use('/api/referencias', rutasReferencias(db));
  app.use('/api/cotizaciones', rutasCotizaciones(cotizaciones, limiteSolicitudes));
  app.use('/api/sesion', rutasSesion(sesiones, config, limiteIngreso));
  app.use('/api/bandeja', rutasBandeja(bandeja));
  // Tablero de solo lectura: lo consulta la interfaz y solo responde a gerencia.
  const tablero = crearTablero(db, reloj);
  app.get('/api/gerencia/tablero', exigirRol('gerencia'), (_req, res) => {
    res.json({ tablero: tablero() });
  });
  app.use('/api/gerencia', rutasGerencia(db, tarifas, auditoria));
  app.use('/api/mis-cotizaciones', rutasCliente(db, cotizaciones));
  app.use('/api/interno/catalogo', rutasCatalogoInterno(db, tarifas));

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

  return app;
}
