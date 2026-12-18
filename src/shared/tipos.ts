// Tipos compartilhados entre o processo principal (banco) e a interface.

/** Dois modos com as mesmas funções e dados separados. */
export type Modo = 'trabalho' | 'pessoal';
export const MODOS: { valor: Modo; nome: string }[] = [
  { valor: 'pessoal', nome: 'Pessoal' },
  { valor: 'trabalho', nome: 'Trabalho' },
];
export const ehModo = (v: unknown): v is Modo => v === 'trabalho' || v === 'pessoal';

export type Prioridade = 'alta' | 'media' | 'baixa';

/** Chave fixa de cada coluna padrão. O nome exibido pode mudar nas Configurações (fase futura). */
export type ChaveColuna = 'afazer' | 'fazendo' | 'aguardando' | 'feito';

/** Cor-base da coluna (mapeada para classes do Tailwind na interface). */
export type CorColuna = 'azul' | 'laranja' | 'roxo' | 'verde' | 'amarelo' | 'rosa' | 'ciano' | 'cinza';
export const CORES_COLUNA: CorColuna[] = ['azul', 'laranja', 'roxo', 'verde', 'amarelo', 'rosa', 'ciano', 'cinza'];

export interface Coluna {
  id: number;
  chave: ChaveColuna;
  nome: string;
  cor: CorColuna;
  ordem: number;
}

export interface Etiqueta {
  id: number;
  nome: string;
  /** cor em hex, ex.: #3b82f6 */
  cor: string;
  ordem: number;
  arquivada: boolean;
}

export interface Dia {
  id: number;
  /** AAAA-MM-DD */
  data: string;
  /** 1–5, opcional; vale para os dois modos */
  energia: number | null;
  humor: number | null;
}

export interface Cartao {
  id: number;
  diaId: number;
  modo: Modo;
  colunaId: number;
  titulo: string;
  nota: string | null;
  etiquetaId: number | null;
  prioridade: Prioridade | null;
  /** HH:MM */
  horario: string | null;
  ordem: number;
  /** AAAA-MM-DD do dia em que o cartão nasceu, quando foi trazido de outro dia ("↻ desde dd/mm"). */
  desdeData: string | null;
  concluidoEm: string | null;
  /** AAAA-MM-DD do dia para onde este cartão pendente foi levado na virada (só no dia de origem) */
  levadoPara: string | null;
}

export interface NovoCartao {
  diaId: number;
  modo: Modo;
  colunaId: number;
  titulo: string;
  nota?: string | null;
  etiquetaId?: number | null;
  prioridade?: Prioridade | null;
  horario?: string | null;
}

export type EdicaoCartao = Partial<Pick<Cartao, 'titulo' | 'nota' | 'etiquetaId' | 'prioridade' | 'horario'>>;

/** Posição de um cartão no quadro: usada para mover, reordenar e desfazer. */
export interface Posicao {
  id: number;
  colunaId: number;
  ordem: number;
}

export interface Configuracoes {
  /** 0 = sem limite */
  limiteFazendo: number;
  /** hora (0–23) em que o dia vira; ex.: 4 = o dia só muda às 4h da manhã */
  inicioDiaHora: number;
  /** último modo usado */
  modoAtual: Modo;
  tema: Tema;
  /** fechar a janela deixa o app na bandeja (o atalho global continua funcionando) */
  fecharParaBandeja: boolean;
}

export type Tema = 'sistema' | 'claro' | 'escuro';

/** O que pode ser mudado na aba Configurações. */
export type EdicaoConfiguracoes = Partial<Omit<Configuracoes, 'modoAtual'>>;

export interface InfoBackup {
  nome: string;
  tamanho: number;
  criadoEm: string;
  automatico: boolean;
}

export interface DadosBackups {
  pasta: string;
  backups: InfoBackup[];
}

/** Período para exportar em Markdown (datas AAAA-MM-DD, inclusive). */
export interface PedidoExportacao {
  inicio: string;
  fim: string;
  modo: FiltroModo;
  incluirBacklog: boolean;
}

/** Estado do atalho global (pode falhar se outro programa já usa a mesma combinação). */
export interface EstadoAtalho {
  combinacao: string;
  registrado: boolean;
}

// ---------- resumo do dia (por modo) ----------

