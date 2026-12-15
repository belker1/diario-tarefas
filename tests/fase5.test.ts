import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Modo } from '@shared/tipos';
import {
  backupAutomatico,
  backupsParaPodar,
  caminhoDoBackup,
  listarBackups,
  substituirBanco,
  validarBackup,
} from '../src/main/backup';
import { abrirBanco } from '../src/main/db/conexao';
import { migrar } from '../src/main/db/migracoes';
import { gerarMarkdown, nomeSugerido } from '../src/main/exportar';
import { salvarBacklog } from '../src/main/repositorios/backlog';
import { obterConfiguracoes, salvarConfiguracoes } from '../src/main/repositorios/configuracoes';
import { definirEnergiaHumor, obterOuCriarDia } from '../src/main/repositorios/dias';
import { criarCartao, listarColunas } from '../src/main/repositorios/quadro';
import {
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
const cartao = (data: string, coluna: string, titulo: string, modo: Modo = 'pessoal', extra = {}) =>
  criarCartao(db, { diaId: dia(data), modo, colunaId: col[coluna], titulo, ...extra });
const AGORA = new Date('2026-12-09T21:00:00Z');

describe('exportar Markdown', () => {
  it('um dia: quadro como lista de tarefas, resumo e backlog', () => {
    const d = '2026-12-09';
    const c = cartao(d, 'afazer', 'Revisar edital', 'pessoal', { etiquetaId: 2, prioridade: 'alta', horario: '14:00', nota: 'capítulo 3\ne 4' });
    cartao(d, 'feito', 'Academia');
    salvarResumo(db, dia(d), 'pessoal', { foco: 'Estudar', travou: 'Sono' });
    salvarPrioridade(db, dia(d), 'pessoal', { posicao: 1, texto: '', cartaoId: c.id });
    criarItemAgenda(db, dia(d), 'pessoal', { horario: '10:00', descricao: 'Dentista' });
    const [treino] = listarHabitosDoDia(db, dia(d), 'pessoal');
    marcarHabito(db, dia(d), treino.id, true);
    definirEnergiaHumor(db, dia(d), { energia: 4 });
    salvarBacklog(db, 'pessoal', 'Trocar de banco\n- Plano de saúde\n\n');

    const md = gerarMarkdown(db, { inicio: d, fim: d, modo: 'pessoal', incluirBacklog: true }, AGORA);
    expect(md).toContain('# Diário de Tarefas — Pessoal');
    expect(md).toContain('_Quarta-feira, 9 de dezembro de 2026. Exportado em');
    expect(md).toContain('_Energia 4/5_');
    expect(md).toContain('**Foco:** Estudar');
    expect(md).toContain(
      '**A fazer**\n\n- [ ] Revisar edital _(Concurso · prioridade alta · 🕒 14:00)_\n  capítulo 3\n  e 4',
    );
    expect(md).toContain('**Feito**\n\n- [x] Academia');
    expect(md).toContain('\n## Top 3\n\n1. Revisar edital');
    expect(md).toContain('\n## Agenda\n\n- **10:00** Dentista');
    expect(md).toContain('- [x] 🏋️ Treino\n- [ ] 📚 Concurso (1 revisão)');
    expect(md).toContain('## Fechamento\n\n- **O que travou:** Sono');
    expect(md).toContain('## Backlog\n\n- Trocar de banco\n- Plano de saúde\n');
  });

  it('período: um título por dia, pula dias vazios, mostra os dois modos e o "desde"', () => {
    cartao('2026-12-07', 'afazer', 'Tarefa longa');
    dia('2026-12-08'); // vazio
    const hoje = dia('2026-12-09');
    aplicarVirada(db, hoje, 'pessoal', sugestaoVirada(db, hoje, 'pessoal')!.cartoes.map((c) => c.id));
    cartao('2026-12-09', 'feito', 'Relatório', 'trabalho');

    const md = gerarMarkdown(db, { inicio: '2026-12-07', fim: '2026-12-09', modo: 'ambos', incluirBacklog: false }, AGORA);
    expect(md).toContain('## Segunda-feira, 7 de dezembro de 2026');
    expect(md).not.toContain('8 de dezembro');
    expect(md).toContain('- [ ] Tarefa longa _(→ levado para 09/12)_');
    expect(md).toContain('## Quarta-feira, 9 de dezembro de 2026\n\n### Pessoal');
    expect(md).toContain('- [ ] Tarefa longa _(↻ desde 07/12)_');
    expect(md).toContain('### Trabalho\n\n#### Quadro\n\n**Feito**\n\n- [x] Relatório');
    expect(md).not.toContain('Backlog');
  });

  it('a prioridade ligada a um cartão feito sai riscada', () => {
    const c = cartao('2026-12-09', 'feito', 'Pagar conta');
    salvarPrioridade(db, dia('2026-12-09'), 'pessoal', { posicao: 2, texto: '', cartaoId: c.id });
    const md = gerarMarkdown(db, { inicio: '2026-12-09', fim: '2026-12-09', modo: 'pessoal', incluirBacklog: false });
    expect(md).toContain('2. ~~Pagar conta~~ ✓');
  });

  it('período vazio avisa; período invertido é recusado; nome do arquivo', () => {
    const p = { inicio: '2026-12-01', fim: '2026-12-31', modo: 'trabalho' as const, incluirBacklog: false };
    expect(gerarMarkdown(db, p)).toContain('_Nada registrado neste período._');
    expect(() => gerarMarkdown(db, { ...p, inicio: '2027-01-01' })).toThrow(/antes/);
    expect(nomeSugerido(p)).toBe('diario-2026-12-01_a_2026-12-31-trabalho.md');
    expect(nomeSugerido({ ...p, fim: '2026-12-01', modo: 'ambos' })).toBe('diario-2026-12-01.md');
  });
});

describe('configurações', () => {
  it('padrões e gravação só do que foi enviado, com validação', () => {
    expect(obterConfiguracoes(db)).toEqual({
      limiteFazendo: 3,
      inicioDiaHora: 0,
      modoAtual: 'pessoal',
      tema: 'sistema',
      fecharParaBandeja: true,
    });
    expect(salvarConfiguracoes(db, { inicioDiaHora: 4, fecharParaBandeja: false })).toMatchObject({
      limiteFazendo: 3,
      inicioDiaHora: 4,
      fecharParaBandeja: false,
    });
    expect(salvarConfiguracoes(db, { limiteFazendo: 0 }).limiteFazendo).toBe(0);
    expect(() => salvarConfiguracoes(db, { limiteFazendo: 2.5 })).toThrow();
    expect(() => salvarConfiguracoes(db, { tema: 'roxo' as never })).toThrow();
    // nada mudou com o erro
    expect(obterConfiguracoes(db).tema).toBe('sistema');
  });
});

describe('backup', () => {
  let pasta: string;
  beforeEach(() => {
    pasta = mkdtempSync(join(tmpdir(), 'diario-teste-'));
  });
  afterEach(() => rmSync(pasta, { recursive: true, force: true }));

  it('mantém só os 10 automáticos mais recentes e nunca apaga os manuais', () => {
    const nomes = [
      ...Array.from({ length: 12 }, (_, i) => `auto-2026-12-${String(i + 1).padStart(2, '0')}_10-00-00.db`),
      'manual.db',
      'antes-de-restaurar-2026-01-01.db',
    ];
    expect(backupsParaPodar(nomes)).toEqual(['auto-2026-12-01_10-00-00.db', 'auto-2026-12-02_10-00-00.db']);
  });

  it('o backup é uma cópia válida do banco, e restaurar traz os dados de volta', () => {
    const real = abrirBanco(pasta);
    const d = obterOuCriarDia(real, '2026-12-09').id;
    const colAFazer = listarColunas(real)[0].id;
    criarCartao(real, { diaId: d, modo: 'pessoal', colunaId: colAFazer, titulo: 'Antes do backup' });
    const arquivo = backupAutomatico(real, pasta);
    criarCartao(real, { diaId: d, modo: 'pessoal', colunaId: colAFazer, titulo: 'Depois do backup' });
    expect(listarBackups(pasta)).toHaveLength(1);
    validarBackup(arquivo);

    real.close();
    substituirBanco(pasta, caminhoDoBackup(pasta, listarBackups(pasta)[0].nome));
    const restaurado = abrirBanco(pasta);
    const titulos = restaurado.prepare('SELECT titulo FROM cartoes').all();
    restaurado.close();
    expect(titulos).toEqual([{ titulo: 'Antes do backup' }]);
  });

  it('recusa arquivo que não é backup do app e nomes fora da pasta', () => {
    const falso = join(pasta, 'falso.db');
    writeFileSync(falso, 'não é sqlite');
    expect(() => validarBackup(falso)).toThrow(/Não foi possível ler/);
    const outro = new Database(join(pasta, 'outro.db'));
    outro.exec('CREATE TABLE x (a)');
    outro.close();
    expect(() => validarBackup(join(pasta, 'outro.db'))).toThrow(/não é um backup/);
    expect(() => caminhoDoBackup(pasta, '../diario.db')).toThrow();
    expect(existsSync(join(pasta, 'backups'))).toBe(false);
    expect(readdirSync(pasta)).not.toContain('backups');
  });
});
