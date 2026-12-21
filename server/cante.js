'use strict';

/*
 * Cante o refrao: a musica toca ate o refrao e para; quem apertar primeiro o
 * microfone canta a primeira frase dele. O navegador transcreve a voz e manda
 * o texto; aqui ele e comparado com a frase de server/refroes.js.
 *
 * O resto da rodada (a vez, o relogio, os pontos) mora em sala.js, como nos
 * outros modos; aqui fica o que e so deste modo e da para testar sozinho.
 */

const fs = require('fs');
const path = require('path');
const { REFROES } = require('./refroes');
const { MUSICAS } = require('./musicas');
const { QUESTOES } = require('./questions');

// As transcricoes (testes/tempos_audio.py) ficam fora do repositorio: a letra
// nao e publicada. Onde a pasta existe (no computador de quem transcreveu), o
// trecho antes do refrao aparece palavra a palavra; sem ela, so a mascara.
const PASTA_TRANSCRICOES = process.env.PASTA_TRANSCRICOES
  || path.join(__dirname, '..', 'transcricoes', 'tempos');
// Uma linha e um verso: o Whisper comeca o verso com maiuscula e fecha a
// frase com pontuacao. Sem isso, uma pausa longa ou um verso comprido demais.
const PAUSA_VERSO = 1.5;
const PAUSA_VERSO_LONGO = 0.5;
const MAX_VERSO = 12;
// Depois destas, a maiuscula e nome proprio no meio do verso ("em Ipanema").
const ANTES_DE_NOME = new Set([
  'em', 'de', 'do', 'da', 'dos', 'das', 'no', 'na', 'nos', 'nas', 'com', 'pro', 'pra',
  'para', 'por', 'pelo', 'pela', 'o', 'a', 'os', 'as', 'um', 'uma', 'meu', 'minha',
  'seu', 'sua', 'teu', 'tua', 'the', 'of', 'in', 'on', 'at', 'from', 'with',
  'el', 'la', 'los', 'las', 'del', 'en', 'con', 'mi', 'tu', 'su'
]);
// "I" e cia. sao maiusculas no meio do verso, em ingles.
const EU_INGLES = /^I('|$)/;

// Quanto da musica toca antes do refrao.
const MS_ANTES_REFRAO = 15000;
// A musica para um pouco antes do segundo marcado: o tempo de cada palavra
// vem da transcricao e a voz costuma entrar antes ("Chor..." escapava em
// Chora, me liga). Assim o comeco da frase nao vaza.
const MS_FOLGA_REFRAO = 600;
// Depois que a musica para (ou que alguem errou), quanto tempo a mesa tem para apertar.
const MS_JANELA_CANTE = 15000;
// Quanto tempo quem apertou tem para cantar.
const MS_VEZ_CANTE = 15000;
// Depois do canto, quanto o servidor ainda espera o texto: o Firefox
// transcreve no proprio computador e leva alguns segundos para entregar.
const MS_ESPERA_TEXTO_CANTE = 8000;
// Quem canta certo leva isto.
const PONTOS_CANTE = 10;
// Fracao das palavras da frase que tem que aparecer, na ordem, no que foi cantado.
// O reconhecimento de voz erra muito com voz cantada: a regua e generosa.
const ACERTO_MINIMO = 0.6;

const CATEGORIA_CANTE = { id: 'cante', nome: 'Cante o refrao', icone: '🎤', cor: '#e11d48' };

// Lingua do refrao -> lingua do reconhecimento de voz do navegador.
const LINGUAS_VOZ = { pt: 'pt-BR', en: 'en-US', es: 'es-ES' };

const palavrasDe = (texto) => String(texto || '')
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9' ]+/g, ' ').replace(/'/g, '')
  .split(/\s+/).filter(Boolean);

/** Mesma palavra, perdoando um erro de letra em palavra de 4 letras ou mais. */
function parecidas(a, b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}

/**
 * O que foi cantado bate com a frase? Conta as palavras da frase que aparecem
 * na mesma ordem no que foi ouvido (a maior subsequencia comum), entao cantar
 * a mais ("so hard and got so far, but in the end it doesn't even matter")
 * nao atrapalha, e trocar a ordem nao vale.
 *
 * @returns {{certo:boolean, fracao:number, batem:number, total:number}}
 */
