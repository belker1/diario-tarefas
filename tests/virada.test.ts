import Database from 'better-sqlite3';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Modo } from '@shared/tipos';
import { migrar } from '../src/main/db/migracoes';
import { obterOuCriarDia } from '../src/main/repositorios/dias';
import { diasDoMes, obterDia } from '../src/main/repositorios/hoje';
import {
  criarCartao,
  excluirCartao,
  listarCartoes,
  listarColunas,
  posicionarCartoes,
} from '../src/main/repositorios/quadro';
import { marcarHabito, listarHabitosDoDia, salvarResumo } from '../src/main/repositorios/resumo';
import { aplicarVirada, dispensarVirada, sugestaoVirada } from '../src/main/repositorios/virada';

let db: Database.Database;
let col: Record<string, number>;

beforeEach(() => {
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  migrar(db);
  col = Object.fromEntries(listarColunas(db).map((c) => [c.chave, c.id]));
});

const dia = (data: string) => obterOuCriarDia(db, data).id;
const cartao = (diaId: number, coluna: string, titulo: string, modo: Modo = 'pessoal') =>
  criarCartao(db, { diaId, modo, colunaId: col[coluna], titulo });
const titulos = (diaId: number, modo: Modo = 'pessoal') => listarCartoes(db, diaId, modo).map((c) => c.titulo);

describe('virada do dia: quais cartões são trazidos', () => {
  let ontem: number;
  let hoje: number;

  beforeEach(() => {
    ontem = dia('2026-12-08');
    cartao(ontem, 'afazer', 'Estudar');
    cartao(ontem, 'fazendo', 'Relatório');
    cartao(ontem, 'aguardando', 'Resposta do João');
    cartao(ontem, 'feito', 'Academia');
    const apagado = cartao(ontem, 'afazer', 'Apagado');
    excluirCartao(db, apagado.id);
    hoje = dia('2026-12-09');
  });

  it('oferece A fazer, Fazendo e Aguardando; nunca Feito nem excluídos', () => {
    const s = sugestaoVirada(db, hoje, 'pessoal')!;
    expect(s.deData).toBe('2026-12-08');
    expect(s.cartoes.map((c) => c.titulo)).toEqual(['Estudar', 'Relatório', 'Resposta do João']);
  });

  it('traz mantendo a coluna, com "desde" = dia de origem; o original fica no dia antigo como "levado"', () => {
    const ids = sugestaoVirada(db, hoje, 'pessoal')!.cartoes.map((c) => c.id);
    const novos = aplicarVirada(db, hoje, 'pessoal', ids);
    expect(novos.map((c) => [c.titulo, c.colunaId, c.desdeData])).toEqual([
      ['Estudar', col.afazer, '2026-12-08'],
      ['Relatório', col.fazendo, '2026-12-08'],
      ['Resposta do João', col.aguardando, '2026-12-08'],
    ]);
    expect(titulos(hoje)).toEqual(['Estudar', 'Relatório', 'Resposta do João']);
    // o dia de ontem continua igual, só com o aviso
    expect(titulos(ontem)).toEqual(['Estudar', 'Relatório', 'Resposta do João', 'Academia']);
    const levados = listarCartoes(db, ontem, 'pessoal').filter((c) => c.levadoPara === '2026-12-09');
    expect(levados.map((c) => c.titulo)).toEqual(['Estudar', 'Relatório', 'Resposta do João']);
  });

  it('dá para escolher só alguns; os trazidos vão para o fim da coluna', () => {
    cartao(hoje, 'afazer', 'Novo de hoje');
    const s = sugestaoVirada(db, hoje, 'pessoal')!;
    aplicarVirada(db, hoje, 'pessoal', [s.cartoes[0].id]);
    expect(titulos(hoje)).toEqual(['Novo de hoje', 'Estudar']);
  });

  it('depois de responder (trazer ou dispensar), não oferece de novo no mesmo dia', () => {
    dispensarVirada(db, hoje, 'pessoal');
    expect(sugestaoVirada(db, hoje, 'pessoal')).toBeNull();
    expect(() => aplicarVirada(db, hoje, 'pessoal', [])).toThrow();
  });

  it('o "desde" se mantém quando a tarefa se arrasta por vários dias', () => {
    aplicarVirada(db, hoje, 'pessoal', sugestaoVirada(db, hoje, 'pessoal')!.cartoes.map((c) => c.id));
    const amanha = dia('2026-12-10');
    const s = sugestaoVirada(db, amanha, 'pessoal')!;
    expect(s.deData).toBe('2026-12-09');
    const novos = aplicarVirada(db, amanha, 'pessoal', s.cartoes.map((c) => c.id));
    expect(novos.every((c) => c.desdeData === '2026-12-08')).toBe(true);
  });

  it('pula dias sem cartões (ex.: fim de semana sem abrir o app)', () => {
    dia('2026-12-09'); // existe, mas vazio
    const segunda = dia('2026-12-11');
    expect(sugestaoVirada(db, segunda, 'pessoal')!.deData).toBe('2026-12-08');
  });

  it('não traz de novo um cartão que já foi levado', () => {
    aplicarVirada(db, hoje, 'pessoal', sugestaoVirada(db, hoje, 'pessoal')!.cartoes.map((c) => c.id));
    // um dia novo "entre" não existe; se ontem fosse consultado de novo, nada estaria pendente
    expect(listarCartoes(db, ontem, 'pessoal').filter((c) => c.levadoPara === null).map((c) => c.titulo)).toEqual([
      'Academia',
    ]);
  });

  it('recusa cartões que não estão na oferta', () => {
    const feito = listarCartoes(db, ontem, 'pessoal').find((c) => c.titulo === 'Academia')!;
    expect(() => aplicarVirada(db, hoje, 'pessoal', [feito.id])).toThrow(/pendentes/);
    expect(titulos(hoje)).toEqual([]);
  });

  it('cada modo tem a sua virada', () => {
    const t = cartao(ontem, 'afazer', 'Planilha', 'trabalho');
    expect(sugestaoVirada(db, hoje, 'trabalho')!.cartoes.map((c) => c.id)).toEqual([t.id]);
    dispensarVirada(db, hoje, 'pessoal');
    expect(sugestaoVirada(db, hoje, 'trabalho')).not.toBeNull();
    aplicarVirada(db, hoje, 'trabalho', [t.id]);
    expect(titulos(hoje, 'trabalho')).toEqual(['Planilha']);
    expect(titulos(hoje, 'pessoal')).toEqual([]);
  });

  it('um cartão movido para Feito antes da virada não é oferecido', () => {
    const r = listarCartoes(db, ontem, 'pessoal').find((c) => c.titulo === 'Relatório')!;
    posicionarCartoes(db, [{ id: r.id, colunaId: col.feito, ordem: 9 }]);
    expect(sugestaoVirada(db, hoje, 'pessoal')!.cartoes.map((c) => c.titulo)).toEqual(['Estudar', 'Resposta do João']);
  });

  it('hábitos começam desmarcados no dia novo', () => {
    const [h] = listarHabitosDoDia(db, ontem, 'pessoal');
    marcarHabito(db, ontem, h.id, true);
    expect(listarHabitosDoDia(db, hoje, 'pessoal').every((x) => !x.feito)).toBe(true);
  });
});

