# Diário de Tarefas no servidor pessoal (`web`)

Versão web publicada como **site estático** pelo Caddy, acessível pela tailnet em
`https://web.<sua-tailnet>.ts.net:8445/`. Uso pessoal.

## Andamento

| Etapa | O que faz | Status | Observação |
|---|---|---|---|
| 0 | Conferir portas livres | ✅ feito | 8083 e 8445 livres |
| 1 | Usuário de sistema e pastas | ✅ feito | uid/gid 986 |
| 2 | Clonar o repositório | ✅ feito | `main` em `4d7b9e3` |
| 3 | Instalar, testar e compilar | ✅ feito | 61 testes passaram; build ok |
| 4 | Publicar em `/var/www` | ✅ feito | |
| 5 | Bloco no Caddy (`127.0.0.1:8083`) | ✅ feito | `Valid configuration`; wasm ok; :80, :8081 e :8082 em 200. `diff -w` mostrou só o bloco novo; :80, :8081 e :8082 em 200 |
| 6 | Publicar na tailnet (`8445`) | ✅ feito | 443, 8443, 8444 e 8445 no `serve status` |
| 7 | Abrir no navegador e trazer os dados | ✅ feito | Tela "Hoje" abriu pela tailnet. Trazer o diário antigo é opcional (restaurar um `.db`) |

O endereço completo (com o nome da tailnet) não fica neste arquivo porque o repositório é público: ele aparece no `tailscale serve status`.

## Como este app roda

| Item | Valor |
|---|---|
| Código | `/opt/diario-tarefas` (dono: usuário `diario-tarefas`) |
| Site compilado | `/var/www/diario-tarefas` (cópia de `dist-web/`) |
| Cache do npm | `/var/cache/diario-tarefas` |
| Caddy | `127.0.0.1:8083` |
| Tailnet | `https` na porta `8445` |
| API | **nenhuma**: não há serviço systemd nem bloco `/api/*` |
| Dados | **no navegador** de quem abre o site (IndexedDB), não no servidor. Por isso não existe `/var/lib/diario-tarefas` |
| Segredos | **nenhum**: não existe `/etc/diario-tarefas`. O repositório é público, então o clone é por HTTPS, sem deploy key, e o `/root/.ssh/config` não muda |

Os dados ficam presos ao endereço do site (`https://web.<tailnet>.ts.net:8445`). **Não troque a
porta nem o nome da máquina depois de começar a usar**: num endereço novo o navegador mostra um
diário vazio. Para mudar de endereço, baixe um backup antes (Configurações → "Baixar backup agora")
e restaure no endereço novo.

Todos os comandos abaixo rodam como **root** (`sudo su`).

---

## Etapa 0 — Conferir portas livres

```bash
ss -ltnp | grep -E ':8083\b' || echo "8083 livre"; tailscale serve status | grep -E ':8445\b' || echo "8445 livre na tailnet"
```

**Verificação:** as duas linhas dizem `livre`. Se alguma porta aparecer em uso, pare e me mande a saída.

## Etapa 1 — Usuário de sistema e pastas

```bash
id diario-tarefas 2>/dev/null || useradd --system --shell /usr/sbin/nologin --home-dir /nonexistent --no-create-home diario-tarefas; install -d -o diario-tarefas -g diario-tarefas -m 755 /opt/diario-tarefas /var/cache/diario-tarefas; install -d -o root -g root -m 755 /var/www/diario-tarefas
```

**Verificação:**

```bash
id diario-tarefas && ls -ld /opt/diario-tarefas /var/cache/diario-tarefas /var/www/diario-tarefas
```

Esperado: o usuário existe, e as pastas `/opt` e `/var/cache` pertencem a `diario-tarefas`, enquanto `/var/www` pertence a `root`.

## Etapa 2 — Clonar o repositório

```bash
runuser -u diario-tarefas -- env HOME=/var/cache/diario-tarefas git clone https://github.com/belker1/diario-tarefas.git /opt/diario-tarefas
```

**Verificação:**

```bash
runuser -u diario-tarefas -- env HOME=/var/cache/diario-tarefas git -C /opt/diario-tarefas log --oneline -1
```

Esperado: uma linha com o último commit do `main`.

## Etapa 3 — Instalar, testar e compilar

`--ignore-scripts` evita baixar o Electron (~100 MB) e compilar o `better-sqlite3`, que são do
app desktop e a versão web não usa.

```bash
runuser -u diario-tarefas -- env HOME=/var/cache/diario-tarefas npm_config_cache=/var/cache/diario-tarefas/npm npm_config_update_notifier=false sh -c 'cd /opt/diario-tarefas && npm ci --ignore-scripts && npm run test:web && npm run build:web'
```

