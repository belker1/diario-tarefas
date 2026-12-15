import { useCallback, useEffect, useRef, useState } from 'react';
import { MODOS, type Cartao, type DadosHoje, type Modo } from '@shared/tipos';
import { dataPorExtenso, diaLogico, somarDias } from '@shared/datas';
import type { Acao, Ferramentas } from './acoes';
import { AvisoVirada } from './dias/AvisoVirada';
import { MiniCalendario } from './dias/MiniCalendario';
import { mesclarCartoes, Quadro } from './quadro/Quadro';
import { Backlog } from './resumo/Backlog';
import { Resumo } from './resumo/Resumo';

const LIMITE_DESFAZER = 50;

const ESTILO_MODO: Record<Modo, { ativo: string; faixa: string }> = {
  pessoal: { ativo: 'bg-rose-500 text-white', faixa: 'bg-rose-400' },
  trabalho: { ativo: 'bg-indigo-600 text-white', faixa: 'bg-indigo-500' },
};

const maiuscula = (s: string) => s.replace(/^./, (l) => l.toUpperCase());

/** Ofertas de virada fechadas com "Decidir depois" (por dia e modo) enquanto o app está aberto. */
const viradasAdiadas = new Set<string>();

/** Tela de um dia: hoje (editável) ou um dia passado (modo leitura, editável com um clique). */
export function Hoje({ inicial }: { inicial?: { data: string | null; modo?: Modo; novoCartao?: boolean } }) {
  const focarNovo = useRef(!!inicial?.novoCartao);
  const [dados, setDados] = useState<DadosHoje | null>(null);
  const [cartoes, setCartoes] = useState<Cartao[]>([]);
  /** muda a cada recarga completa: remonta os campos de texto com os valores do banco */
  const [versao, setVersao] = useState(0);
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; erro?: boolean } | null>(null);
  const [editandoPassado, setEditandoPassado] = useState(false);
  const [calendario, setCalendario] = useState(false);
  const [, redesenhar] = useState(0);
  const pilha = useRef<Acao[]>([]);

  const ferramentas: Ferramentas = {
    registrar: (descricao, desfazer) => {
      pilha.current.push({ descricao, desfazer });
      if (pilha.current.length > LIMITE_DESFAZER) pilha.current.shift();
    },
    avisar: (texto) => setAviso({ texto }),
    falhou: (e) => setAviso({ texto: `Algo deu errado: ${e instanceof Error ? e.message : String(e)}`, erro: true }),
  };

  /** Abre um dia (null = hoje). Trocar de dia ou de modo zera o desfazer. */
  const carregar = async (data: string | null, modo?: Modo) => {
    (document.activeElement as HTMLElement | null)?.blur(); // o campo em edição salva antes
    const d = await window.api.obterDia(data, modo);
    setDados((antes) => {
      if (!antes || antes.dia.id !== d.dia.id || antes.modo !== d.modo) {
        pilha.current = [];
        setEditandoPassado(false);
      }
      return d;
    });
    setCartoes(d.cartoes);
    setVersao((v) => v + 1);
  };

  useEffect(() => {
    carregar(inicial?.data ?? null, inicial?.modo).catch((e) => setErro(e instanceof Error ? e.message : String(e)));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), aviso.erro ? 6000 : 3000);
    return () => clearTimeout(t);
  }, [aviso]);

  const irPara = useCallback(
    (data: string | null) => {
      setCalendario(false);
      carregar(data && dados && data >= dados.hoje ? null : data, dados?.modo).catch(ferramentas.falhou);
    },
    [dados], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // O dia virou com o app aberto (ex.: passou da meia-noite): recarrega para criar a página nova.
  useEffect(() => {
    if (!dados) return;
    const conferir = () => {
      if (diaLogico(new Date(), dados.config.inicioDiaHora) === dados.hoje) return;
      const estavaEmHoje = dados.dia.data === dados.hoje;
      carregar(estavaEmHoje ? null : dados.dia.data, dados.modo).catch(ferramentas.falhou);
    };
    const t = setInterval(conferir, 60_000);
    window.addEventListener('focus', conferir);
    return () => {
      clearInterval(t);
      window.removeEventListener('focus', conferir);
    };
  }, [dados]); // eslint-disable-line react-hooks/exhaustive-deps

  // Alt+← / Alt+→ mudam o dia; Alt+Home volta para hoje.
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!dados || !e.altKey || e.ctrlKey || e.metaKey) return;
      if (document.querySelector('[role="alertdialog"]')) return;
      if (e.key === 'ArrowLeft') irPara(somarDias(dados.dia.data, -1));
      else if (e.key === 'ArrowRight' && dados.dia.data < dados.hoje) irPara(somarDias(dados.dia.data, 1));
      else if (e.key === 'Home') irPara(null);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [dados, irPara]);

  const recarregar = () => carregar(dados?.dia.data === dados?.hoje ? null : (dados?.dia.data ?? null), dados?.modo);

  const desfazerUltima = async () => {
    const acao = pilha.current.pop();
    if (!acao) {
      ferramentas.avisar('Nada para desfazer.');
      return;
    }
    try {
      await acao.desfazer();
      await recarregar();
      ferramentas.avisar(`Desfeito: ${acao.descricao}.`);
    } catch (e) {
      ferramentas.falhou(e);
      await recarregar().catch(() => {});
    }
  };

  const trocarModo = (modo: Modo) => {
    if (!dados || modo === dados.modo) return;
    carregar(dados.dia.data === dados.hoje ? null : dados.dia.data, modo).catch(ferramentas.falhou);
  };

  const trazerPendentes = async (ids: number[]) => {
    if (!dados) return;
    try {
      const novos = await window.api.aplicarVirada(dados.dia.id, dados.modo, ids);
      setCartoes((prev) => mesclarCartoes(prev, novos));
      setDados((d) => (d ? { ...d, virada: null } : d));
      ferramentas.avisar(novos.length === 1 ? '1 cartão trazido para hoje.' : `${novos.length} cartões trazidos para hoje.`);
    } catch (e) {
      ferramentas.falhou(e);
    }
  };

  const naoTrazer = async () => {
    if (!dados) return;
    try {
      await window.api.dispensarVirada(dados.dia.id, dados.modo);
      setDados((d) => (d ? { ...d, virada: null } : d));
    } catch (e) {
      ferramentas.falhou(e);
    }
  };

  if (erro)
    return (
      <p className="rounded-xl bg-red-100 p-4 text-sm text-red-700 dark:bg-red-950 dark:text-red-300">
        Não consegui carregar o dia: {erro}
      </p>
    );
  if (!dados) return null;

  const ehHoje = dados.dia.data === dados.hoje;
  const somenteLeitura = !ehHoje && !editandoPassado;
  const chave = `${dados.modo}-${dados.dia.id}-${versao}`;
  const idFeito = dados.colunas.find((c) => c.chave === 'feito')?.id;
  const ontem = somarDias(dados.hoje, -1);
  const titulo = ehHoje ? 'Hoje' : dados.dia.data === ontem ? 'Ontem' : null;
  const extenso = maiuscula(dataPorExtenso(dados.dia.data));

  const botaoNav =
    'flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-slate-700';

  return (
    <>
      <div className={`fixed inset-x-0 top-0 h-1 ${ESTILO_MODO[dados.modo].faixa}`} />
      <header className="mb-4 flex flex-wrap items-center gap-2">
        <button
          type="button"
          className={botaoNav}
          title="Dia anterior (Alt+←)"
          onClick={() => irPara(somarDias(dados.dia.data, -1))}
        >
          ←
        </button>
        <div className="relative">
          <button
            type="button"
            onClick={() => setCalendario((v) => !v)}
            title="Abrir o calendário"
            className="flex items-baseline gap-3 rounded-lg px-2 py-1 hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            <h1 className="text-xl font-semibold">{titulo ?? extenso.split(',')[0]}</h1>
            <span className="text-sm text-slate-500 dark:text-slate-400">
              {titulo ? extenso : extenso.split(', ').slice(1).join(', ')} ▾
            </span>
          </button>
          {calendario && (
            <MiniCalendario
              modo={dados.modo}
              selecionada={dados.dia.data}
              hoje={dados.hoje}
              aoEscolher={irPara}
              aoFechar={() => setCalendario(false)}
            />
          )}
        </div>
        <button
          type="button"
          className={botaoNav}
          title="Próximo dia (Alt+→)"
          disabled={ehHoje}
          onClick={() => irPara(somarDias(dados.dia.data, 1))}
        >
          →
        </button>
        {!ehHoje && (
          <button
            type="button"
            onClick={() => irPara(null)}
            title="Alt+Home"
            className="rounded-lg border border-slate-300 px-3 py-1 text-sm hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-800"
          >
            Ir para hoje
          </button>
        )}

        <div
          role="tablist"
          aria-label="Modo"
          className="ml-auto flex rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-800"
        >
          {MODOS.map((m) => (
            <button
              key={m.valor}
              role="tab"
              type="button"
              aria-selected={dados.modo === m.valor}
              onClick={() => trocarModo(m.valor)}
              title="Alternar modo (tecla M)"
              className={`rounded-lg px-4 py-1.5 text-sm font-medium transition ${
                dados.modo === m.valor
                  ? ESTILO_MODO[m.valor].ativo
                  : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {m.nome}
            </button>
          ))}
        </div>
      </header>

      {!ehHoje && (
        <div
          className={`mb-4 flex items-center gap-3 rounded-xl px-4 py-2 text-sm ${
            editandoPassado
              ? 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200'
              : 'bg-slate-200/70 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
          }`}
        >
          {editandoPassado ? (
            <>
              ✏️ Você está editando um dia passado. As mudanças ficam salvas neste dia.
              <button
                type="button"
                onClick={() => setEditandoPassado(false)}
                className="ml-auto rounded-lg bg-amber-600 px-3 py-1 text-xs font-medium text-white hover:bg-amber-500"
              >
                Concluir edição
              </button>
            </>
          ) : (
            <>
              👁️ Modo leitura: dia passado.
              <button
                type="button"
                onClick={() => setEditandoPassado(true)}
                className="ml-auto rounded-lg bg-slate-700 px-3 py-1 text-xs font-medium text-white hover:bg-slate-600 dark:bg-slate-600 dark:hover:bg-slate-500"
              >
                Editar este dia
              </button>
            </>
          )}
        </div>
      )}

      <div className="space-y-4">
        <Quadro
          key={chave}
          diaId={dados.dia.id}
          modo={dados.modo}
          colunas={dados.colunas}
          etiquetas={dados.etiquetas}
          config={dados.config}
          cartoes={cartoes}
          setCartoes={setCartoes}
          recarregar={recarregar}
          desfazerUltima={desfazerUltima}
          alternarModo={() => trocarModo(dados.modo === 'pessoal' ? 'trabalho' : 'pessoal')}
          somenteLeitura={somenteLeitura}
          focarNovo={focarNovo}
          {...ferramentas}
        />

        <Resumo
          key={`resumo-${chave}`}
          modo={dados.modo}
          dia={dados.dia}
          setDia={(dia) => setDados((d) => (d ? { ...d, dia } : d))}
          resumo={dados.resumo}
          prioridades={dados.prioridades}
          agenda={dados.agenda}
          habitos={dados.habitos}
          cartoes={cartoes}
          idColunaFeito={idFeito}
          somenteLeitura={somenteLeitura}
          {...ferramentas}
        />

        {/* o backlog não é de um dia: aparece só em Hoje */}
        {ehHoje && (
          <Backlog
            key={`backlog-${chave}`}
            modo={dados.modo}
            diaId={dados.dia.id}
            inicial={dados.backlog}
            setCartoes={setCartoes}
            {...ferramentas}
          />
        )}
      </div>

      {ehHoje && dados.virada && !viradasAdiadas.has(`${dados.dia.id}-${dados.modo}`) && (
        <AvisoVirada
          key={`virada-${chave}`}
          sugestao={dados.virada}
          hoje={dados.hoje}
          colunas={dados.colunas}
          aoTrazer={trazerPendentes}
          aoNaoTrazer={naoTrazer}
          aoAdiar={() => {
            viradasAdiadas.add(`${dados.dia.id}-${dados.modo}`);
            redesenhar((n) => n + 1);
          }}
        />
      )}

      {aviso && (
        <div
          role="status"
          className={`fixed bottom-4 left-1/2 z-50 -translate-x-1/2 rounded-xl px-4 py-2 text-sm text-white shadow-lg ${
            aviso.erro ? 'bg-red-600' : 'bg-slate-900 dark:bg-slate-700'
          }`}
        >
          {aviso.texto}
        </div>
      )}
    </>
  );
}
