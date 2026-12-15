import Database from 'better-sqlite3';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Modo } from '@shared/tipos';
import { destacar, normalizar, termos, trecho } from '@shared/busca';
import { inicioDaSemana } from '@shared/datas';
import { migrar } from '../src/main/db/migracoes';
import { salvarBacklog } from '../src/main/repositorios/backlog';
import { buscar, obterSemana } from '../src/main/repositorios/consultas';
import { definirEnergiaHumor, obterOuCriarDia } from '../src/main/repositorios/dias';
import { criarCartao, excluirCartao, listarColunas } from '../src/main/repositorios/quadro';
import {
  arquivarHabito,
  criarHabito,
  criarItemAgenda,
  listarHabitosDoDia,
  marcarHabito,
  salvarPrioridade,
  salvarResumo,
} from '../src/main/repositorios/resumo';
import { aplicarVirada, sugestaoVirada } from '../src/main/repositorios/virada';

let db: Database.Database;
let col: Record<string, number>;

beforeEach(() => {
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  migrar(db);
  col = Object.fromEntries(listarColunas(db).map((c) => [c.chave, c.id]));
});

const dia = (data: string) => obterOuCriarDia(db, data).id;
const cartao = (data: string, coluna: string, titulo: string, modo: Modo = 'pessoal', nota?: string) =>
  criarCartao(db, { diaId: dia(data), modo, colunaId: col[coluna], titulo, nota });

describe('semana', () => {
  it('começa na segunda-feira', () => {
    expect(inicioDaSemana('2026-12-09')).toBe('2026-12-07'); // quarta → segunda
    expect(inicioDaSemana('2026-12-07')).toBe('2026-12-07');
    expect(inicioDaSemana('2026-12-13')).toBe('2026-12-07'); // domingo fica na mesma semana
    expect(inicioDaSemana('2027-01-01')).toBe('2026-12-28');
  });

  it('lista os cartões concluídos por dia, com o total do dia', () => {
    cartao('2026-12-07', 'feito', 'Academia');
    cartao('2026-12-07', 'afazer', 'Ler');
    cartao('2026-12-09', 'feito', 'Relatório', 'trabalho');
    cartao('2026-12-06', 'feito', 'Domingo anterior'); // outra semana
    const ex = cartao('2026-12-08', 'feito', 'Excluído');
    excluirCartao(db, ex.id);

    const s = obterSemana(db, '2026-12-09', 'ambos');
    expect(s.inicio).toBe('2026-12-07');
    expect(s.dias.map((d) => d.data)).toEqual([
      '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13',
    ]);
    expect(s.dias[0].concluidos.map((c) => c.titulo)).toEqual(['Academia']);
    expect(s.dias[0].totalCartoes).toBe(2);
    expect(s.dias[1].concluidos).toEqual([]);
    expect(s.dias[2].concluidos.map((c) => [c.titulo, c.modo])).toEqual([['Relatório', 'trabalho']]);

    expect(obterSemana(db, '2026-12-09', 'pessoal').dias[2].concluidos).toEqual([]);
  });

  it('grade de hábitos: 7 dias por hábito, por modo; arquivado só aparece se marcou na semana', () => {
    const [treino, concurso] = listarHabitosDoDia(db, dia('2026-12-07'), 'pessoal');
    marcarHabito(db, dia('2026-12-07'), treino.id, true);
    marcarHabito(db, dia('2026-12-09'), treino.id, true);
    marcarHabito(db, dia('2026-12-01'), concurso.id, true); // semana anterior
    arquivarHabito(db, concurso.id, true);
    const piano = listarHabitosDoDia(db, dia('2026-12-07'), 'pessoal').find((h) => h.nome.includes('Piano'))!;
    marcarHabito(db, dia('2026-12-08'), piano.id, true);
    arquivarHabito(db, piano.id, true);
    criarHabito(db, 'trabalho', 'Inbox zero');

    const s = obterSemana(db, '2026-12-09', 'pessoal');
    const nomes = s.habitos.map((h) => h.nome);
    expect(nomes).not.toContain('📚 Concurso (1 revisão)'); // arquivado e sem marca nesta semana
    expect(nomes).toContain('🎹 Piano (20 min)'); // arquivado, mas marcou nesta semana
    expect(nomes).not.toContain('Inbox zero');
    expect(s.habitos.find((h) => h.id === treino.id)!.marcados).toEqual([true, false, true, false, false, false, false]);
    expect(obterSemana(db, '2026-12-09', 'ambos').habitos.map((h) => h.nome)).toContain('Inbox zero');
  });

  it('junta as notas de fechamento e foco, e traz energia e humor', () => {
    salvarResumo(db, dia('2026-12-08'), 'pessoal', { foco: 'Estudar', travou: 'Sono' });
    salvarResumo(db, dia('2026-12-08'), 'trabalho', { deuCerto: 'Entrega' });
    salvarResumo(db, dia('2026-12-10'), 'pessoal', { foco: '' }); // vazio não aparece
    definirEnergiaHumor(db, dia('2026-12-08'), { energia: 4, humor: 3 });

    const s = obterSemana(db, '2026-12-08', 'ambos');
    expect(s.dias[1].notas).toEqual([
      { modo: 'trabalho', foco: '', deuCerto: 'Entrega', travou: '', levarAmanha: '' },
      { modo: 'pessoal', foco: 'Estudar', deuCerto: '', travou: 'Sono', levarAmanha: '' },
    ]);
    expect(s.dias[3].notas).toEqual([]);
    expect(s.dias[1]).toMatchObject({ energia: 4, humor: 3 });
    expect(obterSemana(db, '2026-12-08', 'pessoal').dias[1].notas.map((n) => n.modo)).toEqual(['pessoal']);
  });
});

