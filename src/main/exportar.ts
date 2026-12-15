// Exportação em Markdown (.md): kanban como listas de tarefas, resumo do dia e backlog.
// Sem dependência do Electron, para poder testar.
import type Database from 'better-sqlite3';
import { MODOS, type Cartao, type Modo, type PedidoExportacao } from '@shared/tipos';
import { dataPorExtenso, ddmm } from '@shared/datas';
import { obterBacklog } from './repositorios/backlog';
import { listarCartoes, listarColunas, listarEtiquetas } from './repositorios/quadro';
import { listarAgenda, listarPrioridades, obterResumo } from './repositorios/resumo';

type Db = Database.Database;

const NOME_MODO: Record<Modo, string> = { pessoal: 'Pessoal', trabalho: 'Trabalho' };
const NOME_PRIORIDADE = { alta: 'alta', media: 'média', baixa: 'baixa' } as const;
const maiuscula = (s: string) => s.replace(/^./, (l) => l.toUpperCase());
/** Texto de várias linhas dentro de um item de lista: as linhas seguintes ficam recuadas. */
const recuar = (texto: string, recuo = '  ') => texto.trim().replace(/\r?\n/g, `\n${recuo}`);

function validarPedido(p: PedidoExportacao) {
  const data = /^\d{4}-\d{2}-\d{2}$/;
  if (!data.test(p.inicio) || !data.test(p.fim)) throw new Error('Período inválido.');
  if (p.fim < p.inicio) throw new Error('A data final vem antes da inicial.');
  if (p.modo !== 'ambos' && p.modo !== 'pessoal' && p.modo !== 'trabalho') throw new Error(`Modo inválido: ${p.modo}`);
}

/** Habitos do dia no modo: marcados (mesmo arquivados depois) e os ativos não marcados. */
function habitosDoDia(db: Db, diaId: number, modo: Modo): { nome: string; feito: boolean }[] {
  return (
    db
      .prepare(
        `SELECT h.nome, COALESCE(hd.feito, 0) AS feito FROM habitos h
         LEFT JOIN habitos_dia hd ON hd.habito_id = h.id AND hd.dia_id = ?
         WHERE h.modo = ? AND (h.arquivado = 0 OR hd.feito = 1)
         ORDER BY h.ordem, h.id`,
      )
      .all(diaId, modo) as { nome: string; feito: number }[]
  ).map((h) => ({ nome: h.nome, feito: !!h.feito }));
}

function linhaCartao(c: Cartao, feito: boolean, etiqueta: string | undefined): string {
  const detalhes = [
    etiqueta,
    c.prioridade && `prioridade ${NOME_PRIORIDADE[c.prioridade]}`,
    c.horario && `🕒 ${c.horario}`,
    c.desdeData && `↻ desde ${ddmm(c.desdeData)}`,
    c.levadoPara && `→ levado para ${ddmm(c.levadoPara)}`,
  ].filter(Boolean);
  let s = `- [${feito ? 'x' : ' '}] ${c.titulo}`;
  if (detalhes.length) s += ` _(${detalhes.join(' · ')})_`;
  if (c.nota) s += `\n  ${recuar(c.nota)}`;
  return s;
}

/** Markdown de um dia num modo; string vazia se o dia não tem nada nesse modo. */
function secaoDoModo(db: Db, dia: { id: number; data: string }, modo: Modo, nivel: string): string {
  const colunas = listarColunas(db);
  const etiquetas = new Map(listarEtiquetas(db).map((e) => [e.id, e.nome]));
  const cartoes = listarCartoes(db, dia.id, modo);
  const resumo = obterResumo(db, dia.id, modo);
  const prioridades = listarPrioridades(db, dia.id, modo).filter((p) => p.texto.trim() || p.cartaoId !== null);
  const agenda = listarAgenda(db, dia.id, modo);
  const habitos = habitosDoDia(db, dia.id, modo);
  const algumHabitoFeito = habitos.some((h) => h.feito);
  const temFechamento = !!(resumo.deuCerto.trim() || resumo.travou.trim() || resumo.levarAmanha.trim());

  if (!cartoes.length && !resumo.foco.trim() && !prioridades.length && !agenda.length && !algumHabitoFeito && !temFechamento)
    return '';

  const idFeito = colunas.find((c) => c.chave === 'feito')?.id;
  const partes: string[] = [];
  if (resumo.foco.trim()) partes.push(`**Foco:** ${resumo.foco.trim()}`);

  if (cartoes.length) {
    const blocos = colunas
      .map((col) => {
        const doCol = cartoes.filter((c) => c.colunaId === col.id);
        if (!doCol.length) return '';
        return `**${col.nome}**\n\n${doCol
          .map((c) => linhaCartao(c, col.id === idFeito, c.etiquetaId ? etiquetas.get(c.etiquetaId) : undefined))
          .join('\n')}`;
      })
      .filter(Boolean);
    partes.push(`${nivel} Quadro\n\n${blocos.join('\n\n')}`);
  }

  if (prioridades.length) {
    partes.push(
      `${nivel} Top 3\n\n${prioridades
        .map((p) => {
          const c = p.cartaoId !== null ? cartoes.find((x) => x.id === p.cartaoId) : undefined;
          const texto = p.texto.trim() || c?.titulo || '(cartão excluído)';
          const feita = !!c && c.colunaId === idFeito;
          return `${p.posicao}. ${feita ? `~~${texto}~~ ✓` : texto}`;
        })
        .join('\n')}`,
    );
  }

  if (agenda.length)
    partes.push(`${nivel} Agenda\n\n${agenda.map((a) => `- ${a.horario ? `**${a.horario}** ` : ''}${a.descricao}`).join('\n')}`);

  if (habitos.length && (algumHabitoFeito || cartoes.length || temFechamento))
    partes.push(`${nivel} Hábitos\n\n${habitos.map((h) => `- [${h.feito ? 'x' : ' '}] ${h.nome}`).join('\n')}`);

  if (temFechamento) {
    const f = [
      ['O que deu certo', resumo.deuCerto],
      ['O que travou', resumo.travou],
      ['O que levar para amanhã', resumo.levarAmanha],
    ]
      .filter(([, v]) => v.trim())
      .map(([r, v]) => `- **${r}:** ${recuar(v)}`);
    partes.push(`${nivel} Fechamento\n\n${f.join('\n')}`);
  }
  return partes.join('\n\n');
}

