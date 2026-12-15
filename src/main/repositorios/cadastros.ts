// Cadastros editados na aba Configurações: colunas, etiquetas de projeto e hábitos.
// Nada é apagado: etiquetas e hábitos são arquivados (os cartões e o histórico continuam como estão).
import type Database from 'better-sqlite3';
import {
  CORES_COLUNA,
  ehModo,
  type Coluna,
  type CorColuna,
  type Etiqueta,
  type HabitoCadastro,
  type Modo,
} from '@shared/tipos';
import { listarColunas, listarEtiquetas } from './quadro';

type Db = Database.Database;

const COR_HEX = /^#[0-9a-f]{6}$/i;

function nomeValido(nome: unknown, oQue: string, max = 40): string {
  const n = typeof nome === 'string' ? nome.trim().replace(/\s+/g, ' ') : '';
  if (!n) throw new Error(`Dê um nome ${oQue}.`);
  if (n.length > max) throw new Error(`Nome muito longo (máximo ${max} letras).`);
  return n;
}

/** Grava a nova ordem: os ids precisam ser exatamente os do conjunto atual. */
function reordenar(db: Db, tabela: 'etiquetas' | 'habitos', atuais: number[], ids: number[]): void {
  const a = [...atuais].sort((x, y) => x - y).join(',');
  const b = [...ids].sort((x, y) => x - y).join(',');
  if (a !== b) throw new Error('A lista mudou enquanto você reordenava. Abra a tela de novo.');
  const up = db.prepare(`UPDATE ${tabela} SET ordem = ? WHERE id = ?`);
  db.transaction(() => ids.forEach((id, i) => up.run(i + 1, id)))();
}

// ---------- colunas (as quatro são fixas: dá para mudar nome e cor) ----------

export function editarColuna(db: Db, id: number, dados: { nome?: string; cor?: CorColuna }): Coluna[] {
  if (!db.prepare('SELECT 1 FROM colunas WHERE id = ?').get(id)) throw new Error('Coluna não encontrada.');
  if (dados.nome !== undefined) db.prepare('UPDATE colunas SET nome = ? WHERE id = ?').run(nomeValido(dados.nome, 'à coluna', 24), id);
  if (dados.cor !== undefined) {
    if (!CORES_COLUNA.includes(dados.cor)) throw new Error(`Cor inválida: ${dados.cor}`);
    db.prepare('UPDATE colunas SET cor = ? WHERE id = ?').run(dados.cor, id);
  }
  return listarColunas(db);
}

// ---------- etiquetas ----------

function nomeDeEtiquetaLivre(db: Db, nome: string, id: number | null) {
  const outra = db.prepare('SELECT id FROM etiquetas WHERE nome = ? COLLATE NOCASE').get(nome) as
    | { id: number }
    | undefined;
  if (outra && outra.id !== id) throw new Error(`Já existe uma etiqueta “${nome}”.`);
}

export function criarEtiqueta(db: Db, nome: string, cor: string): Etiqueta[] {
  const n = nomeValido(nome, 'à etiqueta');
  if (!COR_HEX.test(cor)) throw new Error('Cor inválida.');
  nomeDeEtiquetaLivre(db, n, null);
  const { prox } = db.prepare('SELECT COALESCE(MAX(ordem), 0) + 1 AS prox FROM etiquetas').get() as { prox: number };
  db.prepare('INSERT INTO etiquetas (nome, cor, ordem) VALUES (?, ?, ?)').run(n, cor.toLowerCase(), prox);
  return listarEtiquetas(db);
}

export function editarEtiqueta(
  db: Db,
  id: number,
  dados: { nome?: string; cor?: string; arquivada?: boolean },
): Etiqueta[] {
  if (!db.prepare('SELECT 1 FROM etiquetas WHERE id = ?').get(id)) throw new Error('Etiqueta não encontrada.');
  db.transaction(() => {
    if (dados.nome !== undefined) {
      const n = nomeValido(dados.nome, 'à etiqueta');
      nomeDeEtiquetaLivre(db, n, id);
      db.prepare('UPDATE etiquetas SET nome = ? WHERE id = ?').run(n, id);
    }
    if (dados.cor !== undefined) {
      if (!COR_HEX.test(dados.cor)) throw new Error('Cor inválida.');
      db.prepare('UPDATE etiquetas SET cor = ? WHERE id = ?').run(dados.cor.toLowerCase(), id);
    }
    if (dados.arquivada !== undefined)
      db.prepare('UPDATE etiquetas SET arquivada = ? WHERE id = ?').run(dados.arquivada ? 1 : 0, id);
  })();
  return listarEtiquetas(db);
}

export function ordenarEtiquetas(db: Db, ids: number[]): Etiqueta[] {
  const atuais = (db.prepare('SELECT id FROM etiquetas').all() as { id: number }[]).map((e) => e.id);
  reordenar(db, 'etiquetas', atuais, ids);
  return listarEtiquetas(db);
}

// ---------- hábitos (lista própria em cada modo) ----------

/** Todos os hábitos do modo, ativos primeiro e depois os arquivados. */
export function listarHabitos(db: Db, modo: Modo): HabitoCadastro[] {
  if (!ehModo(modo)) throw new Error(`Modo inválido: ${modo}`);
  const linhas = db
    .prepare('SELECT id, modo, nome, ordem, arquivado FROM habitos WHERE modo = ? ORDER BY arquivado, ordem, id')
    .all(modo) as (Omit<HabitoCadastro, 'arquivado'> & { arquivado: number })[];
  return linhas.map((h) => ({ ...h, arquivado: !!h.arquivado }));
}

export function ordenarHabitos(db: Db, modo: Modo, ids: number[]): HabitoCadastro[] {
  const atuais = listarHabitos(db, modo).map((h) => h.id);
  reordenar(db, 'habitos', atuais, ids);
  return listarHabitos(db, modo);
}
