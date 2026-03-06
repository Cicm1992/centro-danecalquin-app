@echo off
title Centro Danecalquin - Build + Auto Update GitHub
color 0A
cd /d %~dp0

echo ================================================
echo   CENTRO DANECALQUIN - BUILD WINDOWS + UPDATE
echo ================================================
echo.
echo Antes de compilar:
echo 1. Edita package.json
echo 2. Reemplaza TU_USUARIO_GITHUB y TU_REPO_GITHUB
echo 3. Sube cada version como GitHub Release
echo.

echo [1/3] Instalando dependencias...
call npm install
if errorlevel 1 goto error

echo.
echo [2/3] Generando instalador local .exe...
call npm run dist
if errorlevel 1 goto error

echo.
echo [3/3] Si ya configuraste GitHub Releases y variables, puedes publicar con:
echo npm run release

echo.
echo Proceso finalizado.
echo Instalador local en la carpeta dist\
pause
exit /b 0

:error
echo.
echo Ocurrio un error durante la compilacion.
pause
exit /b 1
