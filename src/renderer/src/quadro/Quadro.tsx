import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  closestCorners,
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { arrayMove } from '@dnd-kit/sortable';
import type { Cartao, Coluna, Configuracoes, EdicaoCartao, Etiqueta, Modo } from '@shared/tipos';
import type { Ferramentas } from '../acoes';
import { Confirmar } from '../componentes/Confirmar';
import { CartaoQuadro, CorpoCartao } from './CartaoQuadro';
import { ColunaQuadro } from './ColunaQuadro';
import { EditorCartao } from './EditorCartao';
import { colunaDoCartao, diferencas, listasDe, type Listas } from './ordem';

const CAMPOS_EDITAVEIS = ['titulo', 'nota', 'etiquetaId', 'prioridade', 'horario'] as const;

export const emCampoDeTexto = (alvo: EventTarget | null) =>
  alvo instanceof HTMLElement && (alvo.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(alvo.tagName));

interface Props extends Ferramentas {
  diaId: number;
  modo: Modo;
  colunas: Coluna[];
  etiquetas: Etiqueta[];
  config: Configuracoes;
  cartoes: Cartao[];
  setCartoes: Dispatch<SetStateAction<Cartao[]>>;
  recarregar: () => Promise<void>;
  desfazerUltima: () => void;
  alternarModo: () => void;
  /** dia passado aberto só para ver: sem criar, arrastar, editar ou excluir */
  somenteLeitura: boolean;
  /** pedido do atalho global (Ctrl+Alt+T): pôr o foco em "Novo cartão" ao montar; volta a false depois */
  focarNovo?: { current: boolean };
}

/** Junta cartões atualizados à lista (substitui pelo id; acrescenta os novos). */
export function mesclarCartoes(prev: Cartao[], atualizados: Cartao[]): Cartao[] {
  const m = new Map(atualizados.map((c) => [c.id, c]));
  const existentes = prev.map((c) => m.get(c.id) ?? c);
  const novos = atualizados.filter((c) => !prev.some((p) => p.id === c.id));
  return [...existentes, ...novos];
}

