import { existsSync, mkdirSync, renameSync } from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { ESQUEMA } from './esquema.js';

export type BaseDatos = Database.Database;

/**
 * Sube con cada cambio de tablas o columnas. Si el archivo existente es de otra versión, se guarda
 * una copia en respaldos/ y la base se crea de nuevo desde los CSV.
 */
const VERSION_ESQUEMA = 5;

/** Minúsculas y sin tildes, para que «bateria» encuentre «Batería». */
export function sinTildes(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function apartarSiEsDeOtraVersion(ruta: string): void {
  if (ruta === ':memory:' || !existsSync(ruta)) return;
  const previa = new Database(ruta);
  const version = previa.pragma('user_version', { simple: true }) as number;
  previa.pragma('wal_checkpoint(TRUNCATE)');
  previa.close();
  if (version === VERSION_ESQUEMA) return;

  const carpeta = path.join(path.dirname(ruta), 'respaldos');
  mkdirSync(carpeta, { recursive: true });
  const marca = new Date().toISOString().replace(/[:.]/g, '-');
  const destino = path.join(carpeta, `carsystem-esquema-v${version}-${marca}.db`);
  renameSync(ruta, destino);
  console.log(`  Base:         el esquema cambió; la base anterior quedó en ${destino}`);
}

/** Abre el archivo SQLite, activa las llaves foráneas y crea las tablas que falten. */
export function abrirBase(ruta: string): BaseDatos {
  apartarSiEsDeOtraVersion(ruta);
  const db = new Database(ruta);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.function('sin_tildes', { deterministic: true }, (valor: unknown) =>
    typeof valor === 'string' ? sinTildes(valor) : valor,
  );
  db.exec(ESQUEMA);
  db.pragma(`user_version = ${VERSION_ESQUEMA}`);
  return db;
}
