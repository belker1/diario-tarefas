import Database from 'better-sqlite3';
import { beforeEach, describe, expect, it } from 'vitest';
import { MIGRACOES, migrar } from '../src/main/db/migracoes';
import { linhasDaSelecao } from '../src/renderer/src/resumo/linhas';
import {
  backlogParaQuadro,
  devolverAoBacklog,
  obterBacklog,
  salvarBacklog,
  tituloDaLinha,
} from '../src/main/repositorios/backlog';
import { obterConfiguracoes } from '../src/main/repositorios/configuracoes';
import { definirEnergiaHumor, obterOuCriarDia } from '../src/main/repositorios/dias';
import { obterDia } from '../src/main/repositorios/hoje';
import { criarCartao, listarCartoes, listarColunas } from '../src/main/repositorios/quadro';
import {
  arquivarHabito,
  criarHabito,
  criarItemAgenda,
  excluirItemAgenda,
  listarAgenda,
  listarHabitosDoDia,
  listarPrioridades,
  marcarHabito,
  obterResumo,
  restaurarItemAgenda,
  salvarPrioridade,
  salvarResumo,
} from '../src/main/repositorios/resumo';

let db: Database.Database;
let diaId: number;
let afazer: number;

beforeEach(() => {
  db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  migrar(db);
  diaId = obterOuCriarDia(db, '2026-12-09').id;
  afazer = listarColunas(db).find((c) => c.chave === 'afazer')!.id;
});

const titulos = (modo: 'trabalho' | 'pessoal' = 'pessoal') =>
  listarCartoes(db, diaId, modo).map((c) => c.titulo);

describe('backlog → Quadro', () => {
  const TEXTO = ['- Ligar para o banco', '', 'Revisar edital', '  ', '* [ ] Comprar café'].join('\n');

  it('a linha vira cartão no fim de "A fazer" e sai do backlog', () => {
    criarCartao(db, { diaId, modo: 'pessoal', colunaId: afazer, titulo: 'Já existia' });
    const r = backlogParaQuadro(db, 'pessoal', diaId, TEXTO, [2]);
    expect(r.cartoes.map((c) => [c.titulo, c.colunaId])).toEqual([['Revisar edital', afazer]]);
    expect(titulos()).toEqual(['Já existia', 'Revisar edital']);
    expect(r.texto).toBe(['- Ligar para o banco', '', '  ', '* [ ] Comprar café'].join('\n'));
    expect(obterBacklog(db, 'pessoal')).toBe(r.texto);
  });

  it('descobre as linhas pela posição do cursor ou da seleção', () => {
    const t = 'aaa\nbbb\nccc';
    expect(linhasDaSelecao(t, 0, 0)).toEqual([0]);
    expect(linhasDaSelecao(t, 5, 5)).toEqual([1]);
    expect(linhasDaSelecao(t, 1, 9)).toEqual([0, 1, 2]);
    expect(linhasDaSelecao(t, 0, 4)).toEqual([0]); // termina no começo da linha 2
    expect(linhasDaSelecao(t, 11, 11)).toEqual([2]);
  });

  it('tira marcadores de lista do título', () => {
    expect(tituloDaLinha('- Ligar')).toBe('Ligar');
    expect(tituloDaLinha('* [ ] Café')).toBe('Café');
    expect(tituloDaLinha('[x] Feito')).toBe('Feito');
    expect(tituloDaLinha('2. Segundo')).toBe('Segundo');
    expect(tituloDaLinha('-5 kg na academia')).toBe('-5 kg na academia');
  });

  it('várias linhas selecionadas viram vários cartões, na ordem; linhas vazias são ignoradas e ficam', () => {
    const r = backlogParaQuadro(db, 'pessoal', diaId, TEXTO, [4, 0, 1, 0]);
    expect(r.cartoes.map((c) => c.titulo)).toEqual(['Ligar para o banco', 'Comprar café']);
    expect(r.texto).toBe(['', 'Revisar edital', '  '].join('\n'));
  });

  it('linha vazia ou fora do texto dá erro e não muda nada', () => {
    salvarBacklog(db, 'pessoal', TEXTO);
    expect(() => backlogParaQuadro(db, 'pessoal', diaId, TEXTO, [1, 3, 99])).toThrow(/tenha texto/);
    expect(obterBacklog(db, 'pessoal')).toBe(TEXTO);
    expect(titulos()).toEqual([]);
  });

  it('usa o texto da tela, mesmo que ainda não tenha sido salvo', () => {
    salvarBacklog(db, 'pessoal', 'antigo');
    const r = backlogParaQuadro(db, 'pessoal', diaId, 'antigo\nnovo item', [1]);
    expect(r.texto).toBe('antigo');
    expect(titulos()).toEqual(['novo item']);
  });

  it('devolver ao backlog recoloca as linhas onde estavam', () => {
    salvarBacklog(db, 'pessoal', TEXTO);
    const r = backlogParaQuadro(db, 'pessoal', diaId, TEXTO, [0, 4]);
    expect(devolverAoBacklog(db, 'pessoal', r.linhas)).toBe(TEXTO);
  });

  it('o cartão vai para o modo do backlog', () => {
    backlogParaQuadro(db, 'trabalho', diaId, 'Relatório', [0]);
    expect(titulos('trabalho')).toEqual(['Relatório']);
    expect(titulos('pessoal')).toEqual([]);
  });

  it('o backlog é um só por modo e não depende do dia', () => {
    salvarBacklog(db, 'pessoal', 'casa');
    salvarBacklog(db, 'trabalho', 'trampo');
    obterOuCriarDia(db, '2026-12-10');
    expect(obterBacklog(db, 'pessoal')).toBe('casa');
    expect(obterBacklog(db, 'trabalho')).toBe('trampo');
  });
});

