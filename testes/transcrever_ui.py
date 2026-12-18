"""
Pagina para escolher a musica e transcrever com um clique.

    python testes/transcrever_ui.py      (ou dois cliques em transcrever-musicas.bat)

Abre http://127.0.0.1:8765 no navegador. A lista traz as musicas de
public/audio que ainda nao tem `transcricoes/tempos/<nome>.json`; ao clicar em
Transcrever a musica entra na fila, e quando fica pronta sai da lista e vai
para "Transcritas", com o texto para conferir. O trabalho e o mesmo do
`tempos_audio.py` (mesma funcao `processar`), uma musica por vez, com o modelo
carregado uma vez so.

So aceita conexao do proprio computador (127.0.0.1).
"""

import json
import os
import re
import sys
import threading
import time
import traceback
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import tempos_audio as ta  # noqa: E402

PORTA = 8765
PAGINA = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'transcrever_ui.html')
MODELO = os.environ.get('WHISPER_MODELO_NOME', 'medium')
# Outra pasta de saida (para testar sem mexer em transcricoes/).
ta.SAIDA = os.environ.get('TEMPOS_SAIDA', ta.SAIDA)


def catalogo():
    """Nome -> titulo, artista, estilo e duracao, lidos de server/*.js."""
    def ler(arquivo):
        try:
            with open(os.path.join(ta.RAIZ, 'server', arquivo), encoding='utf8') as f:
                return f.read()
        except OSError:
            return ''

    texto = ler('musicas.js')
    duracao = dict(re.findall(r"'([a-z0-9-]+)':\s*\{\s*duracao:\s*([\d.]+)", texto))
    estilo = ta.estilos()
    titulos, artistas = {}, {}
    padrao = (r"pergunta:\s*'([^']*)',\s*audio:\s*'/audio/musica-([a-z0-9-]+)\.mp3',"
              r"\s*resposta:\s*'((?:[^'\\]|\\.)*)'")
    for pergunta, nome, resposta in re.findall(padrao, ler('questions.js')):
        resposta = resposta.replace("\\'", "'")
        if 'nome desta musica' in pergunta.lower():
            titulos.setdefault(nome, resposta)
        elif 'canta esta musica' in pergunta.lower():
            artistas.setdefault(nome, resposta)

    musicas = {}
    for arquivo in sorted(os.listdir(ta.AUDIO)):
        if not (arquivo.startswith('musica-') and arquivo.endswith('.mp3')):
            continue
        nome = ta.nome_de(arquivo)
        musicas[nome] = {
            'nome': nome,
            'titulo': titulos.get(nome) or nome.replace('-', ' ').capitalize(),
            'artista': artistas.get(nome, ''),
            'estilo': estilo.get(nome, ''),
            'duracao': float(duracao.get(nome, 0)),
        }
    return musicas


class Fila:
    """A fila de musicas e os trabalhadores que transcrevem.

    No processador, varias musicas andam ao mesmo tempo (ta.paralelas_no_pc,
    pelos nucleos do PC); na placa de video, uma por vez.
    """

    def __init__(self):
        self.trava = threading.Lock()
        self.tem_trabalho = threading.Condition(self.trava)
        self.fila = []          # nomes esperando
        self.atuais = {}        # nome -> desde quando esta transcrevendo
        self.erros = {}         # nome -> mensagem
        self.recentes = {}      # nome -> segundos que levou
        self.aviso = ''         # o que o modelo esta fazendo (carregando...)
        self.modelo = ta.Modelo(MODELO, ta.paralelas_no_pc())
        for i in range(self.modelo.paralelas):
            threading.Thread(target=self.trabalhar, args=(i,), daemon=True).start()

    def pedir(self, nomes):
        """Poe na fila, na ordem dada, as que nao estao na fila, andando ou prontas."""
        prontas = feitas()
        with self.trava:
            for nome in nomes:
                if nome not in self.fila and nome not in self.atuais and nome not in prontas:
                    self.fila.append(nome)
                    self.erros.pop(nome, None)
            self.tem_trabalho.notify_all()

    def tirar(self, nomes):
        with self.trava:
            fora = set(nomes)
            self.fila = [n for n in self.fila if n not in fora]

    def trabalhar(self, numero):
        while True:
            with self.trava:
                # Depois de carregado, o modelo pode ter ficado com menos
                # musicas por vez (na placa de video, uma): os trabalhadores
                # a mais ficam parados.
                while not self.fila or numero >= self.modelo.paralelas:
                    self.tem_trabalho.wait()
                nome = self.fila.pop(0)
                self.atuais[nome] = time.time()
            try:
                if self.modelo.modelo is None:
                    self.aviso = (f'Carregando o modelo {MODELO} (na primeira vez ele e '
                                  'baixado, uns 1,5 GB)...')
                self.modelo()
                self.aviso = ''
                # O tempo conta so a transcricao: baixar e carregar o modelo,
                # na primeira musica, ficam de fora.
                inicio = time.time()
                with self.trava:
                    self.atuais[nome] = inicio
                os.makedirs(ta.SAIDA, exist_ok=True)
                caminho = os.path.join(ta.AUDIO, f'musica-{nome}.mp3')
                ta.processar(caminho, self.modelo, ta.SAIDA, ta.estilos())
                with self.trava:
                    self.recentes[nome] = round(time.time() - inicio)
                print(f'{nome}: pronta ({time.time() - inicio:.0f}s)')
            except Exception as erro:
                traceback.print_exc()
                self.aviso = ''
                with self.trava:
                    self.erros[nome] = str(erro)[:300] or erro.__class__.__name__
            finally:
                with self.trava:
                    self.atuais.pop(nome, None)
                    self.tem_trabalho.notify_all()