export function Quadro(props: Props) {
  const { diaId, modo, colunas, etiquetas, config, cartoes, setCartoes, registrar, avisar, falhou, recarregar } =
    props;
  const [rascunho, setRascunho] = useState<Listas | null>(null); // listas durante o arrasto
  const [arrastado, setArrastado] = useState<number | null>(null);
  const [selecionado, setSelecionado] = useState<number | null>(null);
  const [editando, setEditando] = useState<Cartao | null>(null); // cópia de como estava ao abrir
  const [excluindo, setExcluindo] = useState<number | null>(null);
  const refNovo = useRef<HTMLInputElement>(null);
  const editouNoEditor = useRef(false);

  useEffect(() => {
    if (!props.focarNovo?.current || props.somenteLeitura) return;
    props.focarNovo.current = false;
    refNovo.current?.focus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const porId = useMemo(() => new Map(cartoes.map((c) => [c.id, c])), [cartoes]);
  const listasBase = useMemo(() => listasDe(colunas, cartoes), [colunas, cartoes]);
  const listas = rascunho ?? listasBase;
  const colAFazer = colunas.find((c) => c.chave === 'afazer') ?? colunas[0];
  const chaveDe = useMemo(() => new Map(colunas.map((c) => [c.id, c.chave])), [colunas]);
  const etiquetaDe = (c: Cartao) => etiquetas.find((e) => e.id === c.etiquetaId);
  const aplicar = (atualizados: Cartao[]) => setCartoes((prev) => mesclarCartoes(prev, atualizados));

  // ---------- operações ----------

  const criar = async (titulo: string) => {
    try {
      const c = await window.api.criarCartao({ diaId, modo, colunaId: colAFazer.id, titulo });
      aplicar([c]);
      registrar('criar cartão', () => window.api.excluirCartao(c.id));
    } catch (e) {
      falhou(e);
    }
  };

  /** Grava novas listas (só os cartões que mudaram de lugar) e registra o desfazer. */
  const gravarListas = async (novasListas: Listas, colunasAfetadas: number[], descricao: string) => {
    const { novas, antigas } = diferencas(porId, novasListas, colunasAfetadas);
    if (!novas.length) return;
    const pos = new Map(novas.map((p) => [p.id, p]));
    setCartoes((prev) => prev.map((c) => (pos.has(c.id) ? { ...c, ...pos.get(c.id)! } : c)));
    try {
      aplicar(await window.api.posicionarCartoes(novas));
      registrar(descricao, () => window.api.posicionarCartoes(antigas));
    } catch (e) {
      falhou(e);
      await recarregar().catch(() => {});
    }
  };

  const moverParaColuna = (id: number, colunaId: number) => {
    const origem = colunaDoCartao(listasBase, id);
    if (origem === undefined || origem === colunaId) return;
    const novas: Listas = { ...listasBase };
    novas[origem] = novas[origem].filter((x) => x !== id);
    novas[colunaId] = [...(novas[colunaId] ?? []), id];
    gravarListas(novas, [origem, colunaId], 'mover cartão');
  };

  const editar = async (id: number, dadosEdicao: EdicaoCartao) => {
    editouNoEditor.current = true;
    try {
      aplicar([await window.api.editarCartao(id, dadosEdicao)]);
    } catch (e) {
      falhou(e);
    }
  };

  const fecharEditor = () => {
    const antes = editando;
    setEditando(null);
    if (!antes || !editouNoEditor.current) return;
    editouNoEditor.current = false;
    const volta: EdicaoCartao = Object.fromEntries(CAMPOS_EDITAVEIS.map((k) => [k, antes[k]]));
    registrar('editar cartão', () => window.api.editarCartao(antes.id, volta));
  };

  const excluir = async (id: number) => {
    setExcluindo(null);
    setEditando(null);
    editouNoEditor.current = false;
    try {
      await window.api.excluirCartao(id);
      setCartoes((prev) => prev.filter((c) => c.id !== id));
      if (selecionado === id) setSelecionado(null);
      registrar('excluir cartão', () => window.api.restaurarCartao(id));
      avisar('Cartão excluído. Ctrl+Z desfaz.');
    } catch (e) {
      falhou(e);
    }
  };

  // ---------- arrastar e soltar ----------

  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  const containerDe = (id: UniqueIdentifier | undefined, l: Listas): number | undefined => {
    if (id === undefined) return undefined;
    if (typeof id === 'string' && id.startsWith('col-')) return Number(id.slice(4));
    return colunaDoCartao(l, Number(id));
  };

  const aoIniciar = ({ active }: DragStartEvent) => {
    setArrastado(Number(active.id));
    setSelecionado(Number(active.id));
    setRascunho(listasBase);
  };

  const aoPassar = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    setRascunho((atual) => {
      const l = atual ?? listasBase;
      const de = containerDe(active.id, l);
      const para = containerDe(over.id, l);
      if (de === undefined || para === undefined || de === para) return l;
      const destino = l[para] ?? [];
      const iOver = destino.indexOf(Number(over.id));
      const ativoRect = active.rect.current.translated;
      const abaixo = ativoRect && iOver >= 0 ? ativoRect.top > over.rect.top + over.rect.height / 2 : false;
      const indice = iOver >= 0 ? iOver + (abaixo ? 1 : 0) : destino.length;
      return {
        ...l,
        [de]: l[de].filter((x) => x !== Number(active.id)),
        [para]: [...destino.slice(0, indice), Number(active.id), ...destino.slice(indice)],
      };
    });
  };

  const aoSoltar = ({ active, over }: DragEndEvent) => {
    const l = rascunho ?? listasBase;
    setArrastado(null);
    setRascunho(null);
    if (!over) return;
    const id = Number(active.id);
    const para = containerDe(over.id, l);
    const origemReal = porId.get(id)?.colunaId;
    if (para === undefined || origemReal === undefined) return;
    let final = l;
    const lista = l[para];
    const de = lista.indexOf(id);
    const ate = typeof over.id === 'number' ? lista.indexOf(over.id) : -1;
    if (de >= 0 && ate >= 0 && de !== ate) final = { ...l, [para]: arrayMove(lista, de, ate) };
    gravarListas(final, [origemReal, para], origemReal === para ? 'reordenar cartão' : 'mover cartão');
  };

  // ---------- teclado ----------

  // diálogos de outras partes da tela (ex.: confirmar exclusão na agenda) também desligam os atalhos
  const algumDialogo = () =>
    editando !== null || excluindo !== null || document.querySelector('[role="alertdialog"]') !== null;
  const teclado = useRef<(e: KeyboardEvent) => void>(undefined);
  teclado.current = (e: KeyboardEvent) => {
    if (algumDialogo() || arrastado !== null) return;
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && e.key.toLowerCase() === 'z' && !e.shiftKey) {
      if (emCampoDeTexto(e.target) || props.somenteLeitura) return; // num campo, Ctrl+Z desfaz a digitação
      e.preventDefault();
      props.desfazerUltima();
      return;
    }
    if (ctrl || e.altKey || emCampoDeTexto(e.target)) return;

    if (e.key === 'm' || e.key === 'M') {
      e.preventDefault();
      props.alternarModo();
      return;
    }
    if (props.somenteLeitura) return;

    if (e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      refNovo.current?.focus();
      return;
    }
    if (e.key === 'Escape') {
      setSelecionado(null);
      return;
    }

    const ordemCols = colunas.map((c) => c.id);
    if (selecionado === null) {
      if (e.key.startsWith('Arrow')) {
        const primeira = ordemCols.find((c) => listasBase[c]?.length);
        if (primeira !== undefined) setSelecionado(listasBase[primeira][0]);
        e.preventDefault();
      }
      return;
    }

    const col = colunaDoCartao(listasBase, selecionado);
    if (col === undefined) return;
    const idx = listasBase[col].indexOf(selecionado);

    if (/^[1-9]$/.test(e.key)) {
      const destino = colunas[Number(e.key) - 1];
      if (destino) {
        e.preventDefault();
        moverParaColuna(selecionado, destino.id);
      }
    } else if (e.key === 'Delete') {
      e.preventDefault();
      setExcluindo(selecionado);
    } else if (e.key === 'Enter' || e.key === 'F2') {
      e.preventDefault();
      setEditando(porId.get(selecionado) ?? null);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const lista = listasBase[col];
      const novo = lista[Math.min(lista.length - 1, Math.max(0, idx + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (novo !== undefined) setSelecionado(novo);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      const passo = e.key === 'ArrowRight' ? 1 : -1;
      for (let i = ordemCols.indexOf(col) + passo; i >= 0 && i < ordemCols.length; i += passo) {
        const lista = listasBase[ordemCols[i]];
        if (lista?.length) {
          setSelecionado(lista[Math.min(idx, lista.length - 1)]);
          break;
        }
      }
    }
  };

  useEffect(() => {
    const h = (e: KeyboardEvent) => teclado.current?.(e);
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  useEffect(() => {
    if (selecionado === null) return;
    document.querySelector(`[data-cartao-id="${selecionado}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [selecionado]);

  // ---------- tela ----------

  const cartaoArrastado = arrastado !== null ? porId.get(arrastado) : undefined;
  const cartaoExcluindo = excluindo !== null ? porId.get(excluindo) : undefined;
  const cartaoEditando = editando ? porId.get(editando.id) : undefined;

  return (
    <div
      onMouseDown={(e) => {
        // clicar fora dos cartões tira a seleção
        if (!(e.target as HTMLElement).closest('[data-cartao-id]')) setSelecionado(null);
      }}
    >
      <DndContext
        sensors={sensores}
        collisionDetection={closestCorners}
        onDragStart={aoIniciar}
        onDragOver={aoPassar}
        onDragEnd={aoSoltar}
        onDragCancel={() => {
          setArrastado(null);
          setRascunho(null);
        }}
      >
        <div className="grid grid-cols-4 gap-3">
          {colunas.map((col) => {
            const ids = listas[col.id] ?? [];
            return (
              <ColunaQuadro
                key={col.id}
                ref={col.id === colAFazer.id ? refNovo : undefined}
                coluna={col}
                ids={ids}
                limite={col.chave === 'fazendo' ? config.limiteFazendo : 0}
                aoCriar={col.id === colAFazer.id && !props.somenteLeitura ? criar : undefined}
              >
                {ids.map((id) => {
                  const c = porId.get(id);
                  if (!c) return null;
                  return (
                    <CartaoQuadro
                      key={id}
                      cartao={c}
                      etiqueta={etiquetaDe(c)}
                      feito={chaveDe.get(col.id) === 'feito'}
                      selecionado={selecionado === id}
                      aoSelecionar={() => setSelecionado(id)}
                      aoAbrir={() => !props.somenteLeitura && setEditando(c)}
                      desabilitado={props.somenteLeitura}
                    />
                  );
                })}
              </ColunaQuadro>
            );
          })}
        </div>
        <DragOverlay>
          {cartaoArrastado && (
            <CorpoCartao
              cartao={cartaoArrastado}
              etiqueta={etiquetaDe(cartaoArrastado)}
              feito={false}
              selecionado={false}
              arrastando
            />
          )}
        </DragOverlay>
      </DndContext>

      <p className={`mt-2 text-xs text-slate-500 dark:text-slate-400 ${props.somenteLeitura ? 'hidden' : ''}`}>
        <kbd>N</kbd> novo cartão · clique seleciona, duplo clique edita · <kbd>1</kbd>–<kbd>4</kbd> move o
        selecionado · <kbd>↑</kbd>
        <kbd>↓</kbd>
        <kbd>←</kbd>
        <kbd>→</kbd> navega · <kbd>Enter</kbd> edita · <kbd>Delete</kbd> exclui · <kbd>Ctrl</kbd>+<kbd>Z</kbd>{' '}
        desfaz · <kbd>M</kbd> troca o modo · <kbd>Alt</kbd>+<kbd>←</kbd>
        <kbd>→</kbd> muda o dia
      </p>

      {editando && cartaoEditando && (
        <EditorCartao
          key={editando.id}
          cartao={cartaoEditando}
          etiquetas={etiquetas}
          aoMudar={(d) => editar(editando.id, d)}
          aoFechar={fecharEditor}
          aoExcluir={() => setExcluindo(editando.id)}
        />
      )}

      {cartaoExcluindo && (
        <Confirmar
          titulo="Excluir cartão?"
          textoConfirmar="Excluir"
          perigo
          aoConfirmar={() => excluir(cartaoExcluindo.id)}
          aoCancelar={() => setExcluindo(null)}
        >
          “{cartaoExcluindo.titulo}” sai do quadro. Dá para desfazer com <kbd>Ctrl</kbd>+<kbd>Z</kbd>.
        </Confirmar>
      )}
    </div>
  );
}