describe('modos Trabalho e Pessoal', () => {
  it('quadro, resumo, prioridades, agenda e hábitos ficam separados', () => {
    criarCartao(db, { diaId, modo: 'trabalho', colunaId: afazer, titulo: 'Reunião' });
    criarCartao(db, { diaId, modo: 'pessoal', colunaId: afazer, titulo: 'Mercado' });
    salvarResumo(db, diaId, 'trabalho', { foco: 'Entregar relatório' });
    salvarPrioridade(db, diaId, 'trabalho', { posicao: 1, texto: 'Relatório', cartaoId: null });
    criarItemAgenda(db, diaId, 'trabalho', { horario: '10:00', descricao: 'Daily' });
    criarHabito(db, 'trabalho', 'Inbox zero');

    expect(titulos('trabalho')).toEqual(['Reunião']);
    expect(titulos('pessoal')).toEqual(['Mercado']);
    expect(obterResumo(db, diaId, 'pessoal').foco).toBe('');
    expect(listarPrioridades(db, diaId, 'pessoal')[0].texto).toBe('');
    expect(listarAgenda(db, diaId, 'pessoal')).toEqual([]);
    expect(listarHabitosDoDia(db, diaId, 'trabalho').map((h) => h.nome)).toEqual(['Inbox zero']);
    expect(listarHabitosDoDia(db, diaId, 'pessoal')).toHaveLength(4);
  });

  it('abrir o dia lembra o último modo escolhido', () => {
    expect(obterDia(db).modo).toBe('pessoal');
    obterDia(db, null, 'trabalho');
    expect(obterConfiguracoes(db).modoAtual).toBe('trabalho');
    expect(obterDia(db).modo).toBe('trabalho');
  });

  it('prioridade não pode ligar a cartão de outro modo', () => {
    const c = criarCartao(db, { diaId, modo: 'pessoal', colunaId: afazer, titulo: 'Mercado' });
    expect(() => salvarPrioridade(db, diaId, 'trabalho', { posicao: 1, texto: '', cartaoId: c.id })).toThrow();
    expect(salvarPrioridade(db, diaId, 'pessoal', { posicao: 2, texto: '', cartaoId: c.id }).cartaoId).toBe(c.id);
  });
});

