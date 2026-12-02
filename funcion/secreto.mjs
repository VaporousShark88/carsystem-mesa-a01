// Arma el contenido del secreto CARSYSTEM_ENV a partir del .env local y lo escribe en la salida.
// Solo pasan las variables que la función necesita; las de la máquina local (puerto, ruta de la
// base, dirección) no van, porque en la nube las fija funcion/src/entorno.ts.
//
//   npm run secreto:subir
//
// El contenido nunca se imprime en pantalla si se usa con la tubería de arriba.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const NECESARIAS = [
  'CLAVE_CLIENTE',
  'CLAVE_ASESOR',
  'CLAVE_GERENCIA',
  'GEMINI_API_KEY',
  'GEMINI_MODEL',
  'MAKE_WEBHOOK_COTIZACION',
  'MAKE_WEBHOOK_SEGUIMIENTO',
  'MAKE_WEBHOOK_ALERTAS',
  'MAKE_WEBHOOK_CLAVE',
  'SEGUIMIENTO_MINUTOS',
  // Sin esta clave, la tarea programada no puede despertar al motor de seguimiento.
  'TAREAS_CLAVE',
  'CORREO_PRUEBAS',
  // La función no los usa: viajan para poder reconstruir el .env en otro equipo (traer-env.mjs).
  'MAKE_CONEXION_GMAIL',
  'MAKE_HOOK_MENSAJES',
  'MAKE_HOOK_ALERTAS',
];

const local = parseEnv(readFileSync(fileURLToPath(new URL('../.env', import.meta.url)), 'utf8'));
const lineas = NECESARIAS.filter((clave) => local[clave]).map((clave) => `${clave}=${JSON.stringify(local[clave])}`);
const faltan = NECESARIAS.filter((clave) => !local[clave]);
if (faltan.length > 0) console.error(`Sin valor en el .env (no van al secreto): ${faltan.join(', ')}`);
process.stdout.write(`${lineas.join('\n')}\n`);
