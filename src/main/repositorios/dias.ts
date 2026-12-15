import type Database from 'better-sqlite3';
import type { Dia } from '@shared/tipos';

type Db = Database.Database;

export function obterDia(db: Db, id: number): Dia {
  const d = db.prepare('SELECT id, data, energia, humor FROM dias WHERE id = ?').get(id) as Dia | undefined;
  if (!d) throw new Error('Dia não encontrado.');
  return d;
}

/** Busca a página do dia; cria se ainda não existe. */
export function obterOuCriarDia(db: Db, data: string): Dia {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) throw new Error(`Data inválida: ${data}`);
  db.prepare('INSERT OR IGNORE INTO dias (data, criado_em) VALUES (?, ?)').run(data, new Date().toISOString());
  return db.prepare('SELECT id, data, energia, humor FROM dias WHERE data = ?').get(data) as Dia;
}

const nota = (v: number | null | undefined) => {
  if (v === null) return null;
  if (!Number.isInteger(v) || v! < 1 || v! > 5) throw new Error('Use um valor de 1 a 5.');
  return v!;
};

/** Energia e humor (1 a 5, ou null para limpar). Só muda o que foi enviado. */
export function definirEnergiaHumor(
  db: Db,
  diaId: number,
  dados: { energia?: number | null; humor?: number | null },
): Dia {
  const atual = obterDia(db, diaId);
  db.prepare('UPDATE dias SET energia = ?, humor = ? WHERE id = ?').run(
    dados.energia !== undefined ? nota(dados.energia) : atual.energia,
    dados.humor !== undefined ? nota(dados.humor) : atual.humor,
    diaId,
  );
  return obterDia(db, diaId);
}
