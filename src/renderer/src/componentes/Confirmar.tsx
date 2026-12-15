import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  titulo: string;
  children?: ReactNode;
  textoConfirmar: string;
  perigo?: boolean;
  aoConfirmar: () => void;
  aoCancelar: () => void;
}

export function Confirmar({ titulo, children, textoConfirmar, perigo, aoConfirmar, aoCancelar }: Props) {
  const refBotao = useRef<HTMLButtonElement>(null);
  useEffect(() => refBotao.current?.focus(), []);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && aoCancelar()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          aoCancelar();
        }
      }}
    >
      <div role="alertdialog" className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-800">
        <h3 className="font-semibold">{titulo}</h3>
        {children && <div className="mt-2 text-sm text-slate-600 dark:text-slate-300">{children}</div>}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            onClick={aoCancelar}
            className="rounded-lg px-3 py-1.5 text-sm hover:bg-slate-100 dark:hover:bg-slate-700"
          >
            Cancelar
          </button>
          <button
            ref={refBotao}
            type="button"
            onClick={aoConfirmar}
            className={`rounded-lg px-4 py-1.5 text-sm text-white ${
              perigo ? 'bg-red-600 hover:bg-red-500' : 'bg-slate-900 hover:bg-slate-700'
            }`}
          >
            {textoConfirmar}
          </button>
        </div>
      </div>
    </div>
  );
}
