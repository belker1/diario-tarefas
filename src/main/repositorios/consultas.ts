import type Database from 'better-sqlite3';
import type {
  DadosSemana,
  DiaDaSemana,
  FiltroModo,
  HabitoDaSemana,
  Modo,
  ResultadoBusca,
  TipoResultado,
} from '@shared/tipos';
import { contemTodos, termos, trecho } from '@shared/busca';
import { diaLogico, inicioDaSemana, somarDias } from '@shared/datas';
import { obterConfiguracoes } from './configuracoes';
import { listarEtiquetas } from './quadro';

type Db = Database.Database;

function validarFiltro(modo: FiltroModo) {
  if (modo !== 'ambos' && modo !== 'trabalho' && modo !== 'pessoal') throw new Error(`Modo inválido: ${modo}`);
}

/** Pedaço de SQL que filtra pelo modo (usa o parâmetro @modo). */
const filtroSql = (coluna: string, modo: FiltroModo) => (modo === 'ambos' ? '1 = 1' : `${coluna} = @modo`);

// ---------- semana ----------

/** Resumo da semana (segunda a domingo) que contém a data (sem data = esta semana): feitos por dia, grade de hábitos e notas. */
export function obterSemana(db: Db, data: string | null, modo: FiltroModo, agora = new Date()): DadosSemana {
  validarFiltro(modo);
  const hoje = diaLogico(agora, obterConfiguracoes(db).inicioDiaHora);
  const inicio = inicioDaSemana(data || hoje);
  const datas = Array.from({ length: 7 }, (_, i) => somarDias(inicio, i));
  const fim = datas[6];
  const p = { modo, inicio, fim };

  const diasExistentes = new Map(
    (
      db.prepare('SELECT id, data, energia, humor FROM dias WHERE data BETWEEN @inicio AND @fim').all(p) as {
        id: number;
        data: string;
        energia: number | null;
        humor: number | null;
      }[]
    ).map((d) => [d.data, d]),
  );

  const cartoes = db
    .prepare(
      `SELECT c.id, c.titulo, c.modo, c.etiqueta_id AS etiquetaId, d.data, k.chave
       FROM cartoes c JOIN dias d ON d.id = c.dia_id JOIN colunas k ON k.id = c.coluna_id
       WHERE d.data BETWEEN @inicio AND @fim AND c.excluido_em IS NULL AND ${filtroSql('c.modo', modo)}
       ORDER BY d.data, c.modo, c.ordem, c.id`,
    )
    .all(p) as { id: number; titulo: string; modo: Modo; etiquetaId: number | null; data: string; chave: string }[];

  const notas = db
    .prepare(
      `SELECT d.data, r.modo, r.foco, r.deu_certo AS deuCerto, r.travou, r.levar_amanha AS levarAmanha
       FROM resumos r JOIN dias d ON d.id = r.dia_id
       WHERE d.data BETWEEN @inicio AND @fim AND ${filtroSql('r.modo', modo)}
         AND (r.foco <> '' OR r.deu_certo <> '' OR r.travou <> '' OR r.levar_amanha <> '')
       ORDER BY d.data, r.modo DESC`,
    )
    .all(p) as ({ data: string } & DiaDaSemana['notas'][number])[];

  const dias: DiaDaSemana[] = datas.map((d) => {
    const doDia = cartoes.filter((c) => c.data === d);
    return {
      data: d,
      energia: diasExistentes.get(d)?.energia ?? null,
      humor: diasExistentes.get(d)?.humor ?? null,
      concluidos: doDia
        .filter((c) => c.chave === 'feito')
        .map(({ id, titulo, modo: m, etiquetaId }) => ({ id, titulo, modo: m, etiquetaId })),
      totalCartoes: doDia.length,
      notas: notas.filter((n) => n.data === d).map(({ data: _d, ...n }) => n), // eslint-disable-line @typescript-eslint/no-unused-vars
    };
  });

  // hábitos ativos, mais os arquivados que tiveram marcação nesta semana
  const marcas = db
    .prepare(
      `SELECT hd.habito_id AS habitoId, d.data FROM habitos_dia hd JOIN dias d ON d.id = hd.dia_id
       WHERE hd.feito = 1 AND d.data BETWEEN @inicio AND @fim`,
    )
    .all(p) as { habitoId: number; data: string }[];
  const comMarca = new Set(marcas.map((m) => m.habitoId));
  const habitos: HabitoDaSemana[] = (
    db
      .prepare(
        `SELECT id, nome, modo, arquivado FROM habitos WHERE ${filtroSql('modo', modo)}
         ORDER BY modo DESC, ordem, id`,
      )
      .all(p) as { id: number; nome: string; modo: Modo; arquivado: number }[]
  )
    .filter((h) => !h.arquivado || comMarca.has(h.id))
    .map((h) => ({
      id: h.id,
      nome: h.nome,
      modo: h.modo,
      arquivado: !!h.arquivado,
      marcados: datas.map((d) => marcas.some((m) => m.habitoId === h.id && m.data === d)),
    }));

  return {
    inicio,
    hoje,
    dias,
    habitos,
    etiquetas: listarEtiquetas(db),
  };
}

