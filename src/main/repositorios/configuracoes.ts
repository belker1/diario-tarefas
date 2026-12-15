import type Database from 'better-sqlite3';
import { ehModo, type Configuracoes, type EdicaoConfiguracoes, type Modo, type Tema } from '@shared/tipos';

const PADRAO: Configuracoes = {
  limiteFazendo: 3,
  inicioDiaHora: 0,
  modoAtual: 'pessoal',
  tema: 'sistema',
  fecharParaBandeja: true,
};
const TEMAS: Tema[] = ['sistema', 'claro', 'escuro'];

export function obterConfiguracoes(db: Database.Database): Configuracoes {
  const linhas = db.prepare('SELECT chave, valor FROM configuracoes').all() as { chave: string; valor: string }[];
  const mapa = new Map(linhas.map((l) => [l.chave, l.valor]));
  const num = (chave: 'limiteFazendo' | 'inicioDiaHora') => {
    const v = Number(mapa.get(chave));
    return mapa.has(chave) && Number.isFinite(v) ? v : PADRAO[chave];
  };
  const modo = mapa.get('modoAtual');
  const tema = mapa.get('tema') as Tema | undefined;
  return {
    limiteFazendo: num('limiteFazendo'),
    inicioDiaHora: num('inicioDiaHora'),
    modoAtual: ehModo(modo) ? modo : PADRAO.modoAtual,
    tema: tema && TEMAS.includes(tema) ? tema : PADRAO.tema,
    fecharParaBandeja: mapa.has('fecharParaBandeja') ? mapa.get('fecharParaBandeja') === '1' : PADRAO.fecharParaBandeja,
  };
}

function gravar(db: Database.Database, chave: string, valor: string) {
  db.prepare(
    'INSERT INTO configuracoes (chave, valor) VALUES (?, ?) ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor',
  ).run(chave, valor);
}

export function definirModoAtual(db: Database.Database, modo: Modo): void {
  if (!ehModo(modo)) throw new Error(`Modo inválido: ${modo}`);
  gravar(db, 'modoAtual', modo);
}

/** Valida e grava só o que foi enviado. */
export function salvarConfiguracoes(db: Database.Database, dados: EdicaoConfiguracoes): Configuracoes {
  const inteiro = (v: unknown, min: number, max: number, nome: string) => {
    if (!Number.isInteger(v) || (v as number) < min || (v as number) > max)
      throw new Error(`${nome}: use um número inteiro de ${min} a ${max}.`);
    return String(v);
  };
  db.transaction(() => {
    if (dados.limiteFazendo !== undefined)
      gravar(db, 'limiteFazendo', inteiro(dados.limiteFazendo, 0, 20, 'Limite de "Fazendo"'));
    if (dados.inicioDiaHora !== undefined)
      gravar(db, 'inicioDiaHora', inteiro(dados.inicioDiaHora, 0, 12, 'Início do dia'));
    if (dados.tema !== undefined) {
      if (!TEMAS.includes(dados.tema)) throw new Error(`Tema inválido: ${dados.tema}`);
      gravar(db, 'tema', dados.tema);
    }
    if (dados.fecharParaBandeja !== undefined) gravar(db, 'fecharParaBandeja', dados.fecharParaBandeja ? '1' : '0');
  })();
  return obterConfiguracoes(db);
}