export interface Resumo {
  foco: string;
  deuCerto: string;
  travou: string;
  levarAmanha: string;
}

/** Uma das 3 prioridades do dia; pode estar ligada a um cartão do quadro. */
export interface PrioridadeDia {
  posicao: 1 | 2 | 3;
  texto: string;
  cartaoId: number | null;
}

export interface ItemAgenda {
  id: number;
  horario: string | null;
  descricao: string;
}

export interface Habito {
  id: number;
  modo: Modo;
  nome: string;
  ordem: number;
}

/** Hábito na tela de Configurações (inclui os arquivados). */
export interface HabitoCadastro extends Habito {
  arquivado: boolean;
}

export interface HabitoDia extends Habito {
  feito: boolean;
}

/** Oferta da virada: cartões que ficaram pendentes no último dia usado deste modo. */
export interface SugestaoVirada {
  /** AAAA-MM-DD do dia de onde viriam */
  deData: string;
  cartoes: Cartao[];
}

/** Resumo de um dia para o mini calendário. */
export interface DiaDoMes {
  data: string;
  cartoes: number;
  feitos: number;
  /** tem foco, prioridades, agenda, hábitos ou fechamento preenchidos */
  temResumo: boolean;
}

export interface DadosHoje {
  modo: Modo;
  /** AAAA-MM-DD do dia de hoje (dia lógico, respeitando o horário de início do dia) */
  hoje: string;
  dia: Dia;
  /** só quando o dia aberto é hoje e a oferta ainda não foi respondida */
  virada: SugestaoVirada | null;
  colunas: Coluna[];
  etiquetas: Etiqueta[];
  cartoes: Cartao[];
  config: Configuracoes;
  resumo: Resumo;
  prioridades: PrioridadeDia[];
  agenda: ItemAgenda[];
  habitos: HabitoDia[];
  backlog: string;
}

/** Resultado do "→ Quadro": o backlog sem as linhas levadas e os cartões criados. */
export interface ResultadoBacklog {
  texto: string;
  cartoes: Cartao[];
  /** linhas tiradas do backlog, com a posição original (para desfazer) */
  linhas: { indice: number; texto: string }[];
}

// ---------- semana e busca ----------

/** Filtro de modo das telas de consulta: um modo ou os dois juntos. */
export type FiltroModo = Modo | 'ambos';

export interface DiaDaSemana {
  data: string;
  energia: number | null;
  humor: number | null;
  /** cartões em Feito neste dia */
  concluidos: { id: number; titulo: string; modo: Modo; etiquetaId: number | null }[];
  /** total de cartões do dia (para "4 de 6") */
  totalCartoes: number;
  /** foco e fechamento de cada modo que tem algo escrito */
  notas: { modo: Modo; foco: string; deuCerto: string; travou: string; levarAmanha: string }[];
}

export interface HabitoDaSemana {
  id: number;
  nome: string;
  modo: Modo;
  arquivado: boolean;
  /** um por dia, de segunda a domingo */
  marcados: boolean[];
}

export interface DadosSemana {
  /** segunda-feira (AAAA-MM-DD) */
  inicio: string;
  hoje: string;
  dias: DiaDaSemana[];
  habitos: HabitoDaSemana[];
  etiquetas: Etiqueta[];
}

export type TipoResultado = 'cartao' | 'foco' | 'prioridade' | 'agenda' | 'fechamento' | 'backlog';

export interface ResultadoBusca {
  tipo: TipoResultado;
  modo: Modo;
  /** AAAA-MM-DD; null no backlog */
  data: string | null;
  /** o que é: título do cartão, "O que travou", "Backlog"… */
  rotulo: string;
  /** o texto onde a busca achou (recortado se for longo) */
  texto: string;
  /** cartão: nome da coluna e "desde" */
  coluna?: string;
  desdeData?: string | null;
}

