import { useEffect, useRef, useState } from 'react';
import type { Cartao, EdicaoCartao, Etiqueta, Prioridade } from '@shared/tipos';
import { PRIORIDADES } from '../cores';

interface Props {
  cartao: Cartao;
  etiquetas: Etiqueta[];
  /** salva na hora (não existe botão Salvar) */
  aoMudar: (dados: EdicaoCartao) => void;
  aoFechar: () => void;
  aoExcluir: () => void;
}

/** Painel de edição. Tudo é salvo automaticamente enquanto se digita. */
export function EditorCartao({ cartao, etiquetas, aoMudar, aoFechar, aoExcluir }: Props) {
  const [titulo, setTitulo] = useState(cartao.titulo);
  const [nota, setNota] = useState(cartao.nota ?? '');
  const espera = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pendente = useRef<EdicaoCartao>({});
  const refTitulo = useRef<HTMLInputElement>(null);

  const enviar = () => {
    clearTimeout(espera.current);
    if (Object.keys(pendente.current).length) {
      aoMudar(pendente.current);
      pendente.current = {};
    }
  };
  const agendar = (dados: EdicaoCartao) => {
    pendente.current = { ...pendente.current, ...dados };
    clearTimeout(espera.current);
    espera.current = setTimeout(enviar, 400);
  };
  const agora = (dados: EdicaoCartao) => {
    pendente.current = { ...pendente.current, ...dados };
    enviar();
  };
  const fechar = () => {
    enviar();
    aoFechar();
  };

  useEffect(() => {
    refTitulo.current?.select();
    return () => clearTimeout(espera.current);
  }, []);

  const campo =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200 dark:border-slate-600 dark:bg-slate-900 dark:focus:ring-sky-900';
  const ativas = etiquetas.filter((e) => !e.arquivada || e.id === cartao.etiquetaId);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/40 p-4"
      onMouseDown={(e) => e.target === e.currentTarget && fechar()}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          fechar();
        }
      }}
    >
      <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl dark:bg-slate-800">
        <div className="space-y-3">
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">Título</span>
            <input
              ref={refTitulo}
              className={campo}
              value={titulo}
              onChange={(e) => {
                setTitulo(e.target.value);
                if (e.target.value.trim()) agendar({ titulo: e.target.value });
              }}
              onKeyDown={(e) => e.key === 'Enter' && fechar()}
            />
            {!titulo.trim() && <span className="text-xs text-red-600">O título não pode ficar vazio.</span>}
          </label>

          <label className="block">
            <span className="mb-1 block text-xs font-medium text-slate-500">Nota curta</span>
            <textarea
              className={`${campo} resize-none`}
              rows={3}
              value={nota}
              onChange={(e) => {
                setNota(e.target.value);
                agendar({ nota: e.target.value });
              }}
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">Projeto</span>
              <select
                className={campo}
                value={cartao.etiquetaId ?? ''}
                onChange={(e) => agora({ etiquetaId: e.target.value ? Number(e.target.value) : null })}
              >
                <option value="">Nenhum</option>
                {ativas.map((et) => (
                  <option key={et.id} value={et.id}>
                    {et.nome}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-slate-500">Horário</span>
              <input
                type="time"
                className={campo}
                value={cartao.horario ?? ''}
                onChange={(e) => agora({ horario: e.target.value || null })}
              />
            </label>
          </div>

          <div>
            <span className="mb-1 block text-xs font-medium text-slate-500">Prioridade</span>
            <div className="flex gap-2">
              {[{ valor: null as Prioridade | null, nome: 'Nenhuma', classe: '' }, ...PRIORIDADES].map((p) => (
                <button
                  key={p.nome}
                  type="button"
                  onClick={() => agora({ prioridade: p.valor })}
                  className={`rounded-full border px-3 py-1 text-xs ${
                    cartao.prioridade === p.valor
                      ? 'border-slate-900 font-semibold dark:border-slate-100'
                      : 'border-slate-200 text-slate-500 dark:border-slate-600'
                  } ${p.valor ? p.classe : ''}`}
                >
                  {p.nome}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between">
          <button
            type="button"
            onClick={aoExcluir}
            className="rounded-lg px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 dark:hover:bg-red-950"
          >
            Excluir
          </button>
          <span className="text-xs text-slate-400">Salvo automaticamente</span>
          <button
            type="button"
            onClick={fechar}
            className="rounded-lg bg-slate-900 px-4 py-1.5 text-sm text-white hover:bg-slate-700 dark:bg-slate-100 dark:text-slate-900"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
