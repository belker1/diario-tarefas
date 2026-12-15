import Database from 'better-sqlite3';
import { beforeEach, describe, expect, it } from 'vitest';
import { MIGRACOES, migrar } from '../src/main/db/migracoes';
import { obterOuCriarDia } from '../src/main/repositorios/dias';
import {
  criarCartao,
  editarCartao,
  excluirCartao,
  listarCartoes,
  listarColunas,
  posicionarCartoes,
  restaurarCartao,
} from '../src/main/repositorios/quadro';
import { obterConfiguracoes } from '../src/main/repositorios/configuracoes';
import type { Coluna } from '@shared/tipos';

let db: Database.Database;
let diaId: number;
let col: Record<string, Coluna>;

beforeEach(() => {
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  migrar(db);
  diaId = obterOuCriarDia(db, '2026-12-09').id;
  col = Object.fromEntries(listarColunas(db).map((c) => [c.chave, c]));
});

const titulos = () => listarCartoes(db, diaId, 'pessoal').map((c) => c.titulo);

describe('migrações', () => {
  it('cria as 4 colunas na ordem e as configurações padrão', () => {
    expect(listarColunas(db).map((c) => c.nome)).toEqual(['A fazer', 'Fazendo', 'Aguardando', 'Feito']);
    expect(obterConfiguracoes(db)).toMatchObject({ limiteFazendo: 3, inicioDiaHora: 0, modoAtual: 'pessoal' });
    expect(db.pragma('user_version', { simple: true })).toBe(MIGRACOES.length);
  });

  it('rodar de novo não muda nada nem perde dados', () => {
    criarCartao(db, { diaId, modo: 'pessoal', colunaId: col.afazer.id, titulo: 'Estudar' });
    migrar(db);
    expect(titulos()).toEqual(['Estudar']);
    expect(listarColunas(db)).toHaveLength(4);
  });

  it('recusa um banco de versão mais nova', () => {
    db.pragma(`user_version = ${MIGRACOES.length + 1}`);
    expect(() => migrar(db)).toThrow(/versão mais nova/);
  });
});

describe('dias', () => {
  it('a mesma data devolve sempre a mesma página', () => {
    expect(obterOuCriarDia(db, '2026-12-09').id).toBe(diaId);
    expect(obterOuCriarDia(db, '2026-12-10').id).not.toBe(diaId);
  });
});

describe('cartões', () => {
  it('cria no fim da coluna e com campos opcionais', () => {
    criarCartao(db, { diaId, modo: 'pessoal', colunaId: col.afazer.id, titulo: '  Um ' });
    const dois = criarCartao(db, {
      diaId,
      modo: 'pessoal',
      colunaId: col.afazer.id,
      titulo: 'Dois',
      nota: 'nota',
      prioridade: 'alta',
      horario: '14:30',
      etiquetaId: 1,
    });
    expect(titulos()).toEqual(['Um', 'Dois']);
    expect(dois).toMatchObject({ ordem: 2, nota: 'nota', prioridade: 'alta', horario: '14:30', etiquetaId: 1 });
  });

  it('recusa título vazio e horário inválido', () => {
    expect(() => criarCartao(db, { diaId, modo: 'pessoal', colunaId: col.afazer.id, titulo: '   ' })).toThrow();
    expect(() => criarCartao(db, { diaId, modo: 'pessoal', colunaId: col.afazer.id, titulo: 'x', horario: '25:00' })).toThrow();
  });

  it('edita só o que foi enviado', () => {
    const c = criarCartao(db, { diaId, modo: 'pessoal', colunaId: col.afazer.id, titulo: 'A', nota: 'n', prioridade: 'baixa' });
    const e = editarCartao(db, c.id, { titulo: 'B' });
    expect(e).toMatchObject({ titulo: 'B', nota: 'n', prioridade: 'baixa' });
    expect(editarCartao(db, c.id, { nota: '', prioridade: null })).toMatchObject({ nota: null, prioridade: null });
  });

  it('mover para Feito marca a conclusão; sair de Feito desmarca', () => {
    const c = criarCartao(db, { diaId, modo: 'pessoal', colunaId: col.afazer.id, titulo: 'A' });
    const [feito] = posicionarCartoes(db, [{ id: c.id, colunaId: col.feito.id, ordem: 1 }]);
    expect(feito.concluidoEm).not.toBeNull();
    const [volta] = posicionarCartoes(db, [{ id: c.id, colunaId: col.fazendo.id, ordem: 1 }]);
    expect(volta.concluidoEm).toBeNull();
  });

  it('reordena e desfazer volta exatamente ao estado anterior', () => {
    const a = criarCartao(db, { diaId, modo: 'pessoal', colunaId: col.afazer.id, titulo: 'A' });
    const b = criarCartao(db, { diaId, modo: 'pessoal', colunaId: col.afazer.id, titulo: 'B' });
    const antes = listarCartoes(db, diaId, 'pessoal').map(({ id, colunaId, ordem }) => ({ id, colunaId, ordem }));
    posicionarCartoes(db, [
      { id: b.id, colunaId: col.afazer.id, ordem: 1 },
      { id: a.id, colunaId: col.afazer.id, ordem: 2 },
    ]);
    expect(titulos()).toEqual(['B', 'A']);
    posicionarCartoes(db, antes);
    expect(titulos()).toEqual(['A', 'B']);
  });

  it('posições numa coluna inexistente não alteram nada (transação)', () => {
    const a = criarCartao(db, { diaId, modo: 'pessoal', colunaId: col.afazer.id, titulo: 'A' });
    expect(() =>
      posicionarCartoes(db, [
        { id: a.id, colunaId: col.feito.id, ordem: 1 },
        { id: a.id, colunaId: 999, ordem: 1 },
      ]),
    ).toThrow();
    expect(listarCartoes(db, diaId, 'pessoal')[0].colunaId).toBe(col.afazer.id);
  });

  it('excluir esconde sem apagar; restaurar traz de volta', () => {
    const a = criarCartao(db, { diaId, modo: 'pessoal', colunaId: col.afazer.id, titulo: 'A' });
    excluirCartao(db, a.id);
    expect(titulos()).toEqual([]);
    expect(db.prepare('SELECT COUNT(*) AS n FROM cartoes').get()).toEqual({ n: 1 });
    restaurarCartao(db, a.id);
    expect(titulos()).toEqual(['A']);
  });

  it('cartões de outro dia não aparecem', () => {
    const outro = obterOuCriarDia(db, '2026-12-08').id;
    criarCartao(db, { diaId: outro, modo: 'pessoal', colunaId: col.afazer.id, titulo: 'Ontem' });
    criarCartao(db, { diaId, modo: 'pessoal', colunaId: col.afazer.id, titulo: 'Hoje' });
    expect(titulos()).toEqual(['Hoje']);
  });
});
