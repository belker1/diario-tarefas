import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  Notification,
  shell,
  Tray,
} from 'electron';
import type Database from 'better-sqlite3';
import type { Configuracoes, EdicaoConfiguracoes, EstadoAtalho, PedidoExportacao, Tema } from '@shared/tipos';
import iconeApp from '../../build/icon.ico?asset';
import {
  backupAutomatico,
  caminhoDoBackup,
  carimbo,
  copiarBanco,
  listarBackups,
  pastaBackups,
  substituirBanco,
  ultimoBackupAutomatico,
  validarBackup,
} from './backup';
import { abrirBanco } from './db/conexao';
import { gerarMarkdown, nomeSugerido } from './exportar';
import { registrarIpc } from './ipc';
import { obterConfiguracoes, salvarConfiguracoes } from './repositorios/configuracoes';

// Dados do app instalado: %APPDATA%\diario-tarefas.
// `npm run dev` usa %APPDATA%\diario-tarefas-dev, para testes nunca misturarem com os dados reais.
// DIARIO_DADOS permite apontar para outra pasta.
app.setPath(
  'userData',
  process.env['DIARIO_DADOS'] ||
    join(app.getPath('appData'), app.isPackaged ? 'diario-tarefas' : 'diario-tarefas-dev'),
);
const pastaDados = () => app.getPath('userData');

/** Atalho global: abre o app e já cria um cartão. */
const ATALHO_GLOBAL = 'Control+Alt+T';
/** Ao fechar a janela para a bandeja, faz backup se o último automático tiver mais que isso. */
const INTERVALO_BACKUP_AO_ESCONDER_MS = 6 * 60 * 60 * 1000;

let db: Database.Database | null = null;
let janela: BrowserWindow | null = null;
let bandeja: Tray | null = null;
let saindo = false;
let avisouBandeja = false;
let atalhoRegistrado = false;

function banco(): Database.Database {
  if (!db) throw new Error('O banco de dados não está aberto.');
  return db;
}

const TEMA_NATIVO: Record<Tema, 'system' | 'light' | 'dark'> = { sistema: 'system', claro: 'light', escuro: 'dark' };
const aplicarTema = (c: Configuracoes) => {
  nativeTheme.themeSource = TEMA_NATIVO[c.tema];
};

// ---------- janela ----------

function criarJanela(): BrowserWindow {
  const j = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    title: 'Diário de Tarefas',
    icon: iconeApp,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0f172a' : '#f8fafc',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  j.once('ready-to-show', () => j.show());

  // Links externos abrem no navegador, nunca dentro do app.
  j.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });

  // Fechar a janela deixa o app na bandeja (se estiver ligado nas Configurações).
  j.on('close', (e) => {
    if (saindo || !db || !obterConfiguracoes(db).fecharParaBandeja || !bandeja) return;
    e.preventDefault();
    j.hide();
    backupSeFazTempo();
    if (!avisouBandeja && Notification.isSupported()) {
      avisouBandeja = true;
      new Notification({
        title: 'Diário de Tarefas continua aberto',
        body: `Ele fica na bandeja, perto do relógio. ${atalhoRegistrado ? 'Ctrl+Alt+T cria um cartão de qualquer lugar.' : ''}`,
        icon: iconeApp,
      }).show();
    }
  });
  j.on('closed', () => {
    if (janela === j) janela = null;
  });

  const urlDev = process.env['ELECTRON_RENDERER_URL'];
  if (!app.isPackaged && urlDev) j.loadURL(urlDev);
  else j.loadFile(join(__dirname, '../renderer/index.html'));
  return j;
}

function mostrarJanela(): BrowserWindow {
  if (!janela || janela.isDestroyed()) janela = criarJanela();
  if (janela.isMinimized()) janela.restore();
  janela.show();
  janela.focus();
  return janela;
}

/** Abre a janela e pede à tela um cartão novo (Hoje, campo "Novo cartão" em foco). */
function novoCartaoRapido(): void {
  const j = mostrarJanela();
  const enviar = () => j.webContents.send('atalho:novoCartao');
  if (j.webContents.isLoading()) j.webContents.once('did-finish-load', () => setTimeout(enviar, 300));
  else enviar();
}

// ---------- bandeja e atalho global ----------

function criarBandeja(): void {
  bandeja = new Tray(nativeImage.createFromPath(iconeApp));
  bandeja.setToolTip('Diário de Tarefas');
  bandeja.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Abrir', click: () => mostrarJanela() },
      { label: 'Novo cartão', accelerator: ATALHO_GLOBAL, click: novoCartaoRapido },
      { type: 'separator' },
      { label: 'Fazer backup agora', click: () => fazerBackupManual() },
      { type: 'separator' },
      { label: 'Sair', click: () => sair() },
    ]),
  );
  bandeja.on('click', () => mostrarJanela());
}

function registrarAtalhoGlobal(): void {
  try {
    atalhoRegistrado = globalShortcut.register(ATALHO_GLOBAL, novoCartaoRapido);
  } catch {
    atalhoRegistrado = false;
  }
  if (!atalhoRegistrado) console.warn(`Não foi possível registrar ${ATALHO_GLOBAL} (outro programa pode estar usando).`);
}

function sair(): void {
  saindo = true;
  app.quit();
}

// ---------- backup ----------

