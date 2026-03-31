# WPP Media Bot

Bot de WhatsApp para baixar midia, criar figurinha e, se voce quiser, plugar uma IA no comando `jarvis`.

Ele foi pensado para um numero secundario, rodando 24/7 em uma VPS Ubuntu, com tudo salvo localmente no proprio servidor. A ideia aqui e simples: receber comando no WhatsApp, processar a midia, responder no mesmo chat e manter o runtime de um jeito pragmatico.

## Aviso reto

Esse projeto usa:

- `Baileys`, que e cliente nao oficial do WhatsApp
- `yt-dlp`, que vive brigando com mudancas de YouTube, Instagram, TikTok e X
- cookies locais em alguns cenarios, o que aumenta risco operacional

Entao o combinado e este:

- use por sua conta e risco
- use um numero secundario
- use contas secundarias nas plataformas, se fizer sentido
- nao trate esse projeto como algo "garantido para sempre"

Se uma plataforma mudar extractor, cookie, login, anti-bot ou formato de midia, uma parte do fluxo pode parar de funcionar.

## O que o bot faz

- `/vid <link>`: baixa video
- `/aud <link>`: baixa audio
- `/fot <link>`: baixa foto unica ou carrossel, quando o post expuser imagens de verdade
- `/fig`: transforma imagem, varias imagens ou GIF em figurinha
- `/help`: explica os comandos
- `jarvis, ...`: conversa com IA, se voce habilitar manualmente

## Plataformas suportadas hoje

- YouTube: video e audio
- Instagram: video, audio, foto e carrossel
- TikTok: video, audio e alguns posts de foto, quando a midia estiver exposta
- X/Twitter: video e foto
- `share.google` e `photos.google.com`: melhor esforco, depende do destino final realmente expor uma midia usavel

## Como ele funciona

Em alto nivel:

1. O bot recebe uma mensagem no WhatsApp.
2. Ele identifica se aquilo e comando valido.
3. Se for midia, usa `yt-dlp` e `ffmpeg` para baixar, converter ou cortar.
4. Se for `/fig`, gera sticker em `webp`.
5. Se for `jarvis, ...`, envia contexto textual para a IA, se a IA estiver habilitada.
6. Responde no proprio chat e apaga temporarios.

O projeto tambem mantem:

- sessao do WhatsApp em `session/`
- logs em `logs/`
- historico local em `history/`
- cookies opcionais em `cookies/`

## Riscos importantes

Antes de subir isso em qualquer servidor, entenda estes pontos:

- `ALLOWED_SENDERS` vazio significa bot aberto para qualquer numero que descobrir o contato.
- `BLOCK_GROUP_MESSAGES=true` nao bloqueia comandos em grupo. Ele so ignora conversa solta sem comando.
- o bot tenta sincronizar historico do WhatsApp e persiste historico local por ate 8 dias em `history/`
- fallback autenticado de Instagram pode usar sua conta logada como ponte para pegar midia
- se o Jarvis estiver ligado, texto, contexto recente e transcricoes podem sair do servidor para o backend de IA
- cookies exportados do navegador sao sensiveis
- a sessao em `session/` e sensivel

Se voce quer um uso mais fechado, o minimo e:

- definir `ALLOWED_SENDERS`
- deixar `ENABLE_JARVIS=false`
- deixar `JARVIS_ENABLED=false`
- so colocar cookies de contas descartaveis/secundarias

## Estrutura do repositorio

O export publico ja vem com a estrutura basica vazia:

- `cookies/`
- `session/`
- `logs/`
- `history/`

Essas pastas estao vazias de proposito. Voce preenche so com o que for seu.

## Ambiente suportado

O caminho suportado aqui e:

- Ubuntu 22.04 ou 24.04
- usuario normal com `sudo`
- nao rode o setup como `root`
- `systemd`
- internet liberada

O `setup.sh` nao clona o repositorio e nao instala `git`. Ele assume que o codigo ja esta nessa pasta.

## Dependencias

O `setup.sh` cuida de quase tudo:

- `nvm`
- Node.js 20
- `yt-dlp`
- `ffmpeg`
- `pm2`
- runtime Python da transcricao
- `faster-whisper`
- dependencias Node com `npm ci --omit=dev`

O projeto, na pratica, deve ser tratado como **Node 20+**. O lockfile atual e as dependencias de `Baileys` exigem isso.

## Instalacao do zero

### 1. Clone ou copie o projeto

```bash
git clone <repo-url>
cd <nome-da-pasta-do-repo>
```

### 2. Crie seu arquivo de ambiente

```bash
cp .env.example .env
nano .env
```

Ponto importante: o codigo **nao usa `dotenv`**. Ele le `process.env` direto. Entao `.env` nao e carregado sozinho por magica. Voce precisa:

- usar `node --env-file=.env index.js`, ou
- fazer `set -a; source .env; set +a` antes de rodar o bot

### 3. Rode o setup

```bash
chmod +x setup.sh
./setup.sh
```

