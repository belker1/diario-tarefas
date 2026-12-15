import type Database from 'better-sqlite3';
import { ehModo, type DadosHoje, type DiaDoMes, type Modo } from '@shared/tipos';
import { diaLogico } from '@shared/datas';
import { obterBacklog } from './backlog';
import { definirModoAtual, obterConfiguracoes } from './configuracoes';
import { obterOuCriarDia } from './dias';
import { listarCartoes, listarColunas, listarEtiquetas } from './quadro';
import { listarAgenda, listarHabitosDoDia, listarPrioridades, obterResumo } from './resumo';
import { sugestaoVirada } from './virada';

/**
 * Tudo o que a tela de um dia precisa, num modo.
 * Sem data, abre hoje. Sem modo, usa o último escolhido; com modo, troca e lembra.
 */
export function obterDia(
  db: Database.Database,
  data?: string | null,
  modoPedido?: Modo,
  agora = new Date(),
): DadosHoje {
  if (modoPedido) definirModoAtual(db, modoPedido);
  const config = obterConfiguracoes(db);
  const modo = config.modoAtual;
  const hoje = diaLogico(agora, config.inicioDiaHora);
  const alvo = data || hoje;
  if (alvo > hoje) throw new Error('Ainda não dá para abrir dias futuros.');
  const dia = obterOuCriarDia(db, alvo);
  return {
    modo,
    hoje,
    dia,
    virada: alvo === hoje ? sugestaoVirada(db, dia.id, modo) : null,
    colunas: listarColunas(db),
    etiquetas: listarEtiquetas(db),
    cartoes: listarCartoes(db, dia.id, modo),
    config,
    resumo: obterResumo(db, dia.id, modo),
    prioridades: listarPrioridades(db, dia.id, modo),
    agenda: listarAgenda(db, dia.id, modo),
    habitos: listarHabitosDoDia(db, dia.id, modo),
    backlog: obterBacklog(db, modo),
  };
}

/** Dias do mês que têm algo registrado no modo (para marcar no mini calendário). */
export function diasDoMes(db: Database.Database, modo: Modo, ano: number, mes: number): DiaDoMes[] {
  if (!ehModo(modo)) throw new Error(`Modo inválido: ${modo}`);
  const prefixo = `${ano}-${String(mes).padStart(2, '0')}-`;
  const linhas = db
    .prepare(
      `SELECT d.data,
         (SELECT COUNT(*) FROM cartoes c WHERE c.dia_id = d.id AND c.modo = @modo AND c.excluido_em IS NULL) AS cartoes,
         (SELECT COUNT(*) FROM cartoes c JOIN colunas k ON k.id = c.coluna_id
           WHERE c.dia_id = d.id AND c.modo = @modo AND c.excluido_em IS NULL AND k.chave = 'feito') AS feitos,
         (EXISTS (SELECT 1 FROM resumos r WHERE r.dia_id = d.id AND r.modo = @modo
                    AND (r.foco <> '' OR r.deu_certo <> '' OR r.travou <> '' OR r.levar_amanha <> ''))
          OR EXISTS (SELECT 1 FROM prioridades p WHERE p.dia_id = d.id AND p.modo = @modo
                    AND (p.texto <> '' OR p.cartao_id IS NOT NULL))
          OR EXISTS (SELECT 1 FROM agenda a WHERE a.dia_id = d.id AND a.modo = @modo AND a.excluido_em IS NULL)
          OR EXISTS (SELECT 1 FROM habitos_dia hd JOIN habitos h ON h.id = hd.habito_id
                    WHERE hd.dia_id = d.id AND h.modo = @modo AND hd.feito = 1)) AS temResumo
       FROM dias d WHERE d.data LIKE @prefixo || '%'
       ORDER BY d.data`,
    )
    .all({ modo, prefixo }) as (Omit<DiaDoMes, 'temResumo'> & { temResumo: number })[];
  return linhas
    .map((l) => ({ ...l, temResumo: !!l.temResumo }))
    .filter((l) => l.cartoes > 0 || l.temResumo);
}
