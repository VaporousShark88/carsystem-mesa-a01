import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { type Express, type RequestHandler } from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import type { ErrorApi, RespuestaSalud } from '@shared/tipos';
import type { Config } from './config.js';
import type { BaseDatos } from './db/conexion.js';
import { crearServicioCotizaciones } from './dominio/cotizaciones.js';
import { ErrorHttp, manejarErrores } from './errores.js';
import { rutasCotizaciones } from './rutas/cotizaciones.js';
import { rutasReferencias } from './rutas/referencias.js';
import { crearServicioMensajes } from './servicios/mensajes.js';

export const VERSION = '0.2.0';

export interface OpcionesApp {
  /** Reloj inyectable para probar vigencias y ofertas. */
  reloj?: () => Date;
  /** Las pruebas apagan el límite de solicitudes. */
  limitarSolicitudes?: boolean;
}

/** Arma la aplicación: la API bajo /api y, en el mismo proceso, la interfaz compilada. */
export function crearApp(db: BaseDatos, config: Config, opciones: OpcionesApp = {}): Express {
  const reloj = opciones.reloj ?? (() => new Date());
  const app = express();
  app.disable('x-powered-by');
  // Detrás de Firebase Hosting la IP real del cliente llega en X-Forwarded-For.
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));

  const sinLimite: RequestHandler = (_req, _res, next) => next();
  const limiteSolicitudes =
    opciones.limitarSolicitudes === false
      ? sinLimite
      : rateLimit({
          windowMs: 60_000,
          limit: 20,
          standardHeaders: 'draft-8',
          legacyHeaders: false,
          handler: (_req, _res, next) =>
            next(
              new ErrorHttp(
                429,
                'demasiadas_solicitudes',
                'Recibimos muchas solicitudes seguidas. Espera un minuto e intenta de nuevo.',
              ),
            ),
        });

  const mensajes = crearServicioMensajes(db, config, reloj);
  const cotizaciones = crearServicioCotizaciones(db, config, mensajes, reloj);
  const contarReferencias = db.prepare('SELECT COUNT(*) AS total FROM referencias');

  app.get('/api/salud', (_req, res) => {
    const { total } = contarReferencias.get() as { total: number };
    const cuerpo: RespuestaSalud = { ok: true, referencias: total, version: VERSION };
    res.json(cuerpo);
  });

  app.use('/api/referencias', rutasReferencias(db));
  app.use('/api/cotizaciones', rutasCotizaciones(cotizaciones, limiteSolicitudes));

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