function backupSeFazTempo(): void {
  if (!db) return;
  try {
    const ultimo = ultimoBackupAutomatico(pastaDados());
    if (!ultimo || Date.now() - ultimo.getTime() > INTERVALO_BACKUP_AO_ESCONDER_MS) backupAutomatico(db, pastaDados());
  } catch (erro) {
    console.error('Falha no backup automático:', erro);
  }
}

const janelaParaDialogo = () => BrowserWindow.getFocusedWindow() ?? janela ?? undefined;

async function fazerBackupManual(): Promise<string | null> {
  const opcoes = {
    title: 'Salvar backup',
    defaultPath: join(app.getPath('documents'), `diario-backup-${carimbo()}.db`),
    filters: [{ name: 'Backup do Diário de Tarefas', extensions: ['db'] }],
  };
  const pai = janelaParaDialogo();
  const r = pai ? await dialog.showSaveDialog(pai, opcoes) : await dialog.showSaveDialog(opcoes);
  if (r.canceled || !r.filePath) return null;
  copiarBanco(banco(), r.filePath);
  return r.filePath;
}

/** Troca o banco pelo backup. Antes guarda uma cópia do banco atual (nada se perde). */
async function restaurarBackup(nome: string | null): Promise<boolean> {
  let arquivo: string;
  if (nome) arquivo = caminhoDoBackup(pastaDados(), nome);
  else {
    const opcoes = {
      title: 'Restaurar backup',
      properties: ['openFile' as const],
      filters: [{ name: 'Backup do Diário de Tarefas', extensions: ['db'] }],
    };
    const pai = janelaParaDialogo();
    const r = pai ? await dialog.showOpenDialog(pai, opcoes) : await dialog.showOpenDialog(opcoes);
    if (r.canceled || !r.filePaths[0]) return false;
    arquivo = r.filePaths[0];
  }
  validarBackup(arquivo);

  const seguranca = backupAutomatico(banco(), pastaDados(), 'antes-de-restaurar-');
  banco().close();
  db = null;
  try {
    substituirBanco(pastaDados(), arquivo);
    db = abrirBanco(pastaDados());
  } catch (e) {
    // volta para o banco como estava
    substituirBanco(pastaDados(), seguranca);
    db = abrirBanco(pastaDados());
    throw new Error(`Não foi possível restaurar: ${e instanceof Error ? e.message : e}. Nada foi alterado.`);
  }
  aplicarTema(obterConfiguracoes(db));
  for (const w of BrowserWindow.getAllWindows()) w.webContents.reload();
  return true;
}

// ---------- exportar ----------

async function exportarMarkdown(pedido: PedidoExportacao): Promise<string | null> {
  const conteudo = gerarMarkdown(banco(), pedido); // valida antes de abrir o diálogo
  const opcoes = {
    title: 'Exportar em Markdown',
    defaultPath: join(app.getPath('documents'), nomeSugerido(pedido)),
    filters: [{ name: 'Markdown', extensions: ['md'] }],
  };
  const pai = janelaParaDialogo();
  const r = pai ? await dialog.showSaveDialog(pai, opcoes) : await dialog.showSaveDialog(opcoes);
  if (r.canceled || !r.filePath) return null;
  writeFileSync(r.filePath, conteudo, 'utf8');
  return r.filePath;
}

// ---------- início ----------

// Um app só por vez: abrir de novo traz a janela que já existe.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => mostrarJanela());

  app.whenReady().then(() => {
    app.setAppUserModelId('br.local.diario-tarefas');
    try {
      db = abrirBanco(pastaDados());
    } catch (erro) {
      dialog.showErrorBox('Erro ao abrir o banco de dados', String(erro));
      app.quit();
      return;
    }
    aplicarTema(obterConfiguracoes(db));

    registrarIpc(banco);
    const extras: Record<string, (...args: never[]) => unknown> = {
      'config:obter': () => obterConfiguracoes(banco()),
      'config:salvar': (dados: EdicaoConfiguracoes) => {
        const c = salvarConfiguracoes(banco(), dados);
        aplicarTema(c);
        return c;
      },
      'atalho:estado': (): EstadoAtalho => ({ combinacao: 'Ctrl+Alt+T', registrado: atalhoRegistrado }),
      'exportar:markdown': exportarMarkdown,
      'backups:listar': () => ({ pasta: pastaBackups(pastaDados()), backups: listarBackups(pastaDados()) }),
      'backups:fazer': fazerBackupManual,
      'backups:abrirPasta': async () => {
        mkdirSync(pastaBackups(pastaDados()), { recursive: true });
        const erro = await shell.openPath(pastaBackups(pastaDados()));
        if (erro) throw new Error(erro);
      },
      'backups:restaurar': restaurarBackup,
    };
    for (const [canal, fn] of Object.entries(extras)) {
      ipcMain.handle(canal, (_e, ...args) => (fn as (...a: unknown[]) => unknown)(...args));
    }

    criarBandeja();
    registrarAtalhoGlobal();
    janela = criarJanela();

    app.on('activate', () => mostrarJanela());
  });
}

// Com a bandeja, fechar a janela não encerra o app; só "Sair" (ou desligar o Windows).
app.on('window-all-closed', () => {
  if (!bandeja) app.quit();
});

app.on('before-quit', () => {
  saindo = true;
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
  if (!db) return;
  // Backup automático ao fechar (mantém os últimos 10). Falha no backup não impede fechar.
  try {
    backupAutomatico(db, pastaDados());
  } catch (erro) {
    console.error('Falha no backup automático:', erro);
  }
  db.close();
  db = null;
});
