import { tmpdir } from 'node:os';
import path from 'node:path';
import { parseEnv } from 'node:util';

// Este módulo se importa antes que la configuración de la API: deja listo el entorno de la nube.

/** La dirección pública: el sitio de Firebase Hosting que sirve la interfaz y reenvía /api. */
export const URL_PUBLICA = 'https://carsystem-connect.web.app';

// La función vive en funcion/lib; a su lado viaja data/ con los CSV.
process.env.CARSYSTEM_RAIZ = path.resolve(import.meta.dirname, '..');

// Las claves llegan desde Secret Manager en un solo secreto con el formato de un .env.
// Fuera de la nube (por ejemplo, cuando Firebase inspecciona el código al desplegar) no existe.
const secreto = process.env.CARSYSTEM_ENV;
if (secreto) Object.assign(process.env, parseEnv(secreto));

process.env.APP_URL = URL_PUBLICA;
// El único disco donde una función puede escribir es temporal; el estado duradero vive en el depósito.
process.env.DB_PATH = path.join(tmpdir(), 'carsystem.db');
// Delante de la función están Firebase Hosting y el balanceador de Google.
process.env.PROXIES_CONFIANZA ??= '2';