// ---------- busca ----------

const ORDEM_TIPO: Record<TipoResultado, number> = {
  cartao: 0,
  foco: 1,
  prioridade: 2,
  agenda: 3,
  fechamento: 4,
  backlog: 5,
};
const LIMITE_RESULTADOS = 200;

/**
 * Procura em cartões (título e nota), foco, prioridades, agenda, fechamentos e backlog de todos os dias.
 * Ignora maiúsculas e acentos; com várias palavras, todas precisam aparecer.
 * Um cartão trazido de dia em dia aparece uma vez só (a cópia mais recente).
 */
export function buscar(db: Db, texto: string, modo: FiltroModo): ResultadoBusca[] {
  validarFiltro(modo);
  const ts = termos(texto ?? '');
  if (!ts.length) return [];
  const p = { modo };
  const res: ResultadoBusca[] = [];

  const cartoes = db
    .prepare(
      `SELECT c.titulo, c.nota, c.modo, c.desde_data AS desdeData, d.data, k.nome AS coluna
       FROM cartoes c JOIN dias d ON d.id = c.dia_id JOIN colunas k ON k.id = c.coluna_id
       WHERE c.excluido_em IS NULL AND c.levado_para_dia_id IS NULL AND ${filtroSql('c.modo', modo)}`,
    )
    .all(p) as { titulo: string; nota: string | null; modo: Modo; desdeData: string | null; data: string; coluna: string }[];
  for (const c of cartoes) {
    if (!contemTodos(`${c.titulo}\n${c.nota ?? ''}`, ts)) continue;
    res.push({
      tipo: 'cartao',
      modo: c.modo,
      data: c.data,
      rotulo: c.titulo,
      texto: c.nota ? trecho(c.nota, ts) : '',
      coluna: c.coluna,
      desdeData: c.desdeData,
    });
  }

  const resumos = db
    .prepare(
      `SELECT r.modo, d.data, r.foco, r.deu_certo AS deuCerto, r.travou, r.levar_amanha AS levarAmanha
       FROM resumos r JOIN dias d ON d.id = r.dia_id WHERE ${filtroSql('r.modo', modo)}`,
    )
    .all(p) as { modo: Modo; data: string; foco: string; deuCerto: string; travou: string; levarAmanha: string }[];
  const camposResumo = [
    ['foco', 'foco', 'Foco do dia'],
    ['deuCerto', 'fechamento', 'O que deu certo'],
    ['travou', 'fechamento', 'O que travou'],
    ['levarAmanha', 'fechamento', 'O que levar para amanhã'],
  ] as const;
  for (const r of resumos)
    for (const [campo, tipo, rotulo] of camposResumo)
      if (contemTodos(r[campo], ts)) res.push({ tipo, modo: r.modo, data: r.data, rotulo, texto: trecho(r[campo], ts) });

  const prioridades = db
    .prepare(
      `SELECT p.modo, p.posicao, p.texto, d.data FROM prioridades p JOIN dias d ON d.id = p.dia_id
       WHERE p.texto <> '' AND ${filtroSql('p.modo', modo)}`,
    )
    .all(p) as { modo: Modo; posicao: number; texto: string; data: string }[];
  for (const pr of prioridades)
    if (contemTodos(pr.texto, ts))
      res.push({ tipo: 'prioridade', modo: pr.modo, data: pr.data, rotulo: `Prioridade ${pr.posicao}`, texto: pr.texto });

  const agenda = db
    .prepare(
      `SELECT a.modo, a.horario, a.descricao, d.data FROM agenda a JOIN dias d ON d.id = a.dia_id
       WHERE a.excluido_em IS NULL AND ${filtroSql('a.modo', modo)}`,
    )
    .all(p) as { modo: Modo; horario: string | null; descricao: string; data: string }[];
  for (const a of agenda)
    if (contemTodos(a.descricao, ts))
      res.push({ tipo: 'agenda', modo: a.modo, data: a.data, rotulo: a.horario ? `Agenda · ${a.horario}` : 'Agenda', texto: a.descricao });

  const backlogs = db.prepare(`SELECT modo, texto FROM backlogs WHERE ${filtroSql('modo', modo)}`).all(p) as {
    modo: Modo;
    texto: string;
  }[];
  for (const b of backlogs)
    for (const linha of b.texto.split(/\r?\n/))
      if (linha.trim() && contemTodos(linha, ts))
        res.push({ tipo: 'backlog', modo: b.modo, data: null, rotulo: 'Backlog', texto: linha.trim() });

  // backlog primeiro (é o "agora"); depois do dia mais recente para o mais antigo
  res.sort(
    (a, b) =>
      (a.data === null ? -1 : 0) - (b.data === null ? -1 : 0) ||
      (b.data ?? '').localeCompare(a.data ?? '') ||
      ORDEM_TIPO[a.tipo] - ORDEM_TIPO[b.tipo],
  );
  return res.slice(0, LIMITE_RESULTADOS);
}
