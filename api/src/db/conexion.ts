import Database from 'better-sqlite3';
import { ESQUEMA } from './esquema.js';

export type BaseDatos = Database.Database;

/** Abre el archivo SQLite, activa las llaves foráneas y crea las tablas que falten. */
export function abrirBase(ruta: string): BaseDatos {
  const db = new Database(ruta);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(ESQUEMA);
  return db;
}
