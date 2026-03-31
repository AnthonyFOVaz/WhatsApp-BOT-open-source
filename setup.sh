#!/usr/bin/env bash
set -Eeuo pipefail
umask 077

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="${APP_DIR:-${SCRIPT_DIR}}"
LOG_DIR="${APP_DIR}/logs"
SESSION_DIR="${APP_DIR}/session"
COOKIES_DIR="${APP_DIR}/cookies"
HISTORY_DIR="${APP_DIR}/history"
TRANSCRIPTION_VENV_DIR="${APP_DIR}/.venv-transcribe"
TRANSCRIPTION_CACHE_DIR="${APP_DIR}/.hf-cache"
NVM_DIR="${NVM_DIR:-${HOME}/.nvm}"
NODE_VERSION="${NODE_VERSION:-20}"
NVM_VERSION="${NVM_VERSION:-0.39.7}"
YT_DLP_VERSION="${YT_DLP_VERSION:-2026.03.17}"
PM2_VERSION="${PM2_VERSION:-6.0.14}"
APT_UPDATED=0

log() {
  printf '[setup] %s\n' "$*"
}

TARGET_USER="${SUDO_USER:-$USER}"
TARGET_GROUP="$(id -gn "${TARGET_USER}")"

ensure_running_as_user() {
  if [ "${EUID}" -eq 0 ]; then
    log 'Rode este script como o usuario ubuntu, nao como root.'
    exit 1
  fi
}

ensure_not_symlink() {
  local target="$1"

  if [ -L "${target}" ]; then
    log "Caminho sensivel invalido (symlink): ${target}"
    exit 1
  fi
}

run_apt_update_once() {
  if [ "${APT_UPDATED}" -eq 0 ]; then
    log 'Atualizando cache do apt...'
    sudo apt-get update -y
    APT_UPDATED=1
  fi
}

install_apt_packages() {
  run_apt_update_once
  log "Instalando pacotes: $*"
  sudo DEBIAN_FRONTEND=noninteractive apt-get install -y "$@"
}

load_nvm() {
  if [ -s "${NVM_DIR}/nvm.sh" ]; then
    # shellcheck disable=SC1090
    . "${NVM_DIR}/nvm.sh"
  fi
}

ensure_base_packages() {
  local packages=()

  command -v curl >/dev/null 2>&1 || packages+=(curl)
  command -v python3 >/dev/null 2>&1 || packages+=(python3)

  if [ "${#packages[@]}" -gt 0 ]; then
    install_apt_packages "${packages[@]}"
  fi
}

ensure_transcription_runtime() {
  ensure_base_packages

  local packages=()
  command -v pip3 >/dev/null 2>&1 || packages+=(python3-pip)
  if [ ! -x "${TRANSCRIPTION_VENV_DIR}/bin/python" ]; then
    packages+=(python3-venv)
  fi

  if [ "${#packages[@]}" -gt 0 ]; then
    install_apt_packages "${packages[@]}"
  fi

  mkdir -p "${TRANSCRIPTION_CACHE_DIR}"

  if [ ! -x "${TRANSCRIPTION_VENV_DIR}/bin/python" ]; then
    log "Criando virtualenv de transcricao em ${TRANSCRIPTION_VENV_DIR}..."
    python3 -m venv "${TRANSCRIPTION_VENV_DIR}"
  fi

  if ! "${TRANSCRIPTION_VENV_DIR}/bin/python" -m pip --version >/dev/null 2>&1; then
    log 'Virtualenv de transcricao sem pip funcional. Recriando...'
    rm -rf "${TRANSCRIPTION_VENV_DIR}"
    python3 -m venv "${TRANSCRIPTION_VENV_DIR}"
  fi

  log 'Garantindo faster-whisper no virtualenv de transcricao...'
  "${TRANSCRIPTION_VENV_DIR}/bin/python" -m pip install --upgrade pip wheel >/dev/null
  if ! "${TRANSCRIPTION_VENV_DIR}/bin/python" -c 'import faster_whisper, requests' >/dev/null 2>&1; then
    "${TRANSCRIPTION_VENV_DIR}/bin/python" -m pip install 'faster-whisper==1.1.1' requests
  fi
}

ensure_nvm() {
  if [ ! -s "${NVM_DIR}/nvm.sh" ]; then
    local installer_path

    ensure_base_packages
    log 'Instalando nvm...'
    installer_path="$(mktemp)"
    curl -fsSL "https://raw.githubusercontent.com/nvm-sh/nvm/v${NVM_VERSION}/install.sh" -o "${installer_path}"
    bash "${installer_path}"
    rm -f "${installer_path}"
  fi

  load_nvm
}

ensure_node() {
  local needs_install=0

  if command -v node >/dev/null 2>&1; then
    local major_version
    major_version="$(node -p "process.versions.node.split('.')[0]")"
    if [ "${major_version}" -lt 18 ]; then
      needs_install=1
    fi
  else
    needs_install=1
  fi

  if [ "${needs_install}" -eq 1 ]; then
    ensure_nvm
    log "Instalando Node.js ${NODE_VERSION} via nvm..."
    nvm install "${NODE_VERSION}"
    nvm alias default "${NODE_VERSION}"
    nvm use default >/dev/null
  else
    log "Node.js já disponível: $(node -v)"
    load_nvm || true
  fi

  if ! command -v npm >/dev/null 2>&1; then
    ensure_nvm
    nvm use default >/dev/null
  fi
}

