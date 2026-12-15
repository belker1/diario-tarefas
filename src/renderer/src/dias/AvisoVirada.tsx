import { useEffect, useRef, useState } from 'react';
import type { Coluna, SugestaoVirada } from '@shared/tipos';
import { ddmm, somarDias } from '@shared/datas';
import { COR_COLUNA } from '../cores';

interface Props {
  sugestao: SugestaoVirada;
  hoje: string;
  colunas: Coluna[];
  aoTrazer: (ids: number[]) => void;
  aoNaoTrazer: () => void;
  /** fecha sem responder: a oferta volta na próxima vez que o dia for aberto */
  aoAdiar: () => void;
}

/** Oferta da virada do dia: trazer os cartões que ficaram pendentes, mantendo a coluna. */
export function AvisoVirada({ sugestao, hoje, colunas, aoTrazer, aoNaoTrazer, aoAdiar }: Props) {
  const [marcados, setMarcados] = useState(() => new Set(sugestao.cartoes.map((c) => c.id)));
  const refBotao = useRef<HTMLButtonElement>(null);
  useEffect(() => refBotao.current?.focus(), []);

  const quando = sugestao.deData === somarDias(hoje, -1) ? 'Ontem' : `Em ${ddmm(sugestao.deData)}`;
  const n = sugestao.cartoes.length;
  const alternar = (id: number) =>
    setMarcados((s) => {
      const novo = new Set(s);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          aoAdiar();
        }
      }}
    >
      <div role="alertdialog" className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-800">
        <h3 className="text-lg font-semibold">Bom dia! ☀️</h3>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          {quando} {n === 1 ? 'ficou 1 cartão pendente' : `ficaram ${n} cartões pendentes`}. Trazer para hoje? Eles
          continuam na mesma coluna.
        </p>

        <div className="mt-4 max-h-80 space-y-3 overflow-y-auto">
          {colunas.map((col) => {
            const doCol = sugestao.cartoes.filter((c) => c.colunaId === col.id);
            if (!doCol.length) return null;
            const cor = COR_COLUNA[col.cor] ?? COR_COLUNA.azul;
            return (
              <div key={col.id}>
                <div className={`mb-1 flex items-center gap-1.5 text-xs font-semibold ${cor.titulo}`}>
                  <span className={`h-2 w-2 rounded-full ${cor.ponto}`} /> {col.nome}
                </div>
                <ul className="space-y-1">
                  {doCol.map((c) => (
                    <li key={c.id}>
                      <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-sm hover:bg-slate-50 dark:hover:bg-slate-700/50">
                        <input
                          type="checkbox"
                          checked={marcados.has(c.id)}
                          onChange={() => alternar(c.id)}
                          className="h-4 w-4 accent-sky-600"
                        />
                        <span className="flex-1">{c.titulo}</span>
                        {c.desdeData && (
                          <span className="text-xs text-amber-700 dark:text-amber-400">↻ desde {ddmm(c.desdeData)}</span>
                        )}
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={aoAdiar}
            className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
            title="Fecha sem decidir; a pergunta volta ao abrir o app"
          >
            Decidir depois
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={aoNaoTrazer}
              className="rounded-lg px-3 py-1.5 text-sm hover:bg-slate-100 dark:hover:bg-slate-700"
            >
              Não trazer
            </button>
            <button
              ref={refBotao}
              type="button"
              disabled={!marcados.size}
              onClick={() => aoTrazer(sugestao.cartoes.filter((c) => marcados.has(c.id)).map((c) => c.id))}
              className="rounded-lg bg-sky-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-40"
            >
              Trazer {marcados.size === n ? (n === 1 ? 'o cartão' : `os ${n}`) : marcados.size}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