function compararFrase(ouvido, frase) {
  const a = palavrasDe(frase);
  const b = palavrasDe(ouvido);
  if (!a.length) return { certo: false, fracao: 0, batem: 0, total: 0 };
  // Maior subsequencia comum, palavra a palavra.
  const linha = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = 0;
    for (let j = 1; j <= b.length; j++) {
      const guardado = linha[j];
      linha[j] = parecidas(a[i - 1], b[j - 1]) ? diagonal + 1 : Math.max(linha[j], linha[j - 1]);
      diagonal = guardado;
    }
  }
  const batem = linha[b.length];
  const fracao = batem / a.length;
  // Frase curta ("So you're a tough guy") precisa de pelo menos duas palavras certas.
  // Cantar um pouco alem da frase vale; despejar varias letras para a
  // subsequencia achar a certa no meio, nao.
  const comprido = b.length > 2 * a.length + 4;
  return {
    certo: !comprido && fracao >= ACERTO_MINIMO && batem >= Math.min(2, a.length),
    fracao, batem, total: a.length, comprido
  };
}

/** Nome e artista da musica, das perguntas de Ouvir musicas. */
function fichaDa(nome) {
  const audio = `/audio/musica-${nome}.mp3`;
  const perguntas = (QUESTOES.ouvir || []).filter((q) => q.audio === audio);
  const titulo = perguntas.find((q) => /nome desta musica/i.test(q.pergunta));
  const artista = perguntas.find((q) => /canta esta musica/i.test(q.pergunta));
  return {
    titulo: titulo ? titulo.resposta : nome.replace(/-/g, ' '),
    artista: artista ? artista.resposta : ''
  };
}

/**
 * As musicas que tem refrao e arquivo de audio. As marcadas `fora` foram
 * conferidas e a frase nao deu para confirmar: ficam de fora da rodada.
 */
function musicasComRefrao() {
  return Object.keys(REFROES).filter((nome) => MUSICAS[nome] && REFROES[nome].inicio > 1 && !REFROES[nome].fora);
}

/**
 * A rodada de uma musica: de onde toca, ate onde (o comeco do refrao) e a
 * frase. A frase e a resposta: nunca vai para o navegador antes do resultado.
 */
function rodadaDe(nome) {
  const r = REFROES[nome];
  const corte = r.inicio - MS_FOLGA_REFRAO / 1000;
  const antes = Math.min(MS_ANTES_REFRAO / 1000, corte - 0.5);
  const ficha = fichaDa(nome);
  // Para cima: arredondado para baixo, tocaria mais que MS_ANTES_REFRAO.
  const audioInicio = Math.ceil(Math.round((corte - antes) * 1000) / 100) / 10;
  return {
    nome,
    audio: `/audio/musica-${nome}.mp3`,
    audioInicio,
    audioLimiteMs: Math.round((corte - audioInicio) * 1000),
    frase: r.frase,
    mascara: mascaraDaFrase(r.frase),
    trecho: trechoCantado(nome, audioInicio, corte),
    lingua: LINGUAS_VOZ[r.lingua] || 'pt-BR',
    titulo: ficha.titulo,
    artista: ficha.artista
  };
}

/** A frase do refrao sem as letras: cada letra e numero vira *, o resto fica. */
function mascaraDaFrase(frase) {
  return String(frase).replace(/[\p{L}\p{N}]/gu, '*');
}

// As palavras de cada transcricao, lidas uma vez. null: nao tem o arquivo.
const transcricoes = new Map();
// Palavras inteiras que o Whisper nao escreveu, acrescentadas a mao, num
// arquivo ao lado da pasta (fora do repositorio, como as transcricoes):
// { "<musica>": [{ "depois": <inicio da palavra de antes, em s>, "palavra": "rap" }] }
let acrescentadas = null;