/** Gera o Markdown do período. Dias sem nada registrado ficam de fora. */
export function gerarMarkdown(db: Db, pedido: PedidoExportacao, agora = new Date()): string {
  validarPedido(pedido);
  const modos: Modo[] = pedido.modo === 'ambos' ? MODOS.map((m) => m.valor) : [pedido.modo];
  const dias = db
    .prepare('SELECT id, data, energia, humor FROM dias WHERE data BETWEEN ? AND ? ORDER BY data')
    .all(pedido.inicio, pedido.fim) as { id: number; data: string; energia: number | null; humor: number | null }[];

  const umDia = pedido.inicio === pedido.fim;
  const periodo = umDia
    ? maiuscula(dataPorExtenso(pedido.inicio))
    : `${ddmm(pedido.inicio)}/${pedido.inicio.slice(0, 4)} a ${ddmm(pedido.fim)}/${pedido.fim.slice(0, 4)}`;
  const qualModo = pedido.modo === 'ambos' ? '' : ` — ${NOME_MODO[pedido.modo]}`;
  const saida: string[] = [
    `# Diário de Tarefas${qualModo}`,
    `_${periodo}. Exportado em ${agora.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}._`,
  ];

  let algum = false;
  for (const dia of dias) {
    // com um dia só, o título do arquivo já diz a data: os modos sobem um nível
    const nivelModo = umDia ? '##' : '###';
    const nivelSecao = pedido.modo === 'ambos' ? nivelModo + '#' : nivelModo;
    const secoes = modos
      .map((m) => {
        const s = secaoDoModo(db, dia, m, nivelSecao);
        if (!s) return '';
        return pedido.modo === 'ambos' ? `${nivelModo} ${NOME_MODO[m]}\n\n${s}` : s;
      })
      .filter(Boolean);
    if (!secoes.length) continue;
    algum = true;
    const humor = [
      dia.energia !== null && `Energia ${dia.energia}/5`,
      dia.humor !== null && `Humor ${dia.humor}/5`,
    ].filter(Boolean);
    const bloco: string[] = [];
    if (!umDia) bloco.push(`## ${maiuscula(dataPorExtenso(dia.data))}`);
    if (humor.length) bloco.push(`_${humor.join(' · ')}_`);
    bloco.push(...secoes);
    saida.push(bloco.join('\n\n'));
  }
  if (!algum) saida.push('_Nada registrado neste período._');

  if (pedido.incluirBacklog) {
    for (const m of modos) {
      const texto = obterBacklog(db, m).trim();
      if (!texto) continue;
      const linhas = texto
        .split(/\r?\n/)
        .filter((l) => l.trim())
        .map((l) => (/^\s*([-*+]|\d+[.)])\s/.test(l) ? l : `- ${l}`));
      saida.push(`## Backlog${pedido.modo === 'ambos' ? ` — ${NOME_MODO[m]}` : ''}\n\n${linhas.join('\n')}`);
    }
  }
  return saida.join('\n\n') + '\n';
}

/** Nome sugerido para o arquivo. */
export function nomeSugerido(p: PedidoExportacao): string {
  const modo = p.modo === 'ambos' ? '' : `-${p.modo}`;
  return p.inicio === p.fim ? `diario-${p.inicio}${modo}.md` : `diario-${p.inicio}_a_${p.fim}${modo}.md`;
}
