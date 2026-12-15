import type Database from 'better-sqlite3';

// Cada migração roda uma única vez, em ordem, dentro de uma transação.
// A posição na lista é a versão (PRAGMA user_version).
// Regras: só acrescentar migrações no fim; nunca DROP de tabela/coluna com dados;
// para mudar uma tabela, criar a nova, copiar os dados e só então renomear.
type Migracao = (db: Database.Database) => void;

export const MIGRACOES: Migracao[] = [
  // 1 — dias, colunas, etiquetas, cartões e configurações
  (db) => {
    db.exec(`
      CREATE TABLE dias (
        id         INTEGER PRIMARY KEY,
        data       TEXT NOT NULL UNIQUE,         -- AAAA-MM-DD
        criado_em  TEXT NOT NULL
      );

      CREATE TABLE colunas (
        id     INTEGER PRIMARY KEY,
        chave  TEXT NOT NULL UNIQUE,
        nome   TEXT NOT NULL,
        cor    TEXT NOT NULL,
        ordem  INTEGER NOT NULL
      );

      CREATE TABLE etiquetas (
        id         INTEGER PRIMARY KEY,
        nome       TEXT NOT NULL UNIQUE COLLATE NOCASE,
        cor        TEXT NOT NULL,
        ordem      INTEGER NOT NULL DEFAULT 0,
        arquivada  INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE cartoes (
        id             INTEGER PRIMARY KEY,
        dia_id         INTEGER NOT NULL REFERENCES dias(id),
        coluna_id      INTEGER NOT NULL REFERENCES colunas(id),
        titulo         TEXT NOT NULL,
        nota           TEXT,
        etiqueta_id    INTEGER REFERENCES etiquetas(id),
        prioridade     TEXT CHECK (prioridade IN ('alta', 'media', 'baixa')),
        horario        TEXT,                     -- HH:MM
        ordem          INTEGER NOT NULL DEFAULT 0,
        origem_id      INTEGER REFERENCES cartoes(id),  -- cartão de outro dia do qual este foi trazido
        desde_data     TEXT,                     -- AAAA-MM-DD em que a tarefa nasceu (↻ desde)
        concluido_em   TEXT,
        excluido_em    TEXT,                     -- exclusão é lógica: dá para desfazer
        criado_em      TEXT NOT NULL,
        atualizado_em  TEXT NOT NULL
      );
      CREATE INDEX idx_cartoes_dia ON cartoes (dia_id, coluna_id, ordem);

      CREATE TABLE configuracoes (
        chave  TEXT PRIMARY KEY,
        valor  TEXT NOT NULL
      );
    `);

    const col = db.prepare('INSERT INTO colunas (chave, nome, cor, ordem) VALUES (?, ?, ?, ?)');
    col.run('afazer', 'A fazer', 'azul', 1);
    col.run('fazendo', 'Fazendo', 'laranja', 2);
    col.run('aguardando', 'Aguardando', 'roxo', 3);
    col.run('feito', 'Feito', 'verde', 4);

    const et = db.prepare('INSERT INTO etiquetas (nome, cor, ordem) VALUES (?, ?, ?)');
    et.run('Trabalho', '#3b82f6', 1);
    et.run('Concurso', '#a855f7', 2);
    et.run('Casa', '#10b981', 3);

    const cfg = db.prepare('INSERT INTO configuracoes (chave, valor) VALUES (?, ?)');
    cfg.run('limiteFazendo', '3');
    cfg.run('inicioDiaHora', '0');
  },

  // 2 — modos Trabalho/Pessoal, resumo do dia, hábitos, agenda e backlog (só ADD/CREATE: nada é perdido)
  (db) => {
    db.exec(`
      ALTER TABLE cartoes ADD COLUMN modo TEXT NOT NULL DEFAULT 'pessoal' CHECK (modo IN ('trabalho', 'pessoal'));
      CREATE INDEX idx_cartoes_dia_modo ON cartoes (dia_id, modo, coluna_id, ordem);

      -- energia e humor são do dia (valem para os dois modos)
      ALTER TABLE dias ADD COLUMN energia INTEGER CHECK (energia BETWEEN 1 AND 5);
      ALTER TABLE dias ADD COLUMN humor INTEGER CHECK (humor BETWEEN 1 AND 5);

      CREATE TABLE resumos (
        dia_id         INTEGER NOT NULL REFERENCES dias(id),
        modo           TEXT NOT NULL CHECK (modo IN ('trabalho', 'pessoal')),
        foco           TEXT NOT NULL DEFAULT '',
        deu_certo      TEXT NOT NULL DEFAULT '',
        travou         TEXT NOT NULL DEFAULT '',
        levar_amanha   TEXT NOT NULL DEFAULT '',
        atualizado_em  TEXT NOT NULL,
        PRIMARY KEY (dia_id, modo)
      );

      CREATE TABLE prioridades (
        dia_id     INTEGER NOT NULL REFERENCES dias(id),
        modo       TEXT NOT NULL CHECK (modo IN ('trabalho', 'pessoal')),
        posicao    INTEGER NOT NULL CHECK (posicao BETWEEN 1 AND 3),
        texto      TEXT NOT NULL DEFAULT '',
        cartao_id  INTEGER REFERENCES cartoes(id),
        PRIMARY KEY (dia_id, modo, posicao)
      );

      CREATE TABLE agenda (
        id           INTEGER PRIMARY KEY,
        dia_id       INTEGER NOT NULL REFERENCES dias(id),
        modo         TEXT NOT NULL CHECK (modo IN ('trabalho', 'pessoal')),
        horario      TEXT,
        descricao    TEXT NOT NULL,
        excluido_em  TEXT,
        criado_em    TEXT NOT NULL
      );
      CREATE INDEX idx_agenda_dia ON agenda (dia_id, modo);

      CREATE TABLE habitos (
        id         INTEGER PRIMARY KEY,
        modo       TEXT NOT NULL CHECK (modo IN ('trabalho', 'pessoal')),
        nome       TEXT NOT NULL,
        ordem      INTEGER NOT NULL DEFAULT 0,
        arquivado  INTEGER NOT NULL DEFAULT 0,  -- some da lista, mas o histórico fica
        criado_em  TEXT NOT NULL
      );

      CREATE TABLE habitos_dia (
        dia_id     INTEGER NOT NULL REFERENCES dias(id),
        habito_id  INTEGER NOT NULL REFERENCES habitos(id),
        feito      INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (dia_id, habito_id)
      );

      -- um backlog por modo, persistente (não depende do dia)
      CREATE TABLE backlogs (
        modo           TEXT PRIMARY KEY CHECK (modo IN ('trabalho', 'pessoal')),
        texto          TEXT NOT NULL DEFAULT '',
        atualizado_em  TEXT NOT NULL
      );
    `);
    const t = new Date().toISOString();
    const hab = db.prepare("INSERT INTO habitos (modo, nome, ordem, criado_em) VALUES ('pessoal', ?, ?, ?)");
    ['🏋️ Treino', '📚 Concurso (1 revisão)', '🀄 Mandarim (15 min)', '🎹 Piano (20 min)'].forEach((n, i) =>
      hab.run(n, i + 1, t),
    );
    const bl = db.prepare("INSERT INTO backlogs (modo, texto, atualizado_em) VALUES (?, '', ?)");
    bl.run('trabalho', t);
    bl.run('pessoal', t);
    db.prepare("INSERT INTO configuracoes (chave, valor) VALUES ('modoAtual', 'pessoal')").run();
  },

  // 3 — virada do dia (só ADD/CREATE: nada é perdido)
  (db) => {
    db.exec(`
      -- cartão pendente que foi trazido para outro dia: continua no dia original, com o aviso "levado para"
      ALTER TABLE cartoes ADD COLUMN levado_para_dia_id INTEGER REFERENCES dias(id);

      -- a oferta de trazer pendentes já foi respondida neste dia e modo
      CREATE TABLE viradas (
        dia_id       INTEGER NOT NULL REFERENCES dias(id),
        modo         TEXT NOT NULL CHECK (modo IN ('trabalho', 'pessoal')),
        de_dia_id    INTEGER REFERENCES dias(id),
        trazidos     INTEGER NOT NULL DEFAULT 0,
        decidida_em  TEXT NOT NULL,
        PRIMARY KEY (dia_id, modo)
      );
    `);
  },
];

export function migrar(db: Database.Database): void {
  const versao = db.pragma('user_version', { simple: true }) as number;
  if (versao > MIGRACOES.length) {
    throw new Error(
      `O banco é de uma versão mais nova do app (v${versao}). Atualize o app; nada foi alterado.`,
    );
  }
  for (let v = versao; v < MIGRACOES.length; v++) {
    db.transaction(() => {
      MIGRACOES[v](db);
      db.pragma(`user_version = ${v + 1}`);
    })();
  }
}
