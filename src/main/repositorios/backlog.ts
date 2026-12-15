import type Database from 'better-sqlite3';
import { ehModo, type Modo, type ResultadoBacklog } from '@shared/tipos';
import { criarCartao } from './quadro';

type Db = Database.Database;

function validarModo(modo: Modo) {
  if (!ehModo(modo)) throw new Error(`Modo inválido: ${modo}`);
}

export function obterBacklog(db: Db, modo: Modo): string {
  validarModo(modo);
  const r = db.prepare('SELECT texto FROM backlogs WHERE modo = ?').get(modo) as { texto: string } | undefined;
  return r?.texto ?? '';
}

export function salvarBacklog(db: Db, modo: Modo, texto: string): void {
  validarModo(modo);
  db.prepare(
    `INSERT INTO backlogs (modo, texto, atualizado_em) VALUES (?, ?, ?)
     ON CONFLICT (modo) DO UPDATE SET texto = excluded.texto, atualizado_em = excluded.atualizado_em`,
  ).run(modo, texto, new Date().toISOString());
}

/** Tira marcadores de lista do começo da linha: "- ", "* ", "• ", "1. ", "[ ] ". */
export function tituloDaLinha(linha: string): string {
  return linha
    .replace(/^\s*(?:[-*•+]\s+)?(?:\[[ xX]?\]\s+)?(?:\d+[.)]\s+)?/, '')
    .trim();
}

const dividir = (texto: string) => texto.split(/\r?\n/);

/**
 * "→ Quadro": cada linha indicada (com texto) vira um cartão no fim de "A fazer" e sai do backlog.
 * Recebe o texto atual da tela (que pode estar à frente do que foi salvo) e grava tudo numa transação.
 */
export function backlogParaQuadro(
  db: Db,
  modo: Modo,
  diaId: number,
  texto: string,
  linhas: number[],
): ResultadoBacklog {
  validarModo(modo);
  const todas = dividir(texto);
  const escolhidas = [...new Set(linhas)]
    .filter((i) => Number.isInteger(i) && i >= 0 && i < todas.length)
    .sort((a, b) => a - b)
    .filter((i) => tituloDaLinha(todas[i]) !== '');
  if (!escolhidas.length) throw new Error('Selecione uma linha do backlog que tenha texto.');

  const afazer = db.prepare("SELECT id FROM colunas WHERE chave = 'afazer'").get() as { id: number } | undefined;
  if (!afazer) throw new Error('Coluna "A fazer" não encontrada.');

  return db.transaction(() => {
    const cartoes = escolhidas.map((i) =>
      criarCartao(db, { diaId, modo, colunaId: afazer.id, titulo: tituloDaLinha(todas[i]) }),
    );
    const removidas = new Set(escolhidas);
    const restante = todas.filter((_, i) => !removidas.has(i)).join('\n');
    salvarBacklog(db, modo, restante);
    return { texto: restante, cartoes, linhas: escolhidas.map((i) => ({ indice: i, texto: todas[i] })) };
  })();
}

/** Desfaz o "→ Quadro": recoloca as linhas nas posições originais (ou no fim, se o texto encolheu). */
export function devolverAoBacklog(db: Db, modo: Modo, linhas: { indice: number; texto: string }[]): string {
  const atual = obterBacklog(db, modo);
  const todas = atual === '' ? [] : dividir(atual);
  for (const l of [...linhas].sort((a, b) => a.indice - b.indice)) {
    todas.splice(Math.min(Math.max(0, l.indice), todas.length), 0, l.texto);
  }
  const novo = todas.join('\n');
  salvarBacklog(db, modo, novo);
  return novo;
}
