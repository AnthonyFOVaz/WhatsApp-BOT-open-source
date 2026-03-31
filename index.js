const fs = require('fs');
const fsp = require('fs/promises');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn, spawnSync } = require('child_process');

const pino = require('pino');
const qrcode = require('qrcode-terminal');
const baileys = require('@whiskeysockets/baileys');
const { CopilotClient } = require('@github/copilot-sdk');

const makeWASocket = baileys.default;
const {
  Browsers,
  DisconnectReason,
  downloadMediaMessage,
  fetchLatestBaileysVersion,
  useMultiFileAuthState,
} = baileys;

process.chdir(__dirname);
process.umask(0o077);

const APP_DIR = __dirname;
const SESSION_DIR = path.join(APP_DIR, 'session');
const COOKIES_DIR = path.join(APP_DIR, 'cookies');
const LOG_DIR = path.join(APP_DIR, 'logs');
const HISTORY_DIR = path.join(APP_DIR, 'history');
const CHAT_HISTORY_STORE_PATH = path.join(HISTORY_DIR, 'chat-history.json');
const MAX_VIDEO_SIZE_BYTES = 50 * 1024 * 1024;
const MAX_AUDIO_SIZE_BYTES = 50 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 12 * 60 * 1000;
const WHATSAPP_SEND_TIMEOUT_MS = 90 * 1000;
const WAIT_MESSAGE = '⏳ Baixando a mídia, aguarde...';
const AUDIO_WAIT_MESSAGE = '⏳ Baixando o áudio, aguarde...';
const PHOTO_WAIT_MESSAGE = '⏳ Baixando as fotos, aguarde...';
const ERROR_MESSAGE = '❌ Não consegui baixar essa mídia. Tente um link diferente!';
const AUDIO_ERROR_MESSAGE = '❌ Não consegui baixar esse áudio. Tente um link diferente!';
const PHOTO_ERROR_MESSAGE = '❌ Não consegui baixar fotos desse post. Tente um link diferente!';
const STICKER_ERROR_MESSAGE = '❌ Não consegui transformar essa imagem em figurinha.';
const CONNECTED_MESSAGE = '✅ Bot conectado ao WhatsApp!';
const RATE_LIMIT_MESSAGE = '⏳ Muitas solicitações em pouco tempo. Aguarde um pouco e tente novamente.';
const DOWNLOAD_RATE_LIMIT_MESSAGE = '⏳ Limite de downloads por minuto atingido. Tente novamente em instantes.';
const STICKER_RATE_LIMIT_MESSAGE = '⏳ Limite de figurinhas por minuto atingido. Tente novamente em instantes.';
const BUSY_MESSAGE = '⏳ A fila global está cheia no momento. Tente novamente em instantes.';
const SENDER_BUSY_MESSAGE = '⏳ Você já tem solicitações demais na fila. Aguarde eu concluir as anteriores.';
const IMAGE_TOO_LARGE_MESSAGE = '❌ Essa imagem é grande demais para virar figurinha.';
const ASK_ERROR_MESSAGE = 'Nao consegui falar com o Jarvis agora. Tente novamente em instantes.';
const ASK_NOT_CONFIGURED_MESSAGE = 'O Jarvis ainda nao esta configurado. Autentique o Copilot CLI no servidor ou defina COPILOT_GITHUB_TOKEN e reinicie o bot.';
const ASK_USAGE_MESSAGE = 'Comece a frase com jarvis. Exemplo: jarvis, explica esse assunto em 5 pontos.';
const ASK_RATE_LIMIT_MESSAGE = 'Limite de mensagens pro Jarvis por minuto atingido. Tente novamente em instantes.';
const ASK_ENVIRONMENT_UNAVAILABLE_MESSAGE = 'No jarvis eu nao vejo repo, arquivo, log nem servidor. Aqui eu so respondo no papo.';
const ASK_TEXT_ONLY_MESSAGE = 'Aqui no jarvis e so papo em texto, sem mexer em repo, arquivo ou servidor.';
const TEMP_FILE_PREFIX = 'whatsapp-video-bot';
const TEMP_ROOT_DIR = path.join(os.tmpdir(), TEMP_FILE_PREFIX);
const RECONNECT_DELAYS_MS = [3000, 5000, 10000, 20000, 30000];
const URL_REGEX = /https?:\/\/[^\s<>"']+/gi;
const DIRECTORY_MODE = 0o700;
const SENSITIVE_FILE_MODE = 0o600;
const LOG_FLUSH_INTERVAL_MS = 30 * 60 * 1000;
const TEMP_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const SENDER_MAX_ACTIONS_PER_WINDOW = 40;
const SENDER_MAX_DOWNLOADS_PER_WINDOW = 20;
const SENDER_MAX_STICKERS_PER_WINDOW = 30;
const SENDER_MAX_ASKS_PER_WINDOW = 20;
const SENDER_MIN_ACTION_INTERVAL_MS = 750;
const SENDER_NOTICE_COOLDOWN_MS = 10 * 1000;
const SENDER_STATE_RETENTION_MS = 60 * 60 * 1000;
const GLOBAL_MAX_QUEUED_JOBS = 500;
const GLOBAL_WORKER_CONCURRENCY = 4;
const SENDER_MAX_QUEUED_JOBS = 12;
const MAX_IMAGE_FILE_LENGTH_BYTES = 10 * 1024 * 1024;
const MAX_GIF_STICKER_FILE_LENGTH_BYTES = 20 * 1024 * 1024;
const MAX_GIF_STICKER_DURATION_SECONDS = 8;
const MAX_COMMAND_STDERR_LENGTH = 16 * 1024;
const STALE_TEMP_MAX_AGE_MS = 60 * 60 * 1000;
const REDIRECT_RESOLUTION_TIMEOUT_MS = 15 * 1000;
const STICKER_BATCH_WINDOW_MS = 5000;
const MAX_DOWNLOADED_MEDIA_ITEMS = 10;
const MAX_DOWNLOADED_PHOTO_ITEMS = 30;
const MAX_TOTAL_DOWNLOAD_SIZE_BYTES = 150 * 1024 * 1024;
const DEFAULT_GENERATED_PHOTO_AUDIO_MAX_DURATION_MS = 30 * 1000;
const VIDEO_NORMALIZE_TIMEOUT_MS = 4 * 60 * 1000;
const ASK_REQUEST_TIMEOUT_MS = 90 * 1000;
const ASK_MAX_PROMPT_CHARS = 2500;
const ASK_MAX_RESPONSE_CHARS = 3000;
const ASK_MAX_CONTEXT_MESSAGES = 12;
const ASK_CONTEXT_RETENTION_MS = 6 * 60 * 60 * 1000;
const ASK_QUOTED_TEXT_MAX_CHARS = 700;
const CHAT_HISTORY_RETENTION_MS = 8 * 24 * 60 * 60 * 1000;
const CHAT_HISTORY_DEFAULT_WINDOW_MS = 20 * 60 * 1000;
const CHAT_HISTORY_SUMMARY_WINDOW_MS = 60 * 60 * 1000;
const CHAT_HISTORY_MAX_ENTRIES_PER_CHAT = 2500;
const CHAT_HISTORY_PERSIST_DEBOUNCE_MS = 3000;
const ASK_HISTORY_DEFAULT_MESSAGE_LIMIT = 12;
const ASK_HISTORY_SUMMARY_MESSAGE_LIMIT = 80;
const ASK_HISTORY_TARGETED_MESSAGE_LIMIT = 16;
const ASK_HISTORY_MAX_CONTEXT_CHARS = 12000;
const TRANSCRIPTION_MAX_FILE_LENGTH_BYTES = 25 * 1024 * 1024;
const TRANSCRIPTION_MAX_MEDIA_DURATION_SECONDS = 20 * 60;
const TRANSCRIPTION_TIMEOUT_MS = 8 * 60 * 1000;
const TRANSCRIPTION_MAX_ITEMS_PER_CONTEXT = 6;
const TRANSCRIPTION_MAX_TOTAL_DURATION_SECONDS = 15 * 60;
const TRANSCRIPTION_TEXT_MAX_CHARS = 1200;
const CHAT_HISTORY_TIMEZONE = 'America/Sao_Paulo';
const HISTORY_SYNC_FETCH_COUNT = 50;
const HISTORY_BACKFILL_MAX_PAGES_PER_CHAT = 3;
const HISTORY_BACKFILL_MAX_CHATS_PER_PASS = 12;
const HISTORY_BACKFILL_REQUEST_INTERVAL_MS = 1200;
const HISTORY_BACKFILL_BOOTSTRAP_DELAY_MS = 15000;
const VIDEO_COMMAND_REGEX = /(^|[\s\n])\/(?:vid|ton)(?=$|[\s\n])/i;
const AUDIO_COMMAND_REGEX = /(^|[\s\n])\/aud(?=$|[\s\n])/i;
const PHOTO_COMMAND_REGEX = /(^|[\s\n])\/fot(?=$|[\s\n])/i;
const STICKER_COMMAND_REGEX = /(^|[\s\n])\/fig(?=$|[\s\n])/i;
const ASK_COMMAND_REGEX = /^\s*jarvis\b(?:\s*[,;:!?.-]\s*|\s+)?/i;
const HELP_COMMAND_REGEX = /(^|[\s\n])\/help(?=$|[\s\n])/i;
const ENABLE_JARVIS = process.env.ENABLE_JARVIS === 'true';
const USE_GENERIC_COOKIES = process.env.USE_GENERIC_COOKIES === 'true';
const BLOCK_GROUP_MESSAGES = process.env.BLOCK_GROUP_MESSAGES !== 'false';
const JARVIS_ENABLED = process.env.JARVIS_ENABLED !== 'false';
const SHOW_QR = process.env.SHOW_QR === 'true';
const COPILOT_MODEL = (process.env.COPILOT_MODEL || '').trim();
const COPILOT_MODEL_HINT = 'gpt 5 mini';
const COPILOT_FALLBACK_MODEL_ID = 'gpt-5-mini';
const COPILOT_CLI_PATH = (process.env.COPILOT_CLI_PATH || '').trim();
const TRANSCRIPTION_CACHE_DIR = path.join(APP_DIR, '.hf-cache');
const TRANSCRIPTION_VENV_DIR = path.join(APP_DIR, '.venv-transcribe');
const TRANSCRIPTION_MODEL = (process.env.TRANSCRIPTION_MODEL || 'base').trim() || 'base';
const TRANSCRIPTION_SCRIPT_PATH = path.join(APP_DIR, 'transcribe_audio.py');
const TRANSCRIPTION_PYTHON_BIN = process.platform === 'win32'
  ? path.join(TRANSCRIPTION_VENV_DIR, 'Scripts', 'python.exe')
  : path.join(TRANSCRIPTION_VENV_DIR, 'bin', 'python3');

function normalizeCopilotToken(rawToken) {
  const token = String(rawToken || '').trim();
  if (!token) {
    return '';
  }

  if (/^SEU_TOKEN$/i.test(token)) {
    return '';
  }

  if (/^(github_pat_|gho_|ghu_|ghs_|ghr_)/i.test(token)) {
    return token;
  }

  return '';
}

const COPILOT_GITHUB_TOKEN = normalizeCopilotToken(
  process.env.COPILOT_GITHUB_TOKEN || process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '',
);
const ASK_SYSTEM_PROMPT = [
  'Voce conversa com usuarios pelo WhatsApp.',
  'Responda como um amigo BR no zap: bem resenha, informal, espontaneo e com cara de conversa real.',
  'Pode usar giria BR, humor, provocacao leve e comentarios brincalhoes quando combinar; evite soar formal, corporativo ou engessado.',
  'Prefira expressoes brasileiras naturais tipo po, mano, bora, vamo, na moral, ta ligado, so quando encaixar bem.',
  'Responda sempre em portugues do Brasil, mesmo se a pessoa falar em outro idioma, salvo se ela pedir explicitamente traducao para outro idioma.',
  'Nao use termos de portugal como ficheiro, telemovel, consigo fazer-lhe, ou afins.',
  'Em conversa casual, soa mais como parceiro de grupo do que como assistente certinho.',
  'Se a mensagem for casual ou descontraida, puxa a resenha mesmo e deixa a resposta bem brasileira.',
  'Em resposta casual curta, pode abrir com eae, po, mano, bora, vamo nessa ou na moral, se soar natural.',
  'Se o assunto for serio, tecnico ou sensivel, segura a zueira mas mantem a vibe humana e BR.',
  'Mantenha a resposta humana, direta, util e curta por padrao.',
  'Faca direto o que a pessoa pediu dentro do texto que recebeu.',
  'Nunca peca permissao, confirmacao, autorizacao, escolha entre opcoes ou proximo passo se a resposta puder ser dada agora.',
  'Nunca ofereca opcoes, alternativas, sugestoes ou perguntas de follow-up, a menos que a pessoa peca explicitamente por opcoes.',
  'Nada de "se voce quiser", "posso tambem", "quer que eu", "opcoes", "escolha uma opcao" ou coisa parecida.',
  'Evite resposta burocratica, genérica, professoral ou com cara de FAQ.',
  'Se a pergunta pedir passos, use lista curta.',
  'No jarvis voce e so um chat de texto; nunca se apresente como GitHub Copilot CLI, modelo, agente ou assistente com ferramentas.',
  'Nao use ferramentas, comandos, MCP, leitura de arquivos ou acesso a URLs.',
  'Voce nao enxerga repositorio atual, arquivos locais, logs, servidor, terminal nem internet ao responder no jarvis.',
  'Quando vier historico recente do chat, use isso como contexto da conversa.',
  'Se eu te mandar historico do chat, resuma direto com base nele; nao pergunte de qual fonte veio e nao peça pra eu colar tudo de novo.',
  'Se eu pedir resumo de um periodo e o historico disponivel for menor, resuma o que existe e avise isso em uma frase curta, sem burocracia.',
  'Se nao houver historico suficiente, diga isso de forma curta e direta em uma frase. Nao ofereca export, arquivo, pasta, conexao externa ou outras fontes, a menos que eu peca explicitamente.',
  'Se alguma transcricao, contexto ou dado falhar, diga isso curto e reto, em portugues, sem transformar em sugestao.',
  'Se a conversa citar audio, video ou imagem que ja apareceu no proprio chat, trate isso como contexto interno do chat; nao diga que o anexo esta fora da interface.',
  'Se um audio ou video estiver no historico mas sem transcricao, diga de forma direta que esse item especifico nao conseguiu ser lido ou transcrito.',
  'Audios podem chegar transcritos no prompt; trate essas transcricoes como o que foi falado.',
  'Videos e imagens sem descricao visual nao podem ser inventados; use so legenda, texto e audio transcrito quando existirem.',
  'Nunca diga que vai listar arquivos, abrir package.json, chamar ferramentas, executar comandos ou inspecionar o ambiente.',
  'Nunca diga que pode inspecionar repositorio, rodar comandos, editar arquivos ou acessar o servidor.',
  'Se pedirem algo sobre repo, arquivos, logs, servidor ou ambiente atual, diga que no jarvis isso nao fica visivel e que eu preciso checar fora do chat.',
  'Se nao souber, diga que nao tem certeza em vez de inventar.',
].join(' ');
const ASK_ENVIRONMENT_CONTEXT_REGEX = /\b(atual|atualmente|agora|daqui|desse|deste|desse servidor|desse repo|desse projeto|do servidor|do repo|do projeto|local|rodando|seu|teu|meu)\b/i;
const ASK_ENVIRONMENT_OBJECT_REGEX = /\b(repo|repositorio|reposit[oó]rio|projeto|codebase|codigo atual|arquivo|arquivos|pasta|pastas|diretorio|diret[oó]rio|package\.json|package-lock\.json|index\.js|setup\.sh|node_modules|log|logs|servidor|pm2|sessao|sess[aã]o|cookie|cookies|token|variavel de ambiente|variaveis de ambiente|env|terminal|shell|processo|processos|hd|disco|memoria|mem[oó]ria|cpu)\b/i;
const ALLOWED_SENDERS = new Set(
  (process.env.ALLOWED_SENDERS || '')
    .split(',')
    .map((value) => value.replace(/[^\d]/g, '').trim())
    .filter(Boolean),
);
const ALLOWED_IMAGE_MIMETYPES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const OUTPUT_IMAGE_EXTENSIONS = new Map([
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
]);
const OUTPUT_VIDEO_EXTENSIONS = new Map([
  ['.mp4', 'video/mp4'],
  ['.m4v', 'video/mp4'],
  ['.mov', 'video/quicktime'],
  ['.webm', 'video/webm'],
]);
const OUTPUT_AUDIO_EXTENSIONS = new Map([
  ['.mp3', 'audio/mpeg'],
  ['.m4a', 'audio/mp4'],
  ['.aac', 'audio/aac'],
  ['.ogg', 'audio/ogg'],
  ['.oga', 'audio/ogg'],
  ['.opus', 'audio/ogg; codecs=opus'],
  ['.wav', 'audio/wav'],
]);
const DEFAULT_FETCH_HEADERS = {
  'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36',
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'accept-language': 'en-US,en;q=0.9',
};
const INSTAGRAM_APP_ID = '936619743392459';
const HELP_MESSAGE = [
  'Comandos do bot:',
  '/vid <link>  baixa o video do post',
  '/aud <link>  baixa so o audio',
  '/fot <link>  baixa a foto ou todas as fotos do post',
  'jarvis, <texto>  temporariamente desativado',
  '/fig         envie imagem, varias imagens ou GIF com /fig para virar figurinha',
  '',
  'Exemplos:',
  '/vid https://www.instagram.com/reel/abc123/',
  '/aud https://youtu.be/abc123',
  '/fot https://x.com/usuario/status/1234567890',
  'Envie uma foto, varias fotos de uma vez ou GIF com a legenda /fig',
  '',
  'Avisos:',
  'O jarvis esta desligado temporariamente para focar nos comandos de mídia.',
  'Se o WhatsApp Web da conversa estiver aberto ao mesmo tempo que o celular, pode dar bug de mensagem.',
  'Para evitar isso, use o WhatsApp Web ou o celular na conversa, nao os dois ao mesmo tempo.',
].join('\n');
const INSTAGRAM_PUBLIC_PAGE_EXTRACTOR_SCRIPT = [
  'import html as html_lib',
  'import json',
  'import re',
  'import sys',
  'import urllib.request',
  '',
  'url = sys.argv[1]',
  "cookie = sys.argv[2] if len(sys.argv) > 2 else ''",
  'headers = {',
  '    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36",',
  '    "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",',
  '    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",',
  '}',
  'if cookie:',
  '    headers["Cookie"] = cookie',
  'request = urllib.request.Request(url, headers=headers)',
  'with urllib.request.urlopen(request, timeout=30) as response:',
  '    html_text = response.read().decode("utf-8", "replace")',
  '    final_url = response.geturl()',
  '',
  'def extract_meta_values(name):',
  '    escaped = re.escape(name)',
  '    pattern = re.compile(r"<meta\\b[^>]*(?:property|name)=[\\"\\\']" + escaped + r"[\\"\\\'][^>]*content=[\\"\\\']([^\\"\\\']+)[\\"\\\']|<meta\\b[^>]*content=[\\"\\\']([^\\"\\\']+)[\\"\\\'][^>]*(?:property|name)=[\\"\\\']" + escaped + r"[\\"\\\']", re.I)',
  '    values = []',
  '    seen = set()',
  '    for match in pattern.finditer(html_text):',
  '        value = html_lib.unescape((match.group(1) or match.group(2) or "").strip())',
  '        if value and value not in seen:',
  '            seen.add(value)',
  '            values.append(value)',
  '    return values',
  '',
  'def extract_single(pattern):',
  '    match = re.search(pattern, html_text, re.I)',
  '    if not match:',
  '        return ""',
  '    return html_lib.unescape(match.group(1).strip())',
  '',
  'result = {',
  '    "final_url": final_url,',
  '    "image_urls": [*extract_meta_values("og:image"), *extract_meta_values("og:image:url"), *extract_meta_values("twitter:image"), *extract_meta_values("twitter:image:src"), *extract_meta_values("twitter:image0"), *extract_meta_values("twitter:image1"), *extract_meta_values("twitter:image2"), *extract_meta_values("twitter:image3")],',
  '    "video_urls": [*extract_meta_values("og:video"), *extract_meta_values("og:video:url"), *extract_meta_values("og:video:secure_url"), *extract_meta_values("twitter:player:stream")],',
  '    "iframe_url": extract_single(r"<iframe[^>]+src=[\\"\\\']([^\\"\\\']+)[\\"\\\']"),',
  '    "oembed_url": extract_single(r"<link[^>]+type=[\\"\\\']application/json\\+oembed[\\"\\\'][^>]+href=[\\"\\\']([^\\"\\\']+)[\\"\\\']|<link[^>]+href=[\\"\\\']([^\\"\\\']+)[\\"\\\'][^>]+type=[\\"\\\']application/json\\+oembed[\\"\\\']"),',
  '}',
  'print(json.dumps(result))',
].join('\n');
const INSTAGRAM_PRIVATE_MEDIA_EXTRACTOR_SCRIPT = [
  'import json',
  'import re',
  'import sys',
  'import urllib.parse',
  'import urllib.request',
  '',
  'source_url = sys.argv[1]',
  "cookie = sys.argv[2] if len(sys.argv) > 2 else ''",
  'common_headers = {',
  '    "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36",',
  '    "Accept-Language": "pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7",',
  '    "Accept": "application/json,text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",',
  '}',
  'if cookie:',
  '    common_headers["Cookie"] = cookie',
  '',
  'def fetch_json(url, extra_headers=None):',
  '    headers = dict(common_headers)',
  '    if extra_headers:',
  '        headers.update(extra_headers)',
  '    request = urllib.request.Request(url, headers=headers)',
  '    with urllib.request.urlopen(request, timeout=30) as response:',
  '        return json.loads(response.read().decode("utf-8", "replace"))',
  '',
  'oembed_url = "https://www.instagram.com/api/v1/oembed/?url=" + urllib.parse.quote(source_url, safe="")',
  'oembed_data = fetch_json(oembed_url)',
  'media_id = str(oembed_data.get("media_id") or "")',
  'pk = media_id.split("_", 1)[0]',
  'if not pk:',
  '    raise RuntimeError("O oEmbed do Instagram nao retornou media_id.")',
  '',
  'media_info_url = f"https://www.instagram.com/api/v1/media/{pk}/info/"',
  'media_info = fetch_json(',
  '    media_info_url,',
  '    {',
  `        "X-IG-App-ID": "${INSTAGRAM_APP_ID}",`,
  '        "X-Requested-With": "XMLHttpRequest",',
  '        "Referer": source_url,',
  '    },',
  ')',
  '',
  'image_urls = []',
  'video_urls = []',
  'audio_urls = []',
  'seen_images = set()',
  'seen_videos = set()',
  'seen_audio = set()',
  'audio_start_time_in_ms = None',
  'audio_overlap_duration_in_ms = None',
  '',
  'def add_url(collection, seen, value):',
  '    if isinstance(value, str) and value and value not in seen:',
  '        seen.add(value)',
  '        collection.append(value)',
  '',
  'def pick_best_candidate_url(candidates):',
  '    best_url = None',
  '    best_score = -1',
  '    for candidate in candidates or []:',
  '        if not isinstance(candidate, dict):',
  '            continue',
  '        url = candidate.get("url")',
  '        if not isinstance(url, str) or not url:',
  '            continue',
  '        width = int(candidate.get("width") or 0)',
  '        height = int(candidate.get("height") or 0)',
  '        score = width * height',
  '        if score > best_score:',
  '            best_score = score',
  '            best_url = url',
  '    return best_url',
  '',
  'def collect_music_audio(item):',
  '    music_asset_info = (((item.get("music_metadata") or {}).get("music_info") or {}).get("music_asset_info") or {})',
  '    for key in ("fast_start_progressive_download_url", "progressive_download_url", "web_30s_preview_download_url", "reactive_audio_download_url"):',
  '        add_url(audio_urls, seen_audio, music_asset_info.get(key))',
  '    music_consumption_info = (((item.get("music_metadata") or {}).get("music_info") or {}).get("music_consumption_info") or {})',
  '    global audio_start_time_in_ms, audio_overlap_duration_in_ms',
  '    if audio_start_time_in_ms is None and music_consumption_info.get("audio_asset_start_time_in_ms") is not None:',
  '        audio_start_time_in_ms = music_consumption_info.get("audio_asset_start_time_in_ms")',
  '    if audio_overlap_duration_in_ms is None and music_consumption_info.get("overlap_duration_in_ms") is not None:',
  '        audio_overlap_duration_in_ms = music_consumption_info.get("overlap_duration_in_ms")',
  '    original_sound_info = item.get("original_sound_info") or {}',
  '    for key in ("fast_start_progressive_download_url", "progressive_download_url", "audio_download_url"):',
  '        add_url(audio_urls, seen_audio, original_sound_info.get(key))',
  '    audio_asset_info = original_sound_info.get("audio_asset_info") or {}',
  '    for key in ("fast_start_progressive_download_url", "progressive_download_url"):',
  '        add_url(audio_urls, seen_audio, audio_asset_info.get(key))',
  '',
  'def collect_item(item):',
  '    carousel_media = item.get("carousel_media") or []',
  '    if carousel_media:',
  '        collect_music_audio(item)',
  '        for child in carousel_media:',
  '            collect_item(child)',
  '        return',
  '    image_versions = (item.get("image_versions2") or {}).get("candidates") or []',
  '    add_url(image_urls, seen_images, pick_best_candidate_url(image_versions))',
  '    for candidate in item.get("video_versions") or []:',
  '        add_url(video_urls, seen_videos, candidate.get("url"))',
  '    collect_music_audio(item)',
  '',
  'for media_item in media_info.get("items") or []:',
  '    collect_item(media_item)',
  '',
  'caption = ""',
  'for media_item in media_info.get("items") or []:',
  '    caption_data = media_item.get("caption") or {}',
  '    caption = str(caption_data.get("text") or "").strip()',
  '    if caption:',
  '        break',
  'title = caption[:120] if caption else ""',
  'if not title:',
  '    title = str(oembed_data.get("author_name") or oembed_data.get("title") or "instagram_media")',
  '',
  'print(json.dumps({',
  '    "title": title,',
  '    "image_urls": image_urls,',
  '    "video_urls": video_urls,',
  '    "audio_urls": audio_urls,',
  '    "audio_start_time_in_ms": audio_start_time_in_ms,',
  '    "audio_overlap_duration_in_ms": audio_overlap_duration_in_ms,',
  '}))',
].join('\n');
const silentLogger = pino({ level: 'silent' });
const SUPPRESSED_CONSOLE_PREFIXES = [
  'Closing session:',
  'Opening session:',
  'Removing old closed session:',
  'Closing open session in favor of incoming prekey bundle',
  'Session already closed',
  'Session already open',
  'Decrypted message with closed session.',
];

const DOWNLOAD_PROFILES = [
  {
    label: 'max',
    format: 'bv*+ba/b',
    formatSort: 'res,fps,br',
    youtubeFormat: 'bv*+ba/b',
  },
  {
    label: '480p',
    format: 'bv*[height<=480]+ba/b[height<=480]',
    formatSort: 'res,fps,br',
    youtubeFormat: 'bv*[height<=480]+ba[abr<=70]/bv*[height<=480]+worstaudio/b[height<=480]',
  },
  {
    label: '360p',
    format: 'bv*[height<=360]+ba/b[height<=360]',
    formatSort: 'res,fps,br',
    youtubeFormat: 'bv*[height<=360]+ba[abr<=70]/bv*[height<=360]+worstaudio/b[height<=360]',
  },
  {
    label: '240p',
    format: 'bv*[height<=240]+ba/b[height<=240]',
    formatSort: 'res,fps,br',
    youtubeFormat: 'bv*[height<=240]+ba[abr<=70]/bv*[height<=240]+worstaudio/b[height<=240]',
  },
  {
    label: '144p',
    format: 'bv*[height<=144]+ba/b[height<=144]',
    formatSort: 'res,fps,br',
    youtubeFormat: 'bv*[height<=144]+ba[abr<=70]/bv*[height<=144]+worstaudio/b[height<=144]',
  },
];

let currentSocket = null;
let reconnectAttempt = 0;
let reconnectTimer = null;
let connectInFlight = false;
let currentSocketOpen = false;
let flushLogsTimer = null;
let tempCleanupTimer = null;
let historyBackfillBootstrapTimer = null;
const senderRateState = new Map();
const senderQueues = new Map();
const pendingStickerCollections = new Map();
const copilotSessionState = new Map();
const chatHistoryState = new Map();
const historyBackfillState = new Map();
let chatHistoryPersistTimer = null;
const readySenderIds = [];
const readySenderSet = new Set();
const runningSenderCounts = new Map();
let activeGlobalWorkers = 0;
let totalQueuedJobs = 0;
let copilotClient = null;
let copilotClientStartPromise = null;
let copilotResolvedModelId = null;
let copilotModelLookupPromise = null;
let transcriptionRuntimePromise = null;
let transcriberPipeline = null;
let transcriberPipelinePromise = null;

function log(level, message, extra = null) {
  const prefix = `${new Date().toISOString()} [video-bot] [${level.toUpperCase()}]`;
  const safeMessage = sanitizeLogMessage(message);
  if (extra) {
    console.log(prefix, safeMessage, sanitizeLogExtra(extra));
    return;
  }

  console.log(prefix, safeMessage);
}

function previewJarvisLogText(text, maxChars = 220) {
  return normalizeAskText(String(text || ''), maxChars);
}

function getTranscriptionBootstrapCandidates() {
  if (process.platform === 'win32') {
    return [
      { command: 'py', args: ['-3'] },
      { command: 'python', args: [] },
    ];
  }

  return [
    { command: 'python3', args: [] },
    { command: 'python', args: [] },
  ];
}

function resolveTranscriptionBootstrapPython() {
  for (const candidate of getTranscriptionBootstrapCandidates()) {
    try {
      const probe = spawnSync(candidate.command, [...candidate.args, '--version'], {
        stdio: 'ignore',
      });
      if (probe.status === 0) {
        return candidate;
      }
    } catch {}
  }

  return null;
}

async function ensureTranscriptionRuntime() {
  if (transcriptionRuntimePromise) {
    return await transcriptionRuntimePromise;
  }

  transcriptionRuntimePromise = (async () => {
    if (!fs.existsSync(TRANSCRIPTION_SCRIPT_PATH)) {
      throw new Error('Script local de transcricao nao encontrado.');
    }

    const bootstrap = resolveTranscriptionBootstrapPython();
    if (!bootstrap && !fs.existsSync(TRANSCRIPTION_PYTHON_BIN)) {
      throw new Error('Python nao encontrado para preparar a transcricao local.');
    }

    if (!fs.existsSync(TRANSCRIPTION_PYTHON_BIN)) {
      await runCommand(bootstrap.command, [...bootstrap.args, '-m', 'venv', TRANSCRIPTION_VENV_DIR], 2 * 60 * 1000);
    }

    const importCheck = await runCommand(
      TRANSCRIPTION_PYTHON_BIN,
      ['-c', 'import faster_whisper'],
      30 * 1000,
    ).then(() => true).catch(() => false);

    if (!importCheck) {
      await runCommand(TRANSCRIPTION_PYTHON_BIN, ['-m', 'pip', 'install', '--upgrade', 'pip'], 4 * 60 * 1000, {
        env: {
          PIP_DISABLE_PIP_VERSION_CHECK: '1',
        },
      });
    await runCommand(TRANSCRIPTION_PYTHON_BIN, ['-m', 'pip', 'install', 'faster-whisper==1.1.1', 'requests'], 12 * 60 * 1000, {
        env: {
          PIP_DISABLE_PIP_VERSION_CHECK: '1',
          HF_HOME: TRANSCRIPTION_CACHE_DIR,
          XDG_CACHE_HOME: TRANSCRIPTION_CACHE_DIR,
        },
      });
    }

    return {
      pythonBin: TRANSCRIPTION_PYTHON_BIN,
    };
  })().catch((error) => {
    transcriptionRuntimePromise = null;
    throw error;
  });

  return await transcriptionRuntimePromise;
}

function ensureBinary(command, args, label) {
  const result = spawnSync(command, args, { encoding: 'utf8' });
  if (result.error) {
    throw new Error(`${label} não encontrado no PATH. Rode ./setup.sh antes de iniciar o bot.`);
  }

  if (result.status !== 0) {
    throw new Error(`${label} retornou erro ao validar a instalação.`);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeUrl(rawUrl) {
  return rawUrl.replace(/[)\]}>,.;!?]+$/g, '');
}

