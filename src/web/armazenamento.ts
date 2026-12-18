// Onde o app web guarda os dados: IndexedDB do navegador, neste computador.
// Loja "arquivos": o diario.db inteiro (bytes). Loja "backups": cópias do banco.

const NOME_IDB = 'diario-tarefas';
const ARQUIVOS = 'arquivos';
const BACKUPS = 'backups';
export const CHAVE_BANCO = 'diario.db';

export interface BackupGuardado {
  nome: string;
  criadoEm: string;
  dados: Uint8Array;
}

let conexao: Promise<IDBDatabase> | null = null;

function abrir(): Promise<IDBDatabase> {
  conexao ??= new Promise((ok, falha) => {
    const req = indexedDB.open(NOME_IDB, 1);
    req.onupgradeneeded = () => {
      const idb = req.result;
      if (!idb.objectStoreNames.contains(ARQUIVOS)) idb.createObjectStore(ARQUIVOS);
      if (!idb.objectStoreNames.contains(BACKUPS)) idb.createObjectStore(BACKUPS, { keyPath: 'nome' });
    };
    req.onsuccess = () => ok(req.result);
    req.onerror = () => falha(req.error);
    req.onblocked = () => falha(new Error('O armazenamento do navegador está bloqueado por outra aba do app.'));
  });
  return conexao;
}

async function operar<T>(loja: string, modo: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const idb = await abrir();
  return new Promise((ok, falha) => {
    const tx = idb.transaction(loja, modo);
    const req = fn(tx.objectStore(loja));
    // só resolve quando a transação terminou de gravar
    tx.oncomplete = () => ok(req.result);
    tx.onerror = () => falha(tx.error ?? req.error);
    tx.onabort = () => falha(tx.error ?? new Error('Gravação cancelada pelo navegador.'));
  });
}

export const lerBanco = () => operar<Uint8Array | undefined>(ARQUIVOS, 'readonly', (s) => s.get(CHAVE_BANCO));
export const gravarBanco = (bytes: Uint8Array) => operar(ARQUIVOS, 'readwrite', (s) => s.put(bytes, CHAVE_BANCO)).then(() => undefined);

export const listarBackupsGuardados = () => operar<BackupGuardado[]>(BACKUPS, 'readonly', (s) => s.getAll());
export const lerBackup = (nome: string) => operar<BackupGuardado | undefined>(BACKUPS, 'readonly', (s) => s.get(nome));
export const gravarBackup = (b: BackupGuardado) => operar(BACKUPS, 'readwrite', (s) => s.put(b)).then(() => undefined);
export const apagarBackup = (nome: string) => operar(BACKUPS, 'readwrite', (s) => s.delete(nome)).then(() => undefined);

/** Pede ao navegador para não apagar os dados sozinho quando faltar espaço. */
export async function pedirArmazenamentoPersistente(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    return (await navigator.storage.persisted()) || (await navigator.storage.persist());
  } catch {
    return false;
  }
}
