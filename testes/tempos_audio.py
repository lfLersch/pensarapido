"""
Diz em que segundos de um audio tem voz e em que segundos cada palavra e dita.

Para cada arquivo, escreve `transcricoes/tempos/<nome>.json` (pasta fora do
repositorio, como as transcricoes do `npm run nome-cantado`):

    {
      "arquivo": "public/audio/musica-hey-jude.mp3",
      "duracao": 416.5,
      "lingua": "en",
      "vozes":   [{"inicio": 12.4, "fim": 48.0}, ...],
      "canto":   [{"inicio": 12.9, "fim": 47.2}, ...],
      "palavras": [{"inicio": 12.9, "fim": 13.3, "palavra": "...", "certeza": 0.91}, ...]
    }

- `vozes`: onde o detector de voz (Silero, que vem junto do faster-whisper)
  ouviu alguem. E rapido (segundos por musica), mas foi feito para fala: com
  arranjo cheio ele perde boa parte do canto ("Hey Jude": ~30 s de 416). Serve
  de estimativa; --sensibilidade (padrao 0.2) muda o quanto ele aceita.
- `canto`: os trechos em que o whisper reconheceu palavras, juntando as que
  estao a menos de JUNTAR segundos uma da outra. Costuma ser o mais confiavel,
  mas deixa de fora o que nao e palavra (o "na na na" do fim de "Hey Jude").
- `palavras`: cada palavra com inicio, fim e a certeza do whisper (0 a 1).
  Com --sem-texto sai so o tempo, sem a palavra.

Junto, `<nome>.txt` traz o texto para conferir de olho, uma frase por linha:
`[00:15.34] white shirt, now red, ...`.

No Windows, `transcrever-musicas.bat` (na raiz) faz tudo com dois cliques.

Uso:

    pip install faster-whisper
    python testes/tempos_audio.py                    # todas de public/audio
    python testes/tempos_audio.py hey-jude evidencias
    python testes/tempos_audio.py caminho/qualquer.mp3
    python testes/tempos_audio.py --so-vozes         # sem whisper, so o detector

Opcoes: --modelo (tiny, base, small, medium, large-v3; padrao medium),
--lingua (pt, en, ...; padrao: pt para estilo nacional, deteccao automatica
para os internacionais), --sensibilidade (do detector de voz), --forcar
(refaz o que ja existe), --sem-texto, --saida (outra pasta).

Precisa do ffmpeg no PATH. Na primeira vez o modelo e baixado de
huggingface.co. Sem placa de video, o medium leva de metade ao tempo inteiro da musica (as 629
juntas: um dia ou mais); com placa de video NVIDIA e bem mais rapido. O tiny e rapido e erra mais. Da para
interromper e rodar de novo: o que ja tem .json e pulado.
"""

import argparse
import json
import os
import re
import sys
import time

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO = os.path.join(RAIZ, 'public', 'audio')
SAIDA = os.path.join(RAIZ, 'transcricoes', 'tempos')
NACIONAIS = {'sertanejo', 'funk', 'rap', 'nacional', 'pagode', 'forro', 'gaucha'}

# Palavras a menos disso uma da outra ficam no mesmo trecho de canto.
JUNTAR = 2.0
# Trecho sem palavra maior que isso e lido de novo pelo whisper.
LACUNA = 8.0
# Pausa entre palavras que quebra a linha no .txt.
PAUSA = 0.8
# Palavra sozinha com certeza abaixo disso e descartada.
DUVIDA = 0.3
TAXA = 16000


def estilos():
    """Nome -> estilo, lido de server/musicas.js (sem rodar o node)."""
    try:
        with open(os.path.join(RAIZ, 'server', 'musicas.js'), encoding='utf8') as f:
            texto = f.read()
    except OSError:
        return {}
    return dict(re.findall(r"'([a-z0-9-]+)':\s*\{[^}]*estilo:\s*'([a-z]+)'", texto))


