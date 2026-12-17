@echo off
rem Transcreve as musicas de public\audio com o tempo de cada palavra.
rem Dois cliques e pronto: confere o que precisa, instala o que falta e roda.
rem Os resultados vao para transcricoes\tempos (fora do repositorio).
rem Detalhes: testes\tempos_audio.py

chcp 65001 >nul
cd /d "%~dp0"
title Transcrever musicas - PensaRapido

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
echo Quais musicas? Escreva os nomes separados por espaco, como no arquivo
echo sem o "musica-" e o ".mp3"  (ex.: in-the-end bad-guy evidencias)
echo ou so aperte Enter para fazer todas. As que ja foram feitas sao puladas.
echo.
set "MUSICAS="
set /p "MUSICAS=Musicas: "

echo.
echo Na primeira vez o modelo (uns 1,5 GB) e baixado da internet.
echo Pode fechar a janela no meio: na proxima vez continua de onde parou.
echo.
%PY% testes\tempos_audio.py %MUSICAS%

echo.
echo Resultados em transcricoes\tempos: um .txt para ler e um .json com os tempos.
if exist transcricoes\tempos start "" transcricoes\tempos
pause
