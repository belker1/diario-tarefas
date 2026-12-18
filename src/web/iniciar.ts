// Liga o app web: carrega o SQLite (WebAssembly), abre o banco guardado no navegador,
// aplica as migrações e expõe em window.api a mesma Api que o preload do Electron expõe.
import initSqlJs from 'sql.js';
import urlWasm from 'sql.js/dist/sql-wasm-browser.wasm?url';
import type Database from 'better-sqlite3';
import type { Api, Configuracoes, DadosBackups, PedidoExportacao } from '@shared/tipos';
import { backupsParaPodar, carimbo, PREFIXO_AUTO } from '@shared/backups';
import { MIGRACOES, migrar } from '../main/db/migracoes';
import { gerarMarkdown, nomeSugerido } from '../main/exportar';
import { backlogParaQuadro, devolverAoBacklog, salvarBacklog } from '../main/repositorios/backlog';
import {
  criarEtiqueta,
  editarColuna,
  editarEtiqueta,
  listarHabitos,
  ordenarEtiquetas,
  ordenarHabitos,
} from '../main/repositorios/cadastros';
import { obterConfiguracoes, salvarConfiguracoes } from '../main/repositorios/configuracoes';
import { buscar, obterSemana } from '../main/repositorios/consultas';
import { definirEnergiaHumor } from '../main/repositorios/dias';
import { diasDoMes, obterDia } from '../main/repositorios/hoje';
import {
  criarCartao,
  editarCartao,
  excluirCartao,
  listarColunas,
  listarEtiquetas,
  posicionarCartoes,
  restaurarCartao,
} from '../main/repositorios/quadro';
import {
  arquivarHabito,
  criarHabito,
  criarItemAgenda,
  editarItemAgenda,
  excluirItemAgenda,
  marcarHabito,
  renomearHabito,
  restaurarItemAgenda,
  salvarPrioridade,
  salvarResumo,
} from '../main/repositorios/resumo';
import { aplicarVirada, dispensarVirada } from '../main/repositorios/virada';
import {
  apagarBackup,
  gravarBackup,
  gravarBanco,
  lerBackup,
  lerBanco,
  listarBackupsGuardados,
  pedirArmazenamentoPersistente,
} from './armazenamento';
import { BancoSqlJs, usarSqlJs } from './sqlite';

type Db = Database.Database;

/** Backup automático no máximo a cada 6 horas (ao abrir o app e ao sair da aba). */
const INTERVALO_BACKUP_MS = 6 * 60 * 60 * 1000;
const ESPERA_GRAVAR_MS = 300;

let banco: BancoSqlJs;
const db = () => banco as unknown as Db;

// ---------- avisos e arquivos ----------

function avisoFixo(texto: string): void {
  let el = document.getElementById('aviso-web');
  if (!el) {
    el = document.createElement('div');
    el.id = 'aviso-web';
    el.setAttribute('role', 'alert');
    el.style.cssText =
      'position:fixed;top:8px;left:50%;transform:translateX(-50%);z-index:100;max-width:90vw;padding:8px 16px;border-radius:12px;background:#dc2626;color:#fff;font:14px system-ui,sans-serif;box-shadow:0 4px 12px rgb(0 0 0/.2)';
    document.body.append(el);
  }
  el.textContent = texto;
}

function baixar(nome: string, conteudo: BlobPart, tipo: string): void {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

function escolherArquivo(): Promise<File | null> {
  return new Promise((ok) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.db,.sqlite,.sqlite3';
    input.addEventListener('change', () => ok(input.files?.[0] ?? null));
    input.addEventListener('cancel', () => ok(null));
    input.click();
  });
}

// ---------- gravação ----------

let sujo = false;
let timer: ReturnType<typeof setTimeout> | null = null;
let fila: Promise<void> = Promise.resolve();

function agendarGravacao(): void {
  sujo = true;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void gravarAgora(), ESPERA_GRAVAR_MS);
}

function gravarAgora(): Promise<void> {
  if (timer) clearTimeout(timer);
  timer = null;
  if (!sujo) return fila;
  sujo = false;
  const bytes = banco.exportar();
  fila = fila
    .then(() => gravarBanco(bytes))
    .then(() => document.getElementById('aviso-web')?.remove())
    .catch((e) => {
      sujo = true;
      console.error('Falha ao gravar o banco:', e);
      avisoFixo('Não consegui salvar no navegador. Não feche esta aba e faça um backup em Configurações.');
    });
  return fila;
}