// Frases que o Whisper inventa em trecho sem voz (aprendeu com legendas de
// video). So letras e numeros, sem acento nem espaco: ele as vezes escreve
// "Amara .org" em duas palavras.
const INVENTADAS = new Set([
  'legendas pela comunidade amara org', 'legendas e legendas pela comunidade amara org', 'amara org',
  'o que voce achou do video', 'o que voce acha se inscreva no canal e ative as notificacoes ate mais',
  'deixe seu like e se inscreva no canal', 'e se inscreva no canal', 'se inscreva no canal', 'inscreva se no canal',
  'se inscreva no canal e ative as notificacoes', 'se inscreva no canal e ative o sininho',
  'musica de fundo', 'music playing', 'obrigado por assistir', 'obrigada por assistir',
  'thanks for watching', 'thank you for watching', 'thank you so much for watching this video'
].map((f) => f.replace(/ /g, '')));
const MAIOR_INVENTADA = Math.max(...[...INVENTADAS].map((f) => f.length));
const letrasDe = (p) => String(p).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Tira o que o Whisper inventou: as frases de INVENTADAS, creditos de legenda
 * em russo e o "Musica" solto que ele poe no instrumental (seguido de
 * maiuscula ou de nada; "musica" no meio do verso fica).
 */
function semInventadas(palavras) {
  const letras = palavras.map((w) => letrasDe(w.palavra));
  const fora = new Set();
  for (let i = 0; i < palavras.length; i++) {
    const texto = String(palavras[i].palavra).trim();
    if (/\p{Script=Cyrillic}/u.test(texto)) fora.add(i);
    if (/^(Música|MÚSICA)$/.test(texto)
      && (i + 1 === palavras.length || /^\p{Lu}/u.test(String(palavras[i + 1].palavra).trim()))) fora.add(i);
    let junto = '';
    for (let j = i; j < palavras.length && junto.length < MAIOR_INVENTADA; j++) {
      junto += letras[j];
      if (INVENTADAS.has(junto)) for (let k = i; k <= j; k++) fora.add(k);
    }
  }
  return palavras.filter((_, i) => !fora.has(i));
}

function palavrasDaTranscricao(nome) {
  if (transcricoes.has(nome)) return transcricoes.get(nome);
  let palavras = null;
  try {
    const dados = JSON.parse(fs.readFileSync(path.join(PASTA_TRANSCRICOES, `${nome}.json`), 'utf8'));
    if (Array.isArray(dados.palavras) && dados.palavras.length && dados.palavras[0].palavra) {
      palavras = semInventadas(acrescentar(dados.palavras, acrescentadasDe(nome)));
    }
  } catch (_) { /* sem transcricao: so a mascara */ }
  transcricoes.set(nome, palavras);
  return palavras;
}

function acrescentadasDe(nome) {
  if (!acrescentadas) {
    try {
      acrescentadas = JSON.parse(fs.readFileSync(path.join(PASTA_TRANSCRICOES, '..', 'acrescentadas.json'), 'utf8'));
    } catch (_) { acrescentadas = {}; }
  }
  return acrescentadas[nome] || [];
}

/**
 * Poe cada palavra que faltou logo depois da palavra de `depois`, num tempo
 * estimado: na folga ate a proxima, ou, sem folga, no fim da de antes.
 */
function acrescentar(palavras, extras) {
  const lista = palavras.slice();
  const dois = (x) => Math.round(x * 100) / 100;
  for (const e of extras) {
    const i = lista.findIndex((w) => !w.acrescentada && Math.abs(w.inicio - e.depois) < 0.015);
    if (i < 0) continue;
    const antes = lista[i];
    const proxima = lista[i + 1] ? lista[i + 1].inicio : antes.fim + 0.4;
    let inicio;
    let fim;
    if (proxima - antes.fim >= 0.15) {
      inicio = antes.fim + 0.02;
      fim = Math.min(proxima, inicio + 0.35);
    } else {
      inicio = antes.inicio + (antes.fim - antes.inicio) * 0.55;
      fim = antes.fim;
      lista[i] = { ...antes, fim: dois(inicio) };
    }
    lista.splice(i + 1, 0, { inicio: dois(inicio), fim: dois(fim), palavra: e.palavra, certeza: 0, acrescentada: true });
  }
  return lista;
}