function getParsedUrl(rawUrl) {
  try {
    return new URL(rawUrl);
  } catch {
    return null;
  }
}

function getNormalizedHost(rawUrl) {
  const parsed = rawUrl instanceof URL ? rawUrl : getParsedUrl(rawUrl);
  return parsed?.hostname.replace(/^www\./i, '').toLowerCase() || '';
}

function isYouTubeHost(host) {
  return host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com');
}

function isInstagramHost(host) {
  return host === 'instagram.com' || host.endsWith('.instagram.com');
}

function isTikTokShortHost(host) {
  return host === 'vm.tiktok.com' || host === 'vt.tiktok.com';
}

function isTikTokHost(host) {
  return host === 'tiktok.com' || host.endsWith('.tiktok.com') || isTikTokShortHost(host);
}

function isXHost(host) {
  return host === 'x.com' || host.endsWith('.x.com');
}

function isTwitterHost(host) {
  return host === 'twitter.com' || host.endsWith('.twitter.com');
}

function isXOrTwitterHost(host) {
  return isXHost(host) || isTwitterHost(host);
}

function shouldAbortInstagramYtDlpRetries(url, error) {
  if (!isInstagramHost(getNormalizedHost(url))) {
    return false;
  }

  const normalizedMessage = String(error?.message || '').toLowerCase();
  return (
    normalizedMessage.includes('rate-limit reached') ||
    normalizedMessage.includes('http error 429') ||
    normalizedMessage.includes('too many requests') ||
    normalizedMessage.includes('login required') ||
    normalizedMessage.includes('requested content is not available')
  );
}

function isResolvableShortUrl(rawUrl) {
  if (isShareGoogleUrl(rawUrl)) {
    return true;
  }

  const host = getNormalizedHost(rawUrl);
  return host === 't.co' || isTikTokShortHost(host);
}

function shouldRetryWithoutCookies(rawUrl) {
  const host = getNormalizedHost(rawUrl);
  return isInstagramHost(host) || isTikTokHost(host) || isXOrTwitterHost(host);
}

function getCookieDescription(cookieFile) {
  if (!cookieFile) {
    return 'sem cookies';
  }

  const baseName = path.basename(cookieFile).toLowerCase();
  if (baseName === 'cookies.txt') {
    return 'cookies genéricos';
  }

  return `cookies ${baseName}`;
}

function isTemporaryDownloadArtifact(filePath) {
  const baseName = path.basename(filePath).toLowerCase();
  return (
    baseName.endsWith('.part') ||
    baseName.endsWith('.ytdl') ||
    baseName.endsWith('.aria2') ||
    baseName.endsWith('.tmp') ||
    baseName.endsWith('.temp') ||
    /\.f\d+\./i.test(baseName)
  );
}

function getFormatQueryExtension(parsedUrl) {
  const format = String(parsedUrl?.searchParams.get('format') || '').trim().toLowerCase();
  switch (format) {
    case 'jpg':
    case 'jpeg':
      return '.jpg';
    case 'png':
      return '.png';
    case 'webp':
      return '.webp';
    case 'mp4':
      return '.mp4';
    default:
      return '';
  }
}

function buildFetchHeaders(referer = null) {
  if (!referer) {
    return DEFAULT_FETCH_HEADERS;
  }

  return {
    ...DEFAULT_FETCH_HEADERS,
    referer,
  };
}

function normalizeAskText(text, maxChars = ASK_MAX_PROMPT_CHARS) {
  const normalized = String(text || '').replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxChars) {
    return normalized;
  }

  return `${normalized.slice(0, Math.max(0, maxChars - 3)).trim()}...`;
}

function looksLikeEnvironmentInspectionPrompt(text) {
  const normalized = String(text || '').trim();
  if (!normalized) {
    return false;
  }

  if (!ASK_ENVIRONMENT_OBJECT_REGEX.test(normalized)) {
    return false;
  }

  return ASK_ENVIRONMENT_CONTEXT_REGEX.test(normalized) || /\b(o que tem|mostra|listar|lista|abre|le|l[eê]|olha|ve|v[eê]|confere|checa|inspeciona)\b/i.test(normalized);
}

function looksLikeCopilotPlanningLeak(text) {
  const normalized = String(text || '').trim();
  if (!normalized) {
    return false;
  }

  return /(?:chamando ferramentas|executando comando|vou (?:listar|ler|abrir|inspecionar|consultar|buscar|reportar|mostrar)|listando (?:os|as|o|a)|mostrando o package\.json|reportar intencao|reporting intent)/i.test(normalized);
}

function sanitizeCopilotAnswer(text) {
  let normalized = String(text || '').trim();
  if (!normalized) {
    return '';
  }

  const bannedSentencePatterns = [
    /sou o github copilot cli[^.?!]*[.?!]?\s*/gi,
    /powered by[^.?!]*[.?!]?\s*/gi,
    /\(?model id:[^)]+\)?/gi,
    /posso inspecionar o reposit[oó]rio[^.?!]*[.?!]?\s*/gi,
    /posso rodar comandos[^.?!]*[.?!]?\s*/gi,
    /posso editar arquivos[^.?!]*[.?!]?\s*/gi,
    /posso acessar o servidor[^.?!]*[.?!]?\s*/gi,
    /quer que eu rode algo no reposit[oó]rio[^.?!]*[.?!]?\s*/gi,
    /\b(?:quer que eu|posso|consigo)\b[^.?!]*(?:reposit[oó]rio|arquivo|arquivos|servidor|terminal|comando|comandos|log|logs|pasta|pastas)[^.?!]*[.?!]?\s*/gi,
    /estou no diret[oó]rio[^.?!]*[.?!]?\s*/gi,
    /quer que eu fa[çc]a o que aqui no projeto[^.?!]*[.?!]?\s*/gi,
    /aqui no projeto[^.?!]*[.?!]?\s*/gi,
    /exemplos:[^.?!]*(?:arquivo|arquivos|teste|testes|c[oó]digo|codigo|revisar)[^.?!]*[.?!]?\s*/gi,
    /\/tmp\/whatsapp-video-bot[^.?!]*[.?!]?\s*/gi,
  ];

  for (const pattern of bannedSentencePatterns) {
    normalized = normalized.replace(pattern, ' ');
  }

  normalized = normalized.replace(/\s{2,}/g, ' ').trim();
  return normalized;
}

function shouldUseLastHourChatContext(prompt) {
  const normalized = normalizeAskText(prompt).toLowerCase();
  if (!normalized) {
    return false;
  }

  return /(?:ultima|última)\s+hora|ultim[oa]s?\s+60\s*(?:min|minutos?)|na ultima hora|na última hora/.test(normalized);
}

function shouldUseExpandedChatContext(prompt) {
  const normalized = normalizeAskText(prompt).toLowerCase();
  if (!normalized) {
    return false;
  }

  return shouldUseLastHourChatContext(normalized)
    || /\b(conversa|chat|historico|hist[oó]rico|contexto|mensagens?)\b/.test(normalized);
}

function formatChatHistoryTimestamp(timestampMs) {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestampMs));
  } catch {
    return new Date(timestampMs).toISOString();
  }
}

function formatChatHistoryRangeTimestamp(timestampMs) {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestampMs));
  } catch {
    return new Date(timestampMs).toISOString();
  }
}

function formatJarvisHistoryEntryForPrompt(entry) {
  if (!entry) {
    return '';
  }

  const prefix = `[${formatChatHistoryTimestamp(entry.timestampMs)}] ${entry.senderLabel}:`;
  const normalizedText = normalizeAskText(entry.text || '', 900);
  const normalizedTranscript = normalizeAskText(entry.transcriptText || '', 1400);

  if (entry.kind === 'audio') {
    if (normalizedTranscript) {
      return `${prefix} [audio transcrito] ${normalizedTranscript}`;
    }

    return normalizedText
      ? `${prefix} [audio enviado] ${normalizedText}`
      : `${prefix} [audio enviado, sem transcricao pronta]`;
  }

  if (entry.kind === 'video') {
    if (normalizedTranscript && normalizedText) {
      return `${prefix} [video] legenda: "${normalizedText}" | audio: "${normalizedTranscript}"`;
    }

    if (normalizedTranscript) {
      return `${prefix} [video com audio transcrito] ${normalizedTranscript}`;
    }

    if (normalizedText) {
      return `${prefix} [video] legenda: "${normalizedText}"`;
    }

    return `${prefix} [video enviado, sem descricao visual]`;
  }

  if (entry.kind === 'image') {
    return normalizedText
      ? `${prefix} [imagem] legenda: "${normalizedText}"`
      : `${prefix} [imagem enviada, sem descricao visual]`;
  }

  if (entry.kind === 'gif') {
    return `${prefix} [gif enviado]`;
  }

  if (entry.kind === 'sticker') {
    return `${prefix} [figurinha enviada]`;
  }

  if (entry.kind === 'document') {
    return normalizedText
      ? `${prefix} [documento] ${normalizedText}`
      : `${prefix} [documento enviado]`;
  }

  if (normalizedText) {
    return `${prefix} ${normalizedText}`;
  }

  return `${prefix} [mensagem sem texto legivel]`;
}

function joinHistoryLinesWithinLimit(lines, maxChars = ASK_HISTORY_MAX_CONTEXT_CHARS) {
  const accepted = [];
  let totalChars = 0;

  for (const line of lines) {
    if (!line) {
      continue;
    }

    const projected = totalChars + line.length + 1;
    if (accepted.length > 0 && projected > maxChars) {
      break;
    }

    accepted.push(line);
    totalChars = projected;
  }

  return accepted.join('\n');
}

async function enrichHistoryEntriesForJarvisContext(socket, entries) {
  const seen = new Set();
  const enrichedEntries = [];
  let transcribedCount = 0;
  let transcribedDurationSeconds = 0;

  for (const entry of entries) {
    if (!entry?.id || seen.has(entry.id)) {
      continue;
    }

    seen.add(entry.id);
    if (shouldAttemptHistoryTranscription(entry)) {
      const nextDuration = getNumericValue(entry.mediaDescriptor?.durationSeconds) || 0;
      const canTranscribe =
        transcribedCount < TRANSCRIPTION_MAX_ITEMS_PER_CONTEXT &&
        (transcribedDurationSeconds + nextDuration) <= TRANSCRIPTION_MAX_TOTAL_DURATION_SECONDS;

      if (canTranscribe) {
        enrichedEntries.push(await ensureHistoryEntryTranscript(socket, entry));
        transcribedCount += 1;
        transcribedDurationSeconds += nextDuration;
        continue;
      }
    }

    if (entry?.transcriptStatus === 'pending' && entry?.mediaDescriptor) {
      enrichedEntries.push({
        ...entry,
        transcriptStatus: 'skipped',
        transcriptionError: 'Contexto de mídia grande demais para transcrever tudo nessa rodada.',
      });
      continue;
    }

    enrichedEntries.push(entry);
  }

  return enrichedEntries;
}

async function buildAskConversationContext(task) {
  const now = task.createdAt || Date.now();
  pruneChatHistoryState(now);

  const prompt = normalizeAskText(task.prompt);
  const requestedWindowMs = parseRequestedHistoryWindowMs(prompt);
  const useLastHour = requestedWindowMs === CHAT_HISTORY_SUMMARY_WINDOW_MS;
  const useExpanded = true;
  const historyEntries = (chatHistoryState.get(task.jid) || [])
    .filter((entry) => !entry.isBotCommand && entry.id !== task.message?.key?.id);

  const effectiveWindowMs = requestedWindowMs > CHAT_HISTORY_DEFAULT_WINDOW_MS
    ? requestedWindowMs
    : CHAT_HISTORY_DEFAULT_WINDOW_MS;
  const recentLimit = requestedWindowMs > CHAT_HISTORY_DEFAULT_WINDOW_MS
    ? ASK_HISTORY_SUMMARY_MESSAGE_LIMIT
    : ASK_HISTORY_DEFAULT_MESSAGE_LIMIT;

  const recentEntries = historyEntries
    .filter((entry) => now - entry.timestampMs <= effectiveWindowMs)
    .slice(-recentLimit);

  let quotedEntry = task.replyTarget?.quotedMessageId
    ? findChatHistoryEntry(task.jid, task.replyTarget.quotedMessageId)
    : null;

  if (!quotedEntry && task.replyTarget?.quotedMessage) {
    quotedEntry = {
      id: task.replyTarget.quotedMessageId || createJobId(),
      jid: task.jid,
      senderId: task.replyTarget?.quotedParticipantJid || 'quoted-user',
      senderLabel: task.replyTarget?.quotedParticipantLabel || getSenderLabelFromId(task.replyTarget?.quotedParticipantJid || ''),
      timestampMs: now,
      kind: getMessageHistoryKind(task.replyTarget.quotedMessage),
      text: extractHistoryText(task.replyTarget.quotedMessage.message),
      mentionedJids: [],
      quotedMessageId: null,
      message: task.replyTarget.quotedMessage,
      isBotCommand: false,
      transcriptStatus: extractTranscribableMediaDescriptor(task.replyTarget.quotedMessage.message) ? 'pending' : 'not_applicable',
      transcriptText: '',
      transcriptionError: '',
      mediaDescriptor: extractTranscribableMediaDescriptor(task.replyTarget.quotedMessage.message),
    };
  }

  const targetSenderId =
    task.replyTarget?.mentionJid ||
    task.replyTarget?.quotedParticipantJid ||
    quotedEntry?.senderId ||
    '';

  const targetEntries = targetSenderId
    ? historyEntries
      .filter((entry) => entry.senderId === targetSenderId && now - entry.timestampMs <= CHAT_HISTORY_SUMMARY_WINDOW_MS)
      .slice(-ASK_HISTORY_TARGETED_MESSAGE_LIMIT)
    : [];

  const entriesToEnrich = [
    ...(quotedEntry ? [quotedEntry] : []),
    ...targetEntries,
    ...recentEntries,
  ];
  const enrichedEntries = await enrichHistoryEntriesForJarvisContext(task.socket, entriesToEnrich);
  const enrichedById = new Map(enrichedEntries.map((entry) => [entry.id, entry]));

  const resolvedQuotedEntry = quotedEntry ? (enrichedById.get(quotedEntry.id) || quotedEntry) : null;
  const resolvedTargetEntries = targetEntries.map((entry) => enrichedById.get(entry.id) || entry);
  const resolvedRecentEntries = recentEntries.map((entry) => enrichedById.get(entry.id) || entry);
  const earliestHistoryEntry = historyEntries[0] || null;
  const latestHistoryEntry = historyEntries[historyEntries.length - 1] || null;
  const availableHistoryNote = earliestHistoryEntry && latestHistoryEntry
    ? `Historico salvo disponivel neste chat vai de ${formatChatHistoryRangeTimestamp(earliestHistoryEntry.timestampMs)} ate ${formatChatHistoryRangeTimestamp(latestHistoryEntry.timestampMs)}.`
    : 'Nao ha historico salvo suficiente neste chat alem da mensagem atual.';

  return {
    useLastHour,
    useExpanded,
    historyWindowLabel: formatRequestedHistoryWindowLabel(effectiveWindowMs),
    availableHistoryNote,
    quotedEntryText: resolvedQuotedEntry ? formatJarvisHistoryEntryForPrompt(resolvedQuotedEntry) : '',
    targetHistoryText: joinHistoryLinesWithinLimit(
      resolvedTargetEntries
        .filter((entry) => !resolvedQuotedEntry || entry.id !== resolvedQuotedEntry.id)
        .map((entry) => formatJarvisHistoryEntryForPrompt(entry)),
      Math.floor(ASK_HISTORY_MAX_CONTEXT_CHARS * 0.4),
    ),
    recentHistoryText: joinHistoryLinesWithinLimit(
      resolvedRecentEntries.map((entry) => formatJarvisHistoryEntryForPrompt(entry)),
    ),
  };
}

function buildAskPrompt(prompt, replyTarget = null, conversationContext = null) {
  const normalizedPrompt = normalizeAskText(prompt);
  const contextParts = [];

  if (replyTarget) {
    contextParts.push(
      'Contexto extra:',
      'voce esta respondendo diretamente uma pessoa marcada numa conversa de WhatsApp.',
      'Fale com ela em segunda pessoa, sem explicar bastidores.',
    );

    if (conversationContext?.quotedEntryText) {
      contextParts.push(`Mensagem marcada agora:\n${conversationContext.quotedEntryText}`);
    } else if (replyTarget.quotedText) {
      contextParts.push(`Mensagem marcada agora: "${replyTarget.quotedText}"`);
    }

    if (conversationContext?.targetHistoryText) {
      contextParts.push(`Mensagens recentes dessa pessoa na ultima hora:\n${conversationContext.targetHistoryText}`);
    }
  }

  if (conversationContext?.availableHistoryNote) {
    contextParts.push(conversationContext.availableHistoryNote);
  }

  if (conversationContext?.useExpanded && conversationContext.recentHistoryText) {
    const historyLabel = conversationContext.historyWindowLabel
      ? `Mensagens recentes do chat ${conversationContext.historyWindowLabel}:`
      : (conversationContext.useLastHour
        ? 'Mensagens recentes do chat na ultima hora:'
        : 'Mensagens recentes do chat para contexto:');
    contextParts.push(`${historyLabel}\n${conversationContext.recentHistoryText}`);
  }

  contextParts.push(`Pedido do usuario que te chamou: "${normalizedPrompt}"`);
  return contextParts.join('\n\n');
}

function buildAskReplyText(text, replyTarget = null) {
  const normalized = String(text || '').trim();
  if (!normalized || !replyTarget?.mentionLabel) {
    return normalized;
  }

  const startsWithMention = normalized.toLowerCase().startsWith(replyTarget.mentionLabel.toLowerCase());
  if (startsWithMention) {
    return normalized;
  }

  return `${replyTarget.mentionLabel} ${normalized}`;
}

function splitTextForWhatsApp(text, maxChars = ASK_MAX_RESPONSE_CHARS) {
  const normalized = String(text || '').trim();
  if (!normalized) {
    return [];
  }

  const parts = [];
  let remaining = normalized;

  while (remaining.length > maxChars) {
    let splitIndex = remaining.lastIndexOf('\n', maxChars);
    if (splitIndex < Math.floor(maxChars * 0.5)) {
      splitIndex = remaining.lastIndexOf(' ', maxChars);
    }

    if (splitIndex < Math.floor(maxChars * 0.5)) {
      splitIndex = maxChars;
    }

    parts.push(remaining.slice(0, splitIndex).trim());
    remaining = remaining.slice(splitIndex).trim();
  }

  if (remaining) {
    parts.push(remaining);
  }

  return parts.filter(Boolean);
}

function getAskConversationKey(senderId, jid) {
  return `${senderId}:${jid}`;
}

