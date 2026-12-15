// Backups do banco de dados. Sem dependência do Electron, para poder testar.
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync } from 'node:fs';
import { basename, join, resolve, sep } from 'node:path';
import Database from 'better-sqlite3';
import type { InfoBackup } from '@shared/tipos';
import { ARQUIVO_BANCO } from './db/conexao';
import { MIGRACOES } from './db/migracoes';

export const MANTER_AUTOMATICOS = 10;
const PREFIXO_AUTO = 'auto-';

export const pastaBackups = (pastaDados: string) => join(pastaDados, 'backups');

/** 2026-12-09T18:05:03 → "2026-12-09_18-05-03" (hora local) */
export function carimbo(data = new Date()): string {
  const d2 = (n: number) => String(n).padStart(2, '0');
  return (
    `${data.getFullYear()}-${d2(data.getMonth() + 1)}-${d2(data.getDate())}_` +
    `${d2(data.getHours())}-${d2(data.getMinutes())}-${d2(data.getSeconds())}`
  );
}

/** Cópia consistente do banco aberto (VACUUM INTO funciona com o banco em uso). */
export function copiarBanco(db: Database.Database, destino: string): void {
  if (existsSync(destino)) rmSync(destino); // "Salvar como" já confirmou a substituição
  db.prepare('VACUUM INTO ?').run(destino);
}

/** Quais backups automáticos apagar para manter só os mais recentes (nomes com carimbo ordenam por data). */
export function backupsParaPodar(nomes: string[], manter = MANTER_AUTOMATICOS): string[] {
  const auto = nomes.filter((n) => n.startsWith(PREFIXO_AUTO) && n.endsWith('.db')).sort();
  return auto.slice(0, Math.max(0, auto.length - manter));
}

/**
 * Backup automático: grava em backups/auto-<data>.db e apaga os automáticos mais antigos,
 * mantendo os últimos 10. Backups manuais e cópias "antes de restaurar" nunca são apagados.
 */
export function backupAutomatico(db: Database.Database, pastaDados: string, prefixo = PREFIXO_AUTO): string {
  const pasta = pastaBackups(pastaDados);
  mkdirSync(pasta, { recursive: true });
  let destino = join(pasta, `${prefixo}${carimbo()}.db`);
  for (let i = 2; existsSync(destino); i++) destino = join(pasta, `${prefixo}${carimbo()}-${i}.db`);
  copiarBanco(db, destino);
  for (const velho of backupsParaPodar(readdirSync(pasta))) rmSync(join(pasta, velho));
  return destino;
}

/** Data do backup automático mais recente (para não repetir backup a cada vez que a janela fecha). */
export function ultimoBackupAutomatico(pastaDados: string): Date | null {
  const auto = listarBackups(pastaDados).filter((b) => b.automatico);
  return auto.length ? new Date(auto[0].criadoEm) : null;
}

export function listarBackups(pastaDados: string): InfoBackup[] {
  const pasta = pastaBackups(pastaDados);
  if (!existsSync(pasta)) return [];
  return readdirSync(pasta)
    .filter((n) => n.endsWith('.db'))
    .map((nome) => {
      const s = statSync(join(pasta, nome));
      return { nome, tamanho: s.size, criadoEm: s.mtime.toISOString(), automatico: nome.startsWith(PREFIXO_AUTO) };
    })
    .sort((a, b) => b.criadoEm.localeCompare(a.criadoEm));
}

/** Caminho de um backup da pasta a partir do nome, sem deixar sair da pasta. */
export function caminhoDoBackup(pastaDados: string, nome: string): string {
  const pasta = resolve(pastaBackups(pastaDados));
  const caminho = resolve(pasta, basename(nome));
  if (!caminho.startsWith(pasta + sep) || !existsSync(caminho)) throw new Error(`Backup não encontrado: ${nome}`);
  return caminho;
}

/** Confere se o arquivo é um banco deste app e de uma versão que este app consegue abrir. */
export function validarBackup(arquivo: string): void {
  let teste: Database.Database | null = null;
  try {
    teste = new Database(arquivo, { readonly: true, fileMustExist: true });
    const versao = teste.pragma('user_version', { simple: true }) as number;
    const tabelas = new Set(
      (teste.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map(
        (t) => t.name,
      ),
    );
    if (!['dias', 'cartoes', 'colunas'].every((t) => tabelas.has(t)) || versao < 1) {
      throw new Error('O arquivo não é um backup do Diário de Tarefas.');
    }
    if (versao > MIGRACOES.length) {
      throw new Error('O backup é de uma versão mais nova do app. Atualize o app antes de restaurar.');
    }
    const ok = teste.pragma('integrity_check', { simple: true });
    if (ok !== 'ok') throw new Error('O arquivo de backup está corrompido.');
  } catch (e) {
    if (e instanceof Error && /Diário|versão|corrompido/.test(e.message)) throw e;
    throw new Error(`Não foi possível ler o backup: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    teste?.close();
  }
}

/**
 * Coloca o backup no lugar do banco. O banco atual precisa estar FECHADO.
 * Quem chama deve ter feito um backup do banco atual antes (nada se perde).
 */
export function substituirBanco(pastaDados: string, arquivoBackup: string): void {
  const destino = join(pastaDados, ARQUIVO_BANCO);
  for (const extra of ['-wal', '-shm']) {
    if (existsSync(destino + extra)) rmSync(destino + extra);
  }
  copyFileSync(arquivoBackup, destino);
}