def feitas(extensao='.json'):
    """Nomes que ja tem <nome><extensao> na pasta de saida."""
    if not os.path.isdir(ta.SAIDA):
        return set()
    return {a[:-len(extensao)] for a in os.listdir(ta.SAIDA) if a.endswith(extensao)}


MUSICAS = catalogo()
FILA = Fila()


class Pedido(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass  # sem uma linha no terminal a cada consulta da pagina

    def responder(self, codigo, corpo, tipo='application/json; charset=utf-8'):
        if isinstance(corpo, (dict, list)):
            corpo = json.dumps(corpo, ensure_ascii=False)
        if isinstance(corpo, str):
            corpo = corpo.encode('utf8')
        self.send_response(codigo)
        self.send_header('Content-Type', tipo)
        self.send_header('Content-Length', str(len(corpo)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(corpo)

    def arquivo(self, caminho, tipo):
        if not os.path.isfile(caminho):
            return self.responder(404, {'erro': 'nao achei'})
        with open(caminho, 'rb') as f:
            self.responder(200, f.read(), tipo)

    def do_GET(self):
        caminho = unquote(self.path.split('?')[0])
        if caminho == '/':
            return self.arquivo(PAGINA, 'text/html; charset=utf-8')
        if caminho == '/api/estado':
            return self.responder(200, self.estado())
        m = re.fullmatch(r'/audio/([a-z0-9-]+)\.mp3', caminho)
        if m and m.group(1) in MUSICAS:
            return self.arquivo(os.path.join(ta.AUDIO, f'musica-{m.group(1)}.mp3'), 'audio/mpeg')
        m = re.fullmatch(r'/texto/([a-z0-9-]+)\.txt', caminho)
        if m:
            return self.arquivo(os.path.join(ta.SAIDA, f'{m.group(1)}.txt'),
                                'text/plain; charset=utf-8')
        self.responder(404, {'erro': 'nao achei'})

    def do_POST(self):
        tamanho = int(self.headers.get('Content-Length') or 0)
        # {"nome": "x"} para uma, {"nomes": [...]} para varias; /api/tirar
        # com {"todas": true} esvazia a fila.
        try:
            corpo = json.loads(self.rfile.read(tamanho) or b'{}')
        except ValueError:
            corpo = {}
        if not isinstance(corpo, dict):
            corpo = {}
        nomes = corpo.get('nomes') if isinstance(corpo.get('nomes'), list) else [corpo.get('nome')]
        if self.path == '/api/tirar' and corpo.get('todas') is True:
            nomes = list(FILA.fila)
        nomes = [n for n in nomes if n in MUSICAS]
        if not nomes and not corpo.get('todas'):
            return self.responder(400, {'erro': 'musica desconhecida'})
        if self.path == '/api/transcrever':
            FILA.pedir(nomes)
        elif self.path == '/api/tirar':
            FILA.tirar(nomes)
        else:
            return self.responder(404, {'erro': 'nao achei'})
        self.responder(200, self.estado())

    def estado(self):
        prontas = feitas()
        with FILA.trava:
            agora = time.time()
            atuais = [{'nome': n, 'segundos': round(agora - desde)}
                      for n, desde in sorted(FILA.atuais.items(), key=lambda x: x[1])]
            return {
                'musicas': list(MUSICAS.values()),
                'feitas': sorted(n for n in prontas if n in MUSICAS),
                'textos': sorted(feitas('.txt')),
                'fila': list(FILA.fila),
                'atuais': atuais,
                'paralelas': FILA.modelo.paralelas,
                'dispositivo': FILA.modelo.dispositivo,
                'erros': dict(FILA.erros),
                'recentes': dict(FILA.recentes),
                'aviso': FILA.aviso,
                'modelo': MODELO,
            }


def main():
    porta = PORTA
    while True:
        try:
            servidor = ThreadingHTTPServer(('127.0.0.1', porta), Pedido)
            break
        except OSError:
            porta += 1
    endereco = f'http://127.0.0.1:{porta}'
    print(f'Pagina aberta em {endereco}  (feche esta janela para parar)')
    print(f'{len(MUSICAS)} musicas, {len(feitas() & set(MUSICAS))} ja transcritas.')
    print(f'{os.cpu_count()} processadores logicos: ate {FILA.modelo.paralelas} musicas ao mesmo '
          'tempo no processador (TRANSCREVER_PARALELAS muda isso).')
    threading.Timer(0.5, webbrowser.open, [endereco]).start()
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