O script:

- usa a propria pasta do projeto como base
- cria `logs/`, `session/`, `cookies/` e `history/`
- instala o que faltar
- prepara a transcricao
- roda `npm ci --omit=dev`
- configura `pm2 startup`

### 4. Recarregue o shell se o Node acabou de ser instalado

Se o `setup.sh` instalou Node pela primeira vez via `nvm`, rode:

```bash
exec $SHELL -l
```

Se preferir:

```bash
export NVM_DIR="$HOME/.nvm"
. "$NVM_DIR/nvm.sh"
nvm use default
```

### 5. Confirme que tudo existe

```bash
node -v
npm -v
yt-dlp --version
ffmpeg -version | head -n 1
pm2 -v
```

## Arquivo `.env`

As flags principais sao estas:

- `ENABLE_JARVIS=false`
- `JARVIS_ENABLED=false`
- `USE_GENERIC_COOKIES=false`
- `BLOCK_GROUP_MESSAGES=true`
- `ALLOWED_SENDERS=`
- `SHOW_QR=false`
- `COPILOT_GITHUB_TOKEN=`
- `COPILOT_MODEL=gpt-5-mini`
- `COPILOT_CLI_PATH=`
- `TRANSCRIPTION_MODEL=base`

### O que cada uma faz

- `ENABLE_JARVIS`: liga o gatilho do comando `jarvis, ...`
- `JARVIS_ENABLED`: segunda trava para o modo IA; deixe igual ao `ENABLE_JARVIS`
- `USE_GENERIC_COOKIES`: permite usar `cookies/cookies.txt` como fallback generico
- `BLOCK_GROUP_MESSAGES`: ignora conversa comum em grupo, mas ainda aceita comandos
- `ALLOWED_SENDERS`: lista de numeros autorizados, separados por virgula
- `SHOW_QR`: so deve ser `true` quando voce for autenticar manualmente em terminal interativo

Se `ALLOWED_SENDERS` ficar vazio, o bot responde para qualquer numero.

## Cookies

Algumas plataformas funcionam melhor com cookies exportados do navegador em formato Netscape.

### Arquivos aceitos

Por servico:

- `cookies/youtube.txt`
- `cookies/instagram.txt`
- `cookies/tiktok.txt`
- `cookies/x.txt`
- `cookies/twitter.txt`

Fallback generico:

- `cookies/cookies.txt`, mas so entra se `USE_GENERIC_COOKIES=true`

### Ordem pratica de prioridade

1. arquivo especifico da plataforma
2. arquivo alternativo da plataforma, quando existir (`x.txt` ou `twitter.txt`)
3. `cookies/cookies.txt`, so se `USE_GENERIC_COOKIES=true`

### Como exportar

O jeito mais simples e usar uma extensao que exporte cookies em formato Netscape.

Fluxo recomendado:

1. abra uma janela anonima/privada
2. faca login na conta que sera usada naquela plataforma
3. exporte os cookies da aba atual em formato Netscape
4. salve com o nome esperado dentro de `cookies/`
5. feche essa janela privada

Depois:

```bash
chmod 600 cookies/*.txt
```

### Recomendacoes

- prefira contas secundarias
- nunca publique `cookies/*.txt`
- se uma plataforma parar de baixar, a primeira suspeita quase sempre e cookie vencido ou anti-bot

## Primeira autenticacao do WhatsApp

### 1. Carregue o `.env`

Se quiser usar o arquivo `.env`:

```bash
set -a
source .env
set +a
```

Ou rode direto com:

```bash
node --env-file=.env index.js
```

### 2. Exiba o QR do jeito certo

Para autenticar pela primeira vez, rode em terminal interativo:

```bash
SHOW_QR=true node --env-file=.env index.js
```

O QR nao deve ser feito no PM2 na primeira vez.

### 3. Escaneie com o numero do bot

No celular do numero secundario:

1. abra o WhatsApp
2. va em `Aparelhos conectados`
3. toque em `Conectar um aparelho`
4. escaneie o QR do terminal

### 4. Quando conectar, pare o processo manual

Quando aparecer:

```text
✅ Bot conectado ao WhatsApp!
```

pare com `Ctrl+C`.

### 5. Suba no PM2

Use exatamente o nome `video-bot`, porque o codigo usa esse nome internamente para rotinas como `pm2 flush`.

```bash
pm2 start "node --env-file=.env index.js" --name video-bot --time
pm2 save
```

Mesmo com `pm2 startup` configurado, voce ainda precisa rodar `pm2 save`.

## Verificacao rapida depois de subir

Confira estas tres coisas:

```bash
pm2 status
pm2 logs video-bot
ls -la session/
```

Depois, no WhatsApp:

- mande `/help`
- teste um `/vid`
- teste um `/aud`
- teste um `/fot`
- teste uma imagem com `/fig`

## Uso

### Baixar video

```text
/vid https://youtu.be/abc123
/vid https://www.instagram.com/reel/abc123/
```