def arquivos(pedidos):
    """Os caminhos a processar: nomes de musica, caminhos ou, sem nada, todas."""
    if not pedidos:
        return sorted(os.path.join(AUDIO, a) for a in os.listdir(AUDIO)
                      if a.startswith('musica-') and a.endswith('.mp3'))
    lista = []
    for p in pedidos:
        if os.path.isfile(p):
            lista.append(os.path.abspath(p))
        elif os.path.isfile(os.path.join(AUDIO, f'musica-{p}.mp3')):
            lista.append(os.path.join(AUDIO, f'musica-{p}.mp3'))
        else:
            sys.exit(f'Nao achei "{p}": nem arquivo, nem public/audio/musica-{p}.mp3')
    return lista


def nome_de(caminho):
    base = os.path.splitext(os.path.basename(caminho))[0]
    return base[len('musica-'):] if base.startswith('musica-') else base


def r2(x):
    return round(float(x), 2)


def ler(caminho):
    """O audio como numeros de -1 a 1, mono, 16 kHz, decodificado pelo ffmpeg."""
    import subprocess
    import numpy as np
    r = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-i', caminho,
                        '-ac', '1', '-ar', str(TAXA), '-f', 's16le', '-'],
                       capture_output=True)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.decode('utf8', 'replace')[:300])
    return np.frombuffer(r.stdout, np.int16).astype(np.float32) / 32768


def vozes(audio, sensibilidade):
    """Trechos com voz segundo o Silero, em segundos."""
    from faster_whisper.vad import VadOptions, get_speech_timestamps
    opcoes = VadOptions(threshold=sensibilidade, min_silence_duration_ms=700, speech_pad_ms=200)
    return [{'inicio': r2(t['start'] / TAXA), 'fim': r2(t['end'] / TAXA)}
            for t in get_speech_timestamps(audio, opcoes)]


def juntar(palavras):
    """Trechos de canto: palavras proximas viram um trecho so."""
    trechos = []
    for p in palavras:
        if trechos and p['inicio'] - trechos[-1]['fim'] < JUNTAR:
            trechos[-1]['fim'] = max(trechos[-1]['fim'], p['fim'])
        else:
            trechos.append({'inicio': p['inicio'], 'fim': p['fim']})
    return trechos


def passada(modelo, audio, lingua, trecho=None):
    """Uma leitura do whisper (do audio todo ou so de [inicio, fim])."""
    extra = {'clip_timestamps': list(trecho)} if trecho else {}
    segmentos, info = modelo.transcribe(
        # Sem o filtro de voz do whisper: ele usa o mesmo Silero e, com
        # instrumento junto, jogava fora quase todo o canto (39 palavras em
        # "Asa Branca" com ele, 168 sem).
        audio, language=lingua, word_timestamps=True, vad_filter=False,
        # Sem isso, um erro numa parte da musica contamina o resto.
        condition_on_previous_text=False, beam_size=5, **extra)
    palavras = []
    for s in segmentos:
        for w in s.words or []:
            texto = w.word.strip()
            if texto:
                palavras.append({'inicio': r2(w.start), 'fim': r2(w.end),
                                 'palavra': texto, 'certeza': r2(w.probability)})
    return palavras, info.language


def buracos(palavras, duracao):
    """Trechos sem nenhuma palavra maiores que LACUNA segundos."""
    lista, ultimo = [], 0.0
    for p in palavras + [{'inicio': duracao, 'fim': duracao}]:
        if p['inicio'] - ultimo > LACUNA:
            lista.append((ultimo, p['inicio']))
        ultimo = max(ultimo, p['fim'])
    return lista


def sem_isoladas(palavras):
    """Tira palavra de certeza muito baixa sem vizinha perto: costuma ser o
    whisper inventando texto num pedaco so instrumental ("AHHHHH" no comeco
    de "Bad Guy")."""
    fica = []
    for i, p in enumerate(palavras):
        perto = any(abs(q['inicio'] - p['fim']) < JUNTAR or abs(p['inicio'] - q['fim']) < JUNTAR
                    for q in palavras[max(0, i - 1):i] + palavras[i + 1:i + 2])
        if p['certeza'] >= DUVIDA or perto:
            fica.append(p)
    return fica


# Frases que o whisper inventa em trecho sem fala: aprendeu com fim de video
# do YouTube ("Thanks for watching!" no comeco de "In the End").
INVENTADAS = [
    'thanks for watching', 'thank you for watching', 'please subscribe',
    'subscribe to my channel', 'like and subscribe', 'see you next time',
    'obrigado por assistir', 'obrigada por assistir', 'inscreva-se no canal',
    'legendas pela comunidade amara.org', 'amara.org',
]


