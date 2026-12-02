// Reconstruye el .env local a partir del secreto CARSYSTEM_ENV de Secret Manager.
// Sirve para seguir trabajando en otro equipo sin copiar claves por correo ni por chat.
//
//   npx firebase-tools login      (una vez por equipo)
//   npm run env:traer
//
// Toma .env.example como molde, rellena las variables que guarda el secreto y deja las de la
// máquina local (puerto, dirección, ruta de la base) con su valor por defecto. Nunca imprime valores.
// No pisa un .env existente salvo con --forzar.

import { execSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const destino = `${raiz}.env`;
const forzar = process.argv.includes('--forzar');

if (existsSync(destino) && !forzar) {
  console.error('Ya existe un .env. Para reemplazarlo: npm run env:traer -- --forzar');
  process.exit(1);
}

const proyecto = JSON.parse(readFileSync(`${raiz}.firebaserc`, 'utf8')).projects.default;
let secreto;
try {
  secreto = execSync(`npx -y firebase-tools@15.37.0 functions:secrets:access CARSYSTEM_ENV --project ${proyecto}`, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 10 * 1024 * 1024,
  });
} catch {
  console.error('No se pudo leer el secreto. Inicia sesión con «npx firebase-tools login» usando la cuenta dueña del proyecto.');
  process.exit(1);
}

const valores = parseEnv(secreto);
const simple = /^[\w\-.:/@+=]*$/;
const usadas = new Set();
const lineas = readFileSync(`${raiz}.env.example`, 'utf8')
  .split(/\r?\n/)
  .map((linea) => {
    const clave = /^([A-Z_]+)=/.exec(linea)?.[1];
    if (!clave || valores[clave] === undefined) return linea;
    usadas.add(clave);
    const valor = valores[clave];
    return `${clave}=${simple.test(valor) ? valor : JSON.stringify(valor)}`;
  });

writeFileSync(destino, lineas.join('\n'));
console.log(`.env creado con ${usadas.size} variables traídas del secreto: ${[...usadas].join(', ')}`);
const sobran = Object.keys(valores).filter((clave) => !usadas.has(clave));
if (sobran.length > 0) console.log(`En el secreto y sin lugar en .env.example: ${sobran.join(', ')}`);