**Verificação:**

```bash
ls -la /opt/diario-tarefas/dist-web /opt/diario-tarefas/dist-web/assets
```

Esperado: a saída do comando acima mostrou `61 passed` e `built in`. A pasta tem `index.html` e
`icone.png`, e `assets/` tem um `.js`, um `.css` e um `.wasm`.

## Etapa 4 — Publicar em `/var/www`

```bash
rsync -a --delete --chown=root:root --chmod=D755,F644 /opt/diario-tarefas/dist-web/ /var/www/diario-tarefas/
```

**Verificação:**

```bash
ls -la /var/www/diario-tarefas /var/www/diario-tarefas/assets
```

Esperado: os mesmos arquivos da etapa 3, agora com dono `root`.

## Etapa 5 — Bloco no Caddy (`127.0.0.1:8083`)

Este comando:

1. guarda o Caddyfile atual em `/etc/caddy/Caddyfile.antes-diario`;
2. grava o arquivo completo, com os blocos de hoje sem mudança e o bloco novo no fim;
3. passa o `caddy fmt`, que padroniza a indentação com tabs. O original usava 8 espaços: para o
   Caddy é a mesma configuração, só muda o espaço em branco;
4. roda o `caddy validate`;
5. se a validação passar, faz `systemctl reload caddy`; se falhar, restaura o backup.

```bash
cp -a /etc/caddy/Caddyfile /etc/caddy/Caddyfile.antes-diario && cat > /etc/caddy/Caddyfile <<'EOF'
(estatico) {
    encode gzip
    header Cache-Control "no-cache"
    file_server {
        hide .git
    }
}

# trilha-hsk
:80 {
    root * /var/www/trilha-hsk
    import estatico
}

# treinador de piano
:8081 {
    bind 127.0.0.1
    handle /api/* {
        reverse_proxy 127.0.0.1:8090
    }
    handle {
        root * /var/www/treinador-de-piano-app
        import estatico
    }
}

# central de hábitos (v2 + tema pokémon)
:8082 {
    bind 127.0.0.1
    handle /api/* {
        reverse_proxy 127.0.0.1:3002
    }
    handle {
        root * /var/www/central-habitos
        import estatico
    }
}

# diário de tarefas (só estático: os dados ficam no navegador, não há API)
:8083 {
    bind 127.0.0.1
    root * /var/www/diario-tarefas
    import estatico
}
EOF
caddy fmt --overwrite /etc/caddy/Caddyfile && caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile && systemctl reload caddy && echo "CADDY OK" || { cp -a /etc/caddy/Caddyfile.antes-diario /etc/caddy/Caddyfile; echo "FALHOU: Caddyfile anterior restaurado"; }
```

**Verificação:**

```bash
systemctl is-active caddy && curl -sI http://127.0.0.1:8083/ | head -1 && curl -sI "http://127.0.0.1:8083/assets/$(ls /var/www/diario-tarefas/assets | grep '\.wasm$')" | grep -i '^content-type' && for p in 80 8081 8082; do printf ':%s -> ' $p; curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:$p/; done
```

Esperado: `active`, `HTTP/1.1 200 OK`, `Content-Type: application/wasm` e `200` para os três
sites antigos. Se o comando terminou com `FALHOU`, nada mudou no Caddy. Me mande a saída.

Na tela, o comando colado pode aparecer embaralhado: é só o terminal redesenhando uma linha longa.
O que vale é terminar com `Valid configuration` e `CADDY OK`. Para ter certeza de que os blocos
antigos não mudaram:

```bash
diff -w /etc/caddy/Caddyfile.antes-diario /etc/caddy/Caddyfile
```

Esperado: só linhas começando com `>` (o bloco `# diário de tarefas` e o `:8083 { ... }`), sem
nenhuma linha com `<`. O `-w` ignora espaço em branco, porque o `caddy fmt` troca a indentação de
espaços por tabs. Sem o `-w`, o `diff` mostra todos os blocos como mudados, mesmo sendo iguais. Se
aparecer `<` com o `-w`, algum bloco antigo mudou de verdade: restaure com
`cp -a /etc/caddy/Caddyfile.antes-diario /etc/caddy/Caddyfile && systemctl reload caddy` e me mande o `diff -w`.

## Etapa 6 — Publicar na tailnet (`8445`)

```bash
tailscale serve --bg --https=8445 http://127.0.0.1:8083
```

**Verificação:**

```bash
tailscale serve status
```

Esperado: aparecem as portas antigas (443, 8443, 8444) e uma nova,
`https://web.<sua-tailnet>.ts.net:8445` → `http://127.0.0.1:8083`.

