import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import path from 'node:path';

// Raíz del repositorio. Este archivo vive en api/src (desarrollo) y se empaqueta en api/dist
// (producción): en ambos casos la raíz queda dos niveles arriba.
export const RAIZ = path.resolve(import.meta.dirname, '../..');

// Las claves viven solo en .env, fuera del repositorio (control 4).
const rutaEnv = path.join(RAIZ, '.env');
if (existsSync(rutaEnv)) {
  process.loadEnvFile(rutaEnv);
}

function texto(nombre: string): string | null {
  const valor = process.env[nombre]?.trim();
  return valor ? valor : null;
}

function entero(nombre: string, porDefecto: number): number {
  const valor = Number.parseInt(process.env[nombre] ?? '', 10);
  return Number.isFinite(valor) && valor > 0 ? valor : porDefecto;
}

const secretoSesion = texto('SESSION_SECRET');

export const config = {
  puerto: entero('PORT', 3000),
  urlApp: texto('APP_URL') ?? 'http://localhost:3000',
  rutaBase: path.resolve(RAIZ, texto('DB_PATH') ?? './carsystem.db'),
  rutaDatos: path.join(RAIZ, 'data'),
  rutaWeb: path.join(RAIZ, 'web', 'dist'),
  // Sin secreto configurado se usa uno temporal: sirve para probar en local, pero las sesiones
  // se pierden al reiniciar.
  secretoSesion: secretoSesion ?? randomBytes(32).toString('hex'),
  secretoSesionTemporal: secretoSesion === null,
  claves: {
    cliente: texto('CLAVE_CLIENTE'),
    asesor: texto('CLAVE_ASESOR'),
    gerencia: texto('CLAVE_GERENCIA'),
  },
  gemini: {
    clave: texto('GEMINI_API_KEY'),
    modelo: texto('GEMINI_MODEL'),
  },
  make: {
    cotizacion: texto('MAKE_WEBHOOK_COTIZACION'),
    seguimiento: texto('MAKE_WEBHOOK_SEGUIMIENTO'),
    alertas: texto('MAKE_WEBHOOK_ALERTAS'),
  },
  seguimientoMinutos: entero('SEGUIMIENTO_MINUTOS', 2),
  correoPruebas: texto('CORREO_PRUEBAS'),
} as const;

export type Config = typeof config;