ensure_yt_dlp() {
  if command -v yt-dlp >/dev/null 2>&1; then
    local current_version

    current_version="$(yt-dlp --version)"
    if [ "${current_version}" = "${YT_DLP_VERSION}" ]; then
      log "yt-dlp já disponível: ${current_version}"
      return
    fi

    log "Atualizando yt-dlp de ${current_version} para ${YT_DLP_VERSION}..."
  fi

  ensure_base_packages
  log "Instalando yt-dlp ${YT_DLP_VERSION} em /usr/local/bin/yt-dlp..."
  sudo curl -fL "https://github.com/yt-dlp/yt-dlp/releases/download/${YT_DLP_VERSION}/yt-dlp" -o /usr/local/bin/yt-dlp
  sudo chmod a+rx /usr/local/bin/yt-dlp
  log "yt-dlp instalado: $(yt-dlp --version)"
}

ensure_ffmpeg() {
  if command -v ffmpeg >/dev/null 2>&1; then
    log "ffmpeg já disponível: $(ffmpeg -version | head -n 1)"
    return
  fi

  install_apt_packages ffmpeg
  log "ffmpeg instalado: $(ffmpeg -version | head -n 1)"
}

ensure_pm2() {
  if command -v pm2 >/dev/null 2>&1; then
    local current_version

    current_version="$(pm2 -v | tail -n 1)"
    if [ "${current_version}" = "${PM2_VERSION}" ]; then
      log "pm2 já disponível: ${current_version}"
      return
    fi

    log "Atualizando pm2 de ${current_version} para ${PM2_VERSION}..."
  fi

  ensure_node
  log "Instalando pm2 ${PM2_VERSION} globalmente..."
  npm install -g "pm2@${PM2_VERSION}"
  log "pm2 instalado: $(pm2 -v | tail -n 1)"
}

ensure_directories() {
  ensure_not_symlink "${APP_DIR}"
  ensure_not_symlink "${LOG_DIR}"
  ensure_not_symlink "${SESSION_DIR}"
  ensure_not_symlink "${COOKIES_DIR}"
  ensure_not_symlink "${HISTORY_DIR}"
  mkdir -p "${APP_DIR}" "${LOG_DIR}" "${SESSION_DIR}" "${COOKIES_DIR}" "${HISTORY_DIR}"
  log "Diretórios garantidos em ${APP_DIR}"
}

harden_permissions() {
  sudo chown -R "${TARGET_USER}:${TARGET_GROUP}" "${APP_DIR}"

  chmod 700 "${APP_DIR}" "${LOG_DIR}" "${SESSION_DIR}" "${COOKIES_DIR}" "${HISTORY_DIR}"
  [ -d "${TRANSCRIPTION_VENV_DIR}" ] && chmod 700 "${TRANSCRIPTION_VENV_DIR}" || true
  [ -d "${TRANSCRIPTION_CACHE_DIR}" ] && chmod 700 "${TRANSCRIPTION_CACHE_DIR}" || true
  [ -f "${APP_DIR}/setup.sh" ] && chmod 700 "${APP_DIR}/setup.sh" || true
  [ -f "${APP_DIR}/index.js" ] && chmod 600 "${APP_DIR}/index.js" || true
  [ -f "${APP_DIR}/transcribe_audio.py" ] && chmod 700 "${APP_DIR}/transcribe_audio.py" || true
  [ -f "${APP_DIR}/package.json" ] && chmod 600 "${APP_DIR}/package.json" || true
  [ -f "${APP_DIR}/package-lock.json" ] && chmod 600 "${APP_DIR}/package-lock.json" || true
  find "${SESSION_DIR}" -maxdepth 1 -type f -exec chmod 600 {} +
  find "${COOKIES_DIR}" -maxdepth 1 -type f -exec chmod 600 {} +
  find "${LOG_DIR}" -maxdepth 1 -type f -exec chmod 600 {} +
  find "${HISTORY_DIR}" -maxdepth 1 -type f -exec chmod 600 {} +
}

install_node_dependencies() {
  ensure_node
  cd "${APP_DIR}"

  if [ ! -f "${APP_DIR}/package-lock.json" ]; then
    log 'package-lock.json não encontrado. Gere e copie esse arquivo antes de rodar o setup.'
    exit 1
  fi

  log 'Executando npm ci --omit=dev...'
  npm ci --omit=dev
}

configure_pm2_startup() {
  local service_name

  ensure_pm2
  service_name="pm2-${USER}"

  if systemctl is-enabled "${service_name}" >/dev/null 2>&1; then
    log "pm2 startup já habilitado para ${service_name}."
    return
  fi

  log 'Configurando pm2 para iniciar no boot do sistema...'
  if ! sudo env PATH="${PATH}" "$(command -v pm2)" startup systemd -u "${USER}" --hp "${HOME}" >/dev/null; then
    log 'Falha ao configurar o pm2 startup. Corrija isso antes de depender do boot automático.'
    exit 1
  fi

  log 'pm2 startup configurado. O processo do bot não foi iniciado automaticamente.'
}

main() {
  ensure_running_as_user
  ensure_directories
  harden_permissions
  ensure_node
  ensure_yt_dlp
  ensure_ffmpeg
  ensure_pm2
  ensure_transcription_runtime
  install_node_dependencies
  configure_pm2_startup
  harden_permissions

  log 'Setup concluído.'
  log 'Próximo passo: rode "node index.js" manualmente para escanear o QR Code.'
}

main "$@"
