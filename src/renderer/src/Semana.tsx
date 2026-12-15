import { useEffect, useState } from 'react';
import type { DadosSemana, FiltroModo, Modo } from '@shared/tipos';
import { ddmm, inicioDaSemana, somarDias } from '@shared/datas';
import { MarcaModo, SeletorFiltro } from './componentes/SeletorFiltro';

const DIAS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const ROSTOS = ['😞', '🙁', '😐', '🙂', '😄'];

interface Props {
  filtro: FiltroModo;
  setFiltro: (f: FiltroModo) => void;
  abrirDia: (data: string, modo?: Modo) => void;
}

const media = (l: (number | null)[]) => {
  const v = l.filter((x): x is number => x !== null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
};

/** Revisão semanal: concluídos por dia, grade de hábitos e as notas de fechamento juntas. */
export function Semana({ filtro, setFiltro, abrirDia }: Props) {
  const [referencia, setReferencia] = useState<string | null>(null); // null = esta semana
  const [dados, setDados] = useState<DadosSemana | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    window.api
      .obterSemana(referencia, filtro)
      .then((s) => {
        if (vivo) {
          setDados(s);
          setErro(null);
        }
      })
      .catch((e) => vivo && setErro(e instanceof Error ? e.message : String(e)));
    return () => {
      vivo = false;
    };
  }, [referencia, filtro]);

  const mudarSemana = (passo: number) => {
    if (!dados) return;
    const nova = somarDias(dados.inicio, passo * 7);
    setReferencia(nova > dados.hoje ? null : nova);
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey) return;
      if (e.key === 'ArrowLeft') mudarSemana(-1);
      else if (e.key === 'ArrowRight') mudarSemana(1);
      else if (e.key === 'Home') setReferencia(null);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  if (erro) return <p className="rounded-xl bg-red-100 p-4 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">{erro}</p>;
  if (!dados) return null;

  const estaSemana = inicioDaSemana(dados.hoje) === dados.inicio;
  const fim = somarDias(dados.inicio, 6);
  const ambos = filtro === 'ambos';
  const totalFeitos = dados.dias.reduce((s, d) => s + d.concluidos.length, 0);
  const totalCartoes = dados.dias.reduce((s, d) => s + d.totalCartoes, 0);
  // hábitos: só conta dias que já passaram (ou hoje)
  const diasValidos = dados.dias.map((d) => d.data <= dados.hoje);
  const possiveis = dados.habitos.filter((h) => !h.arquivado).length * diasValidos.filter(Boolean).length;
  const cumpridos = dados.habitos.reduce((s, h) => s + h.marcados.filter((m, i) => m && diasValidos[i]).length, 0);
  const energia = media(dados.dias.map((d) => d.energia));
  const humor = media(dados.dias.map((d) => d.humor));
  const comNotas = dados.dias.filter((d) => d.notas.length);
  const etiqueta = (id: number | null) => dados.etiquetas.find((e) => e.id === id);

  const botaoNav =
    'flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-slate-700';

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-center gap-2">
        <button type="button" className={botaoNav} onClick={() => mudarSemana(-1)} title="Semana anterior (Alt+←)">
          ←
        </button>
        <h1 className="text-xl font-semibold">
          {estaSemana ? 'Esta semana' : 'Semana'}{' '}
          <span className="text-sm font-normal text-slate-500 dark:text-slate-400">
            {ddmm(dados.inicio)} a {ddmm(fim)}
          </span>
        </h1>
        <button
          type="button"
          className={botaoNav}
          onClick={() => mudarSemana(1)}
          disabled={estaSemana}
          title="Próxima semana (Alt+→)"
        >
          →
        </button>
        {!estaSemana && (
          <button
            type="button"
            onClick={() => setReferencia(null)}
            className="rounded-lg border border-slate-300 px-3 py-1 text-sm hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800"
          >
            Ir para esta semana
          </button>
        )}
        <div className="ml-auto">
          <SeletorFiltro valor={filtro} aoMudar={setFiltro} />
        </div>
      </header>

      {/* números da semana */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ['Concluídos', `${totalFeitos}`, totalCartoes ? `de ${totalCartoes} cartões` : 'nenhum cartão'],
          ['Hábitos', possiveis ? `${Math.round((cumpridos / possiveis) * 100)}%` : '—', `${cumpridos} de ${possiveis} marcações`],
          ['Energia média', energia ? energia.toFixed(1) : '—', 'de 1 a 5'],
          ['Humor médio', humor ? ROSTOS[Math.round(humor) - 1] : '—', humor ? humor.toFixed(1) : 'sem registro'],
        ].map(([rotulo, valor, sub]) => (
          <div key={rotulo} className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
            <div className="text-xs text-slate-500">{rotulo}</div>
            <div className="mt-1 text-2xl font-semibold tabular-nums">{valor}</div>
            <div className="text-xs text-slate-400">{sub}</div>
          </div>
        ))}
      </div>

      {/* concluídos por dia */}
      <section>
        <h2 className="mb-2 text-sm font-semibold text-slate-700 dark:text-slate-200">Concluídos por dia</h2>
        <div className="grid grid-cols-7 gap-2">
          {dados.dias.map((d, i) => {
            const futuro = d.data > dados.hoje;
            return (
              <div
                key={d.data}
                className={`flex min-h-40 min-w-0 flex-col rounded-2xl border p-2.5 ${
                  d.data === dados.hoje
                    ? 'border-sky-300 bg-sky-50/60 dark:border-sky-800 dark:bg-sky-950/30'
                    : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/60'
                } ${futuro ? 'opacity-50' : ''}`}
              >
                <button
                  type="button"
                  disabled={futuro}
                  onClick={() => abrirDia(d.data, ambos ? undefined : filtro)}
                  title="Abrir este dia"
                  className="mb-2 flex items-baseline gap-1.5 text-left hover:underline disabled:no-underline"
                >
                  <span className="text-sm font-semibold">{DIAS[i]}</span>
                  <span className="text-xs text-slate-500">{ddmm(d.data)}</span>
                  {d.humor && <span className="ml-auto text-xs">{ROSTOS[d.humor - 1]}</span>}
                </button>
                <ul className="flex-1 space-y-1">
                  {d.concluidos.map((c) => {
                    const et = etiqueta(c.etiquetaId);
                    return (
                      <li
                        key={c.id}
                        className="rounded-lg bg-emerald-50 px-2 py-1 text-xs leading-snug text-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200"
                        style={et ? { borderLeft: `3px solid ${et.cor}` } : undefined}
                        title={ambos ? (c.modo === 'pessoal' ? 'Pessoal' : 'Trabalho') : undefined}
                      >
                        {ambos && (
                          <span
                            className={`mr-1 inline-block h-1.5 w-1.5 rounded-full align-middle ${
                              c.modo === 'pessoal' ? 'bg-rose-500' : 'bg-indigo-500'
                            }`}
                          />
                        )}
                        {c.titulo}
                      </li>
                    );
                  })}
                </ul>
                {d.totalCartoes > 0 && (
                  <div className="mt-2 text-[11px] text-slate-400">
                    {d.concluidos.length} de {d.totalCartoes}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* grade de hábitos */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
        <h2 className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-200">Hábitos</h2>
        {dados.habitos.length === 0 ? (
          <p className="text-sm text-slate-400">Nenhum hábito {ambos ? '' : 'neste modo'}.</p>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-slate-500">
                <th className="pb-2 text-left font-medium">Hábito</th>
                {DIAS.map((d, i) => (
                  <th key={d} className={`w-12 pb-2 font-medium ${dados.dias[i].data === dados.hoje ? 'text-sky-600' : ''}`}>
                    {d}
                  </th>
                ))}
                <th className="w-14 pb-2 font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {dados.habitos.map((h) => (
                <tr key={h.id} className="border-t border-slate-100 dark:border-slate-700/60">
                  <td className="py-1.5 pr-2">
                    <span className={h.arquivado ? 'text-slate-400' : ''}>{h.nome}</span>{' '}
                    {ambos && <MarcaModo modo={h.modo} />}
                    {h.arquivado && <span className="text-[11px] text-slate-400"> (arquivado)</span>}
                  </td>
                  {h.marcados.map((m, i) => (
                    <td key={i} className="py-1.5 text-center">
                      <span
                        className={`inline-flex h-6 w-6 items-center justify-center rounded-md text-xs ${
                          m
                            ? 'bg-emerald-500 text-white'
                            : diasValidos[i]
                              ? 'bg-slate-100 dark:bg-slate-700'
                              : 'border border-dashed border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {m ? '✓' : ''}
                      </span>
                    </td>
                  ))}
                  <td className="py-1.5 text-center text-xs tabular-nums text-slate-500">
                    {h.marcados.filter(Boolean).length}/7
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* notas */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
        <h2 className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-200">Foco e fechamentos da semana</h2>
        {comNotas.length === 0 ? (
          <p className="text-sm text-slate-400">Nenhuma nota nesta semana.</p>
        ) : (
          <div className="space-y-4">
            {comNotas.map((d) => (
              <div key={d.data}>
                <button
                  type="button"
                  onClick={() => abrirDia(d.data, ambos ? undefined : filtro)}
                  className="mb-1 text-sm font-semibold hover:underline"
                >
                  {DIAS[dados.dias.indexOf(d)]} {ddmm(d.data)}
                </button>
                <div className="space-y-2">
                  {d.notas.map((n) => (
                    <div key={n.modo} className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-900/60">
                      {ambos && (
                        <div className="mb-1">
                          <MarcaModo modo={n.modo} />
                        </div>
                      )}
                      <dl className="grid gap-x-4 gap-y-1 md:grid-cols-[10rem_1fr]">
                        {(
                          [
                            ['Foco', n.foco],
                            ['Deu certo', n.deuCerto],
                            ['Travou', n.travou],
                            ['Levar para amanhã', n.levarAmanha],
                          ] as const
                        )
                          .filter(([, v]) => v.trim())
                          .map(([rotulo, v]) => (
                            <div key={rotulo} className="contents">
                              <dt className="text-xs font-medium text-slate-500">{rotulo}</dt>
                              <dd className="whitespace-pre-wrap">{v}</dd>
                            </div>
                          ))}
                      </dl>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
