import type Database from 'better-sqlite3';
import {
  ehModo,
  type Cartao,
  type Coluna,
  type EdicaoCartao,
  type Etiqueta,
  type Modo,
  type NovoCartao,
  type Posicao,
  type Prioridade,
} from '@shared/tipos';

type Db = Database.Database;

interface LinhaCartao {
  id: number;
  dia_id: number;
  modo: Modo;
  coluna_id: number;
  titulo: string;
  nota: string | null;
  etiqueta_id: number | null;
  prioridade: Prioridade | null;
  horario: string | null;
  ordem: number;
  desde_data: string | null;
  concluido_em: string | null;
  levado_para: string | null;
}

const paraCartao = (l: LinhaCartao): Cartao => ({
  id: l.id,
  diaId: l.dia_id,
  modo: l.modo,
  colunaId: l.coluna_id,
  titulo: l.titulo,
  nota: l.nota,
  etiquetaId: l.etiqueta_id,
  prioridade: l.prioridade,
  horario: l.horario,
  ordem: l.ordem,
  desdeData: l.desde_data,
  concluidoEm: l.concluido_em,
  levadoPara: l.levado_para ?? null,
});

const agora = () => new Date().toISOString();

/** data (AAAA-MM-DD) do dia para onde o cartão foi levado na virada */
const LEVADO_PARA = '(SELECT data FROM dias WHERE id = c.levado_para_dia_id) AS levado_para';

export function listarColunas(db: Db): Coluna[] {
  return db.prepare('SELECT id, chave, nome, cor, ordem FROM colunas ORDER BY ordem').all() as Coluna[];
}

export function listarEtiquetas(db: Db): Etiqueta[] {
  const linhas = db
    .prepare('SELECT id, nome, cor, ordem, arquivada FROM etiquetas ORDER BY ordem, nome')
    .all() as (Omit<Etiqueta, 'arquivada'> & { arquivada: number })[];
  return linhas.map((e) => ({ ...e, arquivada: !!e.arquivada }));
}

export function obterCartao(db: Db, id: number): Cartao {
  const l = db.prepare(`SELECT c.*, ${LEVADO_PARA} FROM cartoes c WHERE c.id = ? AND c.excluido_em IS NULL`).get(id) as
    | LinhaCartao
    | undefined;
  if (!l) throw new Error('Cartão não encontrado.');
  return paraCartao(l);
}

export function listarCartoes(db: Db, diaId: number, modo: Modo): Cartao[] {
  const linhas = db
    .prepare(
      `SELECT c.*, ${LEVADO_PARA} FROM cartoes c JOIN colunas k ON k.id = c.coluna_id
       WHERE c.dia_id = ? AND c.modo = ? AND c.excluido_em IS NULL
       ORDER BY k.ordem, c.ordem, c.id`,
    )
    .all(diaId, modo) as LinhaCartao[];
  return linhas.map(paraCartao);
}

function chaveDaColuna(db: Db, colunaId: number): string {
  const c = db.prepare('SELECT chave FROM colunas WHERE id = ?').get(colunaId) as { chave: string } | undefined;
  if (!c) throw new Error('Coluna não encontrada.');
  return c.chave;
}

function limparTexto(v: string | null | undefined): string | null {
  const t = (v ?? '').trim();
  return t ? t : null;
}

function validarHorario(h: string | null | undefined): string | null {
  const t = limparTexto(h);
  if (t === null) return null;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw new Error(`Horário inválido: ${t}`);
  return t;
}

/** Cria o cartão no fim da coluna. */
export function criarCartao(db: Db, dados: NovoCartao): Cartao {
  const titulo = limparTexto(dados.titulo);
  if (!titulo) throw new Error('O cartão precisa de um título.');
  if (!ehModo(dados.modo)) throw new Error(`Modo inválido: ${dados.modo}`);
  const feito = chaveDaColuna(db, dados.colunaId) === 'feito';
  const { prox } = db
    .prepare(
      `SELECT COALESCE(MAX(ordem), 0) + 1 AS prox FROM cartoes
       WHERE dia_id = ? AND modo = ? AND coluna_id = ? AND excluido_em IS NULL`,
    )
    .get(dados.diaId, dados.modo, dados.colunaId) as { prox: number };
  const t = agora();
  const r = db
    .prepare(
      `INSERT INTO cartoes (dia_id, modo, coluna_id, titulo, nota, etiqueta_id, prioridade, horario, ordem,
                            concluido_em, criado_em, atualizado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      dados.diaId,
      dados.modo,
      dados.colunaId,
      titulo,
      limparTexto(dados.nota),
      dados.etiquetaId ?? null,
      dados.prioridade ?? null,
      validarHorario(dados.horario),
      prox,
      feito ? t : null,
      t,
      t,
    );
  return obterCartao(db, Number(r.lastInsertRowid));
}

export function editarCartao(db: Db, id: number, dados: EdicaoCartao): Cartao {
  const atual = obterCartao(db, id);
  const titulo = dados.titulo !== undefined ? limparTexto(dados.titulo) : atual.titulo;
  if (!titulo) throw new Error('O cartão precisa de um título.');
  db.prepare(
    `UPDATE cartoes SET titulo = ?, nota = ?, etiqueta_id = ?, prioridade = ?, horario = ?, atualizado_em = ?
     WHERE id = ?`,
  ).run(
    titulo,
    dados.nota !== undefined ? limparTexto(dados.nota) : atual.nota,
    dados.etiquetaId !== undefined ? dados.etiquetaId : atual.etiquetaId,
    dados.prioridade !== undefined ? dados.prioridade : atual.prioridade,
    dados.horario !== undefined ? validarHorario(dados.horario) : atual.horario,
    agora(),
    id,
  );
  return obterCartao(db, id);
}

/**
 * Aplica posições (coluna + ordem) numa transação. Ao entrar em "Feito" o cartão ganha
 * a data de conclusão; ao sair, perde.
 */
export function posicionarCartoes(db: Db, posicoes: Posicao[]): Cartao[] {
  const chaves = new Map(
    (db.prepare('SELECT id, chave FROM colunas').all() as { id: number; chave: string }[]).map((c) => [c.id, c.chave]),
  );
  const atualizar = db.prepare(
    `UPDATE cartoes SET coluna_id = ?, ordem = ?, atualizado_em = ?,
       concluido_em = CASE WHEN ? THEN COALESCE(concluido_em, ?) ELSE NULL END
     WHERE id = ? AND excluido_em IS NULL`,
  );
  return db.transaction(() => {
    const t = agora();
    for (const p of posicoes) {
      if (!chaves.has(p.colunaId)) throw new Error('Coluna não encontrada.');
      atualizar.run(p.colunaId, p.ordem, t, chaves.get(p.colunaId) === 'feito' ? 1 : 0, t, p.id);
    }
    return posicoes.map((p) => obterCartao(db, p.id));
  })();
}

/** Exclusão lógica: o cartão some do quadro, mas continua no banco e pode ser restaurado (Ctrl+Z). */
export function excluirCartao(db: Db, id: number): void {
  obterCartao(db, id);
  db.prepare('UPDATE cartoes SET excluido_em = ?, atualizado_em = ? WHERE id = ?').run(agora(), agora(), id);
}

export function restaurarCartao(db: Db, id: number): Cartao {
  db.prepare('UPDATE cartoes SET excluido_em = NULL, atualizado_em = ? WHERE id = ?').run(agora(), id);
  return obterCartao(db, id);
}