## Etapa 7 — Abrir no navegador e trazer os dados

1. Num aparelho da tailnet, abra o endereço da etapa 6 (`https://web.<sua-tailnet>.ts.net:8445/`).
2. Esperado: a tela "Hoje" com o quadro e os hábitos iniciais.
3. Para trazer o diário que já existe em outro lugar (app desktop, GitHub Pages ou `localhost`):
   - lá, vá em Configurações → "Baixar backup agora" (ou "Fazer backup agora…" no desktop);
   - aqui, vá em Configurações → "Restaurar de um arquivo…" e escolha esse `.db`.
4. Opcional: no menu do Chrome ou do Edge, use "Instalar" ou "Adicionar atalho" para abrir como app.

---

## Atualizar o app depois

Quando houver commits novos no `main`, o comando abaixo baixa o código, testa, compila e publica.
Se algum passo falhar, ele para antes do `rsync`, e o site no ar continua como estava.

```bash
runuser -u diario-tarefas -- env HOME=/var/cache/diario-tarefas npm_config_cache=/var/cache/diario-tarefas/npm npm_config_update_notifier=false sh -c 'cd /opt/diario-tarefas && git pull --ff-only && npm ci --ignore-scripts && npm run test:web && npm run build:web' && rsync -a --delete --chown=root:root --chmod=D755,F644 /opt/diario-tarefas/dist-web/ /var/www/diario-tarefas/ && echo "ATUALIZADO"
```

Os dados não são afetados pela atualização, porque ficam no navegador. Recarregue a página
depois de atualizar.

## Se algo der errado

| Sintoma | Causa provável | O que fazer |
|---|---|---|
| Etapa 0 mostra a porta em uso | Outro serviço já usa a porta | Não continue. Escolha outra porta livre e corrija este guia |
| `git clone` pede usuário e senha | O repositório voltou a ser privado | Criar a deploy key `/root/.ssh/diario_tarefas` com o alias `Host github-diario`, sem mexer na entrada `github.com`, e clonar com `git@github-diario:belker1/diario-tarefas.git` |
| `npm ci` diz que o lock está fora de sincronia | `package.json` mudou sem atualizar o `package-lock.json` | Corrigir no repositório (no PC: `npm install --ignore-scripts`, commit e push) e rodar a atualização de novo |
| `npm ci` tenta compilar `better-sqlite3` ou baixar o Electron | Faltou o `--ignore-scripts` | Rodar de novo com `--ignore-scripts` |
| `EACCES` em `/var/cache/diario-tarefas` ou em `/opt/diario-tarefas` | Algum comando rodou como root dentro dessas pastas | `chown -R diario-tarefas:diario-tarefas /opt/diario-tarefas /var/cache/diario-tarefas` |
| `git` diz `dubious ownership` | `git` rodou como root em `/opt/diario-tarefas` | Rodar o `git` com `runuser -u diario-tarefas -- ...`, como nos comandos acima |
| Etapa 5 terminou com `FALHOU` | Erro no Caddyfile | O backup já foi restaurado. Me mande a saída. Para conferir: `diff -w /etc/caddy/Caddyfile.antes-diario /etc/caddy/Caddyfile` não mostra diferença |
| `diff` sem `-w` mostra todos os blocos antigos como mudados | O `caddy fmt` trocou a indentação de espaços por tabs | Normal: conferir com `diff -w`, que ignora espaço em branco |
| Algum site antigo deixou de responder depois da etapa 5 | Bloco antigo copiado diferente | `cp -a /etc/caddy/Caddyfile.antes-diario /etc/caddy/Caddyfile && systemctl reload caddy` |
| `curl` em `127.0.0.1:8083` dá 404 | `/var/www/diario-tarefas` vazio | Rodar a etapa 4 de novo |
| A página fica em branco ou mostra "Não foi possível abrir o Diário" | O `.wasm` não carregou | Conferir o `Content-Type: application/wasm` da verificação da etapa 5 e o console do navegador (F12) |
| "Já aberto em outra aba" | O app está aberto em outra aba do mesmo navegador | Fechar a outra aba e recarregar. É proposital: duas abas apagariam o trabalho uma da outra |
| O diário aparece vazio | Endereço diferente (porta, nome da máquina ou navegador) ou dados do site apagados | Abrir pelo mesmo endereço de sempre. Se os dados se perderam, restaurar o último backup `.db` |
| `tailscale serve` não mostra a porta 8445 | O comando não ficou em segundo plano | Rodar a etapa 6 de novo (com `--bg`) |
| Desfazer a publicação na tailnet | — | `tailscale serve --https=8445 off` |
