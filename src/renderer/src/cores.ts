import type { CorColuna, Prioridade } from '@shared/tipos';

/** Classes por cor de coluna. Precisam ser literais para o Tailwind encontrá-las. */
export const COR_COLUNA: Record<CorColuna, { fundo: string; titulo: string; ponto: string; anel: string }> = {
  azul: {
    fundo: 'bg-sky-50 border-sky-200 dark:bg-sky-950/30 dark:border-sky-900',
    titulo: 'text-sky-800 dark:text-sky-300',
    ponto: 'bg-sky-500',
    anel: 'ring-sky-400',
  },
  laranja: {
    fundo: 'bg-orange-50 border-orange-200 dark:bg-orange-950/30 dark:border-orange-900',
    titulo: 'text-orange-800 dark:text-orange-300',
    ponto: 'bg-orange-500',
    anel: 'ring-orange-400',
  },
  roxo: {
    fundo: 'bg-violet-50 border-violet-200 dark:bg-violet-950/30 dark:border-violet-900',
    titulo: 'text-violet-800 dark:text-violet-300',
    ponto: 'bg-violet-500',
    anel: 'ring-violet-400',
  },
  verde: {
    fundo: 'bg-emerald-50 border-emerald-200 dark:bg-emerald-950/30 dark:border-emerald-900',
    titulo: 'text-emerald-800 dark:text-emerald-300',
    ponto: 'bg-emerald-500',
    anel: 'ring-emerald-400',
  },
  amarelo: {
    fundo: 'bg-amber-50 border-amber-200 dark:bg-amber-950/30 dark:border-amber-900',
    titulo: 'text-amber-800 dark:text-amber-300',
    ponto: 'bg-amber-500',
    anel: 'ring-amber-400',
  },
  rosa: {
    fundo: 'bg-pink-50 border-pink-200 dark:bg-pink-950/30 dark:border-pink-900',
    titulo: 'text-pink-800 dark:text-pink-300',
    ponto: 'bg-pink-500',
    anel: 'ring-pink-400',
  },
  ciano: {
    fundo: 'bg-teal-50 border-teal-200 dark:bg-teal-950/30 dark:border-teal-900',
    titulo: 'text-teal-800 dark:text-teal-300',
    ponto: 'bg-teal-500',
    anel: 'ring-teal-400',
  },
  cinza: {
    fundo: 'bg-slate-100 border-slate-200 dark:bg-slate-800/40 dark:border-slate-700',
    titulo: 'text-slate-700 dark:text-slate-300',
    ponto: 'bg-slate-500',
    anel: 'ring-slate-400',
  },
};

export const NOME_COR_COLUNA: Record<CorColuna, string> = {
  azul: 'Azul',
  laranja: 'Laranja',
  roxo: 'Roxo',
  verde: 'Verde',
  amarelo: 'Amarelo',
  rosa: 'Rosa',
  ciano: 'Verde-água',
  cinza: 'Cinza',
};

/** Cores sugeridas para etiquetas (dá para escolher qualquer outra). */
export const CORES_ETIQUETA = ['#3b82f6', '#a855f7', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#14b8a6', '#64748b'];

export const PRIORIDADES: { valor: Prioridade; nome: string; classe: string }[] = [
  { valor: 'alta', nome: 'Alta', classe: 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300' },
  { valor: 'media', nome: 'Média', classe: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  { valor: 'baixa', nome: 'Baixa', classe: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
];
