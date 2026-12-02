import Database from 'better-sqlite3';
import { ESQUEMA } from './esquema.js';

export type BaseDatos = Database.Database;

/** Minúsculas y sin tildes, para que «bateria» encuentre «Batería». */
export function sinTildes(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/** Abre el archivo SQLite, activa las llaves foráneas y crea las tablas que falten. */
export function abrirBase(ruta: string): BaseDatos {
  const db = new Database(ruta);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.function('sin_tildes', { deterministic: true }, (valor: unknown) =>
    typeof valor === 'string' ? sinTildes(valor) : valor,
  );
  db.exec(ESQUEMA);
  return db;
}