### Baixar audio

```text
/aud https://youtu.be/abc123
/aud https://www.instagram.com/reel/abc123/
```

### Baixar foto ou carrossel

```text
/fot https://www.instagram.com/p/abc123/
/fot https://x.com/usuario/status/1234567890
```

### Fazer figurinha

Envie:

- uma imagem com legenda `/fig`
- varias imagens de uma vez com `/fig`
- um GIF com `/fig`

## Grupos

O bot aceita comandos em grupo.

Detalhe importante:

- `BLOCK_GROUP_MESSAGES=true` nao desliga comandos em grupo
- isso so faz o bot ignorar conversa comum sem comando

Se voce quer restringir de verdade:

- preencha `ALLOWED_SENDERS`
- ou adapte o parser para o seu uso

## Jarvis / IA

No export publico, a IA fica desligada por padrao.

Para deixar desligado:

```bash
ENABLE_JARVIS=false
JARVIS_ENABLED=false
```

Para ligar:

```bash
ENABLE_JARVIS=true
JARVIS_ENABLED=true
```

### O que mais precisa para funcionar

Ligar essas flags sozinho **nao basta**. Voce ainda precisa autenticar a camada de Copilot.

Voce pode fazer isso de dois jeitos:

#### Opcao A: token

```bash
export COPILOT_GITHUB_TOKEN='<seu-token>'
export COPILOT_MODEL='gpt-5-mini'
```

#### Opcao B: Copilot CLI autenticado

Se o Copilot CLI estiver autenticado no servidor, o codigo tenta reutilizar essa sessao.

Se o executavel estiver num caminho diferente:

```bash
export COPILOT_CLI_PATH='/caminho/para/copilot'
```

### Privacidade do Jarvis

Se voce habilitar o Jarvis, entenda isso antes:

- partes da conversa podem sair do servidor
- contexto recente pode ser enviado junto
- transcricoes de audio tambem podem entrar no contexto
- isso e pior para privacidade do que usar o bot so para baixar midia

## Historico e privacidade

O bot tenta sincronizar historico e guardar contexto recente para funcionar melhor.

Hoje, a logica pratica e esta:

- ele tenta backfill de historico do WhatsApp
- salva historico local em `history/`
- retencao local de ate 8 dias

Entao, se voce vai usar isso em ambiente sensivel, trate `history/` como dado privado.

## Transcricao

O projeto tem transcricao local para audio/video quando essa parte estiver ativa.

Por padrao:

- modelo: `base`
- virtualenv: `.venv-transcribe/`
- cache local: `.hf-cache/`

Voce pode trocar o modelo em:

```bash
TRANSCRIPTION_MODEL=base
```

## Operacao do dia a dia

### Ver status

```bash
pm2 status
```

### Ver logs

```bash
pm2 logs video-bot
```

### Reiniciar

```bash
pm2 restart video-bot --update-env
```

### Parar

```bash
pm2 stop video-bot
```

### Atualizar `yt-dlp`

```bash
yt-dlp -U
```

## Troubleshooting

### O QR nao aparece

Use terminal interativo:

```bash
SHOW_QR=true node --env-file=.env index.js
```

### O bot nao baixa nada de uma plataforma

Cheque nesta ordem:

1. `yt-dlp -U`
2. cookie vencido
3. link privado ou com login obrigatorio
4. rate limit
5. extractor quebrado

### O WhatsApp ficou bugado

Se precisar reautenticar:

```bash
pm2 stop video-bot
rm -rf session/*
SHOW_QR=true node --env-file=.env index.js
```

Depois escaneie de novo e volte com:

```bash
pm2 start "node --env-file=.env index.js" --name video-bot --time
pm2 save
```

## Licenca e dependencias

O codigo deste repositorio esta sob MIT. Isso vale para o codigo do repositorio em si.

As dependencias de terceiros continuam com as licencas delas. O lockfile atual inclui componentes com licencas proprias, inclusive casos mais sensiveis no grafo de dependencias. Se voce pretende redistribuir imagem Docker, build fechada ou oferecer isso comercialmente, faca sua propria revisao juridica antes.

## Seguranca

Leia tambem [SECURITY.md](./SECURITY.md).

Checklist curto:

- use numero secundario
- use contas secundarias para cookies, se possivel
- nao publique `session/`, `cookies/`, `logs/`, `history/`, `.env`, `.hf-cache/`, `.venv-transcribe/`
- restrinja `ALLOWED_SENDERS` se nao quiser bot aberto
- so ligue o Jarvis se fizer sentido no seu risco de privacidade

## Resumo final

Esse projeto nao tenta ser "enterprise". Ele tenta ser util.

Se voce subir direito, com numero secundario, cookies seus, PM2, `video-bot` no nome certo e um `.env` bem preenchido, ele funciona bem para uso pessoal e pequenos grupos. Se voce abrir demais, misturar conta principal, ignorar cookies/sessao ou tratar IA como se fosse local, voce mesmo aumenta o risco.
