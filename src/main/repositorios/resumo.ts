import type Database from 'better-sqlite3';
import { ehModo, type Habito, type HabitoDia, type ItemAgenda, type Modo, type PrioridadeDia, type Resumo } from '@shared/tipos';

type Db = Database.Database;
const agora = () => new Date().toISOString();

function validarModo(modo: Modo) {
  if (!ehModo(modo)) throw new Error(`Modo inválido: ${modo}`);
}

function validarHorario(h: string | null | undefined): string | null {
  const t = (h ?? '').trim();
  if (!t) return null;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw new Error(`Horário inválido: ${t}`);
  return t;
}

// ---------- foco e fechamento ----------

export function obterResumo(db: Db, diaId: number, modo: Modo): Resumo {
  const r = db
    .prepare(
      `SELECT foco, deu_certo AS deuCerto, travou, levar_amanha AS levarAmanha
       FROM resumos WHERE dia_id = ? AND modo = ?`,
    )
    .get(diaId, modo) as Resumo | undefined;
  return r ?? { foco: '', deuCerto: '', travou: '', levarAmanha: '' };
}

export function salvarResumo(db: Db, diaId: number, modo: Modo, dados: Partial<Resumo>): Resumo {
  validarModo(modo);
  const r = { ...obterResumo(db, diaId, modo), ...dados };
  db.prepare(
    `INSERT INTO resumos (dia_id, modo, foco, deu_certo, travou, levar_amanha, atualizado_em)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (dia_id, modo) DO UPDATE SET foco = excluded.foco, deu_certo = excluded.deu_certo,
       travou = excluded.travou, levar_amanha = excluded.levar_amanha, atualizado_em = excluded.atualizado_em`,
  ).run(diaId, modo, r.foco ?? '', r.deuCerto ?? '', r.travou ?? '', r.levarAmanha ?? '', agora());
  return obterResumo(db, diaId, modo);
}

// ---------- top 3 ----------

export function listarPrioridades(db: Db, diaId: number, modo: Modo): PrioridadeDia[] {
  const linhas = db
    .prepare('SELECT posicao, texto, cartao_id AS cartaoId FROM prioridades WHERE dia_id = ? AND modo = ?')
    .all(diaId, modo) as PrioridadeDia[];
  return ([1, 2, 3] as const).map(
    (posicao) => linhas.find((l) => l.posicao === posicao) ?? { posicao, texto: '', cartaoId: null },
  );
}

export function salvarPrioridade(db: Db, diaId: number, modo: Modo, p: PrioridadeDia): PrioridadeDia {
  validarModo(modo);
  if (![1, 2, 3].includes(p.posicao)) throw new Error('A prioridade vai de 1 a 3.');
  if (p.cartaoId !== null) {
    const c = db.prepare('SELECT dia_id, modo FROM cartoes WHERE id = ?').get(p.cartaoId) as
      | { dia_id: number; modo: Modo }
      | undefined;
    if (!c || c.dia_id !== diaId || c.modo !== modo) throw new Error('Esse cartão não é deste dia e modo.');
  }
  db.prepare(
    `INSERT INTO prioridades (dia_id, modo, posicao, texto, cartao_id) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (dia_id, modo, posicao) DO UPDATE SET texto = excluded.texto, cartao_id = excluded.cartao_id`,
  ).run(diaId, modo, p.posicao, p.texto ?? '', p.cartaoId);
  return listarPrioridades(db, diaId, modo)[p.posicao - 1];
}

// ---------- agenda ----------

export function listarAgenda(db: Db, diaId: number, modo: Modo): ItemAgenda[] {
  return db
    .prepare(
      `SELECT id, horario, descricao FROM agenda
       WHERE dia_id = ? AND modo = ? AND excluido_em IS NULL
       ORDER BY horario IS NULL, horario, id`,
    )
    .all(diaId, modo) as ItemAgenda[];
}

function obterItemAgenda(db: Db, id: number): ItemAgenda {
  const i = db
    .prepare('SELECT id, horario, descricao FROM agenda WHERE id = ? AND excluido_em IS NULL')
    .get(id) as ItemAgenda | undefined;
  if (!i) throw new Error('Item da agenda não encontrado.');
  return i;
}

