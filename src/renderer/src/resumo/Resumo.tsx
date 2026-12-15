import { useRef, useState, type ReactNode } from 'react';
import type { Cartao, Dia, HabitoDia, ItemAgenda, Modo, PrioridadeDia, Resumo as DadosResumo } from '@shared/tipos';
import { useTextoAutoSalvo, type Ferramentas } from '../acoes';
import { Confirmar } from '../componentes/Confirmar';

const campoBase =
  'rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm outline-none placeholder:text-slate-400 focus:border-sky-400 focus:ring-2 focus:ring-sky-200 dark:border-slate-700 dark:bg-slate-900 dark:focus:ring-sky-900';
const campo = `w-full ${campoBase}`;

export function Bloco({ titulo, children, acao }: { titulo: string; children: ReactNode; acao?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800/60">
      <header className="mb-3 flex items-center gap-2">
        <h2 className="text-sm font-semibold text-slate-700 dark:text-slate-200">{titulo}</h2>
        {acao && <div className="ml-auto">{acao}</div>}
      </header>
      {children}
    </section>
  );
}

/** Campo de texto que se salva sozinho. */
function CampoTexto({
  inicial,
  salvar,
  multilinha,
  className = '',
  ...resto
}: {
  inicial: string;
  salvar: (v: string) => unknown;
  multilinha?: boolean;
  className?: string;
  placeholder?: string;
  rows?: number;
}) {
  const t = useTextoAutoSalvo(inicial, salvar);
  const comum = { value: t.valor, onBlur: t.gravar, className: `${campo} ${className}`, ...resto };
  return multilinha ? (
    <textarea {...comum} onChange={(e) => t.mudar(e.target.value)} />
  ) : (
    <input {...comum} onChange={(e) => t.mudar(e.target.value)} />
  );
}

interface Props extends Ferramentas {
  modo: Modo;
  dia: Dia;
  setDia: (d: Dia) => void;
  resumo: DadosResumo;
  prioridades: PrioridadeDia[];
  agenda: ItemAgenda[];
  habitos: HabitoDia[];
  cartoes: Cartao[];
  idColunaFeito: number | undefined;
  /** dia passado aberto só para ver */
  somenteLeitura: boolean;
}

export function Resumo(p: Props) {
  const salvarResumo = (dados: Partial<DadosResumo>) =>
    window.api.salvarResumo(p.dia.id, p.modo, dados).catch(p.falhou);

  return (
    <div className="space-y-3">
      <fieldset disabled={p.somenteLeitura} className="m-0 grid min-w-0 gap-3 border-0 p-0 lg:grid-cols-3">
        <Bloco titulo="Foco e prioridades">
          <CampoTexto
            inicial={p.resumo.foco}
            salvar={(foco) => salvarResumo({ foco })}
            placeholder="Foco principal do dia"
            className="mb-3 font-medium"
          />
          <div className="space-y-2">
            {p.prioridades.map((pr) => (
              <LinhaPrioridade key={pr.posicao} {...p} prioridade={pr} />
            ))}
          </div>
        </Bloco>

        <Agenda {...p} />

        <div className="space-y-3">
          <Habitos {...p} />
          <EnergiaHumor {...p} />
        </div>
      </fieldset>

      <Fechamento resumo={p.resumo} salvar={salvarResumo} somenteLeitura={p.somenteLeitura} />
    </div>
  );
}

// ---------- top 3 ----------

