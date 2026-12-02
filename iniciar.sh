#!/usr/bin/env sh
# Carsystem CONNECT - arranque con un solo comando (macOS y Linux).
# Instala dependencias, compila, crea la base, carga los CSV y levanta la API con la interfaz.
set -e
cd "$(dirname "$0")"

if ! command -v node >/dev/null 2>&1; then
  echo "Falta Node.js 22 o superior. Instálalo desde https://nodejs.org y vuelve a ejecutar ./iniciar.sh"
  exit 1
fi

if [ ! -f .env ]; then
  cp .env.example .env
  echo "Se creó .env a partir de .env.example. El MVP arranca sin claves."
fi

echo "[1/3] Instalando dependencias..."
npm install --no-audit --no-fund

echo "[2/3] Compilando la interfaz y la API..."
npm run build

echo "[3/3] Levantando Carsystem CONNECT..."
npm start