describe('busca', () => {
  it('ignora maiúsculas e acentos, e destaca o trecho', () => {
    expect(normalizar('Ação RÁPIDA')).toBe('acao rapida');
    expect(termos('  Revisão   Edital ')).toEqual(['revisao', 'edital']);
    expect(destacar('Revisão do edital', ['revisao'])).toEqual([
      { texto: 'Revisão', achado: true },
      { texto: ' do edital', achado: false },
    ]);
    const longo = `${'a '.repeat(100)}alvo${' b'.repeat(100)}`;
    expect(trecho(longo, ['alvo'])).toMatch(/^….*alvo.*…$/);
  });

  it('acha em cartões, notas, foco, prioridades, agenda, fechamentos e backlog', () => {
    cartao('2026-12-08', 'afazer', 'Ligar para o banco', 'pessoal', 'perguntar da taxa');
    salvarResumo(db, dia('2026-12-08'), 'pessoal', { foco: 'Banco e casa', travou: 'O banco não atendeu' });
    salvarPrioridade(db, dia('2026-12-08'), 'pessoal', { posicao: 2, texto: 'Resolver banco', cartaoId: null });
    criarItemAgenda(db, dia('2026-12-07'), 'pessoal', { horario: '10:00', descricao: 'Ir ao Banco' });
    salvarBacklog(db, 'pessoal', 'trocar de banco\ncomprar café');

    const r = buscar(db, 'BANCO', 'pessoal');
    expect(r.map((x) => [x.tipo, x.data, x.rotulo])).toEqual([
      ['backlog', null, 'Backlog'],
      ['cartao', '2026-12-08', 'Ligar para o banco'],
      ['foco', '2026-12-08', 'Foco do dia'],
      ['prioridade', '2026-12-08', 'Prioridade 2'],
      ['fechamento', '2026-12-08', 'O que travou'],
      ['agenda', '2026-12-07', 'Agenda · 10:00'],
    ]);
    expect(r[0].texto).toBe('trocar de banco');
  });

  it('a nota do cartão também conta, e todas as palavras precisam aparecer', () => {
    cartao('2026-12-08', 'afazer', 'Ligar para o banco', 'pessoal', 'perguntar da taxa');
    expect(buscar(db, 'taxa', 'pessoal').map((r) => r.rotulo)).toEqual(['Ligar para o banco']);
    expect(buscar(db, 'banco taxa', 'pessoal')).toHaveLength(1);
    expect(buscar(db, 'banco aluguel', 'pessoal')).toEqual([]);
    expect(buscar(db, '   ', 'pessoal')).toEqual([]);
  });

  it('um cartão trazido de dia em dia aparece uma vez (o mais recente); excluídos não aparecem', () => {
    cartao('2026-12-07', 'afazer', 'Tarefa que se arrasta');
    const hoje = dia('2026-12-08');
    aplicarVirada(db, hoje, 'pessoal', sugestaoVirada(db, hoje, 'pessoal')!.cartoes.map((c) => c.id));
    const ex = cartao('2026-12-08', 'afazer', 'Tarefa apagada');
    excluirCartao(db, ex.id);

    const r = buscar(db, 'tarefa', 'pessoal');
    expect(r.map((x) => [x.rotulo, x.data, x.desdeData])).toEqual([['Tarefa que se arrasta', '2026-12-08', '2026-12-07']]);
  });

  it('filtra pelo modo', () => {
    cartao('2026-12-08', 'afazer', 'Relatório mensal', 'trabalho');
    cartao('2026-12-08', 'afazer', 'Relatório do condomínio', 'pessoal');
    expect(buscar(db, 'relatorio', 'trabalho').map((r) => r.rotulo)).toEqual(['Relatório mensal']);
    expect(buscar(db, 'relatorio', 'ambos')).toHaveLength(2);
  });
});