describe('abrir dias', () => {
  const quarta = new Date('2026-12-09T15:00:00Z'); // 12h em São Paulo

  it('sem data abre hoje, com a oferta da virada', () => {
    cartao(dia('2026-12-08'), 'afazer', 'Pendente');
    const d = obterDia(db, null, undefined, quarta);
    expect(d.hoje).toBe('2026-12-09');
    expect(d.dia.data).toBe('2026-12-09');
    expect(d.virada?.cartoes.map((c) => c.titulo)).toEqual(['Pendente']);
  });

  it('dia passado abre sem oferta de virada; dia futuro é recusado', () => {
    cartao(dia('2026-12-07'), 'afazer', 'Velho');
    const d = obterDia(db, '2026-12-08', undefined, quarta);
    expect(d.dia.data).toBe('2026-12-08');
    expect(d.virada).toBeNull();
    expect(() => obterDia(db, '2026-12-10', undefined, quarta)).toThrow(/futuros/);
  });

  it('o mini calendário lista só dias com algo registrado, por modo', () => {
    const a = dia('2026-12-01');
    cartao(a, 'feito', 'Feito');
    cartao(a, 'afazer', 'Aberto');
    salvarResumo(db, dia('2026-12-02'), 'pessoal', { foco: 'Foco' });
    dia('2026-12-03'); // vazio
    cartao(dia('2026-11-30'), 'afazer', 'Outro mês');
    cartao(dia('2026-12-04'), 'afazer', 'Trabalho', 'trabalho');

    expect(diasDoMes(db, 'pessoal', 2026, 12)).toEqual([
      { data: '2026-12-01', cartoes: 2, feitos: 1, temResumo: false },
      { data: '2026-12-02', cartoes: 0, feitos: 0, temResumo: true },
    ]);
    expect(diasDoMes(db, 'trabalho', 2026, 12).map((d) => d.data)).toEqual(['2026-12-04']);
  });
});
