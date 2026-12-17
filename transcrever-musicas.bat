@echo off
rem Abre a pagina para transcrever as musicas de public\audio com o tempo de
rem cada palavra. Dois cliques: confere o que precisa, instala o que falta e
rem abre o navegador. Os resultados vao para transcricoes\tempos (fora do
rem repositorio). Detalhes: testes\transcrever_ui.py e testes\tempos_audio.py

chcp 65001 >nul
cd /d "%~dp0"
title Transcrever musicas - PensaRapido

rem ---- Atalho na area de trabalho (so na primeira vez) ----
rem A pasta da area de trabalho vem do Windows: pode estar dentro do OneDrive.
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$d=[Environment]::GetFolderPath('Desktop'); $l=Join-Path $d 'Transcrever musicas.lnk';" ^
  "if(-not (Test-Path $l)){ $s=(New-Object -ComObject WScript.Shell).CreateShortcut($l);" ^
  "$s.TargetPath='%~f0'; $s.WorkingDirectory='%~dp0'; $s.IconLocation='imageres.dll,103';" ^
  "$s.Description='Transcrever as musicas do PensaRapido'; $s.Save();" ^
  "Write-Host 'Atalho criado na area de trabalho: Transcrever musicas' }"

rem ---- Python ----
set "PY="
py -3 --version >nul 2>nul && set "PY=py -3"
if not defined PY python --version >nul 2>nul && set "PY=python"
if not defined PY (
  echo Nao achei o Python.
  echo Instale em https://www.python.org/downloads/ marcando "Add python.exe to PATH"
  echo e rode este arquivo de novo.
  pause
  exit /b 1
)

rem ---- ffmpeg ----
ffmpeg -version >nul 2>nul
if errorlevel 1 (
  echo Nao achei o ffmpeg no PATH. Ele e o mesmo que o npm run nome-cantado usa.
  echo Para instalar: winget install Gyan.FFmpeg  e abra este arquivo de novo.
  pause
  exit /b 1
)

rem ---- faster-whisper (so na primeira vez) ----
%PY% -c "import faster_whisper" >nul 2>nul
if errorlevel 1 (
  echo Instalando o faster-whisper (so na primeira vez^)...
  %PY% -m pip install --upgrade faster-whisper
  if errorlevel 1 (
    echo A instalacao falhou. Veja a mensagem acima.
    pause
    exit /b 1
  )
)

echo.
echo Abrindo a pagina no navegador. Escolha a musica e clique em Transcrever.
echo Na primeira transcricao o modelo (uns 1,5 GB) e baixado da internet.
echo Deixe esta janela aberta enquanto usa a pagina; fechar ela para tudo.
echo.
%PY% testes\transcrever_ui.py
pause
