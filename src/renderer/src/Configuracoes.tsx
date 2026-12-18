import { useEffect, useState, type ReactNode } from 'react';
import type {
  Configuracoes as DadosConfig,
  DadosBackups,
  EdicaoConfiguracoes,
  EstadoAtalho,
  FiltroModo,
  InfoBackup,
  Tema,
} from '@shared/tipos';
import { inicioDaSemana, somarDias } from '@shared/datas';
import { Confirmar } from './componentes/Confirmar';
import { SeletorFiltro } from './componentes/SeletorFiltro';
import { Secao, SecaoColunas, SecaoEtiquetas, SecaoHabitos } from './config/Cadastros';

const campo =
  'rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-200 dark:border-slate-600 dark:bg-slate-900 dark:focus:ring-sky-900';
const botao =
  'rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100 disabled:opacity-40 dark:border-slate-600 dark:hover:bg-slate-700';
const botaoPrincipal = 'rounded-lg bg-sky-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-sky-500 disabled:opacity-40';

function Linha({ rotulo, ajuda, children }: { rotulo: string; ajuda?: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 py-3 first:border-t-0 first:pt-0 dark:border-slate-700/60">
      <div className="min-w-56 flex-1">
        <div className="text-sm font-medium">{rotulo}</div>
        {ajuda && <div className="text-xs text-slate-500 dark:text-slate-400">{ajuda}</div>}
      </div>
      {children}
    </div>
  );
}

/** No app web (só no navegador) não há bandeja, atalho global nem pasta de backups. */
const web = window.api.plataforma === 'web';

