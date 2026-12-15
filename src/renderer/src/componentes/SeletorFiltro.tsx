import type { FiltroModo, Modo } from '@shared/tipos';

const OPCOES: { valor: FiltroModo; nome: string }[] = [
  { valor: 'ambos', nome: 'Os dois' },
  { valor: 'pessoal', nome: 'Pessoal' },
  { valor: 'trabalho', nome: 'Trabalho' },
];

/** Etiqueta pequena com o modo (usada quando a tela mostra os dois juntos). */
export function MarcaModo({ modo }: { modo: Modo }) {
  return (
    <span
      className={`rounded px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide ${
        modo === 'pessoal'
          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
          : 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
      }`}
    >
      {modo === 'pessoal' ? 'Pessoal' : 'Trabalho'}
    </span>
  );
}

export function SeletorFiltro({ valor, aoMudar }: { valor: FiltroModo; aoMudar: (v: FiltroModo) => void }) {
  return (
    <div
      role="tablist"
      aria-label="Modo"
      className="flex rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-800"
    >
      {OPCOES.map((o) => (
        <button
          key={o.valor}
          role="tab"
          type="button"
          aria-selected={valor === o.valor}
          onClick={() => aoMudar(o.valor)}
          className={`rounded-lg px-3 py-1 text-sm font-medium transition ${
            valor === o.valor
              ? o.valor === 'pessoal'
                ? 'bg-rose-500 text-white'
                : o.valor === 'trabalho'
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900'
              : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
          }`}
        >
          {o.nome}
        </button>
      ))}
    </div>
  );
}
