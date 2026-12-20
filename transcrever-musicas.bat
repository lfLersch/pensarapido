@echo off
rem Abre a pagina para transcrever as musicas de public\audio com o tempo de
rem cada palavra. Dois cliques: confere o que precisa, instala o que falta e
rem abre o navegador. Os resultados vao para transcricoes\tempos (fora do
rem repositorio). Detalhes: testes\transcrever_ui.py e testes\tempos_audio.py

rem Roda dentro de um "cmd /k": assim a janela fica aberta mesmo se algo der
rem errado, e da para ler a mensagem.
if /i not "%~1"=="--aberto" (
  cmd /k ""%~f0" --aberto"
  exit /b
)

chcp 65001 >nul
cd /d "%~dp0"
title Transcrever musicas - PensaRapido
echo ============================================
echo   Transcrever musicas - PensaRapido
echo ============================================
echo Pasta: %CD%
echo.

rem ---- O resto do projeto esta aqui? ----
echo [1/5] Conferindo os arquivos do projeto...
if not exist "testes\transcrever_ui.py" (
  echo.
  echo   ERRO: nao achei testes\transcrever_ui.py nesta pasta.
  echo   Se voce abriu este arquivo de dentro do ZIP, extraia o ZIP primeiro
  echo   ^(botao direito no ZIP, "Extrair tudo"^) e abra o .bat da pasta extraida.
  goto :fim
)
if not exist "public\audio" (
  echo   ERRO: nao achei a pasta public\audio com as musicas.
  goto :fim
)
echo       ok

rem ---- Atalho na area de trabalho (so na primeira vez) ----
echo [2/5] Atalho na area de trabalho...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$d=[Environment]::GetFolderPath('Desktop'); $l=Join-Path $d 'Transcrever musicas.lnk';" ^
  "if(Test-Path $l){ Write-Host '      ja existe' } else { $s=(New-Object -ComObject WScript.Shell).CreateShortcut($l);" ^
  "$s.TargetPath='%~f0'; $s.WorkingDirectory='%~dp0'; $s.IconLocation='imageres.dll,103';" ^
  "$s.Description='Transcrever as musicas do PensaRapido'; $s.Save(); Write-Host '      criado:' $l }"
if errorlevel 1 echo       nao deu para criar o atalho ^(o resto funciona igual^)

rem ---- Python ----
echo [3/5] Procurando o Python...
set "PY="
py -3 --version >nul 2>nul && set "PY=py -3"
if not defined PY python --version >nul 2>nul && set "PY=python"
if not defined PY (
  echo.
  echo   ERRO: nao achei o Python.
  echo   Instale em https://www.python.org/downloads/
  echo   e na instalacao marque "Add python.exe to PATH". Depois abra este arquivo de novo.
  goto :fim
)
for /f "delims=" %%v in ('%PY% --version 2^>^&1') do echo       ok: %%v

rem ---- ffmpeg ----
echo [4/5] Procurando o ffmpeg...
ffmpeg -version >nul 2>nul
if errorlevel 1 (
  echo.
  echo   ERRO: nao achei o ffmpeg.
  echo   Para instalar, abra o PowerShell e rode:  winget install Gyan.FFmpeg
  echo   Depois feche e abra este arquivo de novo.
  goto :fim
)
echo       ok

rem ---- faster-whisper (so na primeira vez) ----
echo [5/5] Conferindo o faster-whisper...
%PY% -c "import faster_whisper" >nul 2>nul
if errorlevel 1 (
  echo       instalando ^(so na primeira vez, leva uns minutos^)...
  %PY% -m pip install --upgrade faster-whisper
  if errorlevel 1 (
    echo.
    echo   ERRO: a instalacao do faster-whisper falhou. Veja a mensagem acima.
    goto :fim
  )
)
echo       ok

echo.
echo Abrindo a pagina no navegador. Escolha a musica e clique em Transcrever.
echo Na primeira transcricao o modelo ^(uns 1,5 GB^) e baixado da internet.
echo Deixe esta janela aberta enquanto usa a pagina; fechar ela para tudo.
echo.
%PY% testes\transcrever_ui.py
echo.
echo O programa parou ^(codigo %errorlevel%^). Se tiver erro acima, me mande.

:fim
echo.
echo Pode fechar esta janela.
