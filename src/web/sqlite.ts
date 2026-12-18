// SQLite no navegador (sql.js / WebAssembly) com a mesma interface do better-sqlite3
// que os repositórios usam: prepare().run/get/all, exec, pragma e transaction.
// Assim o código de src/main/repositorios roda sem mudanças no app web.
import type { BindParams, Database as SqlJsDb, SqlJsStatic, SqlValue } from 'sql.js';

let SQL: SqlJsStatic | null = null;

/** Registra o módulo sql.js já carregado (o carregamento do .wasm é assíncrono). */
export function usarSqlJs(modulo: SqlJsStatic): void {
  SQL = modulo;
}

export interface ResultadoRun {
  changes: number;
  lastInsertRowid: number;
}

function valor(v: unknown): SqlValue {
  if (v === undefined || v === null) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (typeof v === 'bigint') return Number(v);
  if (typeof v === 'number' || typeof v === 'string' || v instanceof Uint8Array) return v;
  throw new TypeError(`Valor não suportado no SQLite: ${typeof v}`);
}

/** Parâmetros no estilo better-sqlite3: posicionais (soltos ou em array) ou um objeto com nomes. */
function parametros(args: unknown[]): BindParams {
  const [primeiro] = args;
  if (args.length === 1 && primeiro !== null && typeof primeiro === 'object' && !Array.isArray(primeiro) && !(primeiro instanceof Uint8Array)) {
    // better-sqlite3 usa a chave sem prefixo; o sql.js quer o nome como aparece no SQL
    const nomeados: Record<string, SqlValue> = {};
    for (const [k, v] of Object.entries(primeiro)) {
      const x = valor(v);
      nomeados[`@${k}`] = x;
      nomeados[`:${k}`] = x;
      nomeados[`$${k}`] = x;
    }
    return nomeados;
  }
  return args.flatMap((a) => (Array.isArray(a) ? a : [a])).map(valor);
}

class Comando {
  constructor(
    private readonly banco: BancoSqlJs,
    private readonly sql: string,
  ) {
    // erros de sintaxe aparecem no prepare, como no better-sqlite3
    banco.bruto().prepare(sql).free();
  }

  private comStatement<T>(args: unknown[], fn: (st: ReturnType<SqlJsDb['prepare']>) => T): T {
    const st = this.banco.bruto().prepare(this.sql);
    try {
      if (args.length) st.bind(parametros(args));
      return fn(st);
    } finally {
      st.free();
    }
  }

  run(...args: unknown[]): ResultadoRun {
    this.comStatement(args, (st) => {
      while (st.step());
    });
    const db = this.banco.bruto();
    const changes = db.getRowsModified();
    const lastInsertRowid = Number(db.exec('SELECT last_insert_rowid()')[0].values[0][0]);
    this.banco.alterou();
    return { changes, lastInsertRowid };
  }

  get(...args: unknown[]): Record<string, SqlValue> | undefined {
    return this.comStatement(args, (st) => (st.step() ? st.getAsObject() : undefined));
  }

  all(...args: unknown[]): Record<string, SqlValue>[] {
    return this.comStatement(args, (st) => {
      const linhas: Record<string, SqlValue>[] = [];
      while (st.step()) linhas.push(st.getAsObject());
      return linhas;
    });
  }
}

/**
 * Banco aberto em memória. `aoAlterar` é chamado depois de cada escrita fora de transação
 * (ou ao confirmar a transação), para o app web gravar o arquivo no armazenamento do navegador.
 */
export class BancoSqlJs {
  private db: SqlJsDb;
  private profundidade = 0;
  private alteradoNaTransacao = false;
  aoAlterar: (() => void) | null = null;

  constructor(arquivo?: string | Uint8Array | null) {
    if (!SQL) throw new Error('sql.js ainda não foi carregado (chame usarSqlJs antes).');
    // ':memory:' (como nos testes) ou nada = banco novo; bytes = arquivo .db existente
    this.db = arquivo instanceof Uint8Array ? new SQL.Database(arquivo) : new SQL.Database();
  }

  /** @internal */
  bruto(): SqlJsDb {
    return this.db;
  }

  /** @internal */
  alterou(): void {
    if (this.profundidade > 0) this.alteradoNaTransacao = true;
    else this.aoAlterar?.();
  }

  get inTransaction(): boolean {
    return this.profundidade > 0;
  }

  prepare(sql: string): Comando {
    return new Comando(this, sql);
  }

  exec(sql: string): this {
    this.db.exec(sql);
    this.alterou();
    return this;
  }

  pragma(texto: string, opcoes?: { simple?: boolean }): unknown {
    const linhas = this.prepare(`PRAGMA ${texto}`).all();
    if (/=/.test(texto)) this.alterou(); // ex.: user_version = 3
    if (opcoes?.simple) {
      const l = linhas[0];
      return l ? Object.values(l)[0] : undefined;
    }
    return linhas;
  }

  /** Igual ao better-sqlite3: devolve uma função que roda `fn` numa transação (aninhada vira SAVEPOINT). */
  transaction<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
    return (...args: A) => {
      const nivel = this.profundidade;
      const ponto = `sp${nivel}`;
      this.db.exec(nivel === 0 ? 'BEGIN' : `SAVEPOINT ${ponto}`);
      this.profundidade++;
      try {
        const r = fn(...args);
        this.profundidade--;
        this.db.exec(nivel === 0 ? 'COMMIT' : `RELEASE ${ponto}`);
        if (nivel === 0 && this.alteradoNaTransacao) {
          this.alteradoNaTransacao = false;
          this.aoAlterar?.();
        }
        return r;
      } catch (e) {
        this.profundidade--;
        if (nivel === 0) {
          this.db.exec('ROLLBACK');
          this.alteradoNaTransacao = false;
        } else {
          this.db.exec(`ROLLBACK TO ${ponto}; RELEASE ${ponto}`);
        }
        throw e;
      }
    };
  }

  /** Bytes do arquivo .db. O sql.js reabre o banco ao exportar, então as pragmas de conexão são refeitas. */
  exportar(): Uint8Array {
    if (this.profundidade > 0) throw new Error('Não dá para exportar o banco no meio de uma transação.');
    const bytes = this.db.export();
    this.db.exec('PRAGMA foreign_keys = ON');
    return bytes;
  }

  close(): void {
    this.db.close();
  }
}
