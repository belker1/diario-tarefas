import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { migrar } from './migracoes';

export const ARQUIVO_BANCO = 'diario.db';

/** Abre (ou cria) o diario.db na pasta indicada e aplica as migrações. */
export function abrirBanco(pasta: string): Database.Database {
  mkdirSync(pasta, { recursive: true });
  const db = new Database(join(pasta, ARQUIVO_BANCO));
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  migrar(db);
  return db;
}
