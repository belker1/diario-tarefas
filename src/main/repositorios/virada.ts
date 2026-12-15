import type Database from 'better-sqlite3';
import { ehModo, type Cartao, type Modo, type SugestaoVirada } from '@shared/tipos';
import { listarCartoes, obterCartao } from './quadro';

type Db = Database.Database;

function validarModo(modo: Modo) {
  if (!ehModo(modo)) throw new Error(`Modo inválido: ${modo}`);
}

function dataDoDia(db: Db, diaId: number): string {
  const d = db.prepare('SELECT data FROM dias WHERE id = ?').get(diaId) as { data: string } | undefined;
  if (!d) throw new Error('Dia não encontrado.');
  return d.data;
}

const jaDecidida = (db: Db, diaId: number, modo: Modo) =>
  !!db.prepare('SELECT 1 FROM viradas WHERE dia_id = ? AND modo = ?').get(diaId, modo);

/**
 * Último dia antes deste que tem cartões no modo. Assim, depois de um fim de semana sem abrir
 * o app, a oferta vem da sexta-feira, e não de um sábado vazio.
 */
function diaAnteriorComCartoes(db: Db, diaId: number, modo: Modo): { id: number; data: string } | undefined {
  return db
    .prepare(
      `SELECT d.id, d.data FROM dias d
       WHERE d.data < ? AND EXISTS (
         SELECT 1 FROM cartoes c WHERE c.dia_id = d.id AND c.modo = ? AND c.excluido_em IS NULL)
       ORDER BY d.data DESC LIMIT 1`,
    )
    .get(dataDoDia(db, diaId), modo) as { id: number; data: string } | undefined;
}

/** Pendentes = A fazer, Fazendo e Aguardando que ainda não foram levados para outro dia. */
function pendentesDoDia(db: Db, diaId: number, modo: Modo): Cartao[] {
  const feito = db.prepare("SELECT id FROM colunas WHERE chave = 'feito'").get() as { id: number };
  return listarCartoes(db, diaId, modo).filter((c) => c.colunaId !== feito.id && c.levadoPara === null);
}

/** A oferta da virada para este dia e modo, ou null se não há o que trazer ou já foi respondida. */
export function sugestaoVirada(db: Db, diaId: number, modo: Modo): SugestaoVirada | null {
  validarModo(modo);
  if (jaDecidida(db, diaId, modo)) return null;
  const anterior = diaAnteriorComCartoes(db, diaId, modo);
  if (!anterior) return null;
  const cartoes = pendentesDoDia(db, anterior.id, modo);
  return cartoes.length ? { deData: anterior.data, cartoes } : null;
}

function registrarDecisao(db: Db, diaId: number, modo: Modo, deDiaId: number | null, trazidos: number) {
  db.prepare(
    `INSERT INTO viradas (dia_id, modo, de_dia_id, trazidos, decidida_em) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (dia_id, modo) DO NOTHING`,
  ).run(diaId, modo, deDiaId, trazidos, new Date().toISOString());
}

/**
 * Traz os cartões escolhidos para o dia: cada um vira uma cópia na mesma coluna (no fim, mantendo a
 * ordem entre eles), com "desde" = o dia em que a tarefa nasceu. O original fica no dia antigo,
 * marcado como "levado para". Só aceita cartões que estão na oferta.
 */
export function aplicarVirada(db: Db, diaId: number, modo: Modo, ids: number[]): Cartao[] {
  validarModo(modo);
  const sugestao = sugestaoVirada(db, diaId, modo);
  if (!sugestao) throw new Error('Não há pendentes para trazer (ou a virada já foi feita hoje).');
  const permitidos = new Map(sugestao.cartoes.map((c) => [c.id, c]));
  const escolhidos = sugestao.cartoes.filter((c) => ids.includes(c.id));
  if (ids.some((id) => !permitidos.has(id))) throw new Error('Algum cartão escolhido não está entre os pendentes.');
  const deDia = escolhidos[0]?.diaId ?? sugestao.cartoes[0].diaId;

  const proxOrdem = db.prepare(
    `SELECT COALESCE(MAX(ordem), 0) + 1 AS prox FROM cartoes
     WHERE dia_id = ? AND modo = ? AND coluna_id = ? AND excluido_em IS NULL`,
  );
  const inserir = db.prepare(
    `INSERT INTO cartoes (dia_id, modo, coluna_id, titulo, nota, etiqueta_id, prioridade, horario, ordem,
                          origem_id, desde_data, criado_em, atualizado_em)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  const marcarLevado = db.prepare('UPDATE cartoes SET levado_para_dia_id = ?, atualizado_em = ? WHERE id = ?');

  return db.transaction(() => {
    const t = new Date().toISOString();
    const novos = escolhidos.map((c) => {
      const { prox } = proxOrdem.get(diaId, modo, c.colunaId) as { prox: number };
      const r = inserir.run(
        diaId,
        modo,
        c.colunaId,
        c.titulo,
        c.nota,
        c.etiquetaId,
        c.prioridade,
        c.horario,
        prox,
        c.id,
        c.desdeData ?? sugestao.deData,
        t,
        t,
      );
      marcarLevado.run(diaId, t, c.id);
      return obterCartao(db, Number(r.lastInsertRowid));
    });
    registrarDecisao(db, diaId, modo, deDia, novos.length);
    return novos;
  })();
}

/** "Agora não": a oferta não aparece de novo neste dia e modo. */
export function dispensarVirada(db: Db, diaId: number, modo: Modo): void {
  validarModo(modo);
  registrarDecisao(db, diaId, modo, null, 0);
}
