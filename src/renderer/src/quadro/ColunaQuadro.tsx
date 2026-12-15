import { forwardRef, useState, type ReactNode } from 'react';
import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import type { Coluna } from '@shared/tipos';
import { COR_COLUNA } from '../cores';

export const idColuna = (id: number) => `col-${id}`;

interface Props {
  coluna: Coluna;
  ids: number[];
  /** limite de cartões (só para "Fazendo"); 0 = sem limite */
  limite?: number;
  /** "A fazer" tem o campo de criar cartão rápido */
  aoCriar?: (titulo: string) => void;
  children: ReactNode;
}

export const ColunaQuadro = forwardRef<HTMLInputElement, Props>(function ColunaQuadro(
  { coluna, ids, limite = 0, aoCriar, children },
  refCampo,
) {
  const { setNodeRef, isOver } = useDroppable({ id: idColuna(coluna.id) });
  const [novo, setNovo] = useState('');
  const cor = COR_COLUNA[coluna.cor] ?? COR_COLUNA.azul;
  const acimaDoLimite = limite > 0 && ids.length > limite;

  return (
    <section
      className={`flex min-h-[18rem] min-w-0 flex-col rounded-2xl border p-3 transition-colors ${cor.fundo} ${
        acimaDoLimite ? 'ring-2 ring-red-400 dark:ring-red-500' : isOver ? `ring-2 ${cor.anel}` : ''
      }`}
    >
      <header className="mb-2 flex items-center gap-2 px-1">
        <span className={`h-2.5 w-2.5 rounded-full ${cor.ponto}`} />
        <h2 className={`text-sm font-semibold ${cor.titulo}`}>{coluna.nome}</h2>
        <span className="ml-auto text-xs tabular-nums text-slate-500 dark:text-slate-400">
          {limite > 0 ? `${ids.length}/${limite}` : ids.length}
        </span>
        <kbd title={`Tecla ${coluna.ordem} move o cartão selecionado para cá`}>{coluna.ordem}</kbd>
      </header>

      {acimaDoLimite && (
        <p className="mb-2 rounded-lg bg-red-100 px-2 py-1 text-xs text-red-700 dark:bg-red-950 dark:text-red-300">
          Acima do limite de {limite}. Termine algo antes de começar outra coisa.
        </p>
      )}

      {aoCriar && (
        <input
          ref={refCampo}
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && novo.trim()) {
              aoCriar(novo.trim());
              setNovo('');
            } else if (e.key === 'Escape') {
              setNovo('');
              e.currentTarget.blur();
            }
          }}
          placeholder="Novo cartão… (Enter)"
          className="mb-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none placeholder:text-slate-400 focus:border-sky-400 focus:ring-2 focus:ring-sky-200 dark:border-slate-700 dark:bg-slate-800 dark:focus:ring-sky-900"
        />
      )}

      <SortableContext id={idColuna(coluna.id)} items={ids} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className="flex flex-1 flex-col gap-2">
          {children}
          {ids.length === 0 && (
            <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-400 dark:border-slate-700">
              Solte cartões aqui
            </div>
          )}
        </div>
      </SortableContext>
    </section>
  );
});
