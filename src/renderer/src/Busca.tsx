import { useEffect, useRef, useState } from 'react';
import type { FiltroModo, Modo, ResultadoBusca, TipoResultado } from '@shared/tipos';
import { destacar, termos } from '@shared/busca';
import { dataPorExtenso, ddmm } from '@shared/datas';
import { MarcaModo, SeletorFiltro } from './componentes/SeletorFiltro';

const TIPO: Record<TipoResultado, { nome: string; classe: string }> = {
  cartao: { nome: 'Cartão', classe: 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300' },
  foco: { nome: 'Foco', classe: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  prioridade: { nome: 'Prioridade', classe: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300' },
  agenda: { nome: 'Agenda', classe: 'bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300' },
  fechamento: { nome: 'Fechamento', classe: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' },
  backlog: { nome: 'Backlog', classe: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200' },
};

function Destacado({ texto, ts }: { texto: string; ts: string[] }) {
  return (
    <>
      {destacar(texto, ts).map((p, i) =>
        p.achado ? (
          <mark key={i} className="rounded bg-yellow-200 px-0.5 text-inherit dark:bg-yellow-700/60">
            {p.texto}
          </mark>
        ) : (
          <span key={i}>{p.texto}</span>
        ),
      )}
    </>
  );
}

interface Props {
  filtro: FiltroModo;
  setFiltro: (f: FiltroModo) => void;
  abrirDia: (data: string | null, modo?: Modo) => void;
  /** guarda o texto ao trocar de aba */
  texto: string;
  setTexto: (t: string) => void;
}

/** Busca em cartões, notas, fechamentos, agenda e backlog de todos os dias. */
export function Busca({ filtro, setFiltro, abrirDia, texto, setTexto }: Props) {
  const [resultados, setResultados] = useState<ResultadoBusca[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => ref.current?.focus(), []);

  useEffect(() => {
    if (!texto.trim()) {
      setResultados(null);
      return;
    }
    let vivo = true;
    const t = setTimeout(() => {
      window.api
        .buscar(texto, filtro)
        .then((r) => {
          if (vivo) {
            setResultados(r);
            setErro(null);
          }
        })
        .catch((e) => vivo && setErro(e instanceof Error ? e.message : String(e)));
    }, 200);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [texto, filtro]);

  const ts = termos(texto);

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-semibold">Busca</h1>
        <div className="ml-auto">
          <SeletorFiltro valor={filtro} aoMudar={setFiltro} />
        </div>
      </header>

      <input
        ref={ref}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => e.key === 'Escape' && setTexto('')}
        placeholder="Procurar em cartões, notas, agenda, fechamentos e backlog…"
        className="w-full rounded-2xl border border-slate-200 bg-white px-4 py-3 text-base outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200 dark:border-slate-700 dark:bg-slate-800 dark:focus:ring-sky-900"
      />

      {erro && <p className="text-sm text-red-600">{erro}</p>}

      {resultados === null ? (
        <p className="text-sm text-slate-400">
          Não diferencia maiúsculas nem acentos. Com várias palavras, mostra o que tem todas elas.
        </p>
      ) : resultados.length === 0 ? (
        <p className="text-sm text-slate-500">Nada encontrado para “{texto.trim()}”.</p>
      ) : (
        <>
          <p className="text-xs text-slate-500">
            {resultados.length === 200 ? 'Mostrando os 200 primeiros resultados' : `${resultados.length} resultado(s)`}
          </p>
          <ul className="space-y-2">
            {resultados.map((r, i) => (
              <li key={i}>
                <button
                  type="button"
                  onClick={() => abrirDia(r.data, r.modo)}
                  title={r.data ? 'Abrir este dia' : 'Abrir o backlog (em Hoje)'}
                  className="block w-full rounded-2xl border border-slate-200 bg-white p-3 text-left hover:border-sky-300 hover:shadow-sm dark:border-slate-700 dark:bg-slate-800/60 dark:hover:border-sky-800"
                >
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className={`rounded px-1.5 py-px font-semibold ${TIPO[r.tipo].classe}`}>{TIPO[r.tipo].nome}</span>
                    <MarcaModo modo={r.modo} />
                    <span>{r.data ? dataPorExtenso(r.data) : 'sempre visível em Hoje'}</span>
                    {r.coluna && <span>· {r.coluna}</span>}
                    {r.desdeData && <span className="text-amber-700 dark:text-amber-400">↻ desde {ddmm(r.desdeData)}</span>}
                  </div>
                  <div className="mt-1 text-sm font-medium">
                    {r.tipo === 'cartao' ? <Destacado texto={r.rotulo} ts={ts} /> : r.rotulo}
                  </div>
                  {r.texto && (
                    <div className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
                      <Destacado texto={r.texto} ts={ts} />
                    </div>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
