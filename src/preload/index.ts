import { contextBridge, ipcRenderer } from 'electron';
import type { Api } from '@shared/tipos';

const api: Api = {
  plataforma: 'desktop',
  obterDia: (data, modo) => ipcRenderer.invoke('dia:obter', data, modo),
  diasDoMes: (modo, ano, mes) => ipcRenderer.invoke('dia:doMes', modo, ano, mes),
  aplicarVirada: (diaId, modo, ids) => ipcRenderer.invoke('virada:aplicar', diaId, modo, ids),
  dispensarVirada: (diaId, modo) => ipcRenderer.invoke('virada:dispensar', diaId, modo),
  obterSemana: (data, modo) => ipcRenderer.invoke('semana:obter', data, modo),
  buscar: (texto, modo) => ipcRenderer.invoke('busca:buscar', texto, modo),
  obterConfiguracoes: () => ipcRenderer.invoke('config:obter'),
  listarColunas: () => ipcRenderer.invoke('coluna:listar'),
  editarColuna: (id, dados) => ipcRenderer.invoke('coluna:editar', id, dados),
  listarEtiquetas: () => ipcRenderer.invoke('etiqueta:listar'),
  criarEtiqueta: (nome, cor) => ipcRenderer.invoke('etiqueta:criar', nome, cor),
  editarEtiqueta: (id, dados) => ipcRenderer.invoke('etiqueta:editar', id, dados),
  ordenarEtiquetas: (ids) => ipcRenderer.invoke('etiqueta:ordenar', ids),
  listarHabitos: (modo) => ipcRenderer.invoke('habito:listar', modo),
  ordenarHabitos: (modo, ids) => ipcRenderer.invoke('habito:ordenar', modo, ids),
  salvarConfiguracoes: (dados) => ipcRenderer.invoke('config:salvar', dados),
  estadoAtalho: () => ipcRenderer.invoke('atalho:estado'),
  exportarMarkdown: (pedido) => ipcRenderer.invoke('exportar:markdown', pedido),
  listarBackups: () => ipcRenderer.invoke('backups:listar'),
  fazerBackup: () => ipcRenderer.invoke('backups:fazer'),
  abrirPastaBackups: () => ipcRenderer.invoke('backups:abrirPasta'),
  restaurarBackup: (nome) => ipcRenderer.invoke('backups:restaurar', nome),
  aoPedirNovoCartao: (fn) => {
    const ouvinte = () => fn();
    ipcRenderer.on('atalho:novoCartao', ouvinte);
    return () => ipcRenderer.removeListener('atalho:novoCartao', ouvinte);
  },
  criarCartao: (dados) => ipcRenderer.invoke('cartao:criar', dados),
  editarCartao: (id, dados) => ipcRenderer.invoke('cartao:editar', id, dados),
  posicionarCartoes: (posicoes) => ipcRenderer.invoke('cartao:posicionar', posicoes),
  excluirCartao: (id) => ipcRenderer.invoke('cartao:excluir', id),
  restaurarCartao: (id) => ipcRenderer.invoke('cartao:restaurar', id),
  salvarResumo: (diaId, modo, dados) => ipcRenderer.invoke('resumo:salvar', diaId, modo, dados),
  salvarPrioridade: (diaId, modo, p) => ipcRenderer.invoke('prioridade:salvar', diaId, modo, p),
  criarItemAgenda: (diaId, modo, dados) => ipcRenderer.invoke('agenda:criar', diaId, modo, dados),
  editarItemAgenda: (id, dados) => ipcRenderer.invoke('agenda:editar', id, dados),
  excluirItemAgenda: (id) => ipcRenderer.invoke('agenda:excluir', id),
  restaurarItemAgenda: (id) => ipcRenderer.invoke('agenda:restaurar', id),
  marcarHabito: (diaId, habitoId, feito) => ipcRenderer.invoke('habito:marcar', diaId, habitoId, feito),
  criarHabito: (modo, nome) => ipcRenderer.invoke('habito:criar', modo, nome),
  renomearHabito: (id, nome) => ipcRenderer.invoke('habito:renomear', id, nome),
  arquivarHabito: (id, arquivado) => ipcRenderer.invoke('habito:arquivar', id, arquivado),
  definirEnergiaHumor: (diaId, dados) => ipcRenderer.invoke('dia:energiaHumor', diaId, dados),
  salvarBacklog: (modo, texto) => ipcRenderer.invoke('backlog:salvar', modo, texto),
  backlogParaQuadro: (modo, diaId, texto, linhas) =>
    ipcRenderer.invoke('backlog:paraQuadro', modo, diaId, texto, linhas),
  devolverAoBacklog: (modo, linhas) => ipcRenderer.invoke('backlog:devolver', modo, linhas),
};

contextBridge.exposeInMainWorld('api', api);
