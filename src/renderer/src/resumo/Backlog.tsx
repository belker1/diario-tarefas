import { useRef, type Dispatch, type SetStateAction } from 'react';
import type { Cartao, Modo } from '@shared/tipos';
import { useTextoAutoSalvo, type Ferramentas } from '../acoes';
import { mesclarCartoes } from '../quadro/Quadro';
import { linhasDaSelecao } from './linhas';
import { Bloco } from './Resumo';

interface Props extends Ferramentas {
  modo: Modo;
  diaId: number;
  inicial: string;
  setCartoes: Dispatch<SetStateAction<Cartao[]>>;
}

export function Backlog(p: Props) {
  const t = useTextoAutoSalvo(p.inicial, (texto) => window.api.salvarBacklog(p.modo, texto).catch(p.falhou));
  const ref = useRef<HTMLTextAreaElement>(null);

  const paraQuadro = async () => {
    const el = ref.current;
    if (!el) return;
    const linhas = linhasDaSelecao(t.valor, el.selectionStart, el.selectionEnd);
    try {
      const r = await window.api.backlogParaQuadro(p.modo, p.diaId, t.valor, linhas);
      t.definir(r.texto);
      p.setCartoes((prev) => mesclarCartoes(prev, r.cartoes));
      const ids = r.cartoes.map((c) => c.id);
      p.registrar('levar do backlog para o quadro', async () => {
        for (const id of ids) await window.api.excluirCartao(id);
        await window.api.devolverAoBacklog(p.modo, r.linhas);
      });
      p.avisar(
        r.cartoes.length === 1
          ? `“${r.cartoes[0].titulo}” foi para A fazer.`
          : `${r.cartoes.length} cartões foram para A fazer.`,
      );
      // cursor no começo de onde estava a primeira linha levada
      const inicioLinha = r.texto.split('\n').slice(0, r.linhas[0].indice).join('\n').length;
      requestAnimationFrame(() => {
        el.focus();
        const pos = r.linhas[0].indice === 0 ? 0 : Math.min(inicioLinha + 1, r.texto.length);
        el.setSelectionRange(pos, pos);
      });
    } catch (e) {
      p.falhou(e);
    }
  };

  return (
    <Bloco
      titulo="Backlog"
      acao={
        <button
          type="button"
          onClick={paraQuadro}
          title="Transforma a linha do cursor (ou as linhas selecionadas) em cartões de A fazer"
          className="rounded-lg bg-sky-600 px-3 py-1 text-xs font-medium text-white hover:bg-sky-500"
        >
          → Quadro <span className="opacity-70">(Ctrl+Enter)</span>
        </button>
      }
    >
      <textarea
        ref={ref}
        value={t.valor}
        onChange={(e) => t.mudar(e.target.value)}
        onBlur={t.gravar}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            paraQuadro();
          }
        }}
        spellCheck={false}
        rows={8}
        placeholder="Anote aqui tudo o que não é para hoje. Uma ideia por linha."
        className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-sm leading-6 outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200 dark:border-slate-700 dark:bg-slate-900 dark:focus:ring-sky-900"
      />
      <p className="mt-1 text-[11px] text-slate-400">
        Salvo automaticamente. Um backlog por modo, que continua o mesmo quando o dia muda.
      </p>
    </Bloco>
  );
}
