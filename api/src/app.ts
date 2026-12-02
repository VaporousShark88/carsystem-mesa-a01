import { existsSync } from 'node:fs';
import path from 'node:path';
import express, { type ErrorRequestHandler, type Express } from 'express';
import helmet from 'helmet';
import type { ErrorApi, RespuestaSalud } from '@shared/tipos';
import type { Config } from './config.js';
import type { BaseDatos } from './db/conexion.js';
import { rutasReferencias } from './rutas/referencias.js';

export const VERSION = '0.1.0';

/** Arma la aplicación: la API bajo /api y, en el mismo proceso, la interfaz compilada. */
export function crearApp(db: BaseDatos, config: Config): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));

  const contarReferencias = db.prepare('SELECT COUNT(*) AS total FROM referencias');

  app.get('/api/salud', (_req, res) => {
    const { total } = contarReferencias.get() as { total: number };
    const cuerpo: RespuestaSalud = { ok: true, referencias: total, version: VERSION };
    res.json(cuerpo);
  });

  app.use('/api/referencias', rutasReferencias(db));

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

  const manejarError: ErrorRequestHandler = (error, _req, res, _next) => {
    const esJsonInvalido = error instanceof SyntaxError;
    if (!esJsonInvalido) console.error(error);
    const cuerpo: ErrorApi = esJsonInvalido
      ? { error: { codigo: 'solicitud_invalida', mensaje: 'El cuerpo de la solicitud no es JSON válido.' } }
      : { error: { codigo: 'error_interno', mensaje: 'Ocurrió un error inesperado. Intenta de nuevo.' } };
    res.status(esJsonInvalido ? 400 : 500).json(cuerpo);
  };
  app.use(manejarError);

  return app;
}