describe('resumo do dia', () => {
  it('hábitos começam desmarcados em cada dia; arquivar esconde sem apagar o histórico', () => {
    const [treino] = listarHabitosDoDia(db, diaId, 'pessoal');
    expect(treino.nome).toBe('🏋️ Treino');
    marcarHabito(db, diaId, treino.id, true);
    expect(listarHabitosDoDia(db, diaId, 'pessoal')[0].feito).toBe(true);
    const amanha = obterOuCriarDia(db, '2026-12-10').id;
    expect(listarHabitosDoDia(db, amanha, 'pessoal')[0].feito).toBe(false);

    arquivarHabito(db, treino.id, true);
    expect(listarHabitosDoDia(db, diaId, 'pessoal').map((h) => h.id)).not.toContain(treino.id);
    expect(db.prepare('SELECT feito FROM habitos_dia WHERE habito_id = ?').get(treino.id)).toEqual({ feito: 1 });
  });

  it('resumo salva só os campos enviados', () => {
    salvarResumo(db, diaId, 'pessoal', { foco: 'Estudar' });
    salvarResumo(db, diaId, 'pessoal', { travou: 'Sono' });
    expect(obterResumo(db, diaId, 'pessoal')).toEqual({ foco: 'Estudar', deuCerto: '', travou: 'Sono', levarAmanha: '' });
  });

  it('agenda ordena por horário e a exclusão pode ser desfeita', () => {
    criarItemAgenda(db, diaId, 'pessoal', { horario: '15:00', descricao: 'Dentista' });
    const a = criarItemAgenda(db, diaId, 'pessoal', { horario: '08:30', descricao: 'Academia' });
    criarItemAgenda(db, diaId, 'pessoal', { horario: null, descricao: 'Sem hora' });
    expect(listarAgenda(db, diaId, 'pessoal').map((i) => i.descricao)).toEqual(['Academia', 'Dentista', 'Sem hora']);
    excluirItemAgenda(db, a.id);
    expect(listarAgenda(db, diaId, 'pessoal')).toHaveLength(2);
    restaurarItemAgenda(db, a.id);
    expect(listarAgenda(db, diaId, 'pessoal')).toHaveLength(3);
  });

  it('energia e humor de 1 a 5, valem para o dia todo', () => {
    expect(definirEnergiaHumor(db, diaId, { energia: 4 })).toMatchObject({ energia: 4, humor: null });
    expect(definirEnergiaHumor(db, diaId, { humor: 2 })).toMatchObject({ energia: 4, humor: 2 });
    expect(definirEnergiaHumor(db, diaId, { energia: null })).toMatchObject({ energia: null, humor: 2 });
    expect(() => definirEnergiaHumor(db, diaId, { energia: 6 })).toThrow();
  });
});

describe('migração 2', () => {
  it('cartões que já existiam vão para o modo Pessoal', () => {
    const velho = new Database(':memory:');
    velho.pragma('foreign_keys = ON');
    // aplica só a migração 1, cria um cartão, e depois o resto
    velho.transaction(() => {
      MIGRACOES[0](velho);
      velho.pragma('user_version = 1');
    })();
    velho.prepare("INSERT INTO dias (data, criado_em) VALUES ('2026-12-08', 'x')").run();
    velho
      .prepare("INSERT INTO cartoes (dia_id, coluna_id, titulo, criado_em, atualizado_em) VALUES (1, 1, 'Antigo', 'x', 'x')")
      .run();
    migrar(velho);
    expect(listarCartoes(velho, 1, 'pessoal').map((c) => c.titulo)).toEqual(['Antigo']);
  });
});