// ---------- backups ----------

async function guardarBackup(prefixo: string, bytes: Uint8Array): Promise<string> {
  const existentes = new Set((await listarBackupsGuardados()).map((b) => b.nome));
  let nome = `${prefixo}${carimbo()}.db`;
  for (let i = 2; existentes.has(nome); i++) nome = `${prefixo}${carimbo()}-${i}.db`;
  await gravarBackup({ nome, criadoEm: new Date().toISOString(), dados: bytes });
  if (prefixo === PREFIXO_AUTO) {
    for (const velho of backupsParaPodar([...existentes, nome])) await apagarBackup(velho);
  }
  return nome;
}

async function backupSeFazTempo(): Promise<void> {
  try {
    const auto = (await listarBackupsGuardados()).filter((b) => b.nome.startsWith(PREFIXO_AUTO));
    const ultimo = auto.reduce((m, b) => (b.criadoEm > m ? b.criadoEm : m), '');
    if (ultimo && Date.now() - new Date(ultimo).getTime() < INTERVALO_BACKUP_MS) return;
    await guardarBackup(PREFIXO_AUTO, banco.exportar());
  } catch (e) {
    console.error('Falha no backup automático:', e);
  }
}

/** Mesmas conferências do app desktop: é um banco deste app, de versão que este app abre, e íntegro. */
function validarBackup(bytes: Uint8Array): void {
  let teste: BancoSqlJs | null = null;
  try {
    teste = new BancoSqlJs(bytes);
    const versao = teste.pragma('user_version', { simple: true }) as number;
    const tabelas = new Set(
      (teste.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map((t) => t.name),
    );
    if (!['dias', 'cartoes', 'colunas'].every((t) => tabelas.has(t)) || versao < 1) {
      throw new Error('O arquivo não é um backup do Diário de Tarefas.');
    }
    if (versao > MIGRACOES.length) throw new Error('O backup é de uma versão mais nova do app. Atualize o app antes de restaurar.');
    if (teste.pragma('integrity_check', { simple: true }) !== 'ok') throw new Error('O arquivo de backup está corrompido.');
  } catch (e) {
    if (e instanceof Error && /Diário|versão|corrompido/.test(e.message)) throw e;
    throw new Error(`Não foi possível ler o backup: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    teste?.close();
  }
}

async function restaurarBackup(nome: string | null): Promise<boolean> {
  let bytes: Uint8Array;
  if (nome) {
    const b = await lerBackup(nome);
    if (!b) throw new Error(`Backup não encontrado: ${nome}`);
    bytes = b.dados;
  } else {
    const arquivo = await escolherArquivo();
    if (!arquivo) return false;
    bytes = new Uint8Array(await arquivo.arrayBuffer());
  }
  validarBackup(bytes);

  // guarda o que existe agora antes de trocar (nada se perde)
  await gravarAgora();
  await guardarBackup('antes-de-restaurar-', banco.exportar());

  const novo = new BancoSqlJs(bytes);
  novo.pragma('foreign_keys = ON');
  migrar(novo as unknown as Db);
  await gravarBanco(novo.exportar());
  novo.close();
  location.reload();
  return true;
}

async function listarBackups(): Promise<DadosBackups> {
  const todos = await listarBackupsGuardados();
  return {
    pasta: 'armazenamento deste navegador',
    backups: todos
      .map((b) => ({ nome: b.nome, tamanho: b.dados.byteLength, criadoEm: b.criadoEm, automatico: b.nome.startsWith(PREFIXO_AUTO) }))
      .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm)),
  };
}

// ---------- tema ----------

function aplicarTema(c: Configuracoes): void {
  if (c.tema === 'sistema') delete document.documentElement.dataset.tema;
  else document.documentElement.dataset.tema = c.tema;
}

// ---------- Api ----------

const comDb =
  <A extends unknown[], R>(fn: (db: Db, ...a: A) => R) =>
  async (...a: A): Promise<Awaited<R>> =>
    fn(db(), ...a) as Awaited<R>;

function criarApi(): Api {
  return {
    plataforma: 'web',
    obterDia: comDb((d, data?: string | null, modo?) => obterDia(d, data, modo)),
    diasDoMes: comDb(diasDoMes),
    aplicarVirada: comDb(aplicarVirada),
    dispensarVirada: comDb(dispensarVirada),
    obterSemana: comDb((d, data: string | null, modo) => obterSemana(d, data, modo)),
    buscar: comDb(buscar),
    obterConfiguracoes: comDb(obterConfiguracoes),
    listarColunas: comDb(listarColunas),
    editarColuna: comDb(editarColuna),
    listarEtiquetas: comDb(listarEtiquetas),
    criarEtiqueta: comDb(criarEtiqueta),
    editarEtiqueta: comDb(editarEtiqueta),
    ordenarEtiquetas: comDb(ordenarEtiquetas),
    listarHabitos: comDb(listarHabitos),
    ordenarHabitos: comDb(ordenarHabitos),
    salvarConfiguracoes: async (dados) => {
      const c = salvarConfiguracoes(db(), dados);
      aplicarTema(c);
      return c;
    },
    // no navegador não existe atalho global nem bandeja
    estadoAtalho: async () => ({ combinacao: 'Ctrl+Alt+T', registrado: false }),
    exportarMarkdown: async (pedido: PedidoExportacao) => {
      const nome = nomeSugerido(pedido);
      baixar(nome, gerarMarkdown(db(), pedido), 'text/markdown;charset=utf-8');
      return nome;
    },
    listarBackups,
    fazerBackup: async () => {
      await gravarAgora();
      const nome = `diario-backup-${carimbo()}.db`;
      baixar(nome, banco.exportar() as Uint8Array<ArrayBuffer>, 'application/x-sqlite3');
      return nome;
    },
    abrirPastaBackups: async () => {
      throw new Error('No navegador os backups ficam na lista abaixo; use "Fazer backup agora" para baixar um arquivo.');
    },
    restaurarBackup,
    aoPedirNovoCartao: () => () => {},
    criarCartao: comDb(criarCartao),
    editarCartao: comDb(editarCartao),
    posicionarCartoes: comDb(posicionarCartoes),
    excluirCartao: comDb(excluirCartao),
    restaurarCartao: comDb(restaurarCartao),
    salvarResumo: comDb(salvarResumo),
    salvarPrioridade: comDb(salvarPrioridade),
    criarItemAgenda: comDb(criarItemAgenda),
    editarItemAgenda: comDb(editarItemAgenda),
    excluirItemAgenda: comDb(excluirItemAgenda),
    restaurarItemAgenda: comDb(restaurarItemAgenda),
    marcarHabito: comDb(marcarHabito),
    criarHabito: comDb(criarHabito),
    renomearHabito: comDb(renomearHabito),
    arquivarHabito: comDb(arquivarHabito),
    definirEnergiaHumor: comDb(definirEnergiaHumor),
    salvarBacklog: comDb(salvarBacklog),
    backlogParaQuadro: comDb(backlogParaQuadro),
    devolverAoBacklog: comDb(devolverAoBacklog),
  };
}

// ---------- início ----------

/** Uma aba só por vez: duas abas com cópias do banco em memória apagariam o trabalho uma da outra. */
function pegarTrava(): Promise<boolean> {
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise((ok) => {
    void navigator.locks.request('diario-tarefas', { ifAvailable: true }, (trava) => {
      ok(!!trava);
      // segura a trava enquanto a aba estiver aberta
      return trava ? new Promise<void>(() => {}) : undefined;
    });
  });
}

export class OutraAbaAberta extends Error {}

export async function iniciar(): Promise<void> {
  if (!(await pegarTrava())) throw new OutraAbaAberta('O Diário de Tarefas já está aberto em outra aba deste navegador.');

  usarSqlJs(await initSqlJs({ locateFile: () => urlWasm }));
  const guardado = await lerBanco();
  banco = new BancoSqlJs(guardado ?? null);
  banco.pragma('foreign_keys = ON');
  migrar(db());
  banco.aoAlterar = agendarGravacao;
  if (!guardado) {
    sujo = true;
    await gravarAgora();
  } else {
    await gravarAgora(); // grava se a migração mudou algo
    await backupSeFazTempo(); // o banco como estava ao fechar da última vez
  }
  void pedirArmazenamentoPersistente();

  aplicarTema(obterConfiguracoes(db()));
  window.api = criarApi();

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void gravarAgora().then(backupSeFazTempo);
  });
  window.addEventListener('pagehide', () => void gravarAgora());
  window.addEventListener('beforeunload', (e) => {
    if (sujo) {
      void gravarAgora();
      e.preventDefault();
    }
  });
}
