// Seções da aba Configurações para colunas, etiquetas de projeto e hábitos.
// Nada é apagado: etiquetas e hábitos são arquivados e podem ser reativados.
import { useEffect, useState, type ReactNode } from 'react';
import { CORES_COLUNA, type Coluna, type Etiqueta, type HabitoCadastro, type Modo } from '@shared/tipos';
import { COR_COLUNA, CORES_ETIQUETA, NOME_COR_COLUNA } from '../cores';

interface Ferr {
  falhou: (e: unknown) => void;
  avisar: (texto: string) => void;
}

const campo =
  'rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200 dark:border-slate-600 dark:bg-slate-900 dark:focus:ring-sky-900';
const botaoMini =
  'rounded-md px-1.5 py-0.5 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-30 disabled:hover:bg-transparent dark:hover:bg-slate-700 dark:hover:text-slate-200';
const botaoTexto = 'rounded-md px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-700 dark:hover:text-slate-200';

export function Secao({ titulo, children, descricao }: { titulo: string; descricao?: string; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-700 dark:bg-slate-800/60">
      <h2 className="font-semibold">{titulo}</h2>
      {descricao && <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">{descricao}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

/** Campo de nome que grava ao sair do campo ou com Enter (Esc desfaz a digitação). */
function CampoNome({
  valor,
  aoSalvar,
  rotulo,
  largura = 'w-64',
}: {
  valor: string;
  aoSalvar: (v: string) => Promise<unknown>;
  rotulo: string;
  largura?: string;
}) {
  const [texto, setTexto] = useState(valor);
  useEffect(() => setTexto(valor), [valor]);
  const salvar = async () => {
    const t = texto.trim().replace(/\s+/g, ' ');
    if (t === valor) return setTexto(valor);
    if (!t) return setTexto(valor); // vazio: volta ao nome anterior
    try {
      await aoSalvar(t);
    } catch {
      setTexto(valor);
    }
  };
  return (
    <input
      aria-label={rotulo}
      value={texto}
      maxLength={40}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={salvar}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') {
          setTexto(valor);
          e.stopPropagation();
        }
      }}
      className={`${campo} ${largura}`}
    />
  );
}

function trocar<T>(lista: T[], i: number, j: number): T[] {
  const nova = [...lista];
  [nova[i], nova[j]] = [nova[j], nova[i]];
  return nova;
}

// ---------- colunas ----------

