# Diário de Tarefas — app de desktop local

## Objetivo
App de desktop para Windows para planejar e acompanhar minhas tarefas do dia.
Roda 100% local, sem nuvem e sem login. Os dados ficam só no meu computador.
Princípio: **abrir, ver o dia, mover cartões, fechar**. Rápido e sem burocracia.

## Modos: Trabalho e Pessoal
- O app tem dois modos com **as mesmas funções e dados separados**. Alterna pelo seletor no topo
  ou pela tecla `M`; o app lembra o último modo usado. Uma faixa colorida no topo mostra o modo
  (Pessoal rosa, Trabalho índigo).
- **Separado por modo:** quadro, foco, top 3, agenda, hábitos (lista própria em cada modo),
  fechamento do dia e backlog.
- **Compartilhado:** energia e humor (são do dia), etiquetas de projeto e configurações.
- Hábitos iniciais ficam no Pessoal; o Trabalho começa sem hábitos.
- O Ctrl+Z vale dentro do modo atual (a pilha de desfazer zera ao trocar de modo).
- Telas futuras (histórico, semana, busca, exportar) devem respeitar o modo, com opção de ver os dois juntos.

## Tela principal: "Hoje"
Uma página por dia, com três blocos de cima para baixo:

### 1. Quadro kanban (topo)
- Colunas: **A fazer**, **Fazendo**, **Aguardando** (depende de alguém) e **Feito**.
- Cartões com **arrastar e soltar** entre colunas e para reordenar dentro da coluna.
- Criar cartão rápido: campo no topo de "A fazer", Enter para adicionar.
- Cartão tem título e, opcionalmente: nota curta, etiqueta de projeto (ex.: Trabalho, Concurso, Casa)
  com cor, prioridade (alta, média, baixa) e horário.
- Atalhos de teclado: `N` novo cartão, `1`–`4` move o cartão selecionado para a coluna,
  `Delete` exclui (com confirmação), `Ctrl+Z` desfaz.
- Limite opcional de cartões em "Fazendo" (padrão 3), com aviso visual ao passar do limite.

### 2. Resumo do dia (meio)
- **Foco principal**: uma linha.
- **Top 3 prioridades**: três campos. Pode ligar uma prioridade a um cartão do quadro, e ela fica
  riscada quando o cartão vai para Feito.
- **Agenda / horários fixos**: lista simples de horário + descrição.
- **Hábitos do dia**: checkboxes configuráveis. Iniciais: 🏋️ Treino, 📚 Concurso (1 revisão),
  🀄 Mandarim (15 min), 🎹 Piano (20 min).
- **Energia e humor** (1 a 5, opcional).
- **Fechamento do dia** (recolhido por padrão): o que deu certo, o que travou, o que levar para amanhã.

### 3. Backlog (rodapé)
- **Texto livre**, sem formatação, salvo automaticamente enquanto digito.
- O backlog é **um só e persistente** (não some ao trocar de dia).
- Selecionar uma linha do backlog e clicar em "→ Quadro" (ou `Ctrl+Enter`) transforma a linha num
  cartão em "A fazer" e remove do backlog.

## Virada do dia
- Ao abrir o app num dia novo, criar a página do dia e **oferecer trazer os cartões não concluídos**
  de ontem (A fazer, Fazendo e Aguardando), mantendo a coluna. Cartões trazidos mostram
  "↻ desde dd/mm" para eu ver o que está se arrastando.
- Os hábitos começam desmarcados todo dia.

## Outras abas
- **Calendário / histórico**: navegar pelos dias anteriores (setas ← → e um mini calendário).
  Dias passados abrem em modo leitura (dá para editar com um clique).
- **Semana**: resumo da semana, com cartões concluídos por dia, hábitos cumpridos (grade 7 dias × hábitos)
  e as notas de fechamento juntas, para uma revisão semanal.
- **Busca**: procurar texto em cartões, notas, fechamentos e backlog de todos os dias.
- **Configurações**: colunas, etiquetas de projeto e cores, lista de hábitos, limite de "Fazendo",
  tema claro ou escuro, horário de início do dia (ex.: o dia vira às 4h da manhã).

## Extras
- **Exportar** um dia ou um período em Markdown (.md), no formato: kanban como listas de tarefas,
  resumo e backlog. Serve para ter os dados legíveis fora do app.
- **Backup** automático ao fechar (manter os últimos 10) e botão de backup manual.
- Ícone na bandeja do sistema e atalho global (ex.: `Ctrl+Alt+T`) para abrir o app e já criar um cartão.
- Futuro (não fazer agora): sincronizar os hábitos com a Central de Hábitos (`Documents\central-habitos`).

## Stack
- **Electron + React + Vite + TypeScript**, com Tailwind. Arrastar e soltar com `@dnd-kit`.
- **SQLite** via `better-sqlite3`, com o arquivo em `%APPDATA%/diario-tarefas/diario.db`.
- Empacotar com **electron-builder** num instalador `.exe` para Windows, com ícone e atalho no menu Iniciar.
- Interface em português do Brasil, fuso America/Sao_Paulo. Visual limpo, cards com cantos arredondados,
  cores suaves por coluna (A fazer azul, Fazendo laranja, Aguardando roxo, Feito verde).
- Salvamento automático de tudo. Não existe botão "Salvar".

## Versão web
- Além do desktop, existe uma versão que roda **só no navegador**, com a mesma interface (`src/renderer`).
- O SQLite roda em WebAssembly (sql.js) e o arquivo do banco fica no IndexedDB do navegador.
  `src/web/sqlite.ts` imita a parte do better-sqlite3 que os repositórios usam, então
  `src/main/repositorios` serve aos dois apps sem mudanças. `src/web/iniciar.ts` monta a `Api` web.
- Backups automáticos ficam no próprio navegador (últimos 10); "Baixar backup" gera o `.db`, que também
  abre no desktop, e um backup do desktop pode ser restaurado na web (mesmo formato).
- Uma aba por vez (trava entre abas). Sem bandeja, sem atalho global e sem pasta de backups na web.
- Comandos: `npm run dev:web`, `npm run build:web` (gera `dist-web/`, site estático),
  `npm run preview:web`, `npm run test:web` (mesmos testes rodando no sql.js).

## Como trabalhar comigo
- Trabalhe em fases e pare ao fim de cada uma para eu testar com `npm run dev`:
  1. Esqueleto Electron + SQLite + tela Hoje com o quadro kanban (criar, editar, arrastar, excluir)
  2. Resumo do dia (foco, top 3, agenda, hábitos, fechamento) e backlog persistente com "→ Quadro"
  3. Virada do dia, histórico e calendário
  4. Visão Semana e busca
  5. Atalhos, bandeja do sistema, exportar Markdown e backup
  6. Instalador .exe
- Escreva testes para a virada do dia (quais cartões são trazidos) e para o "→ Quadro" do backlog.
- Nunca apague dados sem confirmação. Migrações de banco não podem perder dados.