/**
 * O que e cantado no trecho que toca (de `inicio` ate `corte`, em segundos no
 * arquivo), em linhas: [[{ t, p }]], `t` em ms desde o comeco do trecho. A
 * tela mostra cada palavra quando ela e cantada. null sem a transcricao.
 */
function trechoCantado(nome, inicio, corte) {
  const palavras = palavrasDaTranscricao(nome);
  return palavras ? linhasDoTrecho(palavras, inicio, corte) : null;
}

/** As palavras ({ inicio, fim, palavra }) entre `inicio` e `corte`, em versos. */
function linhasDoTrecho(palavras, inicio, corte) {
  const linhas = [];
  let linha = [];
  let anterior = null;
  for (const w of palavras) {
    if (w.inicio < inicio || w.inicio >= corte) continue;
    const texto = String(w.palavra).trim();
    if (!texto) continue;
    if (linha.length && versoNovo(anterior, texto, w.inicio - anterior.fim, linha.length)) {
      linhas.push(linha);
      linha = [];
    }
    linha.push({ t: Math.round((w.inicio - inicio) * 1000), p: texto });
    anterior = { texto, fim: w.fim };
  }
  if (linha.length) linhas.push(linha);
  const partidas = linhas.flatMap(partirVerso);
  return partidas.length ? partidas : null;
}

/**
 * Verso comprido demais (cantado sem respiro nem maiuscula): parte no melhor
 * ponto perto do meio, depois de uma virgula ou na maior pausa.
 */
function partirVerso(linha) {
  if (linha.length <= MAX_VERSO) return [linha];
  let melhor = -1;
  let ponto = 0;
  for (let i = 4; i <= linha.length - 4; i++) {
    const meio = -Math.abs(i - linha.length / 2) * 40;
    const virgula = /[,;:]$/.test(linha[i - 1].p) || EU_INGLES.test(linha[i].p) ? 800 : 0;
    const nota = linha[i].t - linha[i - 1].t + virgula + meio;
    if (nota > melhor || !ponto) { melhor = nota; ponto = i; }
  }
  return [...partirVerso(linha.slice(0, ponto)), ...partirVerso(linha.slice(ponto))];
}

/** `texto` comeca um verso novo, depois de `anterior`? */
function versoNovo(anterior, texto, pausa, tamanho) {
  if (/[.!?…]["')\]]*$/.test(anterior.texto)) return true;
  if (pausa > PAUSA_VERSO) return true;
  // Verso ja comprido: uma respiracao menor tambem fecha.
  if (pausa > PAUSA_VERSO_LONGO && tamanho >= 6) return true;
  if (tamanho < 2) return false;
  // Maiuscula de comeco de verso: nao toda em caixa alta ("MC", trechos
  // gritados), nao o "I" do ingles, nem nome proprio depois de "em", "the"...
  const letras = texto.replace(/[^\p{L}]/gu, '');
  if (!letras || !/^\p{Lu}/u.test(letras)) return false;
  if (letras.length > 1 && letras === letras.toUpperCase()) return false;
  // O "I" do ingles e maiusculo em qualquer lugar: abre verso so depois de respirar.
  if (EU_INGLES.test(texto)) return pausa > 0.25 && tamanho >= 4;
  // Uma letra so ("O", "E", "É") abre verso ate depois de "do": nome nao e.
  if (letras.length === 1) return true;
  const antes = anterior.texto.toLowerCase().replace(/[^\p{L}]/gu, '');
  return !ANTES_DE_NOME.has(antes);
}

module.exports = {
  compararFrase,
  rodadaDe,
  mascaraDaFrase,
  trechoCantado,
  linhasDoTrecho,
  acrescentar,
  semInventadas,
  musicasComRefrao,
  palavrasDe,
  CATEGORIA_CANTE,
  MS_ANTES_REFRAO,
  MS_FOLGA_REFRAO,
  MS_JANELA_CANTE,
  MS_VEZ_CANTE,
  MS_ESPERA_TEXTO_CANTE,
  PONTOS_CANTE,
  ACERTO_MINIMO
};
