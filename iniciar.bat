@echo off
rem Carsystem CONNECT - arranque con un solo comando (Windows).
rem Instala dependencias, compila, crea la base, carga los CSV y levanta la API con la interfaz.
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Falta Node.js 22 o superior. Instalalo desde https://nodejs.org y vuelve a ejecutar iniciar.bat
  exit /b 1
)

if not exist ".env" (
  copy /y ".env.example" ".env" >nul
  echo Se creo .env a partir de .env.example. El MVP arranca sin claves.
)

echo [1/3] Instalando dependencias...
call npm install --no-audit --no-fund
if errorlevel 1 exit /b 1

echo [2/3] Compilando la interfaz y la API...
call npm run build
if errorlevel 1 exit /b 1

echo [3/3] Levantando Carsystem CONNECT...
call npm start
