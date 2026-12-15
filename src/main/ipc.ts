import { ipcMain } from 'electron';
import type Database from 'better-sqlite3';
import type { Modo } from '@shared/tipos';
import { backlogParaQuadro, devolverAoBacklog, salvarBacklog } from './repositorios/backlog';
import { definirEnergiaHumor } from './repositorios/dias';
import { diasDoMes, obterDia } from './repositorios/hoje';
import { aplicarVirada, dispensarVirada } from './repositorios/virada';
import { buscar, obterSemana } from './repositorios/consultas';
import {
  criarEtiqueta,
  editarColuna,
  editarEtiqueta,
  listarHabitos,
  ordenarEtiquetas,
  ordenarHabitos,
} from './repositorios/cadastros';
import {
  criarCartao,
  editarCartao,
  excluirCartao,
  listarColunas,
  listarEtiquetas,
  posicionarCartoes,
  restaurarCartao,
} from './repositorios/quadro';
import {
  arquivarHabito,
  criarHabito,
  criarItemAgenda,
  editarItemAgenda,
  excluirItemAgenda,
  marcarHabito,
  renomearHabito,
  restaurarItemAgenda,
  salvarPrioridade,
  salvarResumo,
} from './repositorios/resumo';

type Db = Database.Database;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Manipulador = (db: Db, ...args: any[]) => unknown;

/**
 * Registra os canais. Os nomes precisam bater com src/preload/index.ts.
 * O banco é obtido a cada chamada (poderá ser trocado ao restaurar um backup).
 */
export function registrarIpc(obterDb: () => Db): void {
  const canais: Record<string, Manipulador> = {
    'dia:obter': (db, data?: string | null, modo?: Modo) => obterDia(db, data, modo),
    'dia:doMes': diasDoMes,
    'virada:aplicar': aplicarVirada,
    'virada:dispensar': dispensarVirada,
    'semana:obter': (db, data: string | null, modo) => obterSemana(db, data, modo),
    'busca:buscar': buscar,
    'cartao:criar': criarCartao,
    'cartao:editar': editarCartao,
    'cartao:posicionar': posicionarCartoes,
    'cartao:excluir': excluirCartao,
    'cartao:restaurar': restaurarCartao,
    'resumo:salvar': salvarResumo,
    'prioridade:salvar': salvarPrioridade,
    'agenda:criar': criarItemAgenda,
    'agenda:editar': editarItemAgenda,
    'agenda:excluir': excluirItemAgenda,
    'agenda:restaurar': restaurarItemAgenda,
    'habito:marcar': marcarHabito,
    'habito:criar': criarHabito,
    'habito:renomear': renomearHabito,
    'habito:arquivar': arquivarHabito,
    'dia:energiaHumor': definirEnergiaHumor,
    'backlog:salvar': salvarBacklog,
    'backlog:paraQuadro': backlogParaQuadro,
    'backlog:devolver': devolverAoBacklog,
    'coluna:listar': listarColunas,
    'coluna:editar': editarColuna,
    'etiqueta:listar': listarEtiquetas,
    'etiqueta:criar': criarEtiqueta,
    'etiqueta:editar': editarEtiqueta,
    'etiqueta:ordenar': ordenarEtiquetas,
    'habito:listar': listarHabitos,
    'habito:ordenar': ordenarHabitos,
  };
  for (const [canal, fn] of Object.entries(canais)) {
    ipcMain.handle(canal, (_e, ...args) => fn(obterDb(), ...args));
  }
}
