import { useEffect, useRef, useState } from 'react';
import type { DiaDoMes, Modo } from '@shared/tipos';

const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];
const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

const doisDigitos = (n: number) => String(n).padStart(2, '0');

interface Props {
  modo: Modo;
  selecionada: string;
  hoje: string;
  aoEscolher: (data: string) => void;
  aoFechar: () => void;
}

/** Mini calendário: os dias com registros têm um ponto (verde = tudo feito). Dias futuros ficam bloqueados. */
export function MiniCalendario({ modo, selecionada, hoje, aoEscolher, aoFechar }: Props) {
  const [ano, setAno] = useState(() => Number(selecionada.slice(0, 4)));
  const [mes, setMes] = useState(() => Number(selecionada.slice(5, 7)));
  const [dias, setDias] = useState<Map<string, DiaDoMes>>(new Map());
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let vivo = true;
    window.api
      .diasDoMes(modo, ano, mes)
      .then((l) => vivo && setDias(new Map(l.map((d) => [d.data, d]))))
      .catch(() => vivo && setDias(new Map()));
    return () => {
      vivo = false;
    };
  }, [modo, ano, mes]);

  useEffect(() => {
    const fora = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && aoFechar();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && aoFechar();
    document.addEventListener('mousedown', fora);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', fora);
      document.removeEventListener('keydown', esc);
    };
  }, [aoFechar]);

  const mudarMes = (passo: number) => {
    const m = mes + passo;
    if (m < 1) {
      setMes(12);
      setAno(ano - 1);
    } else if (m > 12) {
      setMes(1);
      setAno(ano + 1);
    } else setMes(m);
  };

  const primeiroDiaSemana = new Date(Date.UTC(ano, mes - 1, 1)).getUTCDay();
  const totalDias = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const celulas: (number | null)[] = [
    ...Array<null>(primeiroDiaSemana).fill(null),
    ...Array.from({ length: totalDias }, (_, i) => i + 1),
  ];
  const mesAtualEhOuPassaHoje = `${ano}-${doisDigitos(mes)}` >= hoje.slice(0, 7);

  return (
    <div
      ref={ref}
      className="absolute left-0 top-full z-40 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-800"
    >
      <div className="mb-2 flex items-center justify-between">
        <button type="button" onClick={() => mudarMes(-1)} className="rounded-lg px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-700">
          ‹
        </button>
        <span className="text-sm font-semibold">
          {MESES[mes - 1]} {ano}
        </span>
        <button
          type="button"
          onClick={() => mudarMes(1)}
          disabled={mesAtualEhOuPassaHoje}
          className="rounded-lg px-2 py-1 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-700"
        >
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center text-[11px] text-slate-400">
        {SEMANA.map((s, i) => (
          <span key={i}>{s}</span>
        ))}
      </div>
      <div className="mt-1 grid grid-cols-7 gap-0.5">
        {celulas.map((d, i) => {
          if (d === null) return <span key={i} />;
          const data = `${ano}-${doisDigitos(mes)}-${doisDigitos(d)}`;
          const info = dias.get(data);
          const futuro = data > hoje;
          const escolhido = data === selecionada;
          const tudoFeito = info && info.cartoes > 0 && info.feitos === info.cartoes;
          return (
            <button
              key={i}
              type="button"
              disabled={futuro}
              onClick={() => aoEscolher(data)}
              title={info ? `${info.feitos}/${info.cartoes} cartões feitos` : undefined}
              className={`relative flex h-8 flex-col items-center justify-center rounded-lg text-sm tabular-nums ${
                escolhido
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : futuro
                    ? 'text-slate-300 dark:text-slate-600'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-700'
              } ${data === hoje && !escolhido ? 'ring-1 ring-sky-400' : ''}`}
            >
              {d}
              {info && (
                <span
                  className={`absolute bottom-1 h-1 w-1 rounded-full ${tudoFeito ? 'bg-emerald-500' : 'bg-sky-500'}`}
                />
              )}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-slate-400">
        <span className="text-sky-500">●</span> com registros · <span className="text-emerald-500">●</span> tudo feito
      </p>
    </div>
  );
}
