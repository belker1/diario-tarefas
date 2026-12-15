import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import type { Cartao, Etiqueta } from '@shared/tipos';
import { ddmm } from '@shared/datas';
import { PRIORIDADES } from '../cores';

interface Props {
  cartao: Cartao;
  etiqueta?: Etiqueta;
  feito: boolean;
  selecionado: boolean;
  aoSelecionar: () => void;
  aoAbrir: () => void;
  /** sem arrastar (dia em modo leitura) */
  desabilitado?: boolean;
}

/** Conteúdo visual do cartão (usado também na sombra que segue o mouse ao arrastar). */
export function CorpoCartao({
  cartao,
  etiqueta,
  feito,
  selecionado,
  arrastando,
}: Pick<Props, 'cartao' | 'etiqueta' | 'feito' | 'selecionado'> & { arrastando?: boolean }) {
  const prio = PRIORIDADES.find((p) => p.valor === cartao.prioridade);
  return (
    <div
      className={`rounded-xl border bg-white px-3 py-2 text-sm shadow-sm transition-shadow dark:bg-slate-800 ${
        selecionado
          ? 'border-slate-900 ring-2 ring-slate-900/20 dark:border-slate-100 dark:ring-slate-100/20'
          : 'border-slate-200 dark:border-slate-700'
      } ${arrastando ? 'rotate-1 shadow-lg' : 'hover:shadow'}`}
      style={etiqueta ? { borderLeftColor: etiqueta.cor, borderLeftWidth: 4 } : undefined}
    >
      <div className={`break-words ${feito ? 'text-slate-400 line-through dark:text-slate-500' : ''}`}>
        {cartao.titulo}
      </div>
      {cartao.nota && (
        <div className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{cartao.nota}</div>
      )}
      {(etiqueta || prio || cartao.horario || cartao.desdeData || cartao.levadoPara) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px]">
          {etiqueta && (
            <span
              className="rounded-full px-2 py-0.5 font-medium text-white"
              style={{ backgroundColor: etiqueta.cor }}
            >
              {etiqueta.nome}
            </span>
          )}
          {prio && <span className={`rounded-full px-2 py-0.5 font-medium ${prio.classe}`}>{prio.nome}</span>}
          {cartao.horario && <span className="text-slate-500 dark:text-slate-400">🕒 {cartao.horario}</span>}
          {cartao.desdeData && (
            <span className="text-amber-700 dark:text-amber-400" title="Trazido de dias anteriores">
              ↻ desde {ddmm(cartao.desdeData)}
            </span>
          )}
          {cartao.levadoPara && (
            <span className="text-slate-500 dark:text-slate-400" title="Este cartão continuou em outro dia">
              → levado para {ddmm(cartao.levadoPara)}
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function CartaoQuadro(props: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: props.cartao.id,
    disabled: props.desabilitado,
  });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`select-none outline-none ${props.desabilitado ? '' : 'cursor-grab active:cursor-grabbing'} ${
        isDragging ? 'opacity-30' : props.cartao.levadoPara ? 'opacity-60' : ''
      }`}
      data-cartao-id={props.cartao.id}
      onClick={props.aoSelecionar}
      onDoubleClick={props.aoAbrir}
      {...attributes}
      {...listeners}
      tabIndex={-1}
    >
      <CorpoCartao
        cartao={props.cartao}
        etiqueta={props.etiqueta}
        feito={props.feito}
        selecionado={props.selecionado}
      />
    </div>
  );
}