/** API exposta pelo preload em window.api. Os nomes dos canais ficam em src/preload/index.ts. */export interface Api {
  /** 'desktop' (Electron) ou 'web' (só no navegador, dados no IndexedDB) */
  readonly plataforma: 'desktop' | 'web';
  /** Abre um dia (sem data = hoje). Sem modo, usa o último; com modo, troca e lembra. */
  obterDia(data?: string | null, modo?: Modo): Promise<DadosHoje>;
  diasDoMes(modo: Modo, ano: number, mes: number): Promise<DiaDoMes[]>;
  /** Traz para hoje os cartões escolhidos da oferta da virada. */
  aplicarVirada(diaId: number, modo: Modo, ids: number[]): Promise<Cartao[]>;
  dispensarVirada(diaId: number, modo: Modo): Promise<void>;
  /** semana que contém a data (segunda a domingo); sem data = esta semana */
  obterSemana(data: string | null, modo: FiltroModo): Promise<DadosSemana>;
  buscar(texto: string, modo: FiltroModo): Promise<ResultadoBusca[]>;

  obterConfiguracoes(): Promise<Configuracoes>;
  listarColunas(): Promise<Coluna[]>;
  editarColuna(id: number, dados: { nome?: string; cor?: CorColuna }): Promise<Coluna[]>;
  listarEtiquetas(): Promise<Etiqueta[]>;
  criarEtiqueta(nome: string, cor: string): Promise<Etiqueta[]>;
  editarEtiqueta(id: number, dados: { nome?: string; cor?: string; arquivada?: boolean }): Promise<Etiqueta[]>;
  ordenarEtiquetas(ids: number[]): Promise<Etiqueta[]>;
  listarHabitos(modo: Modo): Promise<HabitoCadastro[]>;
  ordenarHabitos(modo: Modo, ids: number[]): Promise<HabitoCadastro[]>;
  salvarConfiguracoes(dados: EdicaoConfiguracoes): Promise<Configuracoes>;
  estadoAtalho(): Promise<EstadoAtalho>;
  /** Abre o "Salvar como" e grava o .md. Devolve o caminho, ou null se cancelou. */
  exportarMarkdown(pedido: PedidoExportacao): Promise<string | null>;
  listarBackups(): Promise<DadosBackups>;
  /** "Salvar como" de um backup manual. Devolve o caminho, ou null se cancelou. */
  fazerBackup(): Promise<string | null>;
  abrirPastaBackups(): Promise<void>;
  /** Restaura um backup da pasta (nome) ou escolhido num arquivo (null). Antes guarda uma cópia do atual. */
  restaurarBackup(nome: string | null): Promise<boolean>;
  /** O atalho global ou a bandeja pediram um cartão novo: a tela abre Hoje com o campo em foco. */
  aoPedirNovoCartao(fn: () => void): () => void;

  criarCartao(dados: NovoCartao): Promise<Cartao>;
  editarCartao(id: number, dados: EdicaoCartao): Promise<Cartao>;
  /** Aplica várias posições numa transação (arrastar, mover com 1–4, desfazer). */
  posicionarCartoes(posicoes: Posicao[]): Promise<Cartao[]>;
  excluirCartao(id: number): Promise<void>;
  restaurarCartao(id: number): Promise<Cartao>;

  salvarResumo(diaId: number, modo: Modo, dados: Partial<Resumo>): Promise<Resumo>;
  salvarPrioridade(diaId: number, modo: Modo, p: PrioridadeDia): Promise<PrioridadeDia>;
  criarItemAgenda(diaId: number, modo: Modo, dados: Omit<ItemAgenda, 'id'>): Promise<ItemAgenda>;
  editarItemAgenda(id: number, dados: Partial<Omit<ItemAgenda, 'id'>>): Promise<ItemAgenda>;
  excluirItemAgenda(id: number): Promise<void>;
  restaurarItemAgenda(id: number): Promise<ItemAgenda>;
  marcarHabito(diaId: number, habitoId: number, feito: boolean): Promise<void>;
  criarHabito(modo: Modo, nome: string): Promise<Habito>;
  renomearHabito(id: number, nome: string): Promise<Habito>;
  arquivarHabito(id: number, arquivado: boolean): Promise<void>;
  definirEnergiaHumor(diaId: number, dados: { energia?: number | null; humor?: number | null }): Promise<Dia>;

  salvarBacklog(modo: Modo, texto: string): Promise<void>;
  /** Leva as linhas indicadas (0 = primeira) para "A fazer" e as tira do backlog. */
  backlogParaQuadro(modo: Modo, diaId: number, texto: string, linhas: number[]): Promise<ResultadoBacklog>;
  /** Desfaz o "→ Quadro": devolve as linhas às posições originais. */
  devolverAoBacklog(modo: Modo, linhas: { indice: number; texto: string }[]): Promise<string>;
}