export function SecaoColunas({ falhou, avisar }: Ferr) {
  const [colunas, setColunas] = useState<Coluna[]>([]);
  useEffect(() => {
    window.api.listarColunas().then(setColunas).catch(falhou);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const editar = async (id: number, dados: Parameters<typeof window.api.editarColuna>[1]) => {
    try {
      setColunas(await window.api.editarColuna(id, dados));
      if (dados.nome) avisar('Nome da coluna salvo.');
    } catch (e) {
      falhou(e);
      throw e;
    }
  };

  return (
    <Secao
      titulo="Colunas do quadro"
      descricao="As quatro colunas são fixas, porque a virada do dia, o “Feito” e as teclas 1–4 dependem delas. Dá para mudar o nome e a cor."
    >
      <ul className="space-y-2">
        {colunas.map((c, i) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3">
            <kbd className="w-5 text-center">{i + 1}</kbd>
            <CampoNome valor={c.nome} rotulo={`Nome da coluna ${i + 1}`} largura="w-48" aoSalvar={(nome) => editar(c.id, { nome })} />
            <div className="flex gap-1" role="radiogroup" aria-label={`Cor da coluna ${c.nome}`}>
              {CORES_COLUNA.map((cor) => (
                <button
                  key={cor}
                  type="button"
                  role="radio"
                  aria-checked={c.cor === cor}
                  title={NOME_COR_COLUNA[cor]}
                  onClick={() => c.cor !== cor && editar(c.id, { cor }).catch(() => {})}
                  className={`h-6 w-6 rounded-full ${COR_COLUNA[cor].ponto} ${
                    c.cor === cor ? `ring-2 ring-offset-2 ${COR_COLUNA[cor].anel} dark:ring-offset-slate-800` : 'opacity-60 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
            {c.chave === 'feito' && <span className="text-xs text-slate-400">cartões aqui contam como concluídos</span>}
          </li>
        ))}
      </ul>
    </Secao>
  );
}

// ---------- etiquetas ----------

function EscolherCor({ valor, aoMudar, rotulo }: { valor: string; aoMudar: (cor: string) => void; rotulo: string }) {
  return (
    <div className="flex items-center gap-1" aria-label={rotulo}>
      {CORES_ETIQUETA.map((cor) => (
        <button
          key={cor}
          type="button"
          title={cor}
          onClick={() => cor !== valor && aoMudar(cor)}
          style={{ backgroundColor: cor }}
          className={`h-5 w-5 rounded-full ${valor === cor ? 'ring-2 ring-slate-400 ring-offset-2 dark:ring-offset-slate-800' : 'opacity-60 hover:opacity-100'}`}
        />
      ))}
      <label title="Outra cor" className="relative ml-1 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border border-dashed border-slate-400 text-xs text-slate-500">
        +
        <input
          type="color"
          value={valor}
          onChange={(e) => aoMudar(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </label>
    </div>
  );
}

export function SecaoEtiquetas({ falhou, avisar }: Ferr) {
  const [etiquetas, setEtiquetas] = useState<Etiqueta[]>([]);
  const [nova, setNova] = useState('');
  const [corNova, setCorNova] = useState(CORES_ETIQUETA[3]);
  const [verArquivadas, setVerArquivadas] = useState(false);

  useEffect(() => {
    window.api.listarEtiquetas().then(setEtiquetas).catch(falhou);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const ativas = etiquetas.filter((e) => !e.arquivada);
  const arquivadas = etiquetas.filter((e) => e.arquivada);

  const chamar = async (p: Promise<Etiqueta[]>, aviso?: string) => {
    try {
      setEtiquetas(await p);
      if (aviso) avisar(aviso);
    } catch (e) {
      falhou(e);
      throw e;
    }
  };

  // a cor muda ao arrastar no seletor: espera parar antes de gravar
  const [corPendente, setCorPendente] = useState<{ id: number; cor: string } | null>(null);
  useEffect(() => {
    if (!corPendente) return;
    const t = setTimeout(() => {
      chamar(window.api.editarEtiqueta(corPendente.id, { cor: corPendente.cor })).catch(() => {});
      setCorPendente(null);
    }, 250);
    return () => clearTimeout(t);
  }, [corPendente]); // eslint-disable-line react-hooks/exhaustive-deps

  const mover = (i: number, j: number) => {
    const ordem = trocar(ativas, i, j).concat(arquivadas).map((e) => e.id);
    chamar(window.api.ordenarEtiquetas(ordem)).catch(() => {});
  };

  const criar = async () => {
    if (!nova.trim()) return;
    try {
      await chamar(window.api.criarEtiqueta(nova, corNova));
      setNova('');
    } catch {
      /* aviso já mostrado */
    }
  };

  return (
    <Secao
      titulo="Etiquetas de projeto"
      descricao="Valem para os dois modos. Arquivar tira a etiqueta da lista ao criar cartões; os cartões que já a usam continuam com ela."
    >
      <ul className="space-y-2">
        {ativas.map((e, i) => {
          const cor = corPendente?.id === e.id ? corPendente.cor : e.cor;
          return (
            <li key={e.id} className="flex flex-wrap items-center gap-3">
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: cor }} />
              <CampoNome
                valor={e.nome}
                rotulo={`Nome da etiqueta ${e.nome}`}
                largura="w-48"
                aoSalvar={(nome) => chamar(window.api.editarEtiqueta(e.id, { nome }), 'Etiqueta renomeada.')}
              />
              <EscolherCor valor={cor} rotulo={`Cor da etiqueta ${e.nome}`} aoMudar={(c) => setCorPendente({ id: e.id, cor: c })} />
              <div className="ml-auto flex items-center">
                <button type="button" className={botaoMini} disabled={i === 0} onClick={() => mover(i, i - 1)} title="Subir" aria-label={`Subir ${e.nome}`}>
                  ↑
                </button>
                <button type="button" className={botaoMini} disabled={i === ativas.length - 1} onClick={() => mover(i, i + 1)} title="Descer" aria-label={`Descer ${e.nome}`}>
                  ↓
                </button>
                <button
                  type="button"
                  className={botaoTexto}
                  onClick={() => chamar(window.api.editarEtiqueta(e.id, { arquivada: true }), `“${e.nome}” arquivada.`).catch(() => {})}
                >
                  Arquivar
                </button>
              </div>
            </li>
          );
        })}
        {ativas.length === 0 && <li className="text-sm text-slate-400">Nenhuma etiqueta ativa.</li>}
      </ul>

      <form
        className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-700/60"
        onSubmit={(ev) => {
          ev.preventDefault();
          criar();
        }}
      >
        <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: corNova }} />
        <input value={nova} onChange={(e) => setNova(e.target.value)} maxLength={40} placeholder="Nova etiqueta… (Enter)" className={`${campo} w-48`} />
        <EscolherCor valor={corNova} rotulo="Cor da nova etiqueta" aoMudar={setCorNova} />
        <button type="submit" disabled={!nova.trim()} className="ml-auto rounded-lg bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-40">
          Adicionar
        </button>
      </form>

      {arquivadas.length > 0 && (
        <div className="mt-3">
          <button type="button" className={botaoTexto} onClick={() => setVerArquivadas((v) => !v)}>
            {verArquivadas ? '▾' : '▸'} Arquivadas ({arquivadas.length})
          </button>
          {verArquivadas && (
            <ul className="mt-1 space-y-1 pl-4">
              {arquivadas.map((e) => (
                <li key={e.id} className="flex items-center gap-2 text-sm text-slate-500">
                  <span className="h-3 w-3 rounded-full opacity-60" style={{ backgroundColor: e.cor }} />
                  {e.nome}
                  <button
                    type="button"
                    className={botaoTexto}
                    onClick={() => chamar(window.api.editarEtiqueta(e.id, { arquivada: false }), `“${e.nome}” reativada.`).catch(() => {})}
                  >
                    Reativar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Secao>
  );
}

// ---------- hábitos ----------

export function SecaoHabitos({ falhou, avisar, modoInicial }: Ferr & { modoInicial: Modo }) {
  const [modo, setModo] = useState<Modo>(modoInicial);
  const [habitos, setHabitos] = useState<HabitoCadastro[]>([]);
  const [novo, setNovo] = useState('');
  const [verArquivados, setVerArquivados] = useState(false);

  const recarregar = (m = modo) => window.api.listarHabitos(m).then(setHabitos).catch(falhou);
  useEffect(() => {
    setHabitos([]);
    recarregar(modo);
  }, [modo]); // eslint-disable-line react-hooks/exhaustive-deps

  const ativos = habitos.filter((h) => !h.arquivado);
  const arquivados = habitos.filter((h) => h.arquivado);

  const fazer = async (p: Promise<unknown>, aviso?: string) => {
    try {
      await p;
      await recarregar();
      if (aviso) avisar(aviso);
    } catch (e) {
      falhou(e);
      throw e;
    }
  };

  const mover = (i: number, j: number) => {
    const ordem = trocar(ativos, i, j).concat(arquivados).map((h) => h.id);
    window.api.ordenarHabitos(modo, ordem).then(setHabitos).catch(falhou);
  };

  return (
    <Secao
      titulo="Hábitos"
      descricao="Cada modo tem a sua lista. Arquivar tira o hábito dos próximos dias; as marcações antigas continuam na visão Semana."
    >
      <div className="mb-3 flex rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-800" style={{ width: 'fit-content' }} role="tablist" aria-label="Modo dos hábitos">
        {(['pessoal', 'trabalho'] as Modo[]).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={modo === m}
            onClick={() => setModo(m)}
            className={`rounded-lg px-3 py-1 text-sm font-medium transition ${
              modo === m
                ? m === 'pessoal'
                  ? 'bg-rose-500 text-white'
                  : 'bg-indigo-600 text-white'
                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {m === 'pessoal' ? 'Pessoal' : 'Trabalho'}
          </button>
        ))}
      </div>

      <ul className="space-y-2">
        {ativos.map((h, i) => (
          <li key={h.id} className="flex flex-wrap items-center gap-3">
            <CampoNome
              valor={h.nome}
              rotulo={`Nome do hábito ${h.nome}`}
              largura="w-72"
              aoSalvar={(nome) => fazer(window.api.renomearHabito(h.id, nome), 'Hábito renomeado.')}
            />
            <div className="ml-auto flex items-center">
              <button type="button" className={botaoMini} disabled={i === 0} onClick={() => mover(i, i - 1)} title="Subir" aria-label={`Subir ${h.nome}`}>
                ↑
              </button>
              <button type="button" className={botaoMini} disabled={i === ativos.length - 1} onClick={() => mover(i, i + 1)} title="Descer" aria-label={`Descer ${h.nome}`}>
                ↓
              </button>
              <button type="button" className={botaoTexto} onClick={() => fazer(window.api.arquivarHabito(h.id, true), `“${h.nome}” arquivado.`).catch(() => {})}>
                Arquivar
              </button>
            </div>
          </li>
        ))}
        {ativos.length === 0 && <li className="text-sm text-slate-400">Nenhum hábito neste modo.</li>}
      </ul>

      <form
        className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-700/60"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (!novo.trim()) return;
          fazer(window.api.criarHabito(modo, novo))
            .then(() => setNovo(''))
            .catch(() => {});
        }}
      >
        <input
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
          maxLength={40}
          placeholder="Novo hábito… ex.: 🧘 Meditar (10 min)"
          className={`${campo} w-72`}
        />
        <button type="submit" disabled={!novo.trim()} className="ml-auto rounded-lg bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-40">
          Adicionar
        </button>
      </form>

      {arquivados.length > 0 && (
        <div className="mt-3">
          <button type="button" className={botaoTexto} onClick={() => setVerArquivados((v) => !v)}>
            {verArquivados ? '▾' : '▸'} Arquivados ({arquivados.length})
          </button>
          {verArquivados && (
            <ul className="mt-1 space-y-1 pl-4">
              {arquivados.map((h) => (
                <li key={h.id} className="flex items-center gap-2 text-sm text-slate-500">
                  {h.nome}
                  <button type="button" className={botaoTexto} onClick={() => fazer(window.api.arquivarHabito(h.id, false), `“${h.nome}” reativado.`).catch(() => {})}>
                    Reativar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Secao>
  );
}