def normal(texto):
    return re.sub(r"[^a-z0-9.' -]", '', texto.lower()).strip(" .'-")


def sem_inventadas(palavras):
    """Tira as frases de INVENTADAS que aparecem inteiras na sequencia."""
    tirar = set()
    for frase in INVENTADAS:
        alvo = frase.split()
        for i in range(len(palavras) - len(alvo) + 1):
            if [normal(p['palavra']) for p in palavras[i:i + len(alvo)]] == alvo:
                tirar.update(range(i, i + len(alvo)))
    return [p for i, p in enumerate(palavras) if i not in tirar]


def reconhecer(modelo, audio, lingua):
    """Palavras com tempo. Devolve (palavras, lingua detectada).

    O whisper le em janelas de 30 s e as vezes pula o resto de uma janela:
    em "Bad Guy" escreveu "AHHHHH" aos 0 s e foi direto para os 30 s, sem a
    primeira estrofe. Por isso cada buraco sem palavras maior que LACUNA e
    lido de novo, sozinho.
    """
    palavras, lingua = passada(modelo, audio, lingua)
    duracao = len(audio) / TAXA
    for ini, fim in buracos(palavras, duracao):
        novas, _ = passada(modelo, audio, lingua, (ini, fim))
        palavras += [p for p in novas if ini <= p['inicio'] < fim]
    palavras.sort(key=lambda p: p['inicio'])
    return sem_isoladas(sem_inventadas(palavras)), lingua


# Nucleos que cada musica usa no processador (o padrao do faster-whisper).
NUCLEOS_POR_MUSICA = 4


