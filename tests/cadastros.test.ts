import Database from 'better-sqlite3';
import { beforeEach, describe, expect, it } from 'vitest';
import { migrar } from '../src/main/db/migracoes';
import {
  criarEtiqueta,
  editarColuna,
  editarEtiqueta,
  listarHabitos,
  ordenarEtiquetas,
  ordenarHabitos,
} from '../src/main/repositorios/cadastros';
import { obterOuCriarDia } from '../src/main/repositorios/dias';
import { criarCartao, listarCartoes, listarColunas } from '../src/main/repositorios/quadro';
import { arquivarHabito, criarHabito, listarHabitosDoDia, marcarHabito } from '../src/main/repositorios/resumo';

let db: Database.Database;
beforeEach(() => {
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  migrar(db);
});

describe('colunas', () => {
  it('muda nome e cor; a chave (usada pela lógica) não muda', () => {
    const feito = listarColunas(db).find((c) => c.chave === 'feito')!;
    const cols = editarColuna(db, feito.id, { nome: '  Concluído ', cor: 'cinza' });
    expect(cols.find((c) => c.id === feito.id)).toMatchObject({ chave: 'feito', nome: 'Concluído', cor: 'cinza' });
    expect(() => editarColuna(db, feito.id, { nome: '  ' })).toThrow(/nome/);
    expect(() => editarColuna(db, feito.id, { cor: 'dourado' as never })).toThrow(/Cor/);
  });
});

describe('etiquetas', () => {
  it('cria, renomeia, muda cor e não aceita nome repetido (sem diferenciar maiúsculas)', () => {
    let ets = criarEtiqueta(db, 'Saúde', '#EF4444');
    const saude = ets.find((e) => e.nome === 'Saúde')!;
    expect(saude).toMatchObject({ cor: '#ef4444', ordem: 4, arquivada: false });
    expect(() => criarEtiqueta(db, 'casa', '#000000')).toThrow(/Já existe/);
    expect(() => criarEtiqueta(db, 'X', 'vermelho')).toThrow(/Cor/);
    ets = editarEtiqueta(db, saude.id, { nome: 'Saúde e treino', cor: '#10b981' });
    expect(ets.find((e) => e.id === saude.id)).toMatchObject({ nome: 'Saúde e treino', cor: '#10b981' });
    // renomear para o próprio nome com outra caixa é permitido
    expect(() => editarEtiqueta(db, saude.id, { nome: 'SAÚDE E TREINO' })).not.toThrow();
  });

  it('arquivar não mexe nos cartões que já usam a etiqueta', () => {
    const dia = obterOuCriarDia(db, '2026-12-09').id;
    const col = listarColunas(db)[0].id;
    criarCartao(db, { diaId: dia, modo: 'pessoal', colunaId: col, titulo: 'Arrumar a garagem', etiquetaId: 3 });
    const ets = editarEtiqueta(db, 3, { arquivada: true });
    expect(ets.find((e) => e.id === 3)!.arquivada).toBe(true);
    expect(listarCartoes(db, dia, 'pessoal')[0].etiquetaId).toBe(3);
  });

  it('reordena com a lista completa e recusa lista incompleta', () => {
    expect(ordenarEtiquetas(db, [3, 1, 2]).map((e) => e.id)).toEqual([3, 1, 2]);
    expect(() => ordenarEtiquetas(db, [1, 2])).toThrow(/mudou/);
  });
});

describe('hábitos', () => {
  it('lista por modo, ativos antes dos arquivados; reordena; arquivado guarda o histórico', () => {
    const pessoal = listarHabitos(db, 'pessoal');
    expect(pessoal).toHaveLength(4);
    expect(listarHabitos(db, 'trabalho')).toEqual([]);

    const dia = obterOuCriarDia(db, '2026-12-08').id;
    marcarHabito(db, dia, pessoal[0].id, true);
    arquivarHabito(db, pessoal[0].id, true);
    const depois = listarHabitos(db, 'pessoal');
    expect(depois.at(-1)).toMatchObject({ id: pessoal[0].id, arquivado: true });
    expect(db.prepare('SELECT feito FROM habitos_dia WHERE habito_id = ?').get(pessoal[0].id)).toEqual({ feito: 1 });

    const ids = depois.map((h) => h.id).reverse();
    expect(ordenarHabitos(db, 'pessoal', ids).filter((h) => !h.arquivado).map((h) => h.id)).toEqual(
      ids.filter((id) => id !== pessoal[0].id),
    );
    expect(() => ordenarHabitos(db, 'trabalho', ids)).toThrow(/mudou/);

    criarHabito(db, 'trabalho', 'Inbox zero');
    expect(listarHabitosDoDia(db, dia, 'trabalho').map((h) => h.nome)).toEqual(['Inbox zero']);
  });
});