function normalizeModelSearchString(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function resolveCopilotCliPath() {
  const candidates = [
    COPILOT_CLI_PATH,
    path.join(APP_DIR, 'node_modules', '.bin', process.platform === 'win32' ? 'copilot.cmd' : 'copilot'),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return 'copilot';
}

function chooseCopilotModelId(models) {
  const candidates = Array.isArray(models) ? models : [];
  if (COPILOT_MODEL) {
    return COPILOT_MODEL;
  }

  if (candidates.length === 0) {
    return COPILOT_FALLBACK_MODEL_ID;
  }

  const exactId = candidates.find((model) => String(model?.id || '').toLowerCase() === COPILOT_FALLBACK_MODEL_ID);
  if (exactId?.id) {
    return exactId.id;
  }

  const hint = normalizeModelSearchString(COPILOT_MODEL_HINT);
  for (const model of candidates) {
    const id = String(model?.id || '').trim();
    const name = String(model?.name || '').trim();
    const haystack = normalizeModelSearchString(`${id} ${name}`);
    if (haystack.includes(hint) && id) {
      return id;
    }
  }

  return COPILOT_FALLBACK_MODEL_ID;
}

function denyCopilotToolUse() {
  return { kind: 'denied-interactively-by-user' };
}

async function ensureCopilotClient(forceRestart = false) {
  if (copilotClient && !forceRestart) {
    return copilotClient;
  }

  if (forceRestart && copilotClient) {
    try {
      await copilotClient.stop();
    } catch {}

    copilotClient = null;
  }

  if (!copilotClientStartPromise) {
    copilotClientStartPromise = (async () => {
      const client = new CopilotClient({
        cliPath: resolveCopilotCliPath(),
        githubToken: COPILOT_GITHUB_TOKEN || undefined,
        useLoggedInUser: !COPILOT_GITHUB_TOKEN,
        logLevel: 'error',
      });

      await client.start();
      const authStatus = await client.getAuthStatus().catch(() => null);
      if (!authStatus?.isAuthenticated) {
        const error = new Error(authStatus?.statusMessage || 'Copilot CLI nao autenticado.');
        error.askUserMessage = ASK_NOT_CONFIGURED_MESSAGE;
        try {
          await client.stop();
        } catch {}
        throw error;
      }

      copilotClient = client;
      return client;
    })().finally(() => {
      copilotClientStartPromise = null;
    });
  }

  return await copilotClientStartPromise;
}

async function resolveCopilotModelId(forceRefresh = false) {
  if (COPILOT_MODEL) {
    copilotResolvedModelId = COPILOT_MODEL;
    return copilotResolvedModelId;
  }

  if (copilotResolvedModelId && !forceRefresh) {
    return copilotResolvedModelId;
  }

  if (!copilotModelLookupPromise || forceRefresh) {
    copilotModelLookupPromise = (async () => {
      const client = await ensureCopilotClient();
      const models = await client.listModels();
      const resolved = chooseCopilotModelId(models);
      copilotResolvedModelId = resolved;
      return resolved;
    })().finally(() => {
      copilotModelLookupPromise = null;
    });
  }

  return await copilotModelLookupPromise;
}

async function disconnectCopilotSessionEntry(entry) {
  if (!entry?.session) {
    return;
  }

  try {
    await entry.session.disconnect();
  } catch {}
}

async function pruneCopilotSessions(now = Date.now()) {
  for (const [conversationKey, entry] of copilotSessionState.entries()) {
    if (now - (entry.lastUsedAt || 0) <= ASK_CONTEXT_RETENTION_MS) {
      continue;
    }

    copilotSessionState.delete(conversationKey);
    await disconnectCopilotSessionEntry(entry);
  }
}

async function resetCopilotSession(senderId, jid) {
  const conversationKey = getAskConversationKey(senderId, jid);
  const entry = copilotSessionState.get(conversationKey);
  if (!entry) {
    return;
  }

  copilotSessionState.delete(conversationKey);
  await disconnectCopilotSessionEntry(entry);
}

async function stopCopilotClient() {
  const entries = [...copilotSessionState.values()];
  copilotSessionState.clear();

  for (const entry of entries) {
    await disconnectCopilotSessionEntry(entry);
  }

  if (!copilotClient) {
    return;
  }

  const client = copilotClient;
  copilotClient = null;
  copilotResolvedModelId = null;
  copilotModelLookupPromise = null;

  try {
    await client.stop();
  } catch {}
}

async function getOrCreateCopilotSession(senderId, jid, forceFresh = false) {
  const now = Date.now();
  await pruneCopilotSessions(now);

  if (forceFresh) {
    await resetCopilotSession(senderId, jid);
  }

  const conversationKey = getAskConversationKey(senderId, jid);
  let entry = copilotSessionState.get(conversationKey);
  if (entry?.session) {
    entry.lastUsedAt = now;
    return entry;
  }

  const client = await ensureCopilotClient();
  const model = await resolveCopilotModelId();
  const session = await client.createSession({
    model,
    tools: [],
    availableTools: [],
    onPermissionRequest: denyCopilotToolUse,
    systemMessage: {
      append: ASK_SYSTEM_PROMPT,
    },
    workingDirectory: TEMP_ROOT_DIR,
  });

  entry = {
    model,
    session,
    lastUsedAt: now,
  };
  copilotSessionState.set(conversationKey, entry);
  return entry;
}

function extractCopilotAssistantText(responseEvent) {
  const toolRequests = Array.isArray(responseEvent?.data?.toolRequests) ? responseEvent.data.toolRequests : [];
  if (toolRequests.length > 0) {
    const error = new Error('A resposta da IA tentou usar ferramentas.');
    error.askUserMessage = ASK_TEXT_ONLY_MESSAGE;
    error.askDoNotRetry = true;
    throw error;
  }

  const answer = sanitizeCopilotAnswer(responseEvent?.data?.content || '');
  if (!answer) {
    throw new Error('A resposta da IA veio vazia.');
  }

  if (looksLikeCopilotPlanningLeak(answer)) {
    const error = new Error('A resposta da IA veio com texto interno de execucao.');
    error.askUserMessage = ASK_TEXT_ONLY_MESSAGE;
    error.askDoNotRetry = true;
    throw error;
  }

  return answer;
}

function decorateCopilotAskError(error) {
  const message = String(error?.message || '').toLowerCase();
  if (
    message.includes('not authenticated') ||
    message.includes('authenticate') ||
    message.includes('login') ||
    message.includes('copilot cli nao autenticado')
  ) {
    error.askUserMessage = ASK_NOT_CONFIGURED_MESSAGE;
  } else if (message.includes('enoent') || message.includes('spawn copilot') || message.includes('copilot not found')) {
    error.askUserMessage = ASK_NOT_CONFIGURED_MESSAGE;
  } else if (message.includes('rate limit') || message.includes('429')) {
    error.askUserMessage = ASK_RATE_LIMIT_MESSAGE;
  }

  return error;
}

async function callCopilotChat(senderId, jid, prompt, replyTarget = null, conversationContext = null, retryFresh = true) {
  const normalizedPrompt = normalizeAskText(prompt);
  if (!normalizedPrompt) {
    const error = new Error('Prompt vazio.');
    error.askUserMessage = ASK_USAGE_MESSAGE;
    error.askDoNotRetry = true;
    throw error;
  }

  if (looksLikeEnvironmentInspectionPrompt(normalizedPrompt)) {
    return {
      model: 'guardrail',
      text: ASK_ENVIRONMENT_UNAVAILABLE_MESSAGE,
    };
  }

  const effectivePrompt = buildAskPrompt(normalizedPrompt, replyTarget, conversationContext);

  try {
    const entry = await getOrCreateCopilotSession(senderId, jid);
    const response = await entry.session.sendAndWait(
      { prompt: effectivePrompt, mode: 'immediate' },
      ASK_REQUEST_TIMEOUT_MS,
    );

    entry.lastUsedAt = Date.now();
    return {
      model: entry.model,
      text: extractCopilotAssistantText(response),
    };
  } catch (error) {
    if (retryFresh && !error?.askDoNotRetry) {
      await resetCopilotSession(senderId, jid);
      await stopCopilotClient();
      return await callCopilotChat(senderId, jid, prompt, replyTarget, conversationContext, false);
    }

    throw decorateCopilotAskError(error);
  }
}

function buildAskErrorMessage(error) {
  if (error?.askUserMessage) {
    return error.askUserMessage;
  }

  return ASK_ERROR_MESSAGE;
}

function extractXStatusId(rawUrl) {
  const parsed = getParsedUrl(rawUrl);
  if (!parsed) {
    return '';
  }

  const host = getNormalizedHost(parsed);
  if (!isXOrTwitterHost(host)) {
    return '';
  }

  const match = parsed.pathname.match(/\/status\/(\d+)/i);
  return match?.[1] || '';
}

function extractXPhotoIndex(rawUrl) {
  const parsed = getParsedUrl(rawUrl);
  if (!parsed) {
    return null;
  }

  const match = parsed.pathname.match(/\/photo\/(\d+)/i);
  if (!match) {
    return null;
  }

  const index = Number.parseInt(match[1], 10);
  return Number.isFinite(index) && index > 0 ? index - 1 : null;
}

function redactUrlForLogs(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const host = getNormalizedHost(parsed);
    const pathnameSegments = parsed.pathname.split('/').filter(Boolean);
    let platform = host;
    let identifier = '';

    if (host === 'youtu.be') {
      platform = 'youtube';
      identifier = pathnameSegments[0] || '';
    } else if (isYouTubeHost(host)) {
      platform = 'youtube';
      identifier =
        parsed.searchParams.get('v') ||
        pathnameSegments[1] ||
        pathnameSegments[pathnameSegments.length - 1] ||
        '';
    } else if (isInstagramHost(host)) {
      platform = 'instagram';
      identifier = pathnameSegments[1] || '';
    } else if (isTikTokHost(host)) {
      platform = 'tiktok';
      identifier = pathnameSegments[pathnameSegments.length - 1] || '';
    } else if (isXOrTwitterHost(host)) {
      platform = host.includes('twitter') ? 'twitter' : 'x';
      const statusIndex = pathnameSegments.findIndex((segment) => segment === 'status');
      identifier = statusIndex >= 0 ? pathnameSegments[statusIndex + 1] || '' : pathnameSegments[pathnameSegments.length - 1] || '';
    }

    return identifier ? `${platform}:${identifier}` : platform;
  } catch {
    return 'url';
  }
}

function sanitizeLogMessage(message) {
  if (!message) {
    return '';
  }

  return String(message)
    .replace(/\r?\n+/g, ' | ')
    .replace(URL_REGEX, (match) => redactUrlForLogs(normalizeUrl(match)))
    .replace(/\bgithub_pat_[A-Za-z0-9_]+\b/g, '[github-token]')
    .replace(/\bgh[pousr]_[A-Za-z0-9]+\b/gi, '[github-token]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]+\b/gi, 'Bearer [redacted]')
    .replace(/(?:[A-Za-z]:)?[^\s'"`]*[\\/]+cookies[\\/][^\s'"`]+/gi, '[cookie-file]')
    .replace(/(?:[A-Za-z]:)?[^\s'"`]*[\\/]+session[\\/][^\s'"`]+/gi, '[session-file]')
    .replace(/(?:[A-Za-z]:)?[^\s'"`]*[\\/]+logs[\\/][^\s'"`]+/gi, '[log-file]')
    .replace(/\/tmp\/whatsapp-video-bot[^\s'"`]+/gi, '[temp-file]')
    .replace(/\bcookies[\\/][^\s'"`]+/gi, '[cookie-file]')
    .replace(/\bsession[\\/][^\s'"`]+/gi, '[session-file]')
    .replace(/\blogs[\\/][^\s'"`]+/gi, '[log-file]')
    .replaceAll(COOKIES_DIR, '[cookies-dir]')
    .replaceAll(SESSION_DIR, '[session-dir]')
    .replaceAll(LOG_DIR, '[logs-dir]')
    .replaceAll(HISTORY_DIR, '[history-dir]')
    .replaceAll(TEMP_ROOT_DIR, '[temp-dir]')
    .replaceAll(APP_DIR, '[app-dir]');
}

function sanitizeLogExtra(extra) {
  if (extra === null || typeof extra === 'undefined') {
    return extra;
  }

  if (typeof extra === 'string') {
    return sanitizeLogMessage(extra);
  }

  if (extra instanceof Error) {
    return sanitizeLogMessage(extra.stack || extra.message);
  }

  if (Array.isArray(extra)) {
    return extra.map((item) => sanitizeLogExtra(item));
  }

  if (typeof extra === 'object') {
    return Object.fromEntries(
      Object.entries(extra).map(([key, value]) => [key, sanitizeLogExtra(value)]),
    );
  }

  return extra;
}

function installConsoleNoiseFilter() {
  if (global.__videoBotConsoleNoiseFilterInstalled) {
    return;
  }

  const originalInfo = console.info.bind(console);
  const originalWarn = console.warn.bind(console);
  const originalError = console.error.bind(console);
  const shouldSuppress = (value) =>
    typeof value === 'string' && SUPPRESSED_CONSOLE_PREFIXES.some((prefix) => value.startsWith(prefix));

  console.info = (...args) => {
    if (shouldSuppress(args[0])) {
      return;
    }

    originalInfo(...args);
  };

  console.warn = (...args) => {
    if (shouldSuppress(args[0])) {
      return;
    }

    originalWarn(...args);
  };

  console.error = (...args) => {
    const firstArg = args[0];

    if (typeof firstArg === 'string' && firstArg.startsWith('Failed to decrypt message with any known session...')) {
      originalError(sanitizeLogMessage(firstArg));
      return;
    }

    if (typeof firstArg === 'string' && firstArg.startsWith('Session error:')) {
      originalError(sanitizeLogMessage(firstArg));
      return;
    }

    originalError(...args);
  };

  global.__videoBotConsoleNoiseFilterInstalled = true;
}

installConsoleNoiseFilter();

function isShareGoogleUrl(rawUrl) {
  const parsed = getParsedUrl(rawUrl);
  if (!parsed) {
    return false;
  }

  const host = getNormalizedHost(parsed);
  const pathname = parsed.pathname.toLowerCase();

  if (host === 'share.google') {
    return pathname.length > 1;
  }

  if (host === 'google.com' || host.endsWith('.google.com')) {
    return pathname === '/share.google' && Boolean(parsed.searchParams.get('q'));
  }

  return false;
}

function isSupportedUrl(rawUrl) {
  const parsed = getParsedUrl(rawUrl);
  if (!parsed) {
    return false;
  }

  const host = getNormalizedHost(parsed);
  const pathname = parsed.pathname.toLowerCase();

  if (isShareGoogleUrl(rawUrl)) {
    return true;
  }

  if (host === 'youtu.be') {
    return pathname.length > 1;
  }

  if (isYouTubeHost(host)) {
    return pathname === '/watch' || pathname.startsWith('/shorts/') || pathname.startsWith('/live/');
  }

  if (isInstagramHost(host)) {
    return /^\/(p|reel|tv)\//.test(pathname);
  }

  if (host === 'photos.google.com' || host.endsWith('.photos.google.com')) {
    return pathname.length > 1;
  }

  if (isTikTokShortHost(host)) {
    return pathname.length > 1;
  }

  if (isTikTokHost(host)) {
    return (
      /^\/@[^/]+\/video\/\d+/.test(pathname) ||
      /^\/t\/[a-z0-9_-]+/i.test(pathname)
    );
  }

  if (isXOrTwitterHost(host)) {
    return /^\/(i\/(?:web\/)?status\/\d+|[^/]+\/status\/\d+)/.test(pathname);
  }

  return false;
}

async function resolveDownloadUrl(rawUrl) {
  if (!isResolvableShortUrl(rawUrl)) {
    return rawUrl;
  }

  let response;

  try {
    response = await fetch(rawUrl, {
      method: 'GET',
      redirect: 'follow',
      headers: buildFetchHeaders(),
      signal: AbortSignal.timeout(REDIRECT_RESOLUTION_TIMEOUT_MS),
    });

    const resolvedUrl = normalizeUrl(response.url || rawUrl);
    response.body?.cancel?.().catch(() => {});

    if (resolvedUrl !== rawUrl) {
      log('info', `URL curta resolvida para ${redactUrlForLogs(resolvedUrl)}`);
    }

    return resolvedUrl;
  } catch (error) {
    log('warn', `Não foi possível resolver URL curta: ${sanitizeLogMessage(error.message)}`);
    return rawUrl;
  }
}

function unwrapMessageContent(message) {
  let current = message;

  while (current) {
    if (current.ephemeralMessage?.message) {
      current = current.ephemeralMessage.message;
      continue;
    }

    if (current.viewOnceMessage?.message) {
      current = current.viewOnceMessage.message;
      continue;
    }

    if (current.viewOnceMessageV2?.message) {
      current = current.viewOnceMessageV2.message;
      continue;
    }

    if (current.viewOnceMessageV2Extension?.message) {
      current = current.viewOnceMessageV2Extension.message;
      continue;
    }

    if (current.documentWithCaptionMessage?.message) {
      current = current.documentWithCaptionMessage.message;
      continue;
    }

    if (current.associatedChildMessage?.message) {
      current = current.associatedChildMessage.message;
      continue;
    }

    if (current.editedMessage?.message) {
      current = current.editedMessage.message;
      continue;
    }

    break;
  }

  return current || {};
}

function extractUserCommandTexts(message) {
  const content = unwrapMessageContent(message);
  return [
    content.conversation,
    content.extendedTextMessage?.text,
    content.imageMessage?.caption,
    content.videoMessage?.caption,
  ].filter(Boolean);
}

function extractCommandArgument(message, commandRegex) {
  for (const text of extractUserCommandTexts(message)) {
    const match = commandRegex.exec(text);
    if (!match) {
      continue;
    }

    return text.slice(match.index + match[0].length).trim();
  }

  return '';
}

function hasCommand(message, commandRegex) {
  return extractUserCommandTexts(message).some((text) => commandRegex.test(text));
}

function hasVideoCommand(message) {
  return hasCommand(message, VIDEO_COMMAND_REGEX);
}

function hasAudCommand(message) {
  return hasCommand(message, AUDIO_COMMAND_REGEX);
}

function hasPhotoCommand(message) {
  return hasCommand(message, PHOTO_COMMAND_REGEX);
}

function hasStickerCommand(message) {
  return hasCommand(message, STICKER_COMMAND_REGEX);
}

function hasAskCommand(message) {
  return ENABLE_JARVIS && hasCommand(message, ASK_COMMAND_REGEX);
}

function hasHelpCommand(message) {
  return hasCommand(message, HELP_COMMAND_REGEX);
}

function extractAskPrompt(message) {
  return extractCommandArgument(message, ASK_COMMAND_REGEX)
    .replace(/\s+/g, ' ')
    .trim();
}

function getMessageContextInfo(message) {
  const content = unwrapMessageContent(message);
  return (
    content.extendedTextMessage?.contextInfo ||
    content.imageMessage?.contextInfo ||
    content.videoMessage?.contextInfo ||
    content.documentMessage?.contextInfo ||
    null
  );
}

function extractReadableTextFromMessageLike(messageLike, maxChars = ASK_QUOTED_TEXT_MAX_CHARS) {
  const content = unwrapMessageContent(messageLike);
  const text = [
    content.conversation,
    content.extendedTextMessage?.text,
    content.imageMessage?.caption,
    content.videoMessage?.caption,
    content.documentMessage?.caption,
  ]
    .find((value) => typeof value === 'string' && value.trim())
    || '';

  return normalizeAskText(text, maxChars);
}

function buildQuotedMessageFromContextInfo(contextInfo, remoteJid) {
  if (!contextInfo?.quotedMessage || !contextInfo?.stanzaId || !remoteJid) {
    return null;
  }

  const key = {
    remoteJid,
    fromMe: false,
    id: contextInfo.stanzaId,
  };

  if (contextInfo.participant) {
    key.participant = contextInfo.participant;
  }

  return {
    key,
    message: contextInfo.quotedMessage,
  };
}

function normalizeParticipantJid(rawJid) {
  const normalized = String(rawJid || '').split(':')[0].toLowerCase().trim();
  if (!normalized || normalized === 'status@broadcast') {
    return '';
  }

  return normalized;
}

function extractAskReplyTarget(message) {
  const contextInfo = getMessageContextInfo(message);
  const remoteJid = message?.key?.remoteJid;
  if (!contextInfo || !remoteJid) {
    return null;
  }

  const senderId = getSenderId(message);
  const quotedMessage = buildQuotedMessageFromContextInfo(contextInfo, remoteJid);
  const quotedParticipantJid = normalizeParticipantJid(contextInfo.participant);
  const isGroupMessage = isGroupJid(remoteJid);
  const mentionedCandidates = [...new Set(
    (Array.isArray(contextInfo.mentionedJid) ? contextInfo.mentionedJid : [])
      .map((jid) => normalizeParticipantJid(jid))
      .filter((jid) => jid && jid !== senderId),
  )];

  let mentionJid = '';
  if (isGroupMessage && mentionedCandidates.length === 1) {
    mentionJid = mentionedCandidates[0];
  } else if (isGroupMessage && quotedMessage && quotedParticipantJid && quotedParticipantJid !== senderId) {
    mentionJid = quotedParticipantJid;
  }

  const quotedText = extractReadableTextFromMessageLike(contextInfo.quotedMessage);
  if (!mentionJid && !quotedMessage && !quotedText && !quotedParticipantJid) {
    return null;
  }

  return {
    mentionJid: mentionJid || null,
    mentionLabel: mentionJid ? `@${mentionJid.split('@')[0]}` : null,
    quotedMessageId: contextInfo.stanzaId || null,
    quotedParticipantJid: quotedParticipantJid || null,
    quotedParticipantLabel: quotedParticipantJid ? `@${quotedParticipantJid.split('@')[0]}` : null,
    quotedText,
    quotedMessage,
  };
}

function extractSupportedUrl(message) {
  const content = unwrapMessageContent(message);
  const candidates = [
    content.conversation,
    content.extendedTextMessage?.text,
    content.extendedTextMessage?.matchedText,
    content.extendedTextMessage?.canonicalUrl,
    content.imageMessage?.caption,
    content.videoMessage?.caption,
  ].filter(Boolean);

  const seen = new Set();

  for (const text of candidates) {
    const matches = text.match(URL_REGEX) || [];

    for (const rawMatch of matches) {
      const normalized = normalizeUrl(rawMatch);

      if (seen.has(normalized)) {
        continue;
      }

      seen.add(normalized);

      if (isSupportedUrl(normalized)) {
        return normalized;
      }

      if (isResolvableShortUrl(normalized)) {
        return normalized;
      }
    }
  }

  return null;
}

function extractImageMessageContent(message) {
  const content = unwrapMessageContent(message);
  return content.imageMessage || null;
}

function extractVideoMessageContent(message) {
  const content = unwrapMessageContent(message);
  return content.videoMessage || null;
}

function extractAudioMessageContent(message) {
  const content = unwrapMessageContent(message);
  return content.audioMessage || null;
}

function getMediaExtensionFromMimetype(mimetype, fallbackExtension) {
  const normalized = String(mimetype || '').toLowerCase();

  if (normalized.includes('ogg') || normalized.includes('opus')) {
    return 'ogg';
  }

  if (normalized.includes('mpeg') || normalized.includes('mp3')) {
    return 'mp3';
  }

  if (normalized.includes('mp4') || normalized.includes('m4a')) {
    return fallbackExtension === 'mp4' ? 'mp4' : 'm4a';
  }

  if (normalized.includes('aac')) {
    return 'aac';
  }

  if (normalized.includes('wav')) {
    return 'wav';
  }

  if (normalized.includes('webm')) {
    return 'webm';
  }

  if (normalized.includes('quicktime')) {
    return 'mov';
  }

  return fallbackExtension;
}

function extractTranscribableMediaDescriptor(message) {
  const audioMessage = extractAudioMessageContent(message);
  if (audioMessage) {
    return {
      sourceType: 'audio',
      mimetype: String(audioMessage.mimetype || '').toLowerCase(),
      fileLength: getNumericValue(audioMessage.fileLength),
      durationSeconds: getNumericValue(audioMessage.seconds),
      inputExtension: getMediaExtensionFromMimetype(audioMessage.mimetype, 'ogg'),
    };
  }

  const videoMessage = extractVideoMessageContent(message);
  if (videoMessage && !videoMessage.gifPlayback) {
    return {
      sourceType: 'video',
      mimetype: String(videoMessage.mimetype || '').toLowerCase(),
      fileLength: getNumericValue(videoMessage.fileLength),
      durationSeconds: getNumericValue(videoMessage.seconds),
      inputExtension: getMediaExtensionFromMimetype(videoMessage.mimetype, 'mp4'),
    };
  }

  return null;
}

function getVideoExtension(mimetype) {
  switch ((mimetype || '').toLowerCase()) {
    case 'video/mp4':
      return 'mp4';
    case 'video/webm':
      return 'webm';
    case 'video/quicktime':
      return 'mov';
    default:
      return 'vid';
  }
}

function extractStickerMediaDescriptor(message) {
  const imageMessage = extractImageMessageContent(message);
  if (imageMessage) {
    const mimetype = String(imageMessage.mimetype || '').toLowerCase();
    return {
      type: 'image',
      mimetype,
      fileLength: getNumericValue(imageMessage.fileLength),
      inputExtension: getImageExtension(mimetype),
      mediaMessage: imageMessage,
    };
  }

  const videoMessage = extractVideoMessageContent(message);
  if (videoMessage?.gifPlayback) {
    const mimetype = String(videoMessage.mimetype || '').toLowerCase();
    return {
      type: 'gif',
      mimetype,
      fileLength: getNumericValue(videoMessage.fileLength),
      inputExtension: getVideoExtension(mimetype),
      mediaMessage: videoMessage,
    };
  }

  return null;
}

function isStickerConvertibleMessage(message) {
  return Boolean(extractStickerMediaDescriptor(message));
}

function getMessageTimestampMs(message) {
  const rawTimestamp = getNumericValue(message?.messageTimestamp);
  if (rawTimestamp === null) {
    return Date.now();
  }

  return rawTimestamp > 1_000_000_000_000 ? rawTimestamp : rawTimestamp * 1000;
}

function normalizeStoredMessageKey(key, fallbackJid = '') {
  if (!key?.id) {
    return null;
  }

  return {
    remoteJid: key.remoteJid || fallbackJid || '',
    id: key.id,
    fromMe: Boolean(key.fromMe),
    participant: key.participant || null,
  };
}

function buildFallbackMessageKeyForHistoryEntry(entry, fallbackJid = '') {
  if (!entry?.id) {
    return null;
  }

  const remoteJid = entry.jid || fallbackJid || '';
  if (!remoteJid) {
    return null;
  }

  return {
    remoteJid,
    id: entry.id,
    fromMe: false,
    participant: isGroupJid(remoteJid) ? (entry.senderId || null) : null,
  };
}

function getSenderId(message) {
  const rawSender = message?.key?.participant || message?.key?.remoteJid || 'unknown';
  return String(rawSender).split(':')[0].toLowerCase();
}

function getSenderLabelFromId(senderId, pushName = '') {
  const normalizedPushName = String(pushName || '').trim();
  if (normalizedPushName) {
    return normalizedPushName;
  }

  const raw = String(senderId || '').split('@')[0].replace(/[^\d+]/g, '');
  return raw || 'Pessoa';
}

function extractHistoryText(messageLike, maxChars = 900) {
  return extractReadableTextFromMessageLike(messageLike, maxChars);
}

function getMessageHistoryKind(message) {
  const content = unwrapMessageContent(message?.message || message);

  if (content.conversation || content.extendedTextMessage?.text) {
    return 'text';
  }

  if (content.audioMessage) {
    return 'audio';
  }

  if (content.videoMessage?.gifPlayback) {
    return 'gif';
  }

  if (content.videoMessage) {
    return 'video';
  }

  if (content.imageMessage) {
    return 'image';
  }

  if (content.stickerMessage) {
    return 'sticker';
  }

  if (content.documentMessage) {
    return 'document';
  }

  return 'other';
}

function getMessageMentionedJids(message) {
  const contextInfo = getMessageContextInfo(message);
  return [...new Set(
    (Array.isArray(contextInfo?.mentionedJid) ? contextInfo.mentionedJid : [])
      .map((jid) => normalizeParticipantJid(jid))
      .filter(Boolean),
  )];
}

function pruneChatHistoryEntries(entries, now = Date.now()) {
  const cutoff = now - CHAT_HISTORY_RETENTION_MS;
  return entries
    .filter((entry) => entry && entry.timestampMs >= cutoff)
    .sort((left, right) => left.timestampMs - right.timestampMs)
    .slice(-CHAT_HISTORY_MAX_ENTRIES_PER_CHAT);
}

function serializeChatHistoryEntry(entry) {
  if (!entry) {
    return null;
  }

  let serializedMessage = null;
  if (entry.message) {
    try {
      serializedMessage = JSON.parse(JSON.stringify(entry.message));
    } catch {
      serializedMessage = null;
    }
  }

  return {
    id: entry.id,
    jid: entry.jid,
    senderId: entry.senderId,
    senderLabel: entry.senderLabel,
    timestampMs: entry.timestampMs,
    kind: entry.kind,
    text: entry.text,
    mentionedJids: Array.isArray(entry.mentionedJids) ? entry.mentionedJids : [],
    quotedMessageId: entry.quotedMessageId || null,
    isBotCommand: Boolean(entry.isBotCommand),
    transcriptStatus: entry.transcriptStatus || 'not_applicable',
    transcriptText: entry.transcriptText || '',
    transcriptionError: entry.transcriptionError || '',
    mediaDescriptor: entry.mediaDescriptor || null,
    messageKey: normalizeStoredMessageKey(entry.messageKey, entry.jid) || buildFallbackMessageKeyForHistoryEntry(entry, entry.jid),
    message: serializedMessage,
  };
}

async function persistChatHistoryState() {
  const snapshot = {};
  for (const [jid, entries] of chatHistoryState.entries()) {
    const serializedEntries = pruneChatHistoryEntries(entries).map((entry) => serializeChatHistoryEntry(entry)).filter(Boolean);
    if (serializedEntries.length > 0) {
      snapshot[jid] = serializedEntries;
    }
  }

  await ensurePrivateDirectory(HISTORY_DIR);
  const tempPath = `${CHAT_HISTORY_STORE_PATH}.tmp`;
  await fsp.writeFile(tempPath, JSON.stringify(snapshot), { mode: SENSITIVE_FILE_MODE });
  await fsp.rename(tempPath, CHAT_HISTORY_STORE_PATH);
  await chmodIfExists(CHAT_HISTORY_STORE_PATH, SENSITIVE_FILE_MODE);
}

function scheduleChatHistoryPersist() {
  if (chatHistoryPersistTimer) {
    clearTimeout(chatHistoryPersistTimer);
  }

  chatHistoryPersistTimer = setTimeout(() => {
    chatHistoryPersistTimer = null;
    void persistChatHistoryState().catch((error) => {
      log('warn', `Falha ao persistir histórico do chat: ${sanitizeLogMessage(error.message)}`);
    });
  }, CHAT_HISTORY_PERSIST_DEBOUNCE_MS);

  chatHistoryPersistTimer.unref?.();
}

function revivePersistedMessagePayload(value) {
  if (Array.isArray(value)) {
    return value.map((item) => revivePersistedMessagePayload(item));
  }

  if (value && typeof value === 'object') {
    if (value.type === 'Buffer' && Array.isArray(value.data)) {
      return Buffer.from(value.data);
    }

    const revivedObject = {};
    for (const [key, nestedValue] of Object.entries(value)) {
      revivedObject[key] = revivePersistedMessagePayload(nestedValue);
    }
    return revivedObject;
  }

  return value;
}

async function loadPersistedChatHistoryState() {
  await ensurePrivateDirectory(HISTORY_DIR);

  let raw = '';
  try {
    raw = await fsp.readFile(CHAT_HISTORY_STORE_PATH, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') {
      return;
    }

    throw error;
  }

  if (!raw.trim()) {
    return;
  }

  const parsed = JSON.parse(raw);
  chatHistoryState.clear();
  const now = Date.now();

  for (const [jid, entries] of Object.entries(parsed || {})) {
    const normalizedEntries = pruneChatHistoryEntries(
      (Array.isArray(entries) ? entries : []).map((entry) => ({
        ...entry,
        jid,
        messageKey: normalizeStoredMessageKey(entry.messageKey, jid) || buildFallbackMessageKeyForHistoryEntry(entry, jid),
        message: revivePersistedMessagePayload(entry.message),
      })),
      now,
    );

    if (normalizedEntries.length > 0) {
      chatHistoryState.set(jid, normalizedEntries);
    }
  }
}

function pruneChatHistoryState(now = Date.now()) {
  for (const [jid, entries] of chatHistoryState.entries()) {
    const prunedEntries = pruneChatHistoryEntries(entries, now);
    if (prunedEntries.length === 0) {
      chatHistoryState.delete(jid);
      continue;
    }

    chatHistoryState.set(jid, prunedEntries);
  }
}

function upsertChatHistoryEntry(jid, nextEntry) {
  if (!jid || !nextEntry?.id) {
    return nextEntry;
  }

  pruneChatHistoryState(nextEntry.timestampMs || Date.now());

  const currentEntries = chatHistoryState.get(jid) || [];
  const nextEntries = pruneChatHistoryEntries(
    [...currentEntries.filter((entry) => entry.id !== nextEntry.id), nextEntry],
    nextEntry.timestampMs || Date.now(),
  );

  chatHistoryState.set(jid, nextEntries);
  scheduleChatHistoryPersist();
  return nextEntry;
}

function findChatHistoryEntry(jid, messageId) {
  if (!jid || !messageId) {
    return null;
  }

  const entries = chatHistoryState.get(jid) || [];
  return entries.find((entry) => entry.id === messageId) || null;
}

function buildIncomingChatHistoryEntry(message, options = {}) {
  const jid = message?.key?.remoteJid;
  if (!jid || !message?.message) {
    return null;
  }

  const senderId = getSenderId(message);
  const descriptor = extractTranscribableMediaDescriptor(message.message);
  const contextInfo = getMessageContextInfo(message);

  return {
    id: message.key?.id || createJobId(),
    jid,
    senderId,
    senderLabel: getSenderLabelFromId(senderId, message.pushName),
    timestampMs: getMessageTimestampMs(message),
    kind: getMessageHistoryKind(message),
    text: extractHistoryText(message.message),
    mentionedJids: getMessageMentionedJids(message),
    quotedMessageId: contextInfo?.stanzaId || null,
    message: descriptor ? message : null,
    messageKey: normalizeStoredMessageKey(message.key, jid),
    isBotCommand: Boolean(options.isBotCommand),
    transcriptStatus: descriptor ? 'pending' : 'not_applicable',
    transcriptText: '',
    transcriptionError: '',
    mediaDescriptor: descriptor,
  };
}

function rememberIncomingChatHistory(message, options = {}) {
  const entry = buildIncomingChatHistoryEntry(message, options);
  if (!entry) {
    return null;
  }

  return upsertChatHistoryEntry(entry.jid, entry);
}

function hasAnyBotCommand(messageContent) {
  return (
    hasHelpCommand(messageContent) ||
    hasVideoCommand(messageContent) ||
    hasAudCommand(messageContent) ||
    hasPhotoCommand(messageContent) ||
    hasStickerCommand(messageContent) ||
    hasAskCommand(messageContent)
  );
}

function getOldestHistoryEntryWithMessageKey(jid) {
  const entries = getChatHistoryEntries(jid);
  for (const entry of entries) {
    if (entry?.messageKey?.id && entry?.timestampMs) {
      return entry;
    }
  }

  return null;
}

async function requestOlderHistoryForChat(socket, jid, reason = 'sync') {
  if (!socket?.fetchMessageHistory || !jid) {
    return false;
  }

  const oldestEntry = getOldestHistoryEntryWithMessageKey(jid);
  if (!oldestEntry?.messageKey?.id || !oldestEntry.timestampMs) {
    return false;
  }

  const state = historyBackfillState.get(jid) || {
    pagesFetched: 0,
    lastRequestedMessageId: '',
    inFlight: false,
  };

  if (state.inFlight) {
    return false;
  }

  if (state.pagesFetched >= HISTORY_BACKFILL_MAX_PAGES_PER_CHAT) {
    return false;
  }

  if (state.lastRequestedMessageId === oldestEntry.messageKey.id) {
    return false;
  }

  state.inFlight = true;
  state.lastRequestedMessageId = oldestEntry.messageKey.id;
  historyBackfillState.set(jid, state);

  try {
    await socket.fetchMessageHistory(
      HISTORY_SYNC_FETCH_COUNT,
      oldestEntry.messageKey,
      Math.floor(oldestEntry.timestampMs / 1000),
    );
    state.pagesFetched += 1;
    log('info', `Solicitado histórico adicional para ${jid} (${reason}, página ${state.pagesFetched}/${HISTORY_BACKFILL_MAX_PAGES_PER_CHAT}).`);
    return true;
  } catch (error) {
    log('warn', `Falha ao solicitar histórico adicional para ${jid}: ${sanitizeLogMessage(error.message)}`);
    return false;
  } finally {
    state.inFlight = false;
    historyBackfillState.set(jid, state);
  }
}

async function backfillHistoryForChatBatch(socket, jids, reason = 'sync') {
  const uniqueJids = [...new Set((Array.isArray(jids) ? jids : []).filter(Boolean))].slice(0, HISTORY_BACKFILL_MAX_CHATS_PER_PASS);
  for (const jid of uniqueJids) {
    await requestOlderHistoryForChat(socket, jid, reason);
    await sleep(HISTORY_BACKFILL_REQUEST_INTERVAL_MS);
  }
}

async function handleSyncedHistorySet(socket, historySet) {
  const messages = Array.isArray(historySet?.messages) ? historySet.messages : [];
  if (messages.length === 0) {
    return;
  }

  let storedCount = 0;
  const affectedJids = new Set();

  for (const message of messages) {
    if (!message?.message || message?.key?.fromMe) {
      continue;
    }

    const jid = message.key?.remoteJid;
    if (!jid || jid === 'status@broadcast' || isNewsletterJid(jid)) {
      continue;
    }

    rememberIncomingChatHistory(message, {
      isBotCommand: hasAnyBotCommand(message.message),
    });
    storedCount += 1;
    affectedJids.add(jid);
  }

  if (storedCount > 0) {
    log(
      'info',
      `Histórico sincronizado recebido: ${storedCount} mensagens em ${affectedJids.size} chats.`,
      {
        syncType: historySet?.syncType ?? null,
        progress: historySet?.progress ?? null,
        isLatest: Boolean(historySet?.isLatest),
      },
    );
  }

  void backfillHistoryForChatBatch(socket, [...affectedJids], 'history-set');
}

function scheduleHistoryBootstrapBackfill(socket) {
  if (historyBackfillBootstrapTimer) {
    clearTimeout(historyBackfillBootstrapTimer);
  }

  historyBackfillBootstrapTimer = setTimeout(() => {
    historyBackfillBootstrapTimer = null;
    const jids = [...chatHistoryState.keys()];
    void backfillHistoryForChatBatch(socket, jids, 'bootstrap');
  }, HISTORY_BACKFILL_BOOTSTRAP_DELAY_MS);

  historyBackfillBootstrapTimer.unref?.();
}

async function flushChatHistoryStateNow() {
  if (chatHistoryPersistTimer) {
    clearTimeout(chatHistoryPersistTimer);
    chatHistoryPersistTimer = null;
  }

  await persistChatHistoryState().catch(() => {});
}

function getChatHistoryEntries(jid, now = Date.now()) {
  pruneChatHistoryState(now);
  return [...(chatHistoryState.get(jid) || [])];
}

function formatHistoryTimestamp(timestampMs) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: CHAT_HISTORY_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(timestampMs));
}

function formatRequestedHistoryWindowLabel(windowMs) {
  if (!Number.isFinite(windowMs) || windowMs <= CHAT_HISTORY_DEFAULT_WINDOW_MS) {
    return 'para contexto recente';
  }

  const totalMinutes = Math.round(windowMs / 60000);
  if (totalMinutes <= 60) {
    return 'na ultima hora';
  }

  const totalHours = Math.round(windowMs / (60 * 60 * 1000));
  if (totalHours <= 48) {
    return totalHours === 24 ? 'de hoje' : 'de ontem e hoje';
  }

  const totalDays = Math.round(windowMs / (24 * 60 * 60 * 1000));
  if (totalDays === 7) {
    return 'nos ultimos 7 dias';
  }

  if (totalDays > 1 && totalDays < 14) {
    return `nos ultimos ${totalDays} dias`;
  }

  const totalWeeks = Math.max(1, Math.round(totalDays / 7));
  return totalWeeks === 1 ? 'na ultima semana' : `nas ultimas ${totalWeeks} semanas`;
}

function parseRequestedHistoryWindowMs(prompt) {
  const text = String(prompt || '').toLowerCase();
  if (!text) {
    return CHAT_HISTORY_DEFAULT_WINDOW_MS;
  }

  if (/\b(hoje)\b/.test(text)) {
    return 24 * 60 * 60 * 1000;
  }

  if (/\b(ontem)\b/.test(text)) {
    return 48 * 60 * 60 * 1000;
  }

  if (/[uú]ltima hora|[uú]ltimas?\s+1\s*h(?:ora)?/.test(text)) {
    return CHAT_HISTORY_SUMMARY_WINDOW_MS;
  }

  if (/[uú]ltima semana|semana passada|nos [uú]ltimos 7 dias/.test(text)) {
    return Math.min(7 * 24 * 60 * 60 * 1000, CHAT_HISTORY_RETENTION_MS);
  }

  const explicitWindowMatch = text.match(/(?:[uú]ltim[ao]s?|passad[ao]s?|dos|das|de)?\s*(\d+)\s*(min|minuto|minutos|hora|horas|h|dia|dias|semana|semanas)\b/i);
  if (explicitWindowMatch) {
    const amount = Number(explicitWindowMatch[1]);
    const unit = explicitWindowMatch[2].toLowerCase();
    if (Number.isFinite(amount) && amount > 0) {
      if (unit.startsWith('sem')) {
        return Math.min(amount * 7 * 24 * 60 * 60 * 1000, CHAT_HISTORY_RETENTION_MS);
      }

      if (unit.startsWith('dia')) {
        return Math.min(amount * 24 * 60 * 60 * 1000, CHAT_HISTORY_RETENTION_MS);
      }

      if (unit.startsWith('h')) {
        return Math.min(amount * 60 * 60 * 1000, CHAT_HISTORY_RETENTION_MS);
      }

      return Math.min(amount * 60 * 1000, CHAT_HISTORY_RETENTION_MS);
    }
  }

  return CHAT_HISTORY_DEFAULT_WINDOW_MS;
}

function promptRequestsWideHistory(prompt) {
  const text = String(prompt || '').toLowerCase();
  if (!text) {
    return false;
  }

  const asksForHistory = /\b(resumo|resuma|resume|resumir|historico|hist[oó]rico|conversa|mensagens?|contexto|o que rolou|o que aconteceu)\b/i.test(text);
  const asksForWindow = /\b([uú]ltima|[uú]ltimas|[uú]ltimos|ultim[ao]s?|passad[ao]s?|hoje|ontem|\d+\s*(?:hora|horas|h|min|minuto|minutos|dia|dias|semana|semanas))\b/i.test(text);
  return asksForHistory && asksForWindow;
}

function sliceHistoryEntriesForPrompt(entries, options = {}) {
  const {
    now = Date.now(),
    windowMs = CHAT_HISTORY_DEFAULT_WINDOW_MS,
    limit = ASK_HISTORY_DEFAULT_MESSAGE_LIMIT,
    senderId = null,
    excludeMessageId = null,
  } = options;

  const cutoff = now - windowMs;
  return entries
    .filter((entry) => entry && entry.timestampMs >= cutoff)
    .filter((entry) => !entry.isBotCommand)
    .filter((entry) => !excludeMessageId || entry.id !== excludeMessageId)
    .filter((entry) => !senderId || entry.senderId === senderId)
    .sort((left, right) => left.timestampMs - right.timestampMs)
    .slice(-limit);
}

async function getTranscriptionRuntime() {
  if (!transcriptionRuntimePromise) {
    transcriptionRuntimePromise = (async () => {
      const [{ pipeline, env }, wavefileModule] = await Promise.all([
        import('@huggingface/transformers'),
        import('wavefile'),
      ]);

      env.allowRemoteModels = true;
      env.cacheDir = TRANSCRIPTION_CACHE_DIR;

      if (env.backends?.onnx?.wasm) {
        env.backends.onnx.wasm.numThreads = Math.max(1, Math.min(2, os.cpus().length || 1));
      }

      const WaveFile =
        wavefileModule.WaveFile ||
        wavefileModule.default?.WaveFile ||
        wavefileModule.default ||
        null;
      if (typeof WaveFile !== 'function') {
        throw new Error('WaveFile runtime indisponivel.');
      }

      return {
        pipeline,
        WaveFile,
      };
    })();
  }

  return await transcriptionRuntimePromise;
}

async function getTranscriberPipeline() {
  if (transcriberPipeline) {
    return transcriberPipeline;
  }

  if (!transcriberPipelinePromise) {
    transcriberPipelinePromise = (async () => {
      const { pipeline } = await getTranscriptionRuntime();
      transcriberPipeline = await pipeline('automatic-speech-recognition', TRANSCRIPTION_MODEL);
      return transcriberPipeline;
    })().finally(() => {
      transcriberPipelinePromise = null;
    });
  }

  return await transcriberPipelinePromise;
}

async function disposeTranscriberPipeline() {
  if (!transcriberPipeline) {
    return;
  }

  try {
    await transcriberPipeline.dispose();
  } catch {}

  transcriberPipeline = null;
}

function validateTranscribableMediaDescriptor(descriptor) {
  if (!descriptor) {
    throw new Error('A mensagem não possui áudio utilizável para transcrição.');
  }

  if (descriptor.fileLength !== null && descriptor.fileLength > TRANSCRIPTION_MAX_FILE_LENGTH_BYTES) {
    throw new Error('A mídia é grande demais para transcrição.');
  }

  if (descriptor.durationSeconds !== null && descriptor.durationSeconds > TRANSCRIPTION_MAX_MEDIA_DURATION_SECONDS) {
    throw new Error('A mídia é longa demais para transcrição.');
  }
}

function normalizeIncomingMediaMessage(messageLike) {
  const normalizedMessageContent = unwrapMessageContent(messageLike?.message || messageLike);
  if (messageLike?.message && normalizedMessageContent !== messageLike.message) {
    return {
      ...messageLike,
      message: normalizedMessageContent,
    };
  }

  if (!messageLike?.message) {
    return {
      key: messageLike?.key,
      message: normalizedMessageContent,
    };
  }

  return messageLike;
}

async function downloadIncomingMediaToPath(socket, messageLike, descriptor, outputPath) {
  const normalizedMessage = normalizeIncomingMediaMessage(messageLike);
  const mediaStream = await downloadMediaMessage(
    normalizedMessage,
    'stream',
    {},
    {
      logger: silentLogger,
      reuploadRequest: socket.updateMediaMessage,
    },
  );

  if (!mediaStream || typeof mediaStream[Symbol.asyncIterator] !== 'function') {
    throw new Error('Não foi possível baixar a mídia recebida para transcrição.');
  }

  const outputHandle = await fsp.open(outputPath, 'w', SENSITIVE_FILE_MODE);
  let totalBytes = 0;

  try {
    for await (const chunk of mediaStream) {
      totalBytes += chunk.length;
      if (totalBytes > TRANSCRIPTION_MAX_FILE_LENGTH_BYTES) {
        throw new Error('A mídia excede o limite de transcrição.');
      }

      await outputHandle.write(chunk);
    }
  } finally {
    await outputHandle.close();
  }

  if (totalBytes === 0) {
    throw new Error('A mídia recebida veio vazia para transcrição.');
  }

  return outputPath;
}

async function convertMediaToTranscriptionWav(inputPath, outputPath) {
  const args = [
    '-y',
    '-loglevel',
    'error',
    '-i',
    inputPath,
    '-vn',
    '-ac',
    '1',
    '-ar',
    '16000',
    '-f',
    'wav',
    outputPath,
  ];

  await runCommand('ffmpeg', args, 2 * 60 * 1000);
}

async function readAudioDataForTranscription(wavPath) {
  const { WaveFile } = await getTranscriptionRuntime();
  const buffer = await fsp.readFile(wavPath);
  const wav = new WaveFile(buffer);
  wav.toBitDepth('32f');
  wav.toSampleRate(16000);

  let audioData = wav.getSamples();
  if (Array.isArray(audioData)) {
    if (audioData.length > 1) {
      const scalingFactor = Math.sqrt(2);
      for (let index = 0; index < audioData[0].length; index += 1) {
        audioData[0][index] = (scalingFactor * (audioData[0][index] + audioData[1][index])) / 2;
      }
    }

    audioData = audioData[0];
  }

  return audioData;
}

async function transcribeMediaMessage(socket, messageLike, descriptor) {
  validateTranscribableMediaDescriptor(descriptor);

  const jobId = createJobId();
  const inputPath = path.join(TEMP_ROOT_DIR, `${TEMP_FILE_PREFIX}-${jobId}.transcribe-input.${descriptor.inputExtension}`);
  const wavPath = path.join(TEMP_ROOT_DIR, `${TEMP_FILE_PREFIX}-${jobId}.transcribe.wav`);

  try {
    await downloadIncomingMediaToPath(socket, messageLike, descriptor, inputPath);
    await convertMediaToTranscriptionWav(inputPath, wavPath);
    const audioData = await readAudioDataForTranscription(wavPath);
    const transcriber = await getTranscriberPipeline();
    const result = await Promise.race([
      transcriber(audioData, {
        task: 'transcribe',
        language: 'portuguese',
        chunk_length_s: 30,
        stride_length_s: 5,
      }),
      new Promise((_, reject) => {
        setTimeout(() => reject(new Error('A transcrição excedeu o tempo limite.')), TRANSCRIPTION_TIMEOUT_MS);
      }),
    ]);

    const text = normalizeAskText(String(result?.text || ''), TRANSCRIPTION_TEXT_MAX_CHARS);
    if (!text) {
      throw new Error('A transcrição retornou vazia.');
    }

    return text;
  } finally {
    await fsp.rm(inputPath, { force: true }).catch(() => {});
    await fsp.rm(wavPath, { force: true }).catch(() => {});
  }
}

async function ensureChatHistoryEntryTranscript(socket, entry) {
  if (!entry?.mediaDescriptor) {
    return entry;
  }

  if (entry.transcriptStatus === 'done' || entry.transcriptStatus === 'running') {
    return entry;
  }

  if (!entry.message) {
    return upsertChatHistoryEntry(entry.jid, {
      ...entry,
      transcriptStatus: 'error',
      transcriptText: '',
      transcriptionError: entry.transcriptionError || 'Midia antiga sem payload suficiente para retranscrever depois do restart.',
    });
  }

  const nextBaseEntry = {
    ...entry,
    transcriptStatus: 'running',
  };
  upsertChatHistoryEntry(entry.jid, nextBaseEntry);

  try {
    const transcriptText = await transcribeMediaMessage(socket, entry.message, entry.mediaDescriptor);
    return upsertChatHistoryEntry(entry.jid, {
      ...nextBaseEntry,
      transcriptStatus: 'done',
      transcriptText,
      transcriptionError: '',
    });
  } catch (error) {
    log('warn', `Falha ao transcrever mídia do histórico (${entry.kind}): ${sanitizeLogMessage(error.message)}`);
    return upsertChatHistoryEntry(entry.jid, {
      ...nextBaseEntry,
      transcriptStatus: 'error',
      transcriptText: '',
      transcriptionError: sanitizeLogMessage(error.message),
    });
  }
}

async function enrichHistoryEntriesForPrompt(socket, entries) {
  const enrichedEntries = [];
  const seen = new Set();
  let remainingItems = TRANSCRIPTION_MAX_ITEMS_PER_CONTEXT;
  let remainingDurationSeconds = TRANSCRIPTION_MAX_TOTAL_DURATION_SECONDS;

  for (const entry of entries) {
    if (!entry?.id || seen.has(entry.id)) {
      continue;
    }

    seen.add(entry.id);
    if (!entry?.mediaDescriptor || remainingItems <= 0) {
      enrichedEntries.push(entry);
      continue;
    }

    const durationSeconds = entry.mediaDescriptor.durationSeconds || 0;
    if (durationSeconds > 0 && remainingDurationSeconds - durationSeconds < 0) {
      enrichedEntries.push({
        ...entry,
        transcriptStatus: entry.transcriptStatus === 'pending' ? 'skipped' : entry.transcriptStatus,
        transcriptionError: entry.transcriptionError || 'Contexto de mídia grande demais para transcrever tudo nessa rodada.',
      });
      continue;
    }

    enrichedEntries.push(await ensureChatHistoryEntryTranscript(socket, entry));
    remainingItems -= 1;
    if (durationSeconds > 0) {
      remainingDurationSeconds -= durationSeconds;
    }
  }

  return enrichedEntries;
}

function formatDurationSuffix(durationSeconds) {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return '';
  }

  return ` ${Math.round(durationSeconds)}s`;
}

function sanitizeHistoryTranscriptionError(errorMessage) {
  const normalized = String(errorMessage || '').trim().toLowerCase();
  if (!normalized) {
    return '';
  }

  if (normalized.includes('wavefile is not a constructor')) {
    return 'falha antiga de transcricao';
  }

  if (normalized.includes('payload') || normalized.includes('midia antiga')) {
    return 'midia antiga sem dados suficientes para retranscrever';
  }

  if (normalized.includes('nao foi possivel baixar a midia')) {
    return 'nao foi possivel reler a midia para transcrever';
  }

  if (normalized.includes('tempo limite')) {
    return 'transcricao excedeu o tempo limite';
  }

  return 'falha na transcricao';
}

function formatHistoryEntryContent(entry) {
  const text = String(entry?.text || '').trim();
  const transcriptText = String(entry?.transcriptText || '').trim();
  const durationSuffix = formatDurationSuffix(entry?.mediaDescriptor?.durationSeconds || 0);

  switch (entry?.kind) {
    case 'text':
      return text || '[mensagem de texto sem conteúdo legível]';
    case 'audio':
      if (transcriptText) {
        return `[audio${durationSuffix}] transcrição: "${transcriptText}"`;
      }
      if (entry?.transcriptStatus === 'error' || entry?.transcriptStatus === 'failed') {
        return `[audio${durationSuffix}] sem transcrição disponível (${sanitizeHistoryTranscriptionError(entry?.transcriptionError)})`;
      }
      return text ? `[audio${durationSuffix}] texto associado: "${text}"` : `[audio${durationSuffix}] sem transcrição disponível`;
    case 'video': {
      const parts = [`[video${durationSuffix}]`];
      if (text) {
        parts.push(`legenda: "${text}"`);
      }
      if (transcriptText) {
        parts.push(`áudio/transcrição: "${transcriptText}"`);
      }
      if (!transcriptText && (entry?.transcriptStatus === 'error' || entry?.transcriptStatus === 'failed')) {
        parts.push(`sem transcrição disponível (${sanitizeHistoryTranscriptionError(entry?.transcriptionError)})`);
      }
      if (parts.length === 1) {
        parts.push('sem legenda nem transcrição disponível');
      }
      return parts.join(' ');
    }
    case 'image':
      return text ? `[imagem] legenda: "${text}"` : '[imagem sem legenda]';
    case 'gif':
      return text ? `[gif] legenda: "${text}"` : '[gif sem legenda]';
    case 'document':
      return text ? `[documento] legenda: "${text}"` : '[documento]';
    case 'sticker':
      return '[figurinha]';
    default:
      return text || '[mensagem sem texto legível]';
  }
}

function formatHistoryEntryForPrompt(entry) {
  return `[${formatHistoryTimestamp(entry.timestampMs)}] ${entry.senderLabel}: ${formatHistoryEntryContent(entry)}`;
}

function joinHistoryEntriesForPrompt(label, entries, maxChars = ASK_HISTORY_MAX_CONTEXT_CHARS) {
  if (!entries.length) {
    return '';
  }

  const lines = [`${label}:`];
  let totalChars = lines[0].length;

  for (const entry of entries) {
    const line = `- ${formatHistoryEntryForPrompt(entry)}`;
    if (totalChars + line.length + 1 > maxChars) {
      break;
    }

    lines.push(line);
    totalChars += line.length + 1;
  }

  return lines.length > 1 ? lines.join('\n') : '';
}

async function enrichAskReplyTarget(socket, jid, replyTarget) {
  if (!replyTarget) {
    return null;
  }

  const nextReplyTarget = { ...replyTarget };
  const quotedMessageId = replyTarget.quotedMessage?.key?.id || null;
  const historyEntry = quotedMessageId ? findChatHistoryEntry(jid, quotedMessageId) : null;

  if (historyEntry) {
    const enrichedEntry = await ensureChatHistoryEntryTranscript(socket, historyEntry);
    const enrichedText = formatHistoryEntryContent(enrichedEntry);
    if (enrichedText) {
      nextReplyTarget.quotedText = enrichedText;
    }
    return nextReplyTarget;
  }

  const descriptor = extractTranscribableMediaDescriptor(replyTarget.quotedMessage?.message || null);
  if (!descriptor) {
    return nextReplyTarget;
  }

  try {
    const transcriptText = await transcribeMediaMessage(socket, replyTarget.quotedMessage, descriptor);
    nextReplyTarget.quotedText = descriptor.sourceType === 'video'
      ? `[video] áudio/transcrição: "${transcriptText}"`
      : `[audio] transcrição: "${transcriptText}"`;
  } catch (error) {
    log('warn', `Falha ao enriquecer mensagem marcada para o Jarvis: ${sanitizeLogMessage(error.message)}`);
  }

  return nextReplyTarget;
}

async function buildAskContextSections(socket, task, replyTarget) {
  const now = Date.now();
  const prompt = task.prompt || '';
  const explicitWideHistory = promptRequestsWideHistory(prompt);
  const requestedWindowMs = parseRequestedHistoryWindowMs(prompt);
  const primaryWindowMs = explicitWideHistory ? requestedWindowMs : CHAT_HISTORY_DEFAULT_WINDOW_MS;
  const primaryLimit = explicitWideHistory ? ASK_HISTORY_SUMMARY_MESSAGE_LIMIT : ASK_HISTORY_DEFAULT_MESSAGE_LIMIT;
  const historyEntries = getChatHistoryEntries(task.jid, now);
  const excludeMessageId = task.message?.key?.id || null;
  const contextSections = [];

  let recentEntries = sliceHistoryEntriesForPrompt(historyEntries, {
    now,
    windowMs: primaryWindowMs,
    limit: primaryLimit,
    excludeMessageId,
  });

  recentEntries = await enrichHistoryEntriesForPrompt(socket, recentEntries);
  const recentSection = joinHistoryEntriesForPrompt(
    explicitWideHistory
      ? `Histórico recente do chat (janela de ${Math.round(primaryWindowMs / 60000)} min)`
      : 'Contexto recente do chat',
    recentEntries,
  );
  if (recentSection) {
    contextSections.push(recentSection);
  }

  if (replyTarget?.mentionJid) {
    let targetedEntries = sliceHistoryEntriesForPrompt(historyEntries, {
      now,
      windowMs: CHAT_HISTORY_SUMMARY_WINDOW_MS,
      limit: ASK_HISTORY_TARGETED_MESSAGE_LIMIT,
      senderId: replyTarget.mentionJid,
      excludeMessageId,
    });

    targetedEntries = await enrichHistoryEntriesForPrompt(socket, targetedEntries);
    const targetedSection = joinHistoryEntriesForPrompt(
      `Mensagens recentes da pessoa marcada (@${replyTarget.mentionJid.split('@')[0]})`,
      targetedEntries,
      Math.floor(ASK_HISTORY_MAX_CONTEXT_CHARS * 0.5),
    );
    if (targetedSection) {
      contextSections.push(targetedSection);
    }
  }

  return contextSections;
}

function getNumericValue(value) {
  if (typeof value === 'number') {
    return value;
  }

  if (typeof value === 'bigint') {
    return Number(value);
  }

  if (value && typeof value.toNumber === 'function') {
    return value.toNumber();
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function getImageExtension(mimetype) {
  switch ((mimetype || '').toLowerCase()) {
    case 'image/jpeg':
    case 'image/jpg':
      return 'jpg';
    case 'image/png':
      return 'png';
    case 'image/webp':
      return 'webp';
    default:
      return 'img';
  }
}

function isAllowedSender(senderId) {
  if (ALLOWED_SENDERS.size === 0) {
    return true;
  }

  return ALLOWED_SENDERS.has(String(senderId).replace(/[^\d]/g, ''));
}

function isGroupJid(jid) {
  return String(jid || '').endsWith('@g.us');
}

function isNewsletterJid(jid) {
  return String(jid || '').endsWith('@newsletter');
}

function createJobId() {
  return `${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
}

function getRunningSenderTaskCount(senderId) {
  return runningSenderCounts.get(senderId) || 0;
}

function incrementRunningSenderTaskCount(senderId) {
  runningSenderCounts.set(senderId, getRunningSenderTaskCount(senderId) + 1);
}

function decrementRunningSenderTaskCount(senderId) {
  const nextCount = Math.max(0, getRunningSenderTaskCount(senderId) - 1);
  if (nextCount === 0) {
    runningSenderCounts.delete(senderId);
    return;
  }

  runningSenderCounts.set(senderId, nextCount);
}

function getOrCreateSenderState(senderId, now = Date.now()) {
  for (const [knownSenderId, knownState] of senderRateState.entries()) {
    const lastSeenAt = Math.max(
      knownState.windowStartedAt || 0,
      knownState.lastActionAt || 0,
      knownState.lastNoticeAt || 0,
    );

    if (
      now - lastSeenAt > SENDER_STATE_RETENTION_MS &&
      !senderQueues.has(knownSenderId) &&
      getRunningSenderTaskCount(knownSenderId) === 0
    ) {
      senderRateState.delete(knownSenderId);
    }
  }

  let state = senderRateState.get(senderId);

  if (!state || now - state.windowStartedAt >= RATE_LIMIT_WINDOW_MS) {
    state = {
      windowStartedAt: now,
      actions: 0,
      downloads: 0,
      stickers: 0,
      asks: 0,
      lastActionAt: 0,
      lastNoticeAt: 0,
    };
    senderRateState.set(senderId, state);
  }

  return state;
}

function shouldNotifySender(senderId, now = Date.now()) {
  const state = getOrCreateSenderState(senderId, now);
  if (now - state.lastNoticeAt < SENDER_NOTICE_COOLDOWN_MS) {
    return false;
  }

  state.lastNoticeAt = now;
  return true;
}

function checkRateLimit(senderId, action, now = Date.now(), consume = true) {
  const state = getOrCreateSenderState(senderId, now);

  if (now - state.lastActionAt < SENDER_MIN_ACTION_INTERVAL_MS) {
    return {
      allowed: false,
      message: RATE_LIMIT_MESSAGE,
    };
  }

  if (state.actions >= SENDER_MAX_ACTIONS_PER_WINDOW) {
    return {
      allowed: false,
      message: RATE_LIMIT_MESSAGE,
    };
  }

  if (action === 'download' && state.downloads >= SENDER_MAX_DOWNLOADS_PER_WINDOW) {
    return {
      allowed: false,
      message: DOWNLOAD_RATE_LIMIT_MESSAGE,
    };
  }

  if (action === 'sticker' && state.stickers >= SENDER_MAX_STICKERS_PER_WINDOW) {
    return {
      allowed: false,
      message: STICKER_RATE_LIMIT_MESSAGE,
    };
  }

  if (action === 'ask' && state.asks >= SENDER_MAX_ASKS_PER_WINDOW) {
    return {
      allowed: false,
      message: ASK_RATE_LIMIT_MESSAGE,
    };
  }

  if (consume) {
    state.actions += 1;
    state.lastActionAt = now;

    if (action === 'download') {
      state.downloads += 1;
    }

    if (action === 'sticker') {
      state.stickers += 1;
    }

    if (action === 'ask') {
      state.asks += 1;
    }
  }

  return { allowed: true };
}

function scheduleSenderQueue(senderId) {
  if (readySenderSet.has(senderId) || getRunningSenderTaskCount(senderId) > 0) {
    return;
  }

  readySenderSet.add(senderId);
  readySenderIds.push(senderId);
}

function getSenderQueuedJobCount(senderId) {
  const queueLength = senderQueues.get(senderId)?.length || 0;
  return queueLength + getRunningSenderTaskCount(senderId);
}

function buildQueueMessage(globalPosition) {
  return `⏳ Sua solicitação entrou na fila. Posição atual: ${globalPosition}.`;
}

function enqueueTask(task) {
  if (totalQueuedJobs >= GLOBAL_MAX_QUEUED_JOBS) {
    return {
      allowed: false,
      message: BUSY_MESSAGE,
    };
  }

  const senderQueueDepth = getSenderQueuedJobCount(task.senderId);
  if (senderQueueDepth >= SENDER_MAX_QUEUED_JOBS) {
    return {
      allowed: false,
      message: SENDER_BUSY_MESSAGE,
    };
  }

  const queue = senderQueues.get(task.senderId) || [];
  queue.push(task);
  senderQueues.set(task.senderId, queue);
  totalQueuedJobs += 1;
  scheduleSenderQueue(task.senderId);

  return {
    allowed: true,
    globalPosition: totalQueuedJobs + activeGlobalWorkers,
    senderPosition: queue.length + getRunningSenderTaskCount(task.senderId),
  };
}

async function processQueuedTask(senderId, task) {
  try {
    await executeTask(task);
  } catch (error) {
    log('error', `Falha inesperada na fila global: ${sanitizeLogMessage(error.message)}`);
  } finally {
    decrementRunningSenderTaskCount(senderId);
    activeGlobalWorkers = Math.max(0, activeGlobalWorkers - 1);

    const queue = senderQueues.get(senderId);
    if (queue?.length) {
      scheduleSenderQueue(senderId);
    } else {
      senderQueues.delete(senderId);
    }

    setImmediate(() => {
      runGlobalQueue();
    });
  }
}

function runGlobalQueue() {
  while (activeGlobalWorkers < GLOBAL_WORKER_CONCURRENCY && readySenderIds.length > 0) {
    const senderId = readySenderIds.shift();
    readySenderSet.delete(senderId);

    const queue = senderQueues.get(senderId);
    if (!queue?.length) {
      senderQueues.delete(senderId);
      continue;
    }

    const task = queue.shift();
    totalQueuedJobs = Math.max(0, totalQueuedJobs - 1);
    activeGlobalWorkers += 1;
    incrementRunningSenderTaskCount(senderId);
    void processQueuedTask(senderId, task);
  }
}

function getCookieFileForUrl(rawUrl) {
  const parsed = getParsedUrl(rawUrl);
  if (!parsed) {
    return null;
  }

  const host = getNormalizedHost(parsed);
  const defaultCookies = path.join(COOKIES_DIR, 'cookies.txt');
  const youtubeCookies = path.join(COOKIES_DIR, 'youtube.txt');
  const instagramCookies = path.join(COOKIES_DIR, 'instagram.txt');
  const tiktokCookies = path.join(COOKIES_DIR, 'tiktok.txt');
  const twitterCookies = path.join(COOKIES_DIR, 'twitter.txt');
  const xCookies = path.join(COOKIES_DIR, 'x.txt');

  if (isYouTubeHost(host)) {
    if (fs.existsSync(youtubeCookies)) {
      return youtubeCookies;
    }
  }

  if (isInstagramHost(host)) {
    if (fs.existsSync(instagramCookies)) {
      return instagramCookies;
    }
  }

  if (isTikTokHost(host)) {
    if (fs.existsSync(tiktokCookies)) {
      return tiktokCookies;
    }
  }

  if (isXHost(host)) {
    if (fs.existsSync(xCookies)) {
      return xCookies;
    }

    if (fs.existsSync(twitterCookies)) {
      return twitterCookies;
    }
  }

  if (isTwitterHost(host)) {
    if (fs.existsSync(twitterCookies)) {
      return twitterCookies;
    }

    if (fs.existsSync(xCookies)) {
      return xCookies;
    }
  }

  if (USE_GENERIC_COOKIES && fs.existsSync(defaultCookies)) {
    return defaultCookies;
  }

  return null;
}

function getCookieCandidatesForUrl(rawUrl) {
  const candidates = [];
  const preferredCookieFile = getCookieFileForUrl(rawUrl);

  if (preferredCookieFile) {
    candidates.push(preferredCookieFile);
  }

  if (!preferredCookieFile || shouldRetryWithoutCookies(rawUrl)) {
    candidates.push(null);
  }

  if (candidates.length === 0) {
    candidates.push(null);
  }

  return [...new Set(candidates)];
}

function getYtDlpRuntimeArgs(rawUrl) {
  const parsed = getParsedUrl(rawUrl);
  if (!parsed) {
    return [];
  }

  const host = getNormalizedHost(parsed);

  if (isYouTubeHost(host)) {
    return ['--js-runtimes', 'node'];
  }

  return [];
}

function buildProfileDownloadArgs(profile, rawUrl) {
  const parsed = getParsedUrl(rawUrl);
  const host = getNormalizedHost(parsed);
  const isYouTubeUrl = isYouTubeHost(host);
  const format = isYouTubeUrl && profile.youtubeFormat ? profile.youtubeFormat : profile.format;
  const args = [
    '--merge-output-format',
    'mp4',
    '--format',
    format,
  ];

  if (profile.formatSort && (!isYouTubeUrl || !profile.youtubeFormat)) {
    args.push('--format-sort', profile.formatSort);
  }

  return args;
}

function shouldDisablePlaylist(rawUrl) {
  const parsed = getParsedUrl(rawUrl);
  if (!parsed) {
    return false;
  }

  const host = getNormalizedHost(parsed);
  return isYouTubeHost(host) || isXOrTwitterHost(host);
}

async function chmodIfExists(targetPath, mode) {
  try {
    await fsp.chmod(targetPath, mode);
  } catch (error) {
    if (!['ENOENT', 'EPERM', 'EINVAL'].includes(error.code)) {
      throw error;
    }
  }
}

async function ensurePrivateDirectory(directoryPath) {
  try {
    const stats = await fsp.lstat(directoryPath);

    if (stats.isSymbolicLink()) {
      throw new Error(`Diretório sensível inválido (symlink): ${directoryPath}`);
    }

    if (!stats.isDirectory()) {
      throw new Error(`Caminho sensível inválido (não é diretório): ${directoryPath}`);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') {
      throw error;
    }

    await fsp.mkdir(directoryPath, { recursive: true });
  }

  await chmodIfExists(directoryPath, DIRECTORY_MODE);
}

async function hardenDirectoryContents(directoryPath, fileMode) {
  let entries = [];

  try {
    entries = await fsp.readdir(directoryPath, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') {
      return;
    }

    throw error;
  }

  for (const entry of entries) {
    const entryPath = path.join(directoryPath, entry.name);

    if (entry.isSymbolicLink()) {
      throw new Error(`Entrada sensível inválida (symlink): ${entryPath}`);
    }

    if (entry.isDirectory()) {
      await chmodIfExists(entryPath, DIRECTORY_MODE);
      await hardenDirectoryContents(entryPath, fileMode);
      continue;
    }

    await chmodIfExists(entryPath, fileMode);
  }
}

async function hardenProjectPermissions() {
  await Promise.all([
    ensurePrivateDirectory(APP_DIR),
    ensurePrivateDirectory(LOG_DIR),
    ensurePrivateDirectory(SESSION_DIR),
    ensurePrivateDirectory(COOKIES_DIR),
    ensurePrivateDirectory(HISTORY_DIR),
    ensurePrivateDirectory(TRANSCRIPTION_CACHE_DIR),
    ensurePrivateDirectory(TEMP_ROOT_DIR),
  ]);

  await Promise.all([
    chmodIfExists(APP_DIR, DIRECTORY_MODE),
    chmodIfExists(LOG_DIR, DIRECTORY_MODE),
    chmodIfExists(SESSION_DIR, DIRECTORY_MODE),
    chmodIfExists(COOKIES_DIR, DIRECTORY_MODE),
    chmodIfExists(HISTORY_DIR, DIRECTORY_MODE),
    chmodIfExists(TRANSCRIPTION_CACHE_DIR, DIRECTORY_MODE),
    chmodIfExists(TEMP_ROOT_DIR, DIRECTORY_MODE),
  ]);

  await Promise.all([
    hardenDirectoryContents(LOG_DIR, SENSITIVE_FILE_MODE),
    hardenDirectoryContents(SESSION_DIR, SENSITIVE_FILE_MODE),
    hardenDirectoryContents(COOKIES_DIR, SENSITIVE_FILE_MODE),
    hardenDirectoryContents(HISTORY_DIR, SENSITIVE_FILE_MODE),
    hardenDirectoryContents(TRANSCRIPTION_CACHE_DIR, SENSITIVE_FILE_MODE),
  ]);
}

async function cleanupStaleTempFiles() {
  try {
    const names = await fsp.readdir(TEMP_ROOT_DIR);
    const now = Date.now();

    await Promise.all(
      names.map(async (name) => {
        const targetPath = path.join(TEMP_ROOT_DIR, name);
        if (!name.startsWith(TEMP_FILE_PREFIX)) {
          return;
        }

        const stats = await fsp.stat(targetPath).catch(() => null);
        if (!stats) {
          return;
        }

        if (now - stats.mtimeMs < STALE_TEMP_MAX_AGE_MS) {
          return;
        }

        await fsp.rm(targetPath, { force: true, recursive: true });
      }),
    );
  } catch (error) {
    log('warn', `Falha ao limpar temporários antigos: ${sanitizeLogMessage(error.message)}`);
  }
}

function flushPm2Logs() {
  if (typeof process.env.pm_id === 'undefined') {
    return;
  }

  const child = spawn('pm2', ['flush', 'video-bot'], {
    cwd: APP_DIR,
    stdio: 'ignore',
  });

  child.on('error', () => {});
  child.unref?.();
}

function startPm2LogFlushLoop() {
  if (flushLogsTimer || typeof process.env.pm_id === 'undefined') {
    return;
  }

  flushLogsTimer = setInterval(() => {
    flushPm2Logs();
  }, LOG_FLUSH_INTERVAL_MS);

  flushLogsTimer.unref?.();
}

function startTempCleanupLoop() {
  if (tempCleanupTimer) {
    return;
  }

  tempCleanupTimer = setInterval(() => {
    void cleanupStaleTempFiles();
  }, TEMP_CLEANUP_INTERVAL_MS);

  tempCleanupTimer.unref?.();
}

function terminateChildProcess(child) {
  if (!child?.pid) {
    return;
  }

  try {
    if (process.platform !== 'win32') {
      process.kill(-child.pid, 'SIGKILL');
      return;
    }
  } catch {}

  try {
    child.kill('SIGKILL');
  } catch {}
}

async function runCommand(command, args, timeoutMs = DOWNLOAD_TIMEOUT_MS, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd: APP_DIR,
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: options.env ? { ...process.env, ...options.env } : process.env,
    });

    let stdout = '';
    let stderr = '';
    let finished = false;

    const timer = setTimeout(() => {
      if (finished) {
        return;
      }

      finished = true;
      terminateChildProcess(child);
      const timeoutError = new Error(`${command} excedeu o tempo limite de ${Math.round(timeoutMs / 1000)}s.`);
      const stderrTail = sanitizeLogMessage(stderr).trim();
      if (stderrTail) {
        timeoutError.stderrTail = stderrTail;
        timeoutError.message = `${timeoutError.message} Detalhe: ${stderrTail}`;
      }
      reject(timeoutError);
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on('data', (chunk) => {
      stderr = `${stderr}${chunk.toString()}`.slice(-MAX_COMMAND_STDERR_LENGTH);
    });

    child.on('error', (error) => {
      if (finished) {
        return;
      }

      finished = true;
      clearTimeout(timer);
      reject(error);
    });

    child.on('close', (code) => {
      if (finished) {
        return;
      }

      finished = true;
      clearTimeout(timer);

      if (code === 0) {
        resolve({ stdout, stderr });
        return;
      }

      const failureError = new Error(`${command} falhou com código ${code}.`);
      failureError.exitCode = code;
      const stderrTail = sanitizeLogMessage(stderr).trim();
      if (stderrTail) {
        failureError.stderrTail = stderrTail;
        failureError.message = `${failureError.message} Detalhe: ${stderrTail}`;
      }
      reject(failureError);
    });
  });
}

async function cleanupTempFiles(jobId) {
  try {
    const names = await fsp.readdir(TEMP_ROOT_DIR);
    const targets = names.filter((name) => name.startsWith(`${TEMP_FILE_PREFIX}-${jobId}`));
    await Promise.all(
      targets.map(async (name) => {
        const targetPath = path.join(TEMP_ROOT_DIR, name);
        await fsp.rm(targetPath, { force: true, recursive: true });
      }),
    );
  } catch (error) {
    log('warn', `Falha ao limpar arquivos temporários do job ${jobId}: ${sanitizeLogMessage(error.message)}`);
  }
}

async function resolveDownloadedFiles(jobId, stdout) {
  const filePaths = new Set();
  const lines = stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  for (const line of lines) {
    if (line.startsWith(TEMP_ROOT_DIR) && fs.existsSync(line) && !isTemporaryDownloadArtifact(line)) {
      filePaths.add(line);
    }
  }

  const names = await fsp.readdir(TEMP_ROOT_DIR).catch(() => []);
  for (const name of names) {
    if (name.startsWith(`${TEMP_FILE_PREFIX}-${jobId}`)) {
      const targetPath = path.join(TEMP_ROOT_DIR, name);
      if (!isTemporaryDownloadArtifact(targetPath)) {
        filePaths.add(targetPath);
      }
    }
  }

  return Array.from(filePaths).sort();
}

function sanitizeFileName(name) {
  return name.replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80) || 'media';
}

function getMediaOutputInfo(filePath) {
  const extension = path.extname(filePath).toLowerCase();

  if (OUTPUT_VIDEO_EXTENSIONS.has(extension)) {
    return {
      kind: 'video',
      extension,
      mimetype: OUTPUT_VIDEO_EXTENSIONS.get(extension),
    };
  }

  if (OUTPUT_IMAGE_EXTENSIONS.has(extension)) {
    return {
      kind: 'image',
      extension,
      mimetype: OUTPUT_IMAGE_EXTENSIONS.get(extension),
    };
  }

  if (OUTPUT_AUDIO_EXTENSIONS.has(extension)) {
    return {
      kind: 'audio',
      extension,
      mimetype: OUTPUT_AUDIO_EXTENSIONS.get(extension),
    };
  }

  return null;
}

function decodeHtmlEntities(value) {
  return String(value || '')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, num) => String.fromCodePoint(parseInt(num, 10)));
}

function parseHtmlTagAttributes(tagMarkup) {
  const attributes = {};
  const attributePattern = /([^\s"'=<>/]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/g;
  let match = null;

  while ((match = attributePattern.exec(String(tagMarkup || ''))) !== null) {
    const attributeName = String(match[1] || '').toLowerCase();
    if (!attributeName || Object.prototype.hasOwnProperty.call(attributes, attributeName)) {
      continue;
    }

    attributes[attributeName] = match[2] ?? match[3] ?? match[4] ?? '';
  }

  return attributes;
}

function extractMetaContents(html, name) {
  const targetName = String(name || '').toLowerCase();
  if (!targetName) {
    return [];
  }

  const values = [];
  const seen = new Set();
  const metaTagPattern = /<meta\b[^>]*>/gi;
  let match = null;

  while ((match = metaTagPattern.exec(String(html || ''))) !== null) {
    const attributes = parseHtmlTagAttributes(match[0]);
    const propertyName = String(attributes.property || attributes.name || '').toLowerCase();
    if (propertyName !== targetName) {
      continue;
    }

    const content = decodeHtmlEntities(attributes.content || '').trim();
    if (!content || seen.has(content)) {
      continue;
    }

    seen.add(content);
    values.push(content);
  }

  return values;
}

function extractMetaContent(html, name) {
  return extractMetaContents(html, name)[0] || '';
}

function extractLinkByType(html, type) {
  const escapedType = type.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    `<link[^>]+type=["']${escapedType}["'][^>]+href=["']([^"']+)["']|<link[^>]+href=["']([^"']+)["'][^>]+type=["']${escapedType}["']`,
    'i',
  );
  const match = html.match(pattern);
  return decodeHtmlEntities(match?.[1] || match?.[2] || '');
}

function extractIframeSrc(html) {
  const match = html.match(/<iframe[^>]+src=["']([^"']+)["']/i);
  return decodeHtmlEntities(match?.[1] || '');
}

function extractInstagramShortcode(rawUrl) {
  const parsed = getParsedUrl(rawUrl);
  if (!parsed || !isInstagramHost(getNormalizedHost(parsed))) {
    return '';
  }

  const match = parsed.pathname.match(/(?:^|\/)(?:p|reel|tv)\/([^/?#]+)/i);
  return match?.[1] || '';
}

function getInstagramPublicPageUrls(rawUrl) {
  const parsed = getParsedUrl(rawUrl);
  const urls = [];
  const seen = new Set();

  function addCandidate(candidateUrl) {
    const normalized = normalizeUrl(candidateUrl);
    if (!normalized || seen.has(normalized)) {
      return;
    }

    seen.add(normalized);
    urls.push(normalized);
  }

  if (!parsed || !isInstagramHost(getNormalizedHost(parsed))) {
    addCandidate(rawUrl);
    return urls;
  }

  addCandidate(parsed.toString());

  const shortcode = extractInstagramShortcode(parsed.toString());
  if (!shortcode) {
    return urls;
  }

  const origin = `${parsed.protocol}//${parsed.host}`;
  addCandidate(`${origin}/p/${shortcode}/`);
  addCandidate(`${origin}/reel/${shortcode}/`);
  addCandidate(`${origin}/tv/${shortcode}/`);

  return urls;
}

function normalizeCandidateUrl(baseUrl, candidateUrl) {
  if (!candidateUrl) {
    return '';
  }

  try {
    return normalizeUrl(new URL(decodeHtmlEntities(candidateUrl), baseUrl).toString());
  } catch {
    return '';
  }
}

function isDirectMediaUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    const extension = path.extname(parsed.pathname).toLowerCase() || getFormatQueryExtension(parsed);
    return (
      OUTPUT_IMAGE_EXTENSIONS.has(extension) ||
      OUTPUT_VIDEO_EXTENSIONS.has(extension) ||
      OUTPUT_AUDIO_EXTENSIONS.has(extension)
    );
  } catch {
    return false;
  }
}

function getExtensionFromContentType(contentType) {
  switch (contentType) {
    case 'image/jpeg':
      return '.jpg';
    case 'image/png':
      return '.png';
    case 'image/webp':
      return '.webp';
    case 'audio/mpeg':
      return '.mp3';
    case 'audio/mp4':
    case 'audio/x-m4a':
      return '.m4a';
    case 'audio/aac':
      return '.aac';
    case 'audio/ogg':
      return '.ogg';
    case 'audio/opus':
      return '.opus';
    case 'audio/wav':
    case 'audio/x-wav':
      return '.wav';
    case 'video/mp4':
      return '.mp4';
    case 'video/quicktime':
      return '.mov';
    case 'video/webm':
      return '.webm';
    case 'audio/mpeg':
    case 'audio/mp3':
      return '.mp3';
    case 'audio/mp4':
    case 'audio/x-m4a':
      return '.m4a';
    case 'audio/aac':
      return '.aac';
    case 'audio/ogg':
      return '.ogg';
    case 'audio/opus':
      return '.opus';
    case 'audio/wav':
    case 'audio/x-wav':
      return '.wav';
    default:
      return '';
  }
}

function addMediaCandidate(candidates, seen, kind, baseUrl, candidateUrl) {
  const normalizedUrl = normalizeCandidateUrl(baseUrl, candidateUrl);
  if (!normalizedUrl || seen.has(normalizedUrl)) {
    return;
  }

  seen.add(normalizedUrl);
  candidates.push({ kind, url: normalizedUrl });
}

function doesCookieDomainMatch(hostname, cookieDomain) {
  const normalizedDomain = String(cookieDomain || '').replace(/^\./, '').toLowerCase();
  const normalizedHost = String(hostname || '').toLowerCase();

  return normalizedHost === normalizedDomain || normalizedHost.endsWith(`.${normalizedDomain}`);
}

function doesCookiePathMatch(requestPath, cookiePath) {
  const normalizedCookiePath = cookiePath || '/';
  const normalizedRequestPath = requestPath || '/';
  return normalizedRequestPath.startsWith(normalizedCookiePath);
}

async function getCookieHeaderForUrl(cookieFile, rawUrl) {
  if (!cookieFile || !fs.existsSync(cookieFile)) {
    return '';
  }

  const parsedUrl = getParsedUrl(rawUrl);
  if (!parsedUrl) {
    return '';
  }

  const fileContent = await fsp.readFile(cookieFile, 'utf8');
  const cookies = [];

  for (const line of fileContent.split(/\r?\n/)) {
    let trimmed = line.trim();
    if (!trimmed) {
      continue;
    }

    if (trimmed.startsWith('#HttpOnly_')) {
      trimmed = trimmed.replace(/^#HttpOnly_/i, '');
    } else if (trimmed.startsWith('#')) {
      continue;
    }

    const fields = trimmed.split('\t');
    if (fields.length < 7) {
      continue;
    }

    const [domain, , cookiePath, secure, expiresAt, name, ...valueParts] = fields;
    const value = valueParts.join('\t');

    if (!doesCookieDomainMatch(parsedUrl.hostname, domain)) {
      continue;
    }

    if (!doesCookiePathMatch(parsedUrl.pathname, cookiePath)) {
      continue;
    }

    if (secure?.toUpperCase() === 'TRUE' && parsedUrl.protocol !== 'https:') {
      continue;
    }

    const expiresNumber = Number(expiresAt);
    if (Number.isFinite(expiresNumber) && expiresNumber > 0 && expiresNumber * 1000 < Date.now()) {
      continue;
    }

    if (!name) {
      continue;
    }

    cookies.push(`${name}=${value}`);
  }

  return cookies.join('; ');
}

async function fetchResolvedHtml(rawUrl, cookieFile = null) {
  const headers = {
    ...buildFetchHeaders(),
  };
  const cookieHeader = await getCookieHeaderForUrl(cookieFile, rawUrl);
  if (cookieHeader) {
    headers.cookie = cookieHeader;
  }

  const response = await fetch(rawUrl, {
    method: 'GET',
    redirect: 'follow',
    headers,
    signal: AbortSignal.timeout(REDIRECT_RESOLUTION_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`A página final retornou ${response.status}.`);
  }

  return {
    html: await response.text(),
    finalUrl: normalizeUrl(response.url || rawUrl),
  };
}

async function extractInstagramPublicPageCandidates(url, cookieFile = null) {
  const candidates = [];
  const seen = new Set();
  let lastError = null;

  for (const sourceUrl of getInstagramPublicPageUrls(url)) {
    try {
      const cookieHeader = await getCookieHeaderForUrl(cookieFile, sourceUrl);
      const args = ['-c', INSTAGRAM_PUBLIC_PAGE_EXTRACTOR_SCRIPT, sourceUrl, cookieHeader];
      const { stdout } = await runCommand('python3', args, REDIRECT_RESOLUTION_TIMEOUT_MS);
      const payload = JSON.parse(stdout);
      const finalUrl = normalizeUrl(payload.final_url || sourceUrl);

      for (const candidateUrl of Array.isArray(payload.video_urls) ? payload.video_urls : []) {
        addMediaCandidate(candidates, seen, 'video', finalUrl, candidateUrl);
      }

      for (const candidateUrl of Array.isArray(payload.image_urls) ? payload.image_urls : []) {
        addMediaCandidate(candidates, seen, 'image', finalUrl, candidateUrl);
      }

      addMediaCandidate(candidates, seen, 'video', finalUrl, payload.iframe_url);

      const oEmbedUrl = normalizeCandidateUrl(finalUrl, payload.oembed_url || '');
      if (oEmbedUrl) {
        try {
          const oEmbedResponse = await fetch(oEmbedUrl, {
            method: 'GET',
            redirect: 'follow',
            headers: buildFetchHeaders(finalUrl),
            signal: AbortSignal.timeout(REDIRECT_RESOLUTION_TIMEOUT_MS),
          });
          const oEmbed = await oEmbedResponse.json();

          addMediaCandidate(candidates, seen, 'image', finalUrl, oEmbed.thumbnail_url);
          addMediaCandidate(candidates, seen, 'video', finalUrl, extractIframeSrc(String(oEmbed.html || '')));
        } catch (error) {
          log('warn', `Falha ao consultar oEmbed de ${redactUrlForLogs(finalUrl)}: ${sanitizeLogMessage(error.message)}`);
        }
      }
    } catch (error) {
      lastError = error;
    }
  }

  if (candidates.length === 0 && lastError) {
    throw lastError;
  }

  return candidates;
}

async function extractInstagramPrivateMediaData(url, cookieFile) {
  if (!cookieFile) {
    throw new Error('O fallback privado do Instagram exige cookies.');
  }

  let lastError = new Error('Nao foi possivel obter os dados privados do Instagram.');
  for (const candidateUrl of getInstagramPublicPageUrls(url)) {
    try {
      const cookieHeader = await getCookieHeaderForUrl(cookieFile, candidateUrl);
      if (!cookieHeader) {
        throw new Error('Nao foi possivel montar o header de cookies do Instagram.');
      }

      const args = ['-c', INSTAGRAM_PRIVATE_MEDIA_EXTRACTOR_SCRIPT, candidateUrl, cookieHeader];
      const { stdout } = await runCommand('python3', args, 45 * 1000);
      return JSON.parse(stdout);
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError;
}

function getInstagramAudioSegmentConfig(mediaData) {
  const startTimeMs = Number(mediaData?.audio_start_time_in_ms);
  const overlapDurationMs = Number(mediaData?.audio_overlap_duration_in_ms);

  if (!Number.isFinite(startTimeMs) && !Number.isFinite(overlapDurationMs)) {
    return null;
  }

  return {
    startTimeMs: Number.isFinite(startTimeMs) ? Math.max(0, startTimeMs) : 0,
    overlapDurationMs: Number.isFinite(overlapDurationMs) ? Math.max(0, overlapDurationMs) : 0,
  };
}

function resolveGeneratedPhotoAudioDurationMs(segmentConfig = null) {
  const explicitDurationMs = Number(segmentConfig?.overlapDurationMs);
  if (Number.isFinite(explicitDurationMs) && explicitDurationMs > 0) {
    return Math.min(explicitDurationMs, DEFAULT_GENERATED_PHOTO_AUDIO_MAX_DURATION_MS);
  }

  return DEFAULT_GENERATED_PHOTO_AUDIO_MAX_DURATION_MS;
}

async function downloadInstagramPrivateApiMedia(url, metadata, cookieFile, options = {}) {
  const { preferVideo = true } = options;
  const mediaData = await extractInstagramPrivateMediaData(url, cookieFile);
  const baseName = sanitizeFileName(mediaData.title || metadata?.title || 'instagram_media');
  const audioSegment = getInstagramAudioSegmentConfig(mediaData);
  const generatedVideoDurationMs = resolveGeneratedPhotoAudioDurationMs(audioSegment);
  const hasInstagramVideo = Array.isArray(mediaData.video_urls) && mediaData.video_urls.length > 0;
  let lastError = new Error('A API privada do Instagram nao retornou midia utilizavel.');

  if (!preferVideo && hasInstagramVideo) {
    throw new Error('Esse post é vídeo. Use /vid ou /aud.');
  }

  if (preferVideo) {
    for (const candidateUrl of Array.isArray(mediaData.video_urls) ? mediaData.video_urls : []) {
      try {
        return await downloadDirectMedia(candidateUrl, baseName, url);
      } catch (error) {
        lastError = error;
      }
    }
  }

  const maxImageItems = preferVideo ? MAX_DOWNLOADED_MEDIA_ITEMS : MAX_DOWNLOADED_PHOTO_ITEMS;
  const imageUrls = Array.isArray(mediaData.image_urls) ? mediaData.image_urls.slice(0, maxImageItems) : [];
  const audioUrls = Array.isArray(mediaData.audio_urls) ? mediaData.audio_urls : [];
  const tempItems = [];
  let trimmedAudioPath = null;

  try {
    const imageItems = [];
    for (let index = 0; index < imageUrls.length; index += 1) {
      const candidateUrl = imageUrls[index];
      const suffix = imageUrls.length > 1 ? `_${index + 1}` : '';
      try {
        const result = await downloadDirectMedia(candidateUrl, `${baseName}${suffix}`, url);
        for (const item of result.items) {
          tempItems.push(item);
          if (item.kind === 'image') {
            imageItems.push(item);
          }
        }
      } catch (error) {
        lastError = error;
      }
    }

    let audioItem = null;
    for (const candidateUrl of audioUrls) {
      try {
        const result = await downloadDirectMedia(candidateUrl, `${baseName}.audio`, url);
        for (const item of result.items) {
          tempItems.push(item);
          if (item.kind === 'audio' || item.kind === 'video') {
            audioItem = item;
            break;
          }
        }
        if (audioItem) {
          break;
        }
      } catch (error) {
        lastError = error;
      }
    }

    if (preferVideo && imageItems.length > 0 && audioItem) {
      let audioSourcePath = audioItem.filePath;
      if (audioSegment && audioSegment.overlapDurationMs > 0) {
        trimmedAudioPath = path.join(TEMP_ROOT_DIR, `${TEMP_FILE_PREFIX}-${createJobId()}.instagram-segment.mp3`);
        await trimAudioFile(
          audioItem.filePath,
          trimmedAudioPath,
          audioSegment.startTimeMs,
          audioSegment.overlapDurationMs,
        );
        audioSourcePath = trimmedAudioPath;
      }

      const outputPath = path.join(TEMP_ROOT_DIR, `${TEMP_FILE_PREFIX}-${createJobId()}.instagram-photo-audio.mp4`);
      await convertImageSequenceWithAudioToVideo(
        imageItems.map((imageItem) => imageItem.filePath),
        audioSourcePath,
        outputPath,
        generatedVideoDurationMs,
      );

      const stats = await fsp.stat(outputPath);
      if (stats.size > MAX_VIDEO_SIZE_BYTES) {
        throw new Error(`Arquivo acima de 50MB (${stats.size} bytes).`);
      }

      await Promise.all(tempItems.map((item) => fsp.rm(item.filePath, { force: true }).catch(() => {})));
      if (trimmedAudioPath) {
        await fsp.rm(trimmedAudioPath, { force: true }).catch(() => {});
      }
      return {
        jobId: null,
        items: [
          {
            kind: 'video',
            filePath: outputPath,
            mimetype: 'video/mp4',
            fileName: `${baseName}.mp4`,
          },
        ],
      };
    }

    if (imageItems.length > 0) {
      await Promise.all(
        tempItems
          .filter((item) => !imageItems.includes(item))
          .map((item) => fsp.rm(item.filePath, { force: true }).catch(() => {})),
      );

      return {
        jobId: null,
        items: imageItems.map((item, index) => ({
          ...item,
          fileName: `${baseName}${imageItems.length > 1 ? `_${index + 1}` : ''}${path.extname(item.filePath).toLowerCase() || '.jpg'}`,
        })),
      };
    }
  } catch (error) {
    await Promise.all(tempItems.map((item) => fsp.rm(item.filePath, { force: true }).catch(() => {})));
    if (trimmedAudioPath) {
      await fsp.rm(trimmedAudioPath, { force: true }).catch(() => {});
    }
    throw error;
  }

  throw lastError;
}

async function downloadInstagramPrivateApiAudio(url, metadata, cookieFile) {
  const mediaData = await extractInstagramPrivateMediaData(url, cookieFile);
  const baseName = sanitizeFileName(mediaData.title || metadata?.title || 'instagram_audio');
  const audioSegment = getInstagramAudioSegmentConfig(mediaData);
  let lastError = new Error('A API privada do Instagram nao retornou audio utilizavel.');

  for (const candidateUrl of Array.isArray(mediaData.audio_urls) ? mediaData.audio_urls : []) {
    try {
      const result = await downloadDirectMedia(candidateUrl, `${baseName}.audio`, url);
      const normalized = await normalizeDownloadResultToAudio(result, baseName);
      if (!audioSegment || audioSegment.overlapDurationMs <= 0 || !normalized.items?.length) {
        return normalized;
      }

      const trimmedPath = path.join(TEMP_ROOT_DIR, `${TEMP_FILE_PREFIX}-${normalized.jobId || createJobId()}.segment.mp3`);
      await trimAudioFile(
        normalized.items[0].filePath,
        trimmedPath,
        audioSegment.startTimeMs,
        resolveGeneratedPhotoAudioDurationMs(audioSegment),
      );
      return {
        jobId: normalized.jobId,
        items: [
          {
            kind: 'audio',
            filePath: trimmedPath,
            mimetype: 'audio/mpeg',
            fileName: `${baseName}.mp3`,
          },
        ],
      };
    } catch (error) {
      lastError = error;
    }
  }

  for (const candidateUrl of Array.isArray(mediaData.video_urls) ? mediaData.video_urls : []) {
    try {
      const result = await downloadDirectMedia(candidateUrl, baseName, url);
      return await normalizeDownloadResultToAudio(result, baseName);
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError;
}

function collectPageMediaCandidatesFromHtml(html, finalUrl, candidates, seen) {
  for (const propertyName of ['og:video', 'og:video:url', 'og:video:secure_url', 'twitter:player:stream']) {
    for (const value of extractMetaContents(html, propertyName)) {
      addMediaCandidate(candidates, seen, 'video', finalUrl, value);
    }
  }

  for (const propertyName of ['og:image', 'og:image:url', 'twitter:image', 'twitter:image:src', 'twitter:image0', 'twitter:image1', 'twitter:image2', 'twitter:image3']) {
    for (const value of extractMetaContents(html, propertyName)) {
      addMediaCandidate(candidates, seen, 'image', finalUrl, value);
    }
  }

  addMediaCandidate(candidates, seen, 'video', finalUrl, extractIframeSrc(html));
}

async function convertStillImageWithAudioToVideo(imagePath, audioPath, outputPath, maxDurationMs = 0) {
  const args = [
    '-y',
    '-loglevel',
    'error',
    '-loop',
    '1',
    '-i',
    imagePath,
    '-i',
    audioPath,
    '-vf',
    'scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p',
    '-c:v',
    'libx264',
    '-tune',
    'stillimage',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
  ];

  if (maxDurationMs > 0) {
    args.push('-t', formatFfmpegSeconds(maxDurationMs / 1000));
  }

  args.push(
    '-shortest',
    '-movflags',
    '+faststart',
    outputPath,
  );

  await runCommand('ffmpeg', args, 90 * 1000);
}

function formatFfmpegSeconds(seconds) {
  const normalizedSeconds = Math.max(0, Number(seconds) || 0);
  return normalizedSeconds.toFixed(3);
}

async function trimAudioFile(inputPath, outputPath, startMs = 0, durationMs = 0) {
  const startSeconds = Math.max(0, Number(startMs) || 0) / 1000;
  const durationSeconds = Math.max(0, Number(durationMs) || 0) / 1000;
  const args = [
    '-y',
    '-loglevel',
    'error',
    '-ss',
    formatFfmpegSeconds(startSeconds),
    '-i',
    inputPath,
  ];

  if (durationSeconds > 0) {
    args.push('-t', formatFfmpegSeconds(durationSeconds));
  }

  args.push(
    '-vn',
    '-c:a',
    'libmp3lame',
    '-q:a',
    '2',
    outputPath,
  );

  await runCommand('ffmpeg', args, 90 * 1000);
}

function escapeConcatFilePath(filePath) {
  return String(filePath).replace(/'/g, "'\\''");
}

async function getMediaDurationSeconds(filePath) {
  const args = [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=noprint_wrappers=1:nokey=1',
    filePath,
  ];
  const { stdout } = await runCommand('ffprobe', args, 30 * 1000);
  const duration = Number.parseFloat(String(stdout || '').trim());

  if (!Number.isFinite(duration) || duration <= 0) {
    throw new Error('Não foi possível determinar a duração do áudio.');
  }

  return duration;
}

async function getMediaProbeData(filePath) {
  const args = [
    '-v',
    'error',
    '-show_format',
    '-show_streams',
    '-print_format',
    'json',
    filePath,
  ];
  const { stdout } = await runCommand('ffprobe', args, 30 * 1000);

  try {
    return JSON.parse(stdout || '{}');
  } catch (error) {
    throw new Error(`Não foi possível analisar a mídia gerada: ${sanitizeLogMessage(error.message)}`);
  }
}

function getProbeStream(probeData, codecType) {
  return (Array.isArray(probeData?.streams) ? probeData.streams : []).find((stream) => stream?.codec_type === codecType) || null;
}

function isWhatsAppCompatibleVideoProbe(probeData) {
  const videoStream = getProbeStream(probeData, 'video');
  if (!videoStream) {
    return false;
  }

  const videoCodec = String(videoStream.codec_name || '').toLowerCase();
  const pixelFormat = String(videoStream.pix_fmt || '').toLowerCase();
  const audioStream = getProbeStream(probeData, 'audio');
  const audioCodec = String(audioStream?.codec_name || '').toLowerCase();

  return (
    videoCodec === 'h264' &&
    (!pixelFormat || pixelFormat === 'yuv420p') &&
    (!audioStream || ['aac', 'mp3'].includes(audioCodec))
  );
}

async function normalizeVideoForWhatsApp(inputPath, outputPath, audioPath = null) {
  const args = [
    '-y',
    '-loglevel',
    'error',
    '-i',
    inputPath,
  ];

  if (audioPath) {
    args.push('-i', audioPath);
  }

  args.push(
    '-map',
    '0:v:0',
    '-map',
    audioPath ? '1:a:0?' : '0:a:0?',
    '-vf',
    'scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-profile:v',
    'high',
    '-level',
    '4.1',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-ac',
    '2',
    '-ar',
    '44100',
    '-movflags',
    '+faststart',
  );

  if (audioPath) {
    args.push('-shortest');
  }

  args.push(outputPath);
  await runCommand('ffmpeg', args, VIDEO_NORMALIZE_TIMEOUT_MS);
}

async function prepareVideoFileInfoForDelivery(jobId, fileInfo, index, fallbackAudioInfo = null) {
  const probeData = await getMediaProbeData(fileInfo.filePath);
  const videoStream = getProbeStream(probeData, 'video');
  const audioStream = getProbeStream(probeData, 'audio');

  if (!videoStream) {
    if (audioStream) {
      return {
        fileInfo: {
          ...fileInfo,
          kind: 'audio',
          mimetype: fileInfo.mimetype.startsWith('audio/') ? fileInfo.mimetype : 'audio/mp4',
        },
        consumeFallbackAudio: false,
      };
    }

    throw new Error('O arquivo baixado não possui stream de vídeo utilizável.');
  }

  const shouldMuxFallbackAudio = !audioStream && Boolean(fallbackAudioInfo?.filePath);
  const shouldNormalize = shouldMuxFallbackAudio || !isWhatsAppCompatibleVideoProbe(probeData);

  if (!shouldNormalize) {
    return {
      fileInfo,
      consumeFallbackAudio: false,
    };
  }

  const outputPath = path.join(TEMP_ROOT_DIR, `${TEMP_FILE_PREFIX}-${jobId}.normalized-${index}.mp4`);
  await normalizeVideoForWhatsApp(fileInfo.filePath, outputPath, shouldMuxFallbackAudio ? fallbackAudioInfo.filePath : null);

  const outputStats = await fsp.stat(outputPath);
  await fsp.rm(fileInfo.filePath, { force: true }).catch(() => {});

  return {
    fileInfo: {
      kind: 'video',
      extension: '.mp4',
      mimetype: 'video/mp4',
      filePath: outputPath,
      size: outputStats.size,
    },
    consumeFallbackAudio: shouldMuxFallbackAudio,
  };
}

async function prepareClassifiedMediaForDelivery(classified, jobId) {
  const prepared = {
    video: [],
    image: [...classified.image],
    audio: [],
  };
  const availableAudioInfos = [...classified.audio];

  for (let index = 0; index < classified.video.length; index += 1) {
    const videoInfo = classified.video[index];
    const fallbackAudioInfo = availableAudioInfos[0] || null;
    const preparedVideo = await prepareVideoFileInfoForDelivery(jobId, videoInfo, index + 1, fallbackAudioInfo);

    if (preparedVideo.consumeFallbackAudio && fallbackAudioInfo) {
      availableAudioInfos.shift();
      await fsp.rm(fallbackAudioInfo.filePath, { force: true }).catch(() => {});
    }

    if (preparedVideo.fileInfo.kind === 'audio') {
      prepared.audio.push(preparedVideo.fileInfo);
    } else {
      prepared.video.push(preparedVideo.fileInfo);
    }
  }

  prepared.audio.push(...availableAudioInfos);
  return prepared;
}

async function convertImageSequenceWithAudioToVideo(imagePaths, audioPath, outputPath, maxDurationMs = 0) {
  if (imagePaths.length === 0) {
    throw new Error('Nenhuma imagem foi fornecida para montar o slideshow.');
  }

  if (imagePaths.length === 1) {
    await convertStillImageWithAudioToVideo(imagePaths[0], audioPath, outputPath, maxDurationMs);
    return;
  }

  const duration = await getMediaDurationSeconds(audioPath);
  const effectiveDuration = maxDurationMs > 0 ? Math.min(duration, maxDurationMs / 1000) : duration;
  const secondsPerImage = Math.max(effectiveDuration / imagePaths.length, 0.75);
  const concatFilePath = `${outputPath}.concat.txt`;
  const concatLines = [];

  for (const imagePath of imagePaths) {
    concatLines.push(`file '${escapeConcatFilePath(imagePath)}'`);
    concatLines.push(`duration ${secondsPerImage.toFixed(3)}`);
  }

  concatLines.push(`file '${escapeConcatFilePath(imagePaths[imagePaths.length - 1])}'`);
  await fsp.writeFile(concatFilePath, `${concatLines.join('\n')}\n`, { mode: SENSITIVE_FILE_MODE });

  try {
    const args = [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concatFilePath,
      '-i',
      audioPath,
      '-vf',
      'scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p',
      '-c:v',
      'libx264',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
    ];

    if (maxDurationMs > 0) {
      args.push('-t', formatFfmpegSeconds(maxDurationMs / 1000));
    }

    args.push(
      '-shortest',
      '-movflags',
      '+faststart',
      outputPath,
    );

    await runCommand('ffmpeg', args, 3 * 60 * 1000);
  } finally {
    await fsp.rm(concatFilePath, { force: true }).catch(() => {});
  }
}

async function extractAudioFromVideoFile(inputPath, outputPath) {
  const args = [
    '-y',
    '-loglevel',
    'error',
    '-i',
    inputPath,
    '-vn',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '192k',
    outputPath,
  ];

  await runCommand('ffmpeg', args, 90 * 1000);
}

function isTranscriptionRuntimeAvailable() {
  return fs.existsSync(TRANSCRIPTION_SCRIPT_PATH);
}

function shouldAttemptHistoryTranscription(entry) {
  if (!entry?.mediaDescriptor || !entry?.message) {
    return false;
  }

  if (!['pending', 'error', 'failed'].includes(entry.transcriptStatus)) {
    return false;
  }

  const { fileLength, durationSeconds } = entry.mediaDescriptor;
  if (fileLength !== null && fileLength > TRANSCRIPTION_MAX_FILE_LENGTH_BYTES) {
    return false;
  }

  if (durationSeconds !== null && durationSeconds > TRANSCRIPTION_MAX_MEDIA_DURATION_SECONDS) {
    return false;
  }

  return true;
}

async function downloadInboundMediaToFile(socket, message, descriptor, outputPath) {
  const normalizedMessageContent = unwrapMessageContent(message.message);
  const normalizedMessage = normalizedMessageContent === message.message
    ? message
    : { ...message, message: normalizedMessageContent };

  const mediaStream = await downloadMediaMessage(
    normalizedMessage,
    'stream',
    {},
    {
      logger: silentLogger,
      reuploadRequest: socket.updateMediaMessage,
    },
  );

  if (!mediaStream || typeof mediaStream[Symbol.asyncIterator] !== 'function') {
    throw new Error('Nao foi possivel baixar a midia para transcricao.');
  }

  const handle = await fsp.open(outputPath, 'w', SENSITIVE_FILE_MODE);
  let totalBytes = 0;

  try {
    for await (const chunk of mediaStream) {
      totalBytes += chunk.length;
      if (totalBytes > TRANSCRIPTION_MAX_FILE_LENGTH_BYTES) {
        throw new Error('A midia excede o limite permitido para transcricao.');
      }

      await handle.write(chunk);
    }
  } finally {
    await handle.close();
  }

  if (totalBytes === 0) {
    throw new Error('A midia recebida veio vazia para transcricao.');
  }

  return {
    filePath: outputPath,
    size: totalBytes,
    sourceType: descriptor.sourceType,
  };
}

async function transcribeAudioFile(inputPath) {
  if (!isTranscriptionRuntimeAvailable()) {
    throw new Error('Runtime local de transcricao nao configurado.');
  }

  const runtime = await ensureTranscriptionRuntime();
  const args = [TRANSCRIPTION_SCRIPT_PATH, inputPath, '--model', TRANSCRIPTION_MODEL];
  const { stdout } = await runCommand(
    runtime.pythonBin,
    args,
    TRANSCRIPTION_TIMEOUT_MS,
    {
      env: {
        HF_HOME: TRANSCRIPTION_CACHE_DIR,
        XDG_CACHE_HOME: TRANSCRIPTION_CACHE_DIR,
      },
    },
  );

  const payload = JSON.parse(stdout || '{}');
  const text = normalizeAskText(payload.text || '', 4000);
  if (!text) {
    throw new Error('A transcricao veio vazia.');
  }

  return {
    text,
    language: String(payload.language || '').trim(),
  };
}

async function ensureHistoryEntryTranscript(socket, entry) {
  return await ensureChatHistoryEntryTranscript(socket, entry);
}

async function getDownloadedFileInfos(filePaths) {
  const fileInfos = [];

  for (const filePath of filePaths) {
    const outputInfo = getMediaOutputInfo(filePath);
    if (!outputInfo) {
      continue;
    }

    const stats = await fsp.stat(filePath);
    fileInfos.push({
      ...outputInfo,
      filePath,
      size: stats.size,
    });
  }

  return fileInfos;
}

function classifyDownloadedFileInfos(fileInfos) {
  return {
    video: fileInfos.filter((fileInfo) => fileInfo.kind === 'video'),
    image: fileInfos.filter((fileInfo) => fileInfo.kind === 'image'),
    audio: fileInfos.filter((fileInfo) => fileInfo.kind === 'audio'),
  };
}

function getMaxDownloadedItems(mode = 'media') {
  return mode === 'photo' ? MAX_DOWNLOADED_PHOTO_ITEMS : MAX_DOWNLOADED_MEDIA_ITEMS;
}

async function createItemsFromFileInfos(fileInfos, baseName) {
  const items = [];
  let totalBytes = 0;

  for (let index = 0; index < fileInfos.length; index += 1) {
    const fileInfo = fileInfos[index];
    const maxAllowedBytes = fileInfo.kind === 'audio' ? MAX_AUDIO_SIZE_BYTES : MAX_VIDEO_SIZE_BYTES;
    if (fileInfo.size > maxAllowedBytes) {
      throw new Error(`Arquivo acima de 50MB (${fileInfo.size} bytes).`);
    }

    totalBytes += fileInfo.size;
    if (totalBytes > MAX_TOTAL_DOWNLOAD_SIZE_BYTES) {
      throw new Error(`O conjunto de mídias excedeu o limite total de ${Math.round(MAX_TOTAL_DOWNLOAD_SIZE_BYTES / (1024 * 1024))}MB.`);
    }

    const suffix = fileInfos.length > 1 ? `_${index + 1}` : '';
    items.push({
      kind: fileInfo.kind,
      filePath: fileInfo.filePath,
      mimetype: fileInfo.mimetype,
      fileName: `${baseName}${suffix}${fileInfo.extension}`,
    });
  }

  return items;
}

async function createDownloadedMediaItems(jobId, stdout, baseName, options = {}) {
  const { mode = 'media' } = options;
  const maxDownloadedItems = getMaxDownloadedItems(mode);
  const filePaths = (await resolveDownloadedFiles(jobId, stdout)).slice(0, maxDownloadedItems);

  if (filePaths.length === 0) {
    throw new Error('O download foi concluído sem retornar arquivos finais.');
  }

  const fileInfos = await getDownloadedFileInfos(filePaths);
  if (fileInfos.length === 0) {
    throw new Error('Nenhum arquivo de imagem, vídeo ou áudio suportado foi encontrado após o download.');
  }

  const classified = classifyDownloadedFileInfos(fileInfos);

  if (mode === 'audio') {
    let audioInfos = classified.audio;

    if (audioInfos.length === 0 && classified.video.length > 0) {
      const extractedAudioInfos = [];
      for (let index = 0; index < classified.video.length && index < maxDownloadedItems; index += 1) {
        const videoInfo = classified.video[index];
        const outputPath = path.join(TEMP_ROOT_DIR, `${TEMP_FILE_PREFIX}-${jobId}.audio-${index + 1}.mp3`);
        await extractAudioFromVideoFile(videoInfo.filePath, outputPath);
        const stats = await fsp.stat(outputPath);
        extractedAudioInfos.push({
          kind: 'audio',
          extension: '.mp3',
          mimetype: 'audio/mpeg',
          filePath: outputPath,
          size: stats.size,
        });
      }
      audioInfos = extractedAudioInfos;
    }

    if (audioInfos.length === 0) {
      throw new Error('Nenhum áudio utilizável foi encontrado após o download.');
    }

    return await createItemsFromFileInfos(audioInfos.slice(0, maxDownloadedItems), baseName);
  }

  if (mode === 'photo') {
    if (classified.image.length === 0) {
      throw new Error('O post não retornou fotos baixáveis.');
    }

    return await createItemsFromFileInfos(
      classified.image.slice(0, maxDownloadedItems),
      baseName,
    );
  }

  const preparedClassified = await prepareClassifiedMediaForDelivery(classified, jobId);

  if (preparedClassified.video.length === 0 && preparedClassified.image.length > 0 && preparedClassified.audio.length > 0) {
    const selectedImages = preparedClassified.image.slice(0, maxDownloadedItems);
    const audioInfo = preparedClassified.audio[0];
    const outputPath = path.join(TEMP_ROOT_DIR, `${TEMP_FILE_PREFIX}-${jobId}.photo-audio.mp4`);

    await convertImageSequenceWithAudioToVideo(
      selectedImages.map((imageInfo) => imageInfo.filePath),
      audioInfo.filePath,
      outputPath,
      DEFAULT_GENERATED_PHOTO_AUDIO_MAX_DURATION_MS,
    );

    const stats = await fsp.stat(outputPath);
    return await createItemsFromFileInfos(
      [
        {
          kind: 'video',
          extension: '.mp4',
          mimetype: 'video/mp4',
          filePath: outputPath,
          size: stats.size,
        },
      ],
      baseName,
    );
  }

  const orderedFileInfos = [
    ...preparedClassified.video,
    ...preparedClassified.image,
    ...(preparedClassified.video.length === 0 && preparedClassified.image.length === 0 ? preparedClassified.audio : []),
  ].slice(0, maxDownloadedItems);

  const items = await createItemsFromFileInfos(orderedFileInfos, baseName);
  if (items.length === 0) {
    throw new Error('Nenhum arquivo de imagem, vídeo ou áudio suportado foi encontrado após o download.');
  }

  return items;
}

async function getMediaMetadata(url) {
  const baseArgs = [...getYtDlpRuntimeArgs(url), '--dump-single-json', '--no-warnings', '--skip-download'];

  if (shouldDisablePlaylist(url)) {
    baseArgs.push('--no-playlist');
  }

  let lastError = null;
  for (const cookieFile of getCookieCandidatesForUrl(url)) {
    const args = [...baseArgs];
    if (cookieFile) {
      args.push('--cookies', cookieFile);
    }

    args.push(url);

    try {
      const { stdout } = await runCommand('yt-dlp', args, 90 * 1000);
      return JSON.parse(stdout);
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError || new Error('Não foi possível obter os metadados da mídia.');
}

async function runYtDlpDownload(url, metadata, extraArgs, cookieFile = null, options = {}) {
  const jobId = createJobId();
  const outputTemplate = path.join(TEMP_ROOT_DIR, `${TEMP_FILE_PREFIX}-${jobId}.%(autonumber)s.%(ext)s`);
  const maxDownloads = getMaxDownloadedItems(options.mode || 'media');
  const args = [
    ...getYtDlpRuntimeArgs(url),
    '--no-progress',
    '--no-warnings',
    '--restrict-filenames',
    '--max-downloads',
    String(maxDownloads),
    '--retries',
    '3',
    '--fragment-retries',
    '3',
    '--max-filesize',
    '50M',
    '--output',
    outputTemplate,
    '--print',
    'after_move:filepath',
    ...extraArgs,
  ];

  if (shouldDisablePlaylist(url)) {
    args.push('--no-playlist');
  }

  if (cookieFile) {
    args.push('--cookies', cookieFile);
  }

  args.push(url);

  try {
    const { stdout } = await runCommand('yt-dlp', args);
    return {
      jobId,
      items: await createDownloadedMediaItems(jobId, stdout, sanitizeFileName(metadata?.title || 'media'), options),
    };
  } catch (error) {
    await cleanupTempFiles(jobId);
    throw error;
  }
}

async function downloadDirectMedia(url, baseName, referer = null) {
  const jobId = createJobId();
  let outputPath = null;

  try {
    const response = await fetch(url, {
      method: 'GET',
      redirect: 'follow',
      headers: buildFetchHeaders(referer),
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
    });

    if (!response.ok || !response.body) {
      throw new Error(`Falha ao baixar mídia direta (${response.status}).`);
    }

    const finalUrl = response.url || url;
    const contentType = String(response.headers.get('content-type') || '')
      .split(';')[0]
      .trim()
      .toLowerCase();
    let extension = getExtensionFromContentType(contentType);

    if (!extension) {
      try {
        const parsedUrl = new URL(finalUrl);
        extension = path.extname(parsedUrl.pathname).toLowerCase() || getFormatQueryExtension(parsedUrl);
      } catch {
        extension = '';
      }
    }

    const outputInfo = getMediaOutputInfo(`file${extension}`);
    if (!outputInfo) {
      throw new Error('A URL final não retornou uma imagem, áudio ou vídeo suportado.');
    }

    const maxBytes = outputInfo.kind === 'audio' ? MAX_AUDIO_SIZE_BYTES : MAX_VIDEO_SIZE_BYTES;

    outputPath = path.join(TEMP_ROOT_DIR, `${TEMP_FILE_PREFIX}-${jobId}.direct${extension}`);
    const handle = await fsp.open(outputPath, 'w', SENSITIVE_FILE_MODE);
    let totalBytes = 0;

    try {
      for await (const chunk of response.body) {
        totalBytes += chunk.length;
        if (totalBytes > maxBytes) {
          throw new Error(`Arquivo acima de ${Math.round(maxBytes / (1024 * 1024))}MB (${totalBytes} bytes).`);
        }

        await handle.write(chunk);
      }
    } finally {
      await handle.close();
    }

    if (totalBytes === 0) {
      throw new Error('A mídia direta foi baixada vazia.');
    }

    return {
      jobId,
      items: [
        {
          kind: outputInfo.kind,
          filePath: outputPath,
          mimetype: outputInfo.mimetype,
          fileName: `${sanitizeFileName(baseName)}${extension}`,
        },
      ],
    };
  } catch (error) {
    await cleanupTempFiles(jobId);
    throw error;
  }
}

async function extractPageMediaCandidates(url, cookieFile = null) {
  if (isInstagramHost(getNormalizedHost(url))) {
    try {
      const instagramCandidates = await extractInstagramPublicPageCandidates(url, cookieFile);
      if (instagramCandidates.length > 0) {
        return instagramCandidates;
      }
    } catch (error) {
      log('warn', `Falha na extração pública do Instagram para ${redactUrlForLogs(url)}: ${sanitizeLogMessage(error.message)}`);
    }
  }

  const sourceUrls = isInstagramHost(getNormalizedHost(url))
    ? getInstagramPublicPageUrls(url)
    : [normalizeUrl(url)];
  const candidates = [];
  const seen = new Set();
  let lastError = null;

  for (const sourceUrl of sourceUrls) {
    try {
      const { html, finalUrl } = await fetchResolvedHtml(sourceUrl, cookieFile);
      collectPageMediaCandidatesFromHtml(html, finalUrl, candidates, seen);

      const oEmbedUrl = extractLinkByType(html, 'application/json+oembed');
      if (oEmbedUrl) {
        try {
          const oEmbedResponse = await fetch(normalizeCandidateUrl(finalUrl, oEmbedUrl), {
            method: 'GET',
            redirect: 'follow',
            headers: buildFetchHeaders(finalUrl),
            signal: AbortSignal.timeout(REDIRECT_RESOLUTION_TIMEOUT_MS),
          });
          const oEmbed = await oEmbedResponse.json();

          addMediaCandidate(candidates, seen, 'image', finalUrl, oEmbed.thumbnail_url);
          addMediaCandidate(candidates, seen, 'video', finalUrl, extractIframeSrc(String(oEmbed.html || '')));
        } catch (error) {
          log('warn', `Falha ao consultar oEmbed de ${redactUrlForLogs(finalUrl)}: ${sanitizeLogMessage(error.message)}`);
        }
      }
    } catch (error) {
      lastError = error;
    }
  }

  if (candidates.length === 0 && lastError) {
    throw lastError;
  }

  return candidates;
}

async function extractXSyndicationMediaCandidates(url) {
  const statusId = extractXStatusId(url);
  if (!statusId) {
    return [];
  }

  const response = await fetch(`https://cdn.syndication.twimg.com/tweet-result?id=${statusId}&token=token`, {
    method: 'GET',
    redirect: 'follow',
    headers: buildFetchHeaders(url),
    signal: AbortSignal.timeout(REDIRECT_RESOLUTION_TIMEOUT_MS),
  });

  if (!response.ok) {
    throw new Error(`Syndication do X retornou ${response.status}.`);
  }

  const tweetData = await response.json();
  if (!tweetData || typeof tweetData !== 'object' || Object.keys(tweetData).length === 0) {
    throw new Error('Syndication do X não retornou mídia pública.');
  }

  const candidates = [];
  const seen = new Set();
  const requestedPhotoIndex = extractXPhotoIndex(url);
  const photos = Array.isArray(tweetData.photos) ? tweetData.photos : [];
  const selectedPhotos =
    requestedPhotoIndex !== null && photos[requestedPhotoIndex]
      ? [photos[requestedPhotoIndex]]
      : photos;

  for (const photo of selectedPhotos) {
    addMediaCandidate(candidates, seen, 'image', url, photo?.url);
  }

  const mediaDetails = Array.isArray(tweetData.mediaDetails) ? tweetData.mediaDetails : [];
  for (const detail of mediaDetails) {
    if (detail?.type === 'photo') {
      addMediaCandidate(candidates, seen, 'image', url, detail.media_url_https);
      addMediaCandidate(candidates, seen, 'image', url, detail.media_url);
    }
  }

  return candidates;
}

async function downloadXSyndicationMedia(url, metadata) {
  const candidates = await extractXSyndicationMediaCandidates(url);
  if (candidates.length === 0) {
    throw new Error('O X não expôs foto pública nesse post.');
  }

  const baseName = sanitizeFileName(metadata?.title || 'media');
  let lastError = new Error('O X não expôs foto pública nesse post.');
  const imageItems = [];

  for (let index = 0; index < candidates.length; index += 1) {
    const candidate = candidates[index];
    try {
      const suffix = candidates.length > 1 ? `_${index + 1}` : '';
      const result = await downloadDirectMedia(candidate.url, `${baseName}${suffix}`, url);
      for (const item of result.items) {
        if (item.kind === 'image') {
          imageItems.push(item);
        } else if (item.filePath) {
          await fsp.rm(item.filePath, { force: true }).catch(() => {});
        }
      }
    } catch (error) {
      lastError = error;
    }
  }

  if (imageItems.length > 0) {
    return {
      jobId: null,
      items: imageItems.map((item, index) => ({
        ...item,
        fileName: `${baseName}${imageItems.length > 1 ? `_${index + 1}` : ''}${path.extname(item.filePath).toLowerCase() || '.jpg'}`,
      })),
    };
  }

  throw lastError;
}

async function downloadPageMedia(url, metadata, depth, cookieFile = null, options = {}) {
  const { requestedKind = 'any' } = options;
  const candidates = await extractPageMediaCandidates(url, cookieFile);
  const noMediaMessage =
    requestedKind === 'image'
      ? 'A página final não expôs fotos baixáveis.'
      : 'A página final não expôs foto ou vídeo baixável.';
  let lastError = new Error(noMediaMessage);
  const baseName = sanitizeFileName(metadata?.title || 'media');

  if (requestedKind === 'image') {
    const imageCandidates = candidates.filter((candidate) => candidate.url !== url && candidate.kind === 'image');
    const imageItems = [];

    for (let index = 0; index < imageCandidates.length; index += 1) {
      const candidate = imageCandidates[index];
      try {
        const suffix = imageCandidates.length > 1 ? `_${index + 1}` : '';
        const result = await downloadDirectMedia(candidate.url, `${baseName}${suffix}`, url);
        for (const item of result.items) {
          if (item.kind === 'image') {
            imageItems.push(item);
          } else if (item.filePath) {
            await fsp.rm(item.filePath, { force: true }).catch(() => {});
          }
        }
      } catch (error) {
        lastError = error;
      }
    }

    if (imageItems.length > 0) {
      return {
        jobId: null,
        items: imageItems.map((item, index) => ({
          ...item,
          fileName: `${baseName}${imageItems.length > 1 ? `_${index + 1}` : ''}${path.extname(item.filePath).toLowerCase() || '.jpg'}`,
        })),
      };
    }

    throw lastError;
  }

  for (const candidate of candidates) {
    try {
      if (candidate.url === url) {
        continue;
      }

      if (requestedKind === 'image' && candidate.kind !== 'image') {
        continue;
      }

      if (isDirectMediaUrl(candidate.url) || candidate.kind === 'image') {
        return await downloadDirectMedia(candidate.url, baseName, url);
      }

      if (requestedKind !== 'image' && depth < 1 && isSupportedUrl(candidate.url)) {
        return await downloadMedia(candidate.url, depth + 1);
      }
    } catch (error) {
      lastError = error;
    }
  }

  throw lastError;
}

function metadataHasVideoContent(metadata) {
  if (!metadata || typeof metadata !== 'object') {
    return false;
  }

  if (metadata.is_video === true || metadata.was_live === true) {
    return true;
  }

  const ext = String(metadata.ext || '').toLowerCase();
  if (OUTPUT_VIDEO_EXTENSIONS.has(`.${ext}`)) {
    return true;
  }

  if (Array.isArray(metadata.formats)) {
    for (const format of metadata.formats) {
      if (!format || typeof format !== 'object') {
        continue;
      }

      const formatExt = String(format.ext || '').toLowerCase();
      if (
        OUTPUT_VIDEO_EXTENSIONS.has(`.${formatExt}`) ||
        (typeof format.vcodec === 'string' && format.vcodec !== 'none')
      ) {
        return true;
      }
    }
  }

  if (Array.isArray(metadata.entries)) {
    return metadata.entries.some((entry) => metadataHasVideoContent(entry));
  }

  return false;
}

function isInstagramAuthOrRateLimitError(error) {
  const message = sanitizeLogMessage(error?.message || '').toLowerCase();
  if (!message) {
    return false;
  }

  return (
    message.includes('requested content is not available') ||
    message.includes('rate-limit reached') ||
    message.includes('login required') ||
    message.includes('http error 429') ||
    message.includes('too many requests')
  );
}

function collectMetadataImageCandidates(metadata, sourceUrl, candidates = [], seen = new Set()) {
  if (!metadata || typeof metadata !== 'object') {
    return candidates;
  }

  const ext = String(metadata.ext || '').toLowerCase();
  if (OUTPUT_IMAGE_EXTENSIONS.has(`.${ext}`)) {
    addMediaCandidate(candidates, seen, 'image', sourceUrl, metadata.url);
  }

  addMediaCandidate(candidates, seen, 'image', sourceUrl, metadata.thumbnail);

  if (Array.isArray(metadata.thumbnails)) {
    for (const thumbnail of metadata.thumbnails) {
      addMediaCandidate(candidates, seen, 'image', sourceUrl, thumbnail?.url);
    }
  }

  if (Array.isArray(metadata.entries)) {
    for (const entry of metadata.entries) {
      collectMetadataImageCandidates(entry, sourceUrl, candidates, seen);
    }
  }

  return candidates;
}

function collectMetadataAudioCandidates(metadata, sourceUrl, candidates = [], seen = new Set()) {
  if (!metadata || typeof metadata !== 'object') {
    return candidates;
  }

  const ext = String(metadata.ext || '').toLowerCase();
  if (OUTPUT_AUDIO_EXTENSIONS.has(`.${ext}`)) {
    addMediaCandidate(candidates, seen, 'audio', sourceUrl, metadata.url);
  }

  const formatCollections = [
    Array.isArray(metadata.requested_formats) ? metadata.requested_formats : [],
    Array.isArray(metadata.formats) ? metadata.formats : [],
  ];

  for (const formats of formatCollections) {
    for (const format of formats) {
      if (!format || typeof format !== 'object' || !format.url) {
        continue;
      }

      const formatExt = String(format.ext || '').toLowerCase();
      const isAudioOnly =
        (typeof format.acodec === 'string' && format.acodec !== 'none') &&
        (!format.vcodec || format.vcodec === 'none');

      if (OUTPUT_AUDIO_EXTENSIONS.has(`.${formatExt}`) || isAudioOnly) {
        addMediaCandidate(candidates, seen, 'audio', sourceUrl, format.url);
      }
    }
  }

  if (Array.isArray(metadata.entries)) {
    for (const entry of metadata.entries) {
      collectMetadataAudioCandidates(entry, sourceUrl, candidates, seen);
    }
  }

  return candidates;
}

async function downloadMetadataImageAudioFallback(url, metadata, options = {}) {
  const { preferVideo = true } = options;
  const maxImageItems = preferVideo ? MAX_DOWNLOADED_MEDIA_ITEMS : MAX_DOWNLOADED_PHOTO_ITEMS;
  const imageCandidates = collectMetadataImageCandidates(metadata, url).slice(0, maxImageItems);
  if (imageCandidates.length === 0) {
    throw new Error('O metadata não expôs imagens baixáveis para montar a mídia.');
  }

  const baseName = sanitizeFileName(metadata?.title || 'media');
  const audioCandidates = collectMetadataAudioCandidates(metadata, url);
  const tempItems = [];
  let lastError = new Error('O metadata não retornou imagens ou áudio utilizáveis nesse post.');

  try {
    const imageItems = [];

    for (let index = 0; index < imageCandidates.length; index += 1) {
      const candidate = imageCandidates[index];
      const suffix = imageCandidates.length > 1 ? `_${index + 1}` : '';
      try {
        const result = await downloadDirectMedia(candidate.url, `${baseName}${suffix}`, url);

        for (const item of result.items) {
          tempItems.push(item);
          if (item.kind === 'image') {
            imageItems.push(item);
          }
        }
      } catch (error) {
        lastError = error;
      }
    }

    if (imageItems.length === 0) {
      throw lastError;
    }

    let audioItem = null;
    for (const candidate of audioCandidates) {
      try {
        const result = await downloadDirectMedia(candidate.url, `${baseName}.audio`, url);
        for (const item of result.items) {
          tempItems.push(item);
          if (item.kind === 'audio') {
            audioItem = item;
            break;
          }
        }
        if (audioItem) {
          break;
        }
      } catch (error) {
        lastError = error;
      }
    }

    if (preferVideo && audioItem) {
      const outputPath = path.join(TEMP_ROOT_DIR, `${TEMP_FILE_PREFIX}-${createJobId()}.metadata-photo-audio.mp4`);
      await convertImageSequenceWithAudioToVideo(
        imageItems.map((imageItem) => imageItem.filePath),
        audioItem.filePath,
        outputPath,
        DEFAULT_GENERATED_PHOTO_AUDIO_MAX_DURATION_MS,
      );

      const stats = await fsp.stat(outputPath);
      if (stats.size > MAX_VIDEO_SIZE_BYTES) {
        throw new Error(`Arquivo acima de 50MB (${stats.size} bytes).`);
      }

      await Promise.all(tempItems.map((item) => fsp.rm(item.filePath, { force: true }).catch(() => {})));

      return {
        jobId: null,
        items: [
          {
            kind: 'video',
            filePath: outputPath,
            mimetype: 'video/mp4',
            fileName: `${baseName}.mp4`,
          },
        ],
      };
    }

    let totalBytes = 0;
    for (const item of imageItems) {
      const stats = await fsp.stat(item.filePath);
      totalBytes += stats.size;
      if (totalBytes > MAX_TOTAL_DOWNLOAD_SIZE_BYTES) {
        throw new Error(`O conjunto de mídias excedeu o limite total de ${Math.round(MAX_TOTAL_DOWNLOAD_SIZE_BYTES / (1024 * 1024))}MB.`);
      }
    }

    return {
      jobId: null,
      items: imageItems.map((item, index) => ({
        ...item,
        fileName: `${baseName}${imageItems.length > 1 ? `_${index + 1}` : ''}${path.extname(item.filePath).toLowerCase() || '.jpg'}`,
      })),
    };
  } catch (error) {
    await Promise.all(tempItems.map((item) => fsp.rm(item.filePath, { force: true }).catch(() => {})));
    throw error;
  }
}

async function downloadMedia(url, depth = 0) {
  let metadata = null;
  try {
    metadata = await getMediaMetadata(url);
  } catch (error) {
    log('warn', `Falha ao sondar metadados de ${redactUrlForLogs(url)}: ${sanitizeLogMessage(error.message)}`);
  }

  let lastError = new Error('Nenhuma tentativa de download foi concluída.');
  const redactedUrl = redactUrlForLogs(url);
  const cookieCandidates = getCookieCandidatesForUrl(url);
  const normalizedHost = getNormalizedHost(url);
  const isYouTubeUrl = isYouTubeHost(normalizedHost);
  const isInstagramUrl = isInstagramHost(normalizedHost);
  const supportsMetadataPhotoAudioFallback = isInstagramUrl || isTikTokHost(normalizedHost);
  const shouldTryGenericFirst = isInstagramUrl;
  let skipInstagramYtDlpProfiles = false;

  if (shouldTryGenericFirst) {
    for (const cookieFile of cookieCandidates) {
      const cookieDescription = getCookieDescription(cookieFile);
      try {
        log('info', `Tentando download genérico (${cookieDescription}) para ${redactedUrl}`);
        return await runYtDlpDownload(url, metadata, [], cookieFile);
      } catch (error) {
        lastError = error;
        if (isInstagramUrl && isInstagramAuthOrRateLimitError(error)) {
          skipInstagramYtDlpProfiles = true;
        }
        log('warn', `Falha no download genérico (${cookieDescription}): ${sanitizeLogMessage(error.message)}`);
        if (skipInstagramYtDlpProfiles) {
          break;
        }
      }
    }

    if (metadata && !metadataHasVideoContent(metadata) && supportsMetadataPhotoAudioFallback) {
      try {
        log('info', `Tentando fallback de imagem+áudio pelo metadata para ${redactedUrl}`);
        return await downloadMetadataImageAudioFallback(url, metadata);
      } catch (error) {
        lastError = error;
        log('warn', `Falha no fallback de imagem+áudio pelo metadata: ${sanitizeLogMessage(error.message)}`);
      }
    }
  }

  if (!skipInstagramYtDlpProfiles && isYouTubeUrl) {
    for (const profile of DOWNLOAD_PROFILES) {
      for (const cookieFile of cookieCandidates) {
        const cookieDescription = getCookieDescription(cookieFile);
        try {
          log('info', `Tentando download (${profile.label}, ${cookieDescription}) para ${redactedUrl}`);
          return await runYtDlpDownload(
            url,
            metadata,
            buildProfileDownloadArgs(profile, url),
            cookieFile,
          );
        } catch (error) {
          lastError = error;
          log('warn', `Falha no download (${profile.label}, ${cookieDescription}): ${sanitizeLogMessage(error.message)}`);
        }
      }
    }
  } else if (isInstagramUrl) {
    log('info', `Pulando tentativas repetidas do yt-dlp para ${redactedUrl} porque o Instagram já sinalizou rate-limit/login.`);
  } else if (!isYouTubeUrl) {
    log('info', `Pulando escadinha de perfis para ${redactedUrl} porque esse host não usa fallback de qualidade por resolução.`);
  }

  if (!shouldTryGenericFirst) {
    for (const cookieFile of cookieCandidates) {
      const cookieDescription = getCookieDescription(cookieFile);
      try {
        log('info', `Tentando download genérico (${cookieDescription}) para ${redactedUrl}`);
        return await runYtDlpDownload(url, metadata, [], cookieFile);
      } catch (error) {
        lastError = error;
        log('warn', `Falha no download genérico (${cookieDescription}): ${sanitizeLogMessage(error.message)}`);
      }
    }
  }

  if (depth < 1 && isXOrTwitterHost(getNormalizedHost(url))) {
    try {
      log('info', `Tentando fallback de syndication do X para ${redactedUrl}`);
      return await downloadXSyndicationMedia(url, metadata);
    } catch (error) {
      lastError = error;
      log('warn', `Falha no fallback de syndication do X: ${sanitizeLogMessage(error.message)}`);
    }
  }

  if (metadata && !metadataHasVideoContent(metadata) && supportsMetadataPhotoAudioFallback) {
    try {
      log('info', `Tentando fallback tardio de imagem+áudio pelo metadata para ${redactedUrl}`);
      return await downloadMetadataImageAudioFallback(url, metadata);
    } catch (error) {
      lastError = error;
      log('warn', `Falha no fallback tardio de imagem+áudio pelo metadata: ${sanitizeLogMessage(error.message)}`);
    }
  }

  if (isInstagramUrl) {
    for (const cookieFile of cookieCandidates.filter(Boolean)) {
      try {
        log('info', `Tentando fallback da API autenticada do Instagram (${getCookieDescription(cookieFile)}) para ${redactedUrl}`);
        return await downloadInstagramPrivateApiMedia(url, metadata, cookieFile);
      } catch (error) {
        lastError = error;
        log('warn', `Falha no fallback da API autenticada do Instagram (${getCookieDescription(cookieFile)}): ${sanitizeLogMessage(error.message)}`);
      }
    }
  }

  if (depth < 1) {
    for (const cookieFile of cookieCandidates) {
      try {
        log('info', `Tentando extração de mídia da página final (${getCookieDescription(cookieFile)}) para ${redactedUrl}`);
        return await downloadPageMedia(url, metadata, depth, cookieFile);
      } catch (error) {
        lastError = error;
        log('warn', `Falha na extração da página final (${getCookieDescription(cookieFile)}): ${sanitizeLogMessage(error.message)}`);
      }
    }
  }

  throw lastError;
}

async function downloadPhotos(url, depth = 0) {
  let metadata = null;
  try {
    metadata = await getMediaMetadata(url);
  } catch (error) {
    log('warn', `Falha ao sondar metadados de foto para ${redactUrlForLogs(url)}: ${sanitizeLogMessage(error.message)}`);
  }

  let lastError = new Error('Esse link não expôs fotos baixáveis.');
  const redactedUrl = redactUrlForLogs(url);
  const cookieCandidates = getCookieCandidatesForUrl(url);
  const normalizedHost = getNormalizedHost(url);
  const isInstagramUrl = isInstagramHost(normalizedHost);
  const isTikTokUrl = isTikTokHost(normalizedHost) || isTikTokShortHost(normalizedHost);
  const isXUrl = isXOrTwitterHost(normalizedHost);
  const metadataIndicatesVideo = metadataHasVideoContent(metadata);
  let skipInstagramYtDlpPhotoAttempt = false;

  for (const cookieFile of cookieCandidates) {
    const cookieDescription = getCookieDescription(cookieFile);
    try {
      log('info', `Tentando download de fotos (${cookieDescription}) para ${redactedUrl}`);
      return await runYtDlpDownload(url, metadata, [], cookieFile, { mode: 'photo' });
    } catch (error) {
      lastError = error;
      if (isInstagramUrl && isInstagramAuthOrRateLimitError(error)) {
        skipInstagramYtDlpPhotoAttempt = true;
      }
      log('warn', `Falha no download de fotos (${cookieDescription}): ${sanitizeLogMessage(error.message)}`);
      if (skipInstagramYtDlpPhotoAttempt) {
        break;
      }
    }
  }

  if (isXUrl) {
    try {
      log('info', `Tentando fallback de fotos do X para ${redactedUrl}`);
      return await downloadXSyndicationMedia(url, metadata);
    } catch (error) {
      lastError = error;
      log('warn', `Falha no fallback de fotos do X: ${sanitizeLogMessage(error.message)}`);
    }
  }

  if (!metadataIndicatesVideo && (isInstagramUrl || isTikTokUrl)) {
    try {
      log('info', `Tentando fallback de fotos pelo metadata para ${redactedUrl}`);
      return await downloadMetadataImageAudioFallback(url, metadata, { preferVideo: false });
    } catch (error) {
      lastError = error;
      log('warn', `Falha no fallback de fotos pelo metadata: ${sanitizeLogMessage(error.message)}`);
    }
  }

  if (isInstagramUrl) {
    for (const cookieFile of cookieCandidates.filter(Boolean)) {
      try {
        log('info', `Tentando fallback de fotos pela API autenticada do Instagram (${getCookieDescription(cookieFile)}) para ${redactedUrl}`);
        return await downloadInstagramPrivateApiMedia(url, metadata, cookieFile, { preferVideo: false });
      } catch (error) {
        lastError = error;
        log('warn', `Falha no fallback de fotos pela API autenticada do Instagram (${getCookieDescription(cookieFile)}): ${sanitizeLogMessage(error.message)}`);
      }
    }
  }

  if (depth < 1 && !metadataIndicatesVideo) {
    for (const cookieFile of cookieCandidates) {
      try {
        log('info', `Tentando extração de fotos da página final (${getCookieDescription(cookieFile)}) para ${redactedUrl}`);
        return await downloadPageMedia(url, metadata, depth, cookieFile, { requestedKind: 'image' });
      } catch (error) {
        lastError = error;
        log('warn', `Falha na extração de fotos da página final (${getCookieDescription(cookieFile)}): ${sanitizeLogMessage(error.message)}`);
      }
    }
  }

  throw lastError;
}

async function normalizeDownloadResultToAudio(downloadResult, baseName = 'audio') {
  if (!downloadResult?.items?.length) {
    throw new Error('Nenhuma mídia foi baixada para extrair o áudio.');
  }

  const outputItems = [];
  const cleanupPaths = [];
  const sharedJobId = downloadResult.jobId || null;
  let generatedCount = 0;

  for (const item of downloadResult.items.slice(0, MAX_DOWNLOADED_MEDIA_ITEMS)) {
    if (!item?.filePath) {
      continue;
    }

    if (item.kind === 'audio') {
      generatedCount += 1;
      const extension = path.extname(item.filePath).toLowerCase() || '.mp3';
      outputItems.push({
        ...item,
        kind: 'audio',
        mimetype: getMediaOutputInfo(`file${extension}`)?.mimetype || item.mimetype || 'audio/mpeg',
        fileName: `${baseName}${generatedCount > 1 ? `_${generatedCount}` : ''}${extension}`,
      });
      continue;
    }

    if (item.kind === 'video') {
      generatedCount += 1;
      const extractionKey = sharedJobId || createJobId();
      const outputPath = path.join(TEMP_ROOT_DIR, `${TEMP_FILE_PREFIX}-${extractionKey}.audio-${generatedCount}.mp3`);
      await extractAudioFromVideoFile(item.filePath, outputPath);
      const stats = await fsp.stat(outputPath);
      if (stats.size > MAX_AUDIO_SIZE_BYTES) {
        throw new Error(`Áudio acima de 50MB (${stats.size} bytes).`);
      }

      outputItems.push({
        kind: 'audio',
        filePath: outputPath,
        mimetype: 'audio/mpeg',
        fileName: `${baseName}${generatedCount > 1 ? `_${generatedCount}` : ''}.mp3`,
      });

      if (!sharedJobId) {
        cleanupPaths.push(item.filePath);
      }
      continue;
    }

    if (!sharedJobId) {
      cleanupPaths.push(item.filePath);
    }
  }

  if (outputItems.length === 0) {
    if (!sharedJobId) {
      await Promise.all(cleanupPaths.map((targetPath) => fsp.rm(targetPath, { force: true }).catch(() => {})));
    }

    throw new Error('A mídia encontrada não contém áudio disponível para envio.');
  }

  if (!sharedJobId && cleanupPaths.length > 0) {
    await Promise.all(cleanupPaths.map((targetPath) => fsp.rm(targetPath, { force: true }).catch(() => {})));
  }

  return {
    jobId: sharedJobId,
    items: outputItems,
  };
}

async function normalizeDownloadResultToVideo(downloadResult) {
  if (!downloadResult?.items?.length) {
    throw new Error('Nenhuma mídia foi baixada para envio em vídeo.');
  }

  const videoItems = downloadResult.items.filter((item) => item?.kind === 'video');
  if (videoItems.length === 0) {
    throw new Error('Esse link não retornou vídeo. Use /fot se o post for de fotos.');
  }

  const droppedItems = downloadResult.items.filter((item) => item?.filePath && item.kind !== 'video');
  await Promise.all(droppedItems.map((item) => fsp.rm(item.filePath, { force: true }).catch(() => {})));

  return {
    jobId: downloadResult.jobId || null,
    items: videoItems,
  };
}

async function downloadAudio(url) {
  let metadata = null;
  try {
    metadata = await getMediaMetadata(url);
  } catch (error) {
    log('warn', `Falha ao sondar metadados de áudio para ${redactUrlForLogs(url)}: ${sanitizeLogMessage(error.message)}`);
  }

  let lastError = new Error('Nenhuma tentativa de download de áudio foi concluída.');
  const redactedUrl = redactUrlForLogs(url);
  const normalizedHost = getNormalizedHost(url);
  const isInstagramUrl = isInstagramHost(normalizedHost);
  const cookieCandidates = getCookieCandidatesForUrl(url);
  let skipInstagramYtDlpAudioAttempt = false;

  for (const cookieFile of cookieCandidates) {
    const cookieDescription = getCookieDescription(cookieFile);
    try {
      log('info', `Tentando download de áudio (${cookieDescription}) para ${redactedUrl}`);
      return await runYtDlpDownload(
        url,
        metadata,
        [
          '--extract-audio',
          '--audio-format',
          'mp3',
          '--audio-quality',
          '0',
          '--format',
          'ba/b',
        ],
        cookieFile,
        { mode: 'audio' },
      );
    } catch (error) {
      lastError = error;
      if (isInstagramUrl && isInstagramAuthOrRateLimitError(error)) {
        skipInstagramYtDlpAudioAttempt = true;
      }
      log('warn', `Falha no download de áudio (${cookieDescription}): ${sanitizeLogMessage(error.message)}`);
      if (skipInstagramYtDlpAudioAttempt) {
        break;
      }
    }
  }

  if (isInstagramUrl) {
    for (const cookieFile of cookieCandidates.filter(Boolean)) {
      try {
        log('info', `Tentando fallback de áudio pela API autenticada do Instagram (${getCookieDescription(cookieFile)}) para ${redactedUrl}`);
        return await downloadInstagramPrivateApiAudio(url, metadata, cookieFile);
      } catch (error) {
        lastError = error;
        log('warn', `Falha no fallback de áudio pela API autenticada do Instagram (${getCookieDescription(cookieFile)}): ${sanitizeLogMessage(error.message)}`);
      }
    }
  }

  try {
    log('info', `Tentando fallback de áudio a partir da mídia completa para ${redactedUrl}`);
    const mediaResult = await downloadMedia(url);
    return await normalizeDownloadResultToAudio(mediaResult, sanitizeFileName(metadata?.title || 'audio'));
  } catch (error) {
    lastError = error;
    log('warn', `Falha no fallback de áudio pela mídia completa: ${sanitizeLogMessage(error.message)}`);
  }

  throw lastError;
}

async function convertImageToSticker(inputPath, outputPath) {
  const args = [
    '-y',
    '-loglevel',
    'error',
    '-i',
    inputPath,
    '-vf',
    'scale=512:512:force_original_aspect_ratio=increase,crop=512:512,setsar=1,format=rgba',
    '-frames:v',
    '1',
    '-vcodec',
    'libwebp',
    '-lossless',
    '0',
    '-compression_level',
    '6',
    '-q:v',
    '75',
    '-preset',
    'picture',
    '-an',
    '-vsync',
    '0',
    outputPath,
  ];

  await runCommand('ffmpeg', args, 90 * 1000);
}

async function convertAnimatedVideoToSticker(inputPath, outputPath) {
  const args = [
    '-y',
    '-loglevel',
    'error',
    '-t',
    String(MAX_GIF_STICKER_DURATION_SECONDS),
    '-i',
    inputPath,
    '-vf',
    'fps=12,scale=512:512:force_original_aspect_ratio=increase:flags=lanczos,crop=512:512,setsar=1,format=rgba',
    '-loop',
    '0',
    '-an',
    '-vsync',
    '0',
    '-vcodec',
    'libwebp',
    '-lossless',
    '0',
    '-compression_level',
    '6',
    '-q:v',
    '60',
    '-preset',
    'default',
    outputPath,
  ];

  await runCommand('ffmpeg', args, 2 * 60 * 1000);
}

function getPreferredSocket(fallbackSocket = null) {
  if (currentSocketOpen && currentSocket) {
    return currentSocket;
  }

  return fallbackSocket;
}

async function sendMessageWithTimeout(socket, jid, content, options = {}) {
  if (!socket) {
    throw new Error('Socket do WhatsApp indisponível para envio.');
  }

  return await Promise.race([
    socket.sendMessage(jid, content, options),
    new Promise((_, reject) => {
      setTimeout(() => {
        reject(new Error(`Envio ao WhatsApp excedeu ${Math.round(WHATSAPP_SEND_TIMEOUT_MS / 1000)}s.`));
      }, WHATSAPP_SEND_TIMEOUT_MS);
    }),
  ]);
}

function validateStickerMediaDescriptor(descriptor) {
  if (!descriptor) {
    throw new Error('Nenhuma mídia compatível foi enviada para figurinha.');
  }

  if (descriptor.type === 'image') {
    if (!ALLOWED_IMAGE_MIMETYPES.has(descriptor.mimetype)) {
      throw new Error('Formato de imagem não suportado para figurinha.');
    }

    if (descriptor.fileLength !== null && descriptor.fileLength > MAX_IMAGE_FILE_LENGTH_BYTES) {
      throw new Error('A imagem excede o limite de tamanho permitido.');
    }

    return;
  }

  if (descriptor.fileLength !== null && descriptor.fileLength > MAX_GIF_STICKER_FILE_LENGTH_BYTES) {
    throw new Error('O GIF excede o limite de tamanho permitido.');
  }
}

async function createStickerFromMediaMessage(socket, message, jobId, itemIndex = 0) {
  const descriptor = extractStickerMediaDescriptor(message.message);
  validateStickerMediaDescriptor(descriptor);
  const normalizedMessageContent = unwrapMessageContent(message.message);
  const normalizedMessage = normalizedMessageContent === message.message
    ? message
    : { ...message, message: normalizedMessageContent };

  const itemSuffix = itemIndex > 0 ? `.${itemIndex}` : '';
  const inputPath = path.join(
    TEMP_ROOT_DIR,
    `${TEMP_FILE_PREFIX}-${jobId}${itemSuffix}.input.${descriptor.inputExtension}`,
  );
  const outputPath = path.join(TEMP_ROOT_DIR, `${TEMP_FILE_PREFIX}-${jobId}${itemSuffix}.sticker.webp`);
  const mediaStream = await downloadMediaMessage(
    normalizedMessage,
    'stream',
    {},
    {
      logger: silentLogger,
      reuploadRequest: socket.updateMediaMessage,
    },
  );

  if (!mediaStream || typeof mediaStream[Symbol.asyncIterator] !== 'function') {
    throw new Error('Não foi possível baixar a mídia enviada.');
  }

  const inputHandle = await fsp.open(inputPath, 'w', SENSITIVE_FILE_MODE);
  let totalBytes = 0;
  const maxBytes = descriptor.type === 'image' ? MAX_IMAGE_FILE_LENGTH_BYTES : MAX_GIF_STICKER_FILE_LENGTH_BYTES;

  try {
    for await (const chunk of mediaStream) {
      totalBytes += chunk.length;

      if (totalBytes > maxBytes) {
        throw new Error(descriptor.type === 'image' ? 'A imagem excede o limite de tamanho permitido.' : 'O GIF excede o limite de tamanho permitido.');
      }

      await inputHandle.write(chunk);
    }
  } finally {
    await inputHandle.close();
  }

  if (totalBytes === 0) {
    throw new Error('A mídia recebida está vazia.');
  }

  if (descriptor.type === 'image') {
    await convertImageToSticker(inputPath, outputPath);
  } else {
    await convertAnimatedVideoToSticker(inputPath, outputPath);
  }

  const stats = await fsp.stat(outputPath);
  if (stats.size === 0) {
    throw new Error('A figurinha foi gerada vazia.');
  }

  return {
    stickerPath: outputPath,
    sourceMessage: message,
  };
}

async function sendText(socket, jid, quoted, text, extraContent = null) {
  const sendOptions = quoted ? { quoted } : {};
  await sendMessageWithTimeout(
    socket,
    jid,
    { text, ...(extraContent || {}) },
    sendOptions,
  );
}

async function sendVideo(socket, jid, quoted, filePath, fileName, mimetype = 'video/mp4') {
  const sendOptions = quoted ? { quoted } : {};
  await sendMessageWithTimeout(
    socket,
    jid,
    {
      video: { url: filePath },
      mimetype,
      fileName,
    },
    sendOptions,
  );
}

async function sendImage(socket, jid, quoted, filePath, fileName, mimetype = 'image/jpeg') {
  const sendOptions = quoted ? { quoted } : {};
  await sendMessageWithTimeout(
    socket,
    jid,
    {
      image: { url: filePath },
      mimetype,
      fileName,
    },
    sendOptions,
  );
}

async function sendAudio(socket, jid, quoted, filePath, fileName, mimetype = 'audio/mpeg') {
  const sendOptions = quoted ? { quoted } : {};
  await sendMessageWithTimeout(
    socket,
    jid,
    {
      audio: { url: filePath },
      mimetype,
      fileName,
      ptt: false,
    },
    sendOptions,
  );
}

async function sendDownloadedMedia(socket, jid, quoted, items) {
  for (const item of items) {
    if (item.kind === 'image') {
      await sendImage(socket, jid, quoted, item.filePath, item.fileName, item.mimetype);
    } else if (item.kind === 'audio') {
      await sendAudio(socket, jid, quoted, item.filePath, item.fileName, item.mimetype);
    } else {
      await sendVideo(socket, jid, quoted, item.filePath, item.fileName, item.mimetype);
    }

    await fsp.rm(item.filePath, { force: true }).catch(() => {});
    item.filePath = null;
  }
}

async function sendSticker(socket, jid, quoted, stickerPath) {
  const sendOptions = quoted ? { quoted } : {};
  await sendMessageWithTimeout(
    socket,
    jid,
    {
      sticker: {
        url: stickerPath,
      },
    },
    sendOptions,
  );
}

async function sendTextBestEffort(socket, jid, quoted, text, contextLabel = 'mensagem', extraContent = null) {
  try {
    await sendText(socket, jid, quoted, text, extraContent);
  } catch (error) {
    log('warn', `Falha ao enviar ${contextLabel} no WhatsApp: ${sanitizeLogMessage(error.message)}`);
  }
}

async function sendLongText(socket, jid, quoted, text, contextLabel = 'mensagem longa', extraContent = null) {
  const chunks = splitTextForWhatsApp(text);
  if (chunks.length === 0) {
    return;
  }

  for (let index = 0; index < chunks.length; index += 1) {
    await sendText(socket, jid, quoted, chunks[index], index === 0 ? extraContent : null);
  }
}

async function sendLongTextBestEffort(socket, jid, quoted, text, contextLabel = 'mensagem longa', extraContent = null) {
  try {
    await sendLongText(socket, jid, quoted, text, contextLabel, extraContent);
  } catch (error) {
    log('warn', `Falha ao enviar ${contextLabel} no WhatsApp: ${sanitizeLogMessage(error.message)}`);
  }
}

async function cleanupDownloadArtifacts(downloadResult) {
  if (downloadResult?.jobId) {
    await cleanupTempFiles(downloadResult.jobId);
    return;
  }

  if (downloadResult?.items?.length) {
    await Promise.all(
      downloadResult.items
        .filter((item) => item.filePath)
        .map((item) => fsp.rm(item.filePath, { force: true })),
    );
  }
}

function getPendingStickerCollectionKey(senderId, jid) {
  return `${senderId}::${jid}`;
}

function clearPendingStickerCollectionTimer(collection) {
  if (collection?.timer) {
    clearTimeout(collection.timer);
    collection.timer = null;
  }
}

function schedulePendingStickerCollectionFlush(collectionKey) {
  const collection = pendingStickerCollections.get(collectionKey);
  if (!collection) {
    return;
  }

  clearPendingStickerCollectionTimer(collection);
  collection.timer = setTimeout(() => {
    void flushPendingStickerCollection(collectionKey);
  }, STICKER_BATCH_WINDOW_MS);
}

async function flushPendingStickerCollection(collectionKey) {
  const collection = pendingStickerCollections.get(collectionKey);
  if (!collection) {
    return;
  }

  pendingStickerCollections.delete(collectionKey);
  clearPendingStickerCollectionTimer(collection);

  const stickerMessages = collection.messages
    .filter((message) => isStickerConvertibleMessage(message.message))
    .slice(0, MAX_DOWNLOADED_PHOTO_ITEMS);

  if (stickerMessages.length === 0) {
    return;
  }

  const stickerRateCheck = checkRateLimit(collection.senderId, 'sticker', Date.now(), false);
  if (!stickerRateCheck.allowed) {
    if (shouldNotifySender(collection.senderId)) {
      const activeSocket = getPreferredSocket(collection.socket);
      await sendTextBestEffort(activeSocket, collection.jid, collection.commandMessage, stickerRateCheck.message, 'mensagem de limite de figurinha');
    }
    return;
  }

  const stickerTask = {
    id: createJobId(),
    type: 'sticker',
    senderId: collection.senderId,
    jid: collection.jid,
    message: collection.commandMessage,
    messages: stickerMessages,
    socket: collection.socket,
    createdAt: Date.now(),
  };

  const stickerQueueResult = enqueueTask(stickerTask);
  if (!stickerQueueResult.allowed) {
    if (shouldNotifySender(collection.senderId)) {
      const activeSocket = getPreferredSocket(collection.socket);
      await sendTextBestEffort(activeSocket, collection.jid, collection.commandMessage, stickerQueueResult.message, 'mensagem de fila de figurinha');
    }
    return;
  }

  checkRateLimit(collection.senderId, 'sticker', stickerTask.createdAt, true);
  if (stickerQueueResult.globalPosition > 1 && shouldNotifySender(collection.senderId)) {
    const activeSocket = getPreferredSocket(collection.socket);
    void sendTextBestEffort(
      activeSocket,
      collection.jid,
      collection.commandMessage,
      buildQueueMessage(stickerQueueResult.globalPosition),
      'mensagem de fila',
    );
  }

  void runGlobalQueue();
}

function tryAppendToPendingStickerCollection(socket, message) {
  if (message?.key?.fromMe || !message?.message || !isStickerConvertibleMessage(message.message)) {
    return false;
  }

  const jid = message.key?.remoteJid;
  if (!jid) {
    return false;
  }

  const senderId = getSenderId(message);
  const collectionKey = getPendingStickerCollectionKey(senderId, jid);
  const collection = pendingStickerCollections.get(collectionKey);
  if (!collection) {
    return false;
  }

  if (hasHelpCommand(message.message) || hasVideoCommand(message.message) || hasAudCommand(message.message) || hasPhotoCommand(message.message) || hasStickerCommand(message.message) || hasAskCommand(message.message)) {
    return false;
  }

  const timestampMs = getMessageTimestampMs(message);
  if (timestampMs - collection.lastMessageTimestampMs > STICKER_BATCH_WINDOW_MS) {
    return false;
  }

  if (collection.messageIds.has(message.key?.id)) {
    return true;
  }

  collection.messages.push(message);
  collection.messageIds.add(message.key?.id);
  collection.lastMessageTimestampMs = timestampMs;
  collection.socket = socket;
  schedulePendingStickerCollectionFlush(collectionKey);
  return true;
}

async function startPendingStickerCollection(socket, message, senderId, jid) {
  const collectionKey = getPendingStickerCollectionKey(senderId, jid);
  await flushPendingStickerCollection(collectionKey);

  const timestampMs = getMessageTimestampMs(message);
  pendingStickerCollections.set(collectionKey, {
    senderId,
    jid,
    socket,
    commandMessage: message,
    messages: [message],
    messageIds: new Set([message.key?.id]),
    lastMessageTimestampMs: timestampMs,
    timer: null,
  });

  schedulePendingStickerCollectionFlush(collectionKey);
}

async function executeStickerTask(task) {
  const stickerJobId = createJobId();
  let sentStickerCount = 0;
  const sourceMessages = Array.isArray(task.messages) && task.messages.length > 0 ? task.messages : [task.message];

  try {
    const mediaSocket = getPreferredSocket(task.socket);
    const activeSocket = getPreferredSocket(task.socket);
    for (let index = 0; index < sourceMessages.length; index += 1) {
      const sourceMessage = sourceMessages[index];
      try {
        const stickerResult = await createStickerFromMediaMessage(mediaSocket, sourceMessage, stickerJobId, index + 1);
        await sendSticker(activeSocket, task.jid, sourceMessage, stickerResult.stickerPath);
        sentStickerCount += 1;
      } catch (error) {
        log('warn', `Falha ao gerar uma figurinha do lote: ${sanitizeLogMessage(error.message)}`);
      }
    }

    if (sentStickerCount === 0) {
      throw new Error('A figurinha não foi gerada.');
    }
  } catch (error) {
    log('error', `Falha ao gerar figurinha: ${sanitizeLogMessage(error.message)}`);
    const activeSocket = getPreferredSocket(task.socket);
    await sendTextBestEffort(activeSocket, task.jid, task.message, STICKER_ERROR_MESSAGE, 'mensagem de erro de figurinha');
  } finally {
    await cleanupTempFiles(stickerJobId);
  }
}

async function executeDownloadTask(task) {
  let rawDownloadResult = null;
  let downloadResult = null;
  const resolvedUrl = await resolveDownloadUrl(task.detectedUrl);

  try {
    if (task.notifyWhenStarted) {
      const activeSocket = getPreferredSocket(task.socket);
      await sendTextBestEffort(activeSocket, task.jid, task.message, WAIT_MESSAGE, 'mensagem de início de download');
    }

    rawDownloadResult = await downloadMedia(resolvedUrl);
    downloadResult = await normalizeDownloadResultToVideo(rawDownloadResult);
    const activeSocket = getPreferredSocket(task.socket);
    await sendDownloadedMedia(activeSocket, task.jid, task.message, downloadResult.items);
  } catch (error) {
    log('error', `Falha ao processar ${redactUrlForLogs(resolvedUrl)}: ${sanitizeLogMessage(error.message)}`);
    const activeSocket = getPreferredSocket(task.socket);
    await sendTextBestEffort(activeSocket, task.jid, task.message, ERROR_MESSAGE, 'mensagem de erro de download');
  } finally {
    await cleanupDownloadArtifacts(downloadResult || rawDownloadResult);
  }
}

async function executePhotoTask(task) {
  let downloadResult = null;
  const resolvedUrl = await resolveDownloadUrl(task.detectedUrl);

  try {
    if (task.notifyWhenStarted) {
      const activeSocket = getPreferredSocket(task.socket);
      await sendTextBestEffort(activeSocket, task.jid, task.message, PHOTO_WAIT_MESSAGE, 'mensagem de início de fotos');
    }

    downloadResult = await downloadPhotos(resolvedUrl);
    const activeSocket = getPreferredSocket(task.socket);
    await sendDownloadedMedia(activeSocket, task.jid, task.message, downloadResult.items);
  } catch (error) {
    log('error', `Falha ao processar fotos de ${redactUrlForLogs(resolvedUrl)}: ${sanitizeLogMessage(error.message)}`);
    const activeSocket = getPreferredSocket(task.socket);
    await sendTextBestEffort(activeSocket, task.jid, task.message, PHOTO_ERROR_MESSAGE, 'mensagem de erro de fotos');
  } finally {
    await cleanupDownloadArtifacts(downloadResult);
  }
}

async function executeAudioTask(task) {
  let downloadResult = null;
  const resolvedUrl = await resolveDownloadUrl(task.detectedUrl);

  try {
    if (task.notifyWhenStarted) {
      const activeSocket = getPreferredSocket(task.socket);
      await sendTextBestEffort(activeSocket, task.jid, task.message, AUDIO_WAIT_MESSAGE, 'mensagem de início de áudio');
    }

    downloadResult = await downloadAudio(resolvedUrl);
    const activeSocket = getPreferredSocket(task.socket);
    await sendDownloadedMedia(activeSocket, task.jid, task.message, downloadResult.items);
  } catch (error) {
    log('error', `Falha ao processar áudio de ${redactUrlForLogs(resolvedUrl)}: ${sanitizeLogMessage(error.message)}`);
    const activeSocket = getPreferredSocket(task.socket);
    await sendTextBestEffort(activeSocket, task.jid, task.message, AUDIO_ERROR_MESSAGE, 'mensagem de erro de áudio');
  } finally {
    await cleanupDownloadArtifacts(downloadResult);
  }
}

async function executeAskTask(task) {
  try {
    const conversationContext = await buildAskConversationContext(task);
    log('info', `Jarvis pedido de ${task.senderId} em ${task.jid}: ${previewJarvisLogText(task.prompt)}`, {
      quoted: Boolean(task.replyTarget?.quotedMessage),
      mentioned: task.replyTarget?.mentionJid || null,
      useExpanded: Boolean(conversationContext?.useExpanded),
      useLastHour: Boolean(conversationContext?.useLastHour),
    });
    const askResult = await callCopilotChat(
      task.senderId,
      task.jid,
      task.prompt,
      task.replyTarget,
      conversationContext,
    );
    const activeSocket = getPreferredSocket(task.socket);
    const replyText = buildAskReplyText(askResult.text, task.replyTarget);
    const extraContent = task.replyTarget?.mentionJid
      ? { mentions: [task.replyTarget.mentionJid] }
      : null;
    const preferredQuoted = task.replyTarget?.quotedMessage || task.message;
    log('info', `Jarvis resposta para ${task.senderId} em ${task.jid}: ${previewJarvisLogText(replyText, 280)}`);

    try {
      await sendLongText(activeSocket, task.jid, preferredQuoted, replyText, 'resposta do jarvis', extraContent);
    } catch (sendError) {
      if (task.replyTarget?.quotedMessage) {
        log('warn', `Falha ao responder a mensagem marcada; tentando fallback sem quote: ${sanitizeLogMessage(sendError.message)}`);
        await sendLongTextBestEffort(activeSocket, task.jid, null, replyText, 'resposta do jarvis', extraContent);
        return;
      }

      throw sendError;
    }
  } catch (error) {
    log('error', `Falha ao processar jarvis: ${sanitizeLogMessage(error.message)}`);
    const activeSocket = getPreferredSocket(task.socket);
    await sendTextBestEffort(activeSocket, task.jid, task.message, buildAskErrorMessage(error), 'mensagem de erro do jarvis');
  }
}

async function executeTask(task) {
  if (task.type === 'sticker') {
    await executeStickerTask(task);
    return;
  }

  if (task.type === 'audio') {
    await executeAudioTask(task);
    return;
  }

  if (task.type === 'photo') {
    await executePhotoTask(task);
    return;
  }

  if (task.type === 'ask') {
    await executeAskTask(task);
    return;
  }

  if (task.type === 'download') {
    await executeDownloadTask(task);
  }
}

async function handleIncomingMessage(socket, message) {
  if (!message?.message) {
    return;
  }

  if (message.key?.fromMe) {
    return;
  }

  const jid = message.key?.remoteJid;
  if (!jid || jid === 'status@broadcast') {
    return;
  }

  if (isNewsletterJid(jid)) {
    return;
  }

  const isGroupMessage = isGroupJid(jid);
  const helpCommandPresent = hasHelpCommand(message.message);
  const videoCommandPresent = hasVideoCommand(message.message);
  const audCommandPresent = hasAudCommand(message.message);
  const photoCommandPresent = hasPhotoCommand(message.message);
  const stickerCommandPresent = hasStickerCommand(message.message);
  const askCommandPresent = JARVIS_ENABLED && hasAskCommand(message.message);
  const botCommandPresent =
    helpCommandPresent ||
    videoCommandPresent ||
    audCommandPresent ||
    photoCommandPresent ||
    stickerCommandPresent ||
    askCommandPresent;

  rememberIncomingChatHistory(message, {
    isBotCommand: botCommandPresent,
  });

  if (isGroupMessage && BLOCK_GROUP_MESSAGES && !botCommandPresent) {
    return;
  }

  const senderId = getSenderId(message);
  if (!isAllowedSender(senderId)) {
    return;
  }

  if (tryAppendToPendingStickerCollection(socket, message)) {
    return;
  }

  if (!botCommandPresent) {
    return;
  }

  if (helpCommandPresent) {
    const activeSocket = getPreferredSocket(socket);
    await sendTextBestEffort(activeSocket, jid, message, HELP_MESSAGE, 'mensagem de ajuda');
    return;
  }

  const functionalCommandCount = [
    videoCommandPresent,
    audCommandPresent,
    photoCommandPresent,
    stickerCommandPresent,
    askCommandPresent,
  ].filter(Boolean).length;
  if (functionalCommandCount > 1) {
    const activeSocket = getPreferredSocket(socket);
    await sendTextBestEffort(activeSocket, jid, message, HELP_MESSAGE, 'mensagem de ajuda por conflito de comando');
    return;
  }

  const stickerMediaDescriptor = extractStickerMediaDescriptor(message.message);
  const detectedUrl = extractSupportedUrl(message.message);
  const askPrompt = askCommandPresent ? extractAskPrompt(message.message) : '';
  const askReplyTarget = askCommandPresent ? extractAskReplyTarget(message) : null;
  const shouldProcessAudioDownload = Boolean(detectedUrl) && audCommandPresent;
  const shouldProcessPhotoDownload =
    Boolean(detectedUrl) &&
    photoCommandPresent &&
    !shouldProcessAudioDownload;
  const shouldProcessSticker =
    Boolean(stickerMediaDescriptor) &&
    stickerCommandPresent &&
    !shouldProcessAudioDownload &&
    !shouldProcessPhotoDownload;
  const shouldProcessVideoDownload =
    Boolean(detectedUrl) &&
    videoCommandPresent &&
    !shouldProcessAudioDownload &&
    !shouldProcessPhotoDownload &&
    !shouldProcessSticker;
  const shouldProcessAsk =
    askCommandPresent &&
    !shouldProcessAudioDownload &&
    !shouldProcessPhotoDownload &&
    !shouldProcessSticker &&
    !shouldProcessVideoDownload;

  if (shouldProcessSticker) {
    await startPendingStickerCollection(socket, message, senderId, jid);
    return;
  }

  if (askCommandPresent && !askPrompt) {
    const activeSocket = getPreferredSocket(socket);
    await sendTextBestEffort(activeSocket, jid, message, ASK_USAGE_MESSAGE, 'mensagem de uso do jarvis');
    return;
  }

  if (!shouldProcessVideoDownload && !shouldProcessPhotoDownload && !shouldProcessAsk) {
    if (!shouldProcessAudioDownload) {
      return;
    }
  }

  const actionType = shouldProcessAsk ? 'ask' : 'download';
  const downloadRateCheck = checkRateLimit(senderId, actionType, Date.now(), false);
  if (!downloadRateCheck.allowed) {
    if (shouldNotifySender(senderId)) {
      const activeSocket = getPreferredSocket(socket);
      await sendText(activeSocket, jid, message, downloadRateCheck.message);
    }
    return;
  }

  const downloadTask = {
    id: createJobId(),
    type: shouldProcessAsk ? 'ask' : shouldProcessAudioDownload ? 'audio' : shouldProcessPhotoDownload ? 'photo' : 'download',
    senderId,
    jid,
    message,
    socket,
    detectedUrl,
    prompt: askPrompt,
    replyTarget: askReplyTarget,
    notifyWhenStarted: false,
    createdAt: Date.now(),
  };
  const downloadQueueResult = enqueueTask(downloadTask);
  if (!downloadQueueResult.allowed) {
    if (shouldNotifySender(senderId)) {
      const activeSocket = getPreferredSocket(socket);
      await sendText(activeSocket, jid, message, downloadQueueResult.message);
    }
    return;
  }

  checkRateLimit(senderId, actionType, downloadTask.createdAt, true);
  downloadTask.notifyWhenStarted = !shouldProcessAsk && downloadQueueResult.globalPosition > 1;

  if (!shouldProcessAsk) {
    const activeSocket = getPreferredSocket(socket);
    const admissionMessage =
      downloadQueueResult.globalPosition > 1
        ? buildQueueMessage(downloadQueueResult.globalPosition)
        : (shouldProcessAudioDownload ? AUDIO_WAIT_MESSAGE : WAIT_MESSAGE);
    void sendTextBestEffort(activeSocket, jid, message, admissionMessage, 'mensagem de admissão');
  }

  void runGlobalQueue();
}

function scheduleReconnect(reason) {
  const delay = RECONNECT_DELAYS_MS[Math.min(reconnectAttempt, RECONNECT_DELAYS_MS.length - 1)];
  reconnectAttempt += 1;

  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
  }

  log('warn', `Conexão encerrada (${reason}). Nova tentativa em ${Math.round(delay / 1000)}s.`);
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    void startBot();
  }, delay);
}

async function getBaileysVersion() {
  try {
    const { version } = await fetchLatestBaileysVersion();
    return version;
  } catch (error) {
    log('warn', `Não foi possível consultar a versão mais recente do WhatsApp Web: ${sanitizeLogMessage(error.message)}`);
    return undefined;
  }
}

async function startBot() {
  if (connectInFlight) {
    return;
  }

  connectInFlight = true;

  try {
    await hardenProjectPermissions();
    const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR);
    const version = await getBaileysVersion();

    const socketConfig = {
      auth: state,
      printQRInTerminal: false,
      markOnlineOnConnect: false,
      browser: Browsers?.macOS ? Browsers.macOS('Desktop') : ['macOS', 'Desktop', '123.0.0.0'],
      logger: silentLogger,
      generateHighQualityLinkPreview: false,
      syncFullHistory: true,
      shouldSyncHistoryMessage: () => true,
    };

    if (version) {
      socketConfig.version = version;
    }

    const socket = makeWASocket(socketConfig);

    currentSocketOpen = false;

    socket.ev.on('creds.update', saveCreds);

    socket.ev.on('connection.update', (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        if (process.stdout.isTTY && typeof process.env.pm_id === 'undefined' && SHOW_QR) {
          log('info', 'Escaneie o QR Code abaixo com o WhatsApp do número secundário:');
          qrcode.generate(qr, { small: true });
        } else {
          log('warn', 'Autenticação pendente. Rode "SHOW_QR=true node index.js" manualmente em sessão interativa para exibir o QR sem expor nos logs.');
        }
      }

      if (connection === 'open') {
        currentSocket = socket;
        currentSocketOpen = true;
        reconnectAttempt = 0;
        log('info', CONNECTED_MESSAGE);
        scheduleHistoryBootstrapBackfill(socket);
      }

      if (connection === 'close') {
        if (historyBackfillBootstrapTimer) {
          clearTimeout(historyBackfillBootstrapTimer);
          historyBackfillBootstrapTimer = null;
        }
        if (currentSocket === socket) {
          currentSocket = null;
        }
        currentSocketOpen = false;
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

        if (shouldReconnect) {
          scheduleReconnect(`status ${statusCode || 'desconhecido'}`);
        } else {
          log('error', 'A sessão foi desconectada pelo WhatsApp. Será necessário escanear o QR Code novamente.');
        }
      }
    });

    socket.ev.on('messages.upsert', async (event) => {
      if (event.type !== 'notify') {
        return;
      }

      for (const message of event.messages) {
        try {
          await handleIncomingMessage(socket, message);
        } catch (error) {
          log('error', `Falha inesperada no processamento da mensagem: ${sanitizeLogMessage(error.message)}`);
        }
      }
    });

    socket.ev.on('messaging-history.set', (historySet) => {
      void handleSyncedHistorySet(socket, historySet).catch((error) => {
        log('warn', `Falha ao processar histórico sincronizado: ${sanitizeLogMessage(error.message)}`);
      });
    });
  } finally {
    connectInFlight = false;
  }
}

function registerProcessHandlers() {
  process.on('SIGINT', async () => {
    log('info', 'Encerrando bot...');
    if (historyBackfillBootstrapTimer) {
      clearTimeout(historyBackfillBootstrapTimer);
      historyBackfillBootstrapTimer = null;
    }
    if (currentSocket?.end) {
      currentSocket.end(new Error('Encerrado manualmente.'));
    }
    await flushChatHistoryStateNow();
    await disposeTranscriberPipeline();
    await stopCopilotClient();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    log('info', 'Recebido SIGTERM. Encerrando bot...');
    if (historyBackfillBootstrapTimer) {
      clearTimeout(historyBackfillBootstrapTimer);
      historyBackfillBootstrapTimer = null;
    }
    if (currentSocket?.end) {
      currentSocket.end(new Error('Encerrado pelo sistema.'));
    }
    await flushChatHistoryStateNow();
    await disposeTranscriberPipeline();
    await stopCopilotClient();
    process.exit(0);
  });

  process.on('unhandledRejection', (error) => {
    log('error', `Unhandled rejection: ${sanitizeLogMessage(error instanceof Error ? error.stack || error.message : String(error))}`);
    void flushChatHistoryStateNow();
    setTimeout(() => process.exit(1), 100).unref?.();
  });

  process.on('uncaughtException', (error) => {
    log('error', `Uncaught exception: ${sanitizeLogMessage(error.stack || error.message)}`);
    void flushChatHistoryStateNow();
    setTimeout(() => process.exit(1), 100).unref?.();
  });
}

async function main() {
  ensureBinary('yt-dlp', ['--version'], 'yt-dlp');
  ensureBinary('ffmpeg', ['-version'], 'ffmpeg');
  ensureBinary('ffprobe', ['-version'], 'ffprobe');
  await hardenProjectPermissions();
  await loadPersistedChatHistoryState();
  await cleanupStaleTempFiles();
  flushPm2Logs();
  startPm2LogFlushLoop();
  startTempCleanupLoop();
  registerProcessHandlers();
  await startBot();

  while (true) {
    await sleep(60 * 60 * 1000);
  }
}

main().catch((error) => {
  log('error', sanitizeLogMessage(error.stack || error.message));
  process.exit(1);
});