def paralelas_no_pc():
    """Quantas musicas cabem ao mesmo tempo no processador: uma a cada
    NUCLEOS_POR_MUSICA processadores logicos, de 1 a 4 (cada uma a mais usa
    mais memoria). TRANSCREVER_PARALELAS no ambiente escolhe outro numero."""
    pedido = os.environ.get('TRANSCREVER_PARALELAS', '')
    if pedido.isdigit() and int(pedido) > 0:
        return int(pedido)
    return max(1, min(4, (os.cpu_count() or 1) // NUCLEOS_POR_MUSICA))


def carregar(nome, paralelas=1):
    """O modelo do whisper, na placa de video se ela funcionar, senao no
    processador. Devolve (modelo, dispositivo, quantas musicas por vez).

    No processador, paralelas > 1 deixa varias threads transcreverem ao mesmo
    tempo, cada uma com NUCLEOS_POR_MUSICA nucleos: duas musicas com 4 nucleos
    rendem mais que uma com 8. Na placa de video fica uma por vez: ela ja
    trabalha em paralelo por dentro.
    """
    from faster_whisper import WhisperModel
    import ctranslate2
    import numpy as np
    if ctranslate2.get_cuda_device_count() > 0:
        try:
            print(f'Carregando o modelo {nome} na placa de video...')
            modelo = WhisperModel(nome, device='cuda', compute_type='int8_float16')
            # As bibliotecas da CUDA (cuBLAS, cuDNN) so sao procuradas na
            # primeira leitura: um segundo de silencio testa se estao la.
            list(modelo.transcribe(np.zeros(TAXA, np.float32))[0])
            return modelo, 'placa de video', 1
        except Exception as erro:
            print(f'  A placa de video nao funcionou ({str(erro)[:120]}); vai no processador.')
    print(f'Carregando o modelo {nome} no processador'
          + (f' ({paralelas} musicas por vez)...' if paralelas > 1 else '...'))
    modelo = WhisperModel(nome, device='cpu', compute_type='int8',
                          cpu_threads=NUCLEOS_POR_MUSICA, num_workers=paralelas)
    return modelo, 'processador', paralelas


def frases(palavras):
    """Texto para conferir: uma linha por frase, com o tempo em que comeca.

    Quebra a linha numa pausa maior que PAUSA segundos ou com 12 palavras.
    """
    linhas, atual = [], []
    for p in palavras:
        if atual and (p['inicio'] - atual[-1]['fim'] > PAUSA or len(atual) >= 12):
            linhas.append(atual)
            atual = []
        atual.append(p)
    if atual:
        linhas.append(atual)
    tempo = lambda s: f'{int(s) // 60:02d}:{s % 60:05.2f}'
    return '\n'.join(f"[{tempo(l[0]['inicio'])}] " + ' '.join(p['palavra'] for p in l)
                     for l in linhas) + '\n'


def processar(caminho, modelo, saida=SAIDA, estilo=None, lingua=None, sensibilidade=0.2,
              so_vozes=False, sem_texto=False):
    """Faz uma musica e grava <nome>.json (e .txt) em saida. Devolve os dados.

    modelo: uma funcao que devolve o modelo do whisper (so e chamada se
    precisar, para nao carregar o modelo a toa no --so-vozes).
    """
    nome = nome_de(caminho)
    audio = ler(caminho)
    dados = {'arquivo': os.path.relpath(caminho, RAIZ).replace(os.sep, '/'),
             'duracao': r2(len(audio) / TAXA),
             'vozes': vozes(audio, sensibilidade)}
    if not so_vozes:
        if lingua is None and (estilo or {}).get(nome) in NACIONAIS:
            lingua = 'pt'
        palavras, dados['lingua'] = reconhecer(modelo(), audio, lingua)
        dados['canto'] = juntar(palavras)
        if not sem_texto:
            with open(os.path.join(saida, f'{nome}.txt'), 'w', encoding='utf8') as f:
                f.write(frases(palavras))
        else:
            for p in palavras:
                del p['palavra']
        dados['palavras'] = palavras
    destino = os.path.join(saida, f'{nome}.json')
    with open(destino + '.tmp', 'w', encoding='utf8') as f:
        json.dump(dados, f, ensure_ascii=False, indent=1)
    os.replace(destino + '.tmp', destino)
    return dados


class Modelo:
    """Carrega o modelo na primeira vez que e pedido e guarda. Pode ser pedido
    de varias threads ao mesmo tempo: so a primeira carrega."""

    def __init__(self, nome, paralelas=1):
        import threading
        self.nome, self.paralelas = nome, paralelas
        self.modelo, self.dispositivo = None, ''
        self.trava = threading.Lock()

    def __call__(self):
        with self.trava:
            if self.modelo is None:
                self.modelo, self.dispositivo, self.paralelas = carregar(self.nome, self.paralelas)
        return self.modelo


def main():
    ap = argparse.ArgumentParser(description='Tempo das vozes e das palavras de um audio.')
    ap.add_argument('audios', nargs='*', help='nomes de musica ou caminhos; vazio = todas')
    ap.add_argument('--modelo', default='medium')
    ap.add_argument('--lingua', default=None)
    ap.add_argument('--saida', default=SAIDA)
    ap.add_argument('--sensibilidade', type=float, default=0.2,
                    help='do detector de voz, de 0 a 1: menor acha mais voz (e mais engano)')
    ap.add_argument('--forcar', action='store_true')
    ap.add_argument('--so-vozes', action='store_true', help='so o detector de voz, sem whisper')
    ap.add_argument('--sem-texto', action='store_true', help='palavras so com o tempo, sem o texto')
    args = ap.parse_args()

    os.makedirs(args.saida, exist_ok=True)
    estilo = estilos()
    lista = arquivos(args.audios)
    modelo = Modelo(args.modelo)
    feitos = 0

    for i, caminho in enumerate(lista, 1):
        nome = nome_de(caminho)
        if os.path.exists(os.path.join(args.saida, f'{nome}.json')) and not args.forcar:
            continue
        inicio = time.time()
        dados = processar(caminho, modelo, args.saida, estilo, args.lingua, args.sensibilidade,
                          args.so_vozes, args.sem_texto)
        feitos += 1
        resumo = f"{len(dados['vozes'])} trechos de voz"
        if 'palavras' in dados:
            resumo += f", {len(dados['palavras'])} palavras"
        print(f'[{i}/{len(lista)}] {nome}: {resumo} ({time.time() - inicio:.0f}s)')

    print(f'Pronto: {feitos} novos em {os.path.relpath(args.saida, RAIZ)}'
          f' ({len(lista) - feitos} ja existiam)')


if __name__ == '__main__':
    main()