export function criarItemAgenda(db: Db, diaId: number, modo: Modo, dados: Omit<ItemAgenda, 'id'>): ItemAgenda {
  validarModo(modo);
  const descricao = (dados.descricao ?? '').trim();
  if (!descricao) throw new Error('Escreva uma descrição.');
  const r = db
    .prepare('INSERT INTO agenda (dia_id, modo, horario, descricao, criado_em) VALUES (?, ?, ?, ?, ?)')
    .run(diaId, modo, validarHorario(dados.horario), descricao, agora());
  return obterItemAgenda(db, Number(r.lastInsertRowid));
}

export function editarItemAgenda(db: Db, id: number, dados: Partial<Omit<ItemAgenda, 'id'>>): ItemAgenda {
  const atual = obterItemAgenda(db, id);
  const descricao = dados.descricao !== undefined ? dados.descricao.trim() : atual.descricao;
  if (!descricao) throw new Error('Escreva uma descrição.');
  db.prepare('UPDATE agenda SET horario = ?, descricao = ? WHERE id = ?').run(
    dados.horario !== undefined ? validarHorario(dados.horario) : atual.horario,
    descricao,
    id,
  );
  return obterItemAgenda(db, id);
}

/** Exclusão lógica (dá para desfazer). */
export function excluirItemAgenda(db: Db, id: number): void {
  obterItemAgenda(db, id);
  db.prepare('UPDATE agenda SET excluido_em = ? WHERE id = ?').run(agora(), id);
}

export function restaurarItemAgenda(db: Db, id: number): ItemAgenda {
  db.prepare('UPDATE agenda SET excluido_em = NULL WHERE id = ?').run(id);
  return obterItemAgenda(db, id);
}

// ---------- hábitos ----------

/** Hábitos ativos do modo, com a marcação do dia (começam desmarcados todo dia). */
export function listarHabitosDoDia(db: Db, diaId: number, modo: Modo): HabitoDia[] {
  const linhas = db
    .prepare(
      `SELECT h.id, h.modo, h.nome, h.ordem, COALESCE(d.feito, 0) AS feito
       FROM habitos h LEFT JOIN habitos_dia d ON d.habito_id = h.id AND d.dia_id = ?
       WHERE h.modo = ? AND h.arquivado = 0
       ORDER BY h.ordem, h.id`,
    )
    .all(diaId, modo) as (Habito & { feito: number })[];
  return linhas.map((h) => ({ ...h, feito: !!h.feito }));
}

export function marcarHabito(db: Db, diaId: number, habitoId: number, feito: boolean): void {
  db.prepare(
    `INSERT INTO habitos_dia (dia_id, habito_id, feito) VALUES (?, ?, ?)
     ON CONFLICT (dia_id, habito_id) DO UPDATE SET feito = excluded.feito`,
  ).run(diaId, habitoId, feito ? 1 : 0);
}

function obterHabito(db: Db, id: number): Habito {
  const h = db.prepare('SELECT id, modo, nome, ordem FROM habitos WHERE id = ?').get(id) as Habito | undefined;
  if (!h) throw new Error('Hábito não encontrado.');
  return h;
}

export function criarHabito(db: Db, modo: Modo, nome: string): Habito {
  validarModo(modo);
  const n = (nome ?? '').trim();
  if (!n) throw new Error('Dê um nome ao hábito.');
  const { prox } = db
    .prepare('SELECT COALESCE(MAX(ordem), 0) + 1 AS prox FROM habitos WHERE modo = ?')
    .get(modo) as { prox: number };
  const r = db
    .prepare('INSERT INTO habitos (modo, nome, ordem, criado_em) VALUES (?, ?, ?, ?)')
    .run(modo, n, prox, agora());
  return obterHabito(db, Number(r.lastInsertRowid));
}

export function renomearHabito(db: Db, id: number, nome: string): Habito {
  const n = (nome ?? '').trim();
  if (!n) throw new Error('Dê um nome ao hábito.');
  obterHabito(db, id);
  db.prepare('UPDATE habitos SET nome = ? WHERE id = ?').run(n, id);
  return obterHabito(db, id);
}

/** Arquivar tira o hábito da lista; as marcações antigas continuam guardadas. */
export function arquivarHabito(db: Db, id: number, arquivado: boolean): void {
  obterHabito(db, id);
  db.prepare('UPDATE habitos SET arquivado = ? WHERE id = ?').run(arquivado ? 1 : 0, id);
}