const tamanho = (b: number) => (b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`);
const quando = (iso: string) =>
  new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });

type Periodo = 'hoje' | 'semana' | 'mes' | 'outro';

export function Configuracoes() {
  const [config, setConfig] = useState<DadosConfig | null>(null);
  const [atalho, setAtalho] = useState<EstadoAtalho | null>(null);
  const [backups, setBackups] = useState<DadosBackups | null>(null);
  const [hoje, setHoje] = useState<string | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; erro?: boolean } | null>(null);
  const [restaurando, setRestaurando] = useState<InfoBackup | 'arquivo' | null>(null);

  // exportar
  const [periodo, setPeriodo] = useState<Periodo>('semana');
  const [de, setDe] = useState('');
  const [ate, setAte] = useState('');
  const [modoExp, setModoExp] = useState<FiltroModo>('ambos');
  const [comBacklog, setComBacklog] = useState(true);

  const falhou = (e: unknown) =>
    setAviso({ texto: (e instanceof Error ? e.message : String(e)).replace(/^Error invoking remote method '[^']+': (Error: )?/, ''), erro: true });
  const avisar = (texto: string) => setAviso({ texto });
  const recarregarBackups = () => window.api.listarBackups().then(setBackups).catch(falhou);

  useEffect(() => {
    window.api.obterConfiguracoes().then(setConfig).catch(falhou);
    window.api.estadoAtalho().then(setAtalho).catch(falhou);
    window.api
      .obterSemana(null, 'ambos')
      .then((s) => {
        setHoje(s.hoje);
        setDe(s.hoje.slice(0, 8) + '01');
        setAte(s.hoje);
      })
      .catch(falhou);
    recarregarBackups();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), aviso.erro ? 7000 : 4000);
    return () => clearTimeout(t);
  }, [aviso]);

  const salvar = async (dados: EdicaoConfiguracoes) => {
    try {
      setConfig(await window.api.salvarConfiguracoes(dados));
    } catch (e) {
      falhou(e);
    }
  };

  const intervalo = (): { inicio: string; fim: string } | null => {
    if (!hoje) return null;
    if (periodo === 'hoje') return { inicio: hoje, fim: hoje };
    if (periodo === 'semana') {
      const ini = inicioDaSemana(hoje);
      return { inicio: ini, fim: somarDias(ini, 6) };
    }
    if (periodo === 'mes') return { inicio: hoje.slice(0, 8) + '01', fim: hoje };
    return de && ate ? { inicio: de, fim: ate } : null;
  };

  const exportar = async () => {
    const i = intervalo();
    if (!i) return;
    try {
      const caminho = await window.api.exportarMarkdown({ ...i, modo: modoExp, incluirBacklog: comBacklog });
      if (caminho) setAviso({ texto: web ? `Baixado: ${caminho}` : `Exportado em ${caminho}` });
    } catch (e) {
      falhou(e);
    }
  };

  const fazerBackup = async () => {
    try {
      const caminho = await window.api.fazerBackup();
      if (caminho) setAviso({ texto: web ? `Backup baixado: ${caminho}` : `Backup salvo em ${caminho}` });
    } catch (e) {
      falhou(e);
    }
  };

  const restaurar = async (alvo: InfoBackup | 'arquivo') => {
    setRestaurando(null);
    try {
      // a janela recarrega sozinha se der certo
      await window.api.restaurarBackup(alvo === 'arquivo' ? null : alvo.nome);
    } catch (e) {
      falhou(e);
    }
  };

  if (!config) return null;
  const i = intervalo();

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Configurações</h1>

      <Secao titulo="Geral">
        <Linha rotulo="Limite de cartões em “Fazendo”" ajuda="Passou do limite, a coluna fica vermelha. 0 = sem limite.">
          <input
            type="number"
            min={0}
            max={20}
            value={config.limiteFazendo}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isInteger(v) && v >= 0 && v <= 20) salvar({ limiteFazendo: v });
            }}
            className={`${campo} w-20`}
          />
        </Linha>
        <Linha
          rotulo="O dia vira às"
          ajuda="Antes desse horário, ainda conta como o dia anterior (bom para quem dorme tarde)."
        >
          <select
            value={config.inicioDiaHora}
            onChange={(e) => salvar({ inicioDiaHora: Number(e.target.value) })}
            className={campo}
          >
            {Array.from({ length: 7 }, (_, h) => (
              <option key={h} value={h}>
                {h === 0 ? 'meia-noite (0h)' : `${h}h da manhã`}
              </option>
            ))}
          </select>
        </Linha>
        <Linha rotulo="Tema">
          <div className="flex gap-1">
            {(
              [
                ['sistema', web ? 'Igual ao sistema' : 'Igual ao Windows'],
                ['claro', 'Claro'],
                ['escuro', 'Escuro'],
              ] as [Tema, string][]
            ).map(([v, nome]) => (
              <button
                key={v}
                type="button"
                onClick={() => salvar({ tema: v })}
                className={`rounded-lg px-3 py-1.5 text-sm ${
                  config.tema === v
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                    : 'border border-slate-300 hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-700'
                }`}
              >
                {nome}
              </button>
            ))}
          </div>
        </Linha>
        {!web && (
          <Linha
            rotulo="Fechar a janela deixa o app na bandeja"
            ajuda="Assim o atalho Ctrl+Alt+T continua funcionando. Para sair de vez: clique com o botão direito no ícone da bandeja → Sair."
          >
            <input
              type="checkbox"
              checked={config.fecharParaBandeja}
              onChange={(e) => salvar({ fecharParaBandeja: e.target.checked })}
              className="h-5 w-5 accent-sky-600"
            />
          </Linha>
        )}
      </Secao>

      <SecaoColunas falhou={falhou} avisar={avisar} />
      <SecaoEtiquetas falhou={falhou} avisar={avisar} />
      <SecaoHabitos falhou={falhou} avisar={avisar} modoInicial={config.modoAtual} />

      <Secao titulo="Exportar em Markdown" descricao="Um arquivo .md legível fora do app: quadro como lista de tarefas, resumo do dia e backlog.">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['hoje', 'Hoje'],
              ['semana', 'Esta semana'],
              ['mes', 'Este mês'],
              ['outro', 'Escolher datas'],
            ] as [Periodo, string][]
          ).map(([v, nome]) => (
            <button
              key={v}
              type="button"
              onClick={() => setPeriodo(v)}
              className={`rounded-lg px-3 py-1.5 text-sm ${
                periodo === v
                  ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                  : 'border border-slate-300 hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-700'
              }`}
            >
              {nome}
            </button>
          ))}
          {periodo === 'outro' && (
            <span className="flex items-center gap-2 text-sm">
              de <input type="date" value={de} max={hoje ?? undefined} onChange={(e) => setDe(e.target.value)} className={campo} />
              até <input type="date" value={ate} max={hoje ?? undefined} onChange={(e) => setAte(e.target.value)} className={campo} />
            </span>
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <SeletorFiltro valor={modoExp} aoMudar={setModoExp} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={comBacklog} onChange={(e) => setComBacklog(e.target.checked)} className="h-4 w-4 accent-sky-600" />
            Incluir o backlog
          </label>
          <button type="button" onClick={exportar} disabled={!i || i.fim < i.inicio} className={`${botaoPrincipal} ml-auto`}>
            Exportar…
          </button>
        </div>
        {i && i.fim < i.inicio && <p className="mt-2 text-xs text-red-600">A data final vem antes da inicial.</p>}
      </Secao>

      <Secao
        titulo="Backup"
        descricao={
          web
            ? 'Os dados ficam só neste navegador, neste computador. O app guarda um backup sozinho ao abrir e ao sair da aba (no máximo a cada 6 horas), mantendo os 10 mais recentes. Baixe um backup de vez em quando: limpar os dados do navegador apaga o diário. Para trazer os dados do app desktop, use "Restaurar de um arquivo…" com um backup .db dele.'
            : 'O app faz backup sozinho ao sair (e ao fechar para a bandeja, no máximo a cada 6 horas), guardando os 10 mais recentes. Backups manuais nunca são apagados.'
        }
      >
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={fazerBackup} className={botaoPrincipal}>
            {web ? 'Baixar backup agora' : 'Fazer backup agora…'}
          </button>
          {!web && (
            <button type="button" onClick={() => window.api.abrirPastaBackups().catch(falhou)} className={botao}>
              Abrir pasta de backups
            </button>
          )}
          <button type="button" onClick={() => setRestaurando('arquivo')} className={botao}>
            Restaurar de um arquivo…
          </button>
        </div>
        {backups && (
          <div className="mt-4">
            <div className="mb-1 text-xs text-slate-500 dark:text-slate-400" title={backups.pasta}>
              {web ? 'Guardados no navegador' : 'Na pasta de backups'} ({backups.backups.length})
            </div>
            {backups.backups.length === 0 ? (
              <p className="text-sm text-slate-400">
                Nenhum backup ainda. O primeiro é feito quando você {web ? 'sair da aba' : 'sair do app'}.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-700/60 dark:border-slate-700">
                {backups.backups.map((b) => (
                  <li key={b.nome} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span className="tabular-nums">{quando(b.criadoEm)}</span>
                    <span className="text-xs text-slate-500">
                      {b.automatico ? 'automático' : b.nome.startsWith('antes-de-restaurar') ? 'antes de restaurar' : 'manual'} ·{' '}
                      {tamanho(b.tamanho)}
                    </span>
                    <button type="button" onClick={() => setRestaurando(b)} className="ml-auto text-xs text-sky-700 hover:underline dark:text-sky-400">
                      Restaurar
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Secao>

      <Secao titulo="Atalhos de teclado">
        <div className="grid gap-x-8 gap-y-1.5 text-sm md:grid-cols-2">
          {[
            ...(web ? [] : [[atalho?.combinacao ?? 'Ctrl+Alt+T', `De qualquer lugar do Windows: abre o app e cria um cartão${atalho && !atalho.registrado ? ' (indisponível: outro programa já usa essa combinação)' : ''}`]]),
            ['N', 'Novo cartão'],
            ['1 – 4', 'Move o cartão selecionado para a coluna'],
            ['↑ ↓ ← →', 'Navega entre os cartões'],
            ['Enter', 'Edita o cartão selecionado'],
            ['Delete', 'Exclui o cartão selecionado (com confirmação)'],
            ['Ctrl+Z', 'Desfaz'],
            ['M', 'Troca entre Pessoal e Trabalho'],
            ['Alt+← / Alt+→', 'Dia (ou semana) anterior / seguinte'],
            ['Alt+Home', 'Volta para hoje'],
            ['Ctrl+Enter', 'No backlog: leva a linha para o quadro'],
            ['Ctrl+1 / Ctrl+2 / Ctrl+3', 'Abas Dia, Semana e Configurações'],
            ['Ctrl+F', 'Busca'],
          ].map(([k, d]) => (
            <div key={k} className="flex gap-3">
              <kbd className="shrink-0 self-start whitespace-nowrap">{k}</kbd>
              <span className={atalho && !atalho.registrado && k === atalho.combinacao ? 'text-amber-700 dark:text-amber-400' : ''}>{d}</span>
            </div>
          ))}
        </div>
      </Secao>

      {restaurando && (
        <Confirmar
          titulo="Restaurar backup?"
          textoConfirmar={restaurando === 'arquivo' ? 'Escolher arquivo…' : 'Restaurar'}
          perigo
          aoConfirmar={() => restaurar(restaurando)}
          aoCancelar={() => setRestaurando(null)}
        >
          Todos os dados atuais serão trocados pelos do backup
          {restaurando !== 'arquivo' && <> de {quando(restaurando.criadoEm)}</>}. Antes disso, o app guarda uma cópia do que
          existe agora {web ? 'na lista de backups' : 'na pasta de backups'} (“antes de restaurar”), então nada se perde.
        </Confirmar>
      )}

      {aviso && (
        <div
          role="status"
          className={`fixed bottom-4 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 truncate rounded-xl px-4 py-2 text-sm text-white shadow-lg ${
            aviso.erro ? 'bg-red-600' : 'bg-slate-900 dark:bg-slate-700'
          }`}
        >
          {aviso.texto}
        </div>
      )}
    </div>
  );
}
