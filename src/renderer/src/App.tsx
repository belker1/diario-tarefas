import { useEffect, useState } from 'react';
import type { FiltroModo, Modo } from '@shared/tipos';
import { Busca } from './Busca';
import { Configuracoes } from './Configuracoes';
import { Hoje } from './Hoje';
import { Semana } from './Semana';

type Aba = 'dia' | 'semana' | 'busca' | 'config';

const ABAS: { valor: Aba; nome: string; atalho: string }[] = [
  { valor: 'dia', nome: 'Dia', atalho: 'Ctrl+1' },
  { valor: 'semana', nome: 'Semana', atalho: 'Ctrl+2' },
  { valor: 'busca', nome: 'Busca', atalho: 'Ctrl+F' },
  { valor: 'config', nome: 'Configurações', atalho: 'Ctrl+3' },
];

export default function App() {
  const [aba, setAba] = useState<Aba>('dia');
  /** dia pedido por outra aba (Semana, Busca); muda a "chave" para a tela do dia abrir nele */
  const [pedido, setPedido] = useState<{ data: string | null; modo?: Modo; novoCartao?: boolean; n: number }>({ data: null, n: 0 });
  const [filtro, setFiltro] = useState<FiltroModo>('ambos');
  const [textoBusca, setTextoBusca] = useState('');

  const abrirDia = (data: string | null, modo?: Modo, novoCartao = false) => {
    setPedido((p) => ({ data, modo, novoCartao, n: p.n + 1 }));
    setAba('dia');
  };

  // Ctrl+Alt+T (de qualquer lugar) ou "Novo cartão" na bandeja: abre Hoje com o campo de cartão novo em foco.
  // Se houver um diálogo aberto (ex.: excluir cartão), não atropela: só traz a janela.
  useEffect(
    () =>
      window.api.aoPedirNovoCartao(() => {
        if (document.querySelector('[role="alertdialog"]')) return;
        abrirDia(null, undefined, true);
      }),
    [],
  );

  // Ctrl+1 / Ctrl+2 / Ctrl+3 / Ctrl+F trocam de aba (se não houver um diálogo aberto)
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      if (document.querySelector('[role="alertdialog"]')) return;
      const k = e.key.toLowerCase();
      if (k === '1') setAba('dia');
      else if (k === '2') setAba('semana');
      else if (k === '3') setAba('config');
      else if (k === 'f') setAba('busca');
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-6 pb-8 pt-4">
      <nav className="mb-3 flex gap-1 border-b border-slate-200 dark:border-slate-800">
        {ABAS.map((a) => (
          <button
            key={a.valor}
            type="button"
            onClick={() => (a.valor === 'dia' && aba === 'dia' ? abrirDia(null) : setAba(a.valor))}
            title={a.atalho}
            className={`-mb-px border-b-2 px-3 py-1.5 text-sm font-medium transition ${
              aba === a.valor
                ? 'border-slate-900 text-slate-900 dark:border-slate-100 dark:text-slate-100'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
            }`}
          >
            {a.nome}
          </button>
        ))}
      </nav>

      {/* cada aba só existe enquanto está aberta: os atalhos de uma não disparam na outra */}
      {aba === 'dia' && <Hoje key={pedido.n} inicial={pedido} />}
      {aba === 'semana' && <Semana filtro={filtro} setFiltro={setFiltro} abrirDia={abrirDia} />}
      {aba === 'busca' && (
        <Busca filtro={filtro} setFiltro={setFiltro} abrirDia={abrirDia} texto={textoBusca} setTexto={setTextoBusca} />
      )}
      {aba === 'config' && <Configuracoes />}
    </div>
  );
}