function LinhaPrioridade(p: Props & { prioridade: PrioridadeDia }) {
  const [cartaoId, setCartaoId] = useState(p.prioridade.cartaoId);
  const refCartao = useRef(cartaoId);
  refCartao.current = cartaoId;
  const salvar = (texto: string, id: number | null) =>
    window.api
      .salvarPrioridade(p.dia.id, p.modo, { posicao: p.prioridade.posicao, texto, cartaoId: id })
      .catch(p.falhou);
  const t = useTextoAutoSalvo(p.prioridade.texto, (texto) => salvar(texto, refCartao.current));

  const cartao = p.cartoes.find((c) => c.id === cartaoId);
  const riscada = !!cartao && cartao.colunaId === p.idColunaFeito;

  return (
    <div className="flex items-center gap-2">
      <span
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
          riscada
            ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
            : 'bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
        }`}
      >
        {riscada ? '✓' : p.prioridade.posicao}
      </span>
      <input
        value={t.valor}
        onChange={(e) => t.mudar(e.target.value)}
        onBlur={t.gravar}
        placeholder={cartao ? cartao.titulo : `Prioridade ${p.prioridade.posicao}`}
        className={`${campo} ${riscada ? 'text-slate-400 line-through placeholder:line-through' : ''} ${
          cartao && !t.valor ? 'placeholder:text-slate-600 dark:placeholder:text-slate-300' : ''
        }`}
      />
      {/* o select fica invisível por cima do ícone: clicar no ícone abre a lista de cartões */}
      <div
        title={
          cartao
            ? `Ligada a “${cartao.titulo}”. Fica riscada quando o cartão vai para Feito.`
            : 'Ligar a um cartão do quadro (fica riscada quando o cartão vai para Feito)'
        }
        className={`relative flex h-[34px] w-9 shrink-0 items-center justify-center rounded-lg border text-sm ${
          cartao
            ? 'border-sky-300 bg-sky-50 dark:border-sky-800 dark:bg-sky-950'
            : 'border-slate-200 bg-white opacity-60 grayscale hover:opacity-100 dark:border-slate-700 dark:bg-slate-900'
        }`}
      >
        🔗
        <select
          aria-label={`Cartão ligado à prioridade ${p.prioridade.posicao}`}
          value={cartao ? cartao.id : ''}
          onChange={(e) => {
            const id = e.target.value ? Number(e.target.value) : null;
            setCartaoId(id);
            t.gravar();
            salvar(t.valor, id);
          }}
          className="absolute inset-0 cursor-pointer opacity-0"
        >
          <option value="">Sem cartão</option>
          {p.cartoes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.titulo}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

// ---------- agenda ----------

function Agenda(p: Props) {
  const [itens, setItens] = useState(p.agenda);
  const [horario, setHorario] = useState('');
  const [descricao, setDescricao] = useState('');
  const [excluindo, setExcluindo] = useState<ItemAgenda | null>(null);
  const ordenar = (l: ItemAgenda[]) =>
    [...l].sort((a, b) => (a.horario ?? '99:99').localeCompare(b.horario ?? '99:99') || a.id - b.id);

  const adicionar = async () => {
    if (!descricao.trim()) return;
    try {
      const i = await window.api.criarItemAgenda(p.dia.id, p.modo, { horario: horario || null, descricao });
      setItens((l) => ordenar([...l, i]));
      setDescricao('');
      setHorario('');
      p.registrar('adicionar à agenda', () => window.api.excluirItemAgenda(i.id));
    } catch (e) {
      p.falhou(e);
    }
  };

  const editar = async (id: number, dados: Partial<Omit<ItemAgenda, 'id'>>) => {
    try {
      const i = await window.api.editarItemAgenda(id, dados);
      setItens((l) => ordenar(l.map((x) => (x.id === id ? i : x))));
    } catch (e) {
      p.falhou(e);
    }
  };

  const excluir = async (i: ItemAgenda) => {
    setExcluindo(null);
    try {
      await window.api.excluirItemAgenda(i.id);
      setItens((l) => l.filter((x) => x.id !== i.id));
      p.registrar('excluir da agenda', () => window.api.restaurarItemAgenda(i.id));
      p.avisar('Item excluído. Ctrl+Z desfaz.');
    } catch (e) {
      p.falhou(e);
    }
  };

  return (
    <Bloco titulo="Agenda">
      <ul className="space-y-1.5">
        {itens.map((i) => (
          <li key={i.id} className="group flex items-center gap-2">
            <input
              type="time"
              defaultValue={i.horario ?? ''}
              onBlur={(e) => (e.target.value || null) !== i.horario && editar(i.id, { horario: e.target.value || null })}
              className={`${campoBase} w-28 shrink-0 tabular-nums`}
            />
            <CampoTexto
              inicial={i.descricao}
              salvar={(d) => d.trim() && editar(i.id, { descricao: d })}
            />
            <button
              type="button"
              title="Excluir"
              onClick={() => setExcluindo(i)}
              className="shrink-0 rounded px-1.5 text-slate-400 opacity-0 hover:text-red-600 group-hover:opacity-100 focus:opacity-100"
            >
              ×
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex gap-2">
        <input
          type="time"
          value={horario}
          onChange={(e) => setHorario(e.target.value)}
          className={`${campoBase} w-28 shrink-0 tabular-nums`}
        />
        <input
          value={descricao}
          onChange={(e) => setDescricao(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && adicionar()}
          placeholder="Compromisso… (Enter)"
          className={campo}
        />
      </div>
      {excluindo && (
        <Confirmar
          titulo="Excluir da agenda?"
          textoConfirmar="Excluir"
          perigo
          aoConfirmar={() => excluir(excluindo)}
          aoCancelar={() => setExcluindo(null)}
        >
          “{excluindo.horario ? `${excluindo.horario} ` : ''}
          {excluindo.descricao}” sai da agenda. Dá para desfazer com <kbd>Ctrl</kbd>+<kbd>Z</kbd>.
        </Confirmar>
      )}
    </Bloco>
  );
}

// ---------- hábitos ----------

function Habitos(p: Props) {
  const [habitos, setHabitos] = useState(p.habitos);
  const [editando, setEditando] = useState(false);
  const [novo, setNovo] = useState('');
  const [arquivando, setArquivando] = useState<HabitoDia | null>(null);

  const marcar = async (h: HabitoDia) => {
    setHabitos((l) => l.map((x) => (x.id === h.id ? { ...x, feito: !h.feito } : x)));
    try {
      await window.api.marcarHabito(p.dia.id, h.id, !h.feito);
    } catch (e) {
      setHabitos((l) => l.map((x) => (x.id === h.id ? { ...x, feito: h.feito } : x)));
      p.falhou(e);
    }
  };

  const criar = async () => {
    if (!novo.trim()) return;
    try {
      const h = await window.api.criarHabito(p.modo, novo);
      setHabitos((l) => [...l, { ...h, feito: false }]);
      setNovo('');
    } catch (e) {
      p.falhou(e);
    }
  };

  const arquivar = async (h: HabitoDia) => {
    setArquivando(null);
    try {
      await window.api.arquivarHabito(h.id, true);
      setHabitos((l) => l.filter((x) => x.id !== h.id));
      p.registrar('arquivar hábito', () => window.api.arquivarHabito(h.id, false));
      p.avisar('Hábito arquivado. Ctrl+Z desfaz.');
    } catch (e) {
      p.falhou(e);
    }
  };

  const feitos = habitos.filter((h) => h.feito).length;

  return (
    <Bloco
      titulo={habitos.length ? `Hábitos · ${feitos}/${habitos.length}` : 'Hábitos'}
      acao={
        <button
          type="button"
          onClick={() => setEditando((v) => !v)}
          className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
        >
          {editando ? 'Pronto' : 'Editar'}
        </button>
      }
    >
      {!habitos.length && !editando && (
        <p className="text-sm text-slate-400">
          Nenhum hábito neste modo.{' '}
          <button type="button" className="underline" onClick={() => setEditando(true)}>
            Adicionar
          </button>
        </p>
      )}
      <ul className="space-y-1">
        {habitos.map((h) =>
          editando ? (
            <li key={h.id} className="flex items-center gap-2">
              <CampoTexto
                inicial={h.nome}
                salvar={async (nome) => {
                  if (!nome.trim()) return;
                  try {
                    const r = await window.api.renomearHabito(h.id, nome);
                    setHabitos((l) => l.map((x) => (x.id === h.id ? { ...x, nome: r.nome } : x)));
                  } catch (e) {
                    p.falhou(e);
                  }
                }}
              />
              <button
                type="button"
                onClick={() => setArquivando(h)}
                className="shrink-0 text-xs text-slate-500 hover:text-red-600"
              >
                Arquivar
              </button>
            </li>
          ) : (
            <li key={h.id}>
              <label className="flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1 text-sm hover:bg-slate-50 dark:hover:bg-slate-700/50">
                <input type="checkbox" checked={h.feito} onChange={() => marcar(h)} className="h-4 w-4 accent-emerald-600" />
                <span className={h.feito ? 'text-slate-400 line-through' : ''}>{h.nome}</span>
              </label>
            </li>
          ),
        )}
      </ul>
      {editando && (
        <input
          value={novo}
          onChange={(e) => setNovo(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && criar()}
          placeholder="Novo hábito… (Enter)"
          className={`${campo} mt-2`}
        />
      )}
      {arquivando && (
        <Confirmar
          titulo="Arquivar hábito?"
          textoConfirmar="Arquivar"
          aoConfirmar={() => arquivar(arquivando)}
          aoCancelar={() => setArquivando(null)}
        >
          “{arquivando.nome}” sai da lista. As marcações dos dias anteriores continuam guardadas.
        </Confirmar>
      )}
    </Bloco>
  );
}

// ---------- energia e humor ----------

const ROSTOS = ['😞', '🙁', '😐', '🙂', '😄'];

function EnergiaHumor(p: Props) {
  const definir = async (campoNome: 'energia' | 'humor', valor: number) => {
    const novo = p.dia[campoNome] === valor ? null : valor;
    try {
      p.setDia(await window.api.definirEnergiaHumor(p.dia.id, { [campoNome]: novo }));
    } catch (e) {
      p.falhou(e);
    }
  };
  const linha = (rotulo: string, campoNome: 'energia' | 'humor', simbolo: (n: number) => string) => (
    <div className="flex items-center gap-2">
      <span className="w-16 text-xs text-slate-500">{rotulo}</span>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          title={`${rotulo}: ${n}`}
          onClick={() => definir(campoNome, n)}
          className={`h-7 w-7 rounded-lg text-sm transition ${
            p.dia[campoNome] === n
              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
              : (p.dia[campoNome] ?? 0) >= n && campoNome === 'energia'
                ? 'bg-amber-200 dark:bg-amber-900'
                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600'
          }`}
        >
          {simbolo(n)}
        </button>
      ))}
    </div>
  );
  return (
    <Bloco titulo="Energia e humor">
      <div className="space-y-2">
        {linha('Energia', 'energia', (n) => String(n))}
        {linha('Humor', 'humor', (n) => ROSTOS[n - 1])}
      </div>
      <p className="mt-2 text-[11px] text-slate-400">Vale para o dia todo (os dois modos).</p>
    </Bloco>
  );
}

// ---------- fechamento ----------

function Fechamento({
  resumo,
  salvar,
  somenteLeitura,
}: {
  resumo: DadosResumo;
  salvar: (d: Partial<DadosResumo>) => unknown;
  somenteLeitura: boolean;
}) {
  // num dia passado já preenchido, abre mostrando o que foi escrito
  const [aberto, setAberto] = useState(
    () => somenteLeitura && !!(resumo.deuCerto || resumo.travou || resumo.levarAmanha),
  );
  const [atual, setAtual] = useState(resumo);
  const preenchido = !!(atual.deuCerto.trim() || atual.travou.trim() || atual.levarAmanha.trim());
  return (
    <section className="rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800/60">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        className="flex w-full items-center gap-2 px-4 py-3 text-left text-sm font-semibold text-slate-700 dark:text-slate-200"
      >
        <span className={`transition-transform ${aberto ? 'rotate-90' : ''}`}>▸</span>
        Fechamento do dia
        {preenchido && !aberto && <span className="text-xs font-normal text-emerald-600">· preenchido</span>}
      </button>
      {/* fica montado mesmo fechado, para não perder o que foi digitado */}
      <fieldset
          disabled={somenteLeitura}
          className={`m-0 grid min-w-0 gap-3 border-0 px-4 pb-4 md:grid-cols-3 ${aberto ? '' : 'hidden'}`}
        >
          {(
            [
              ['deuCerto', 'O que deu certo'],
              ['travou', 'O que travou'],
              ['levarAmanha', 'O que levar para amanhã'],
            ] as const
          ).map(([chave, rotulo]) => (
            <label key={chave} className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">{rotulo}</span>
              <CampoTexto
                multilinha
                rows={4}
                inicial={resumo[chave]}
                salvar={(v) => {
                  setAtual((a) => ({ ...a, [chave]: v }));
                  return salvar({ [chave]: v });
                }}
                className="resize-y"
              />
            </label>
          ))}
      </fieldset>
    </section>
  );
}
