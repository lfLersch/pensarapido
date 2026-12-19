'use strict';

/*
 * Cante o refrao: a musica toca ate o refrao e para; quem apertar primeiro o
 * microfone canta a primeira frase dele. O navegador transcreve a voz e manda
 * o texto; aqui ele e comparado com a frase de server/refroes.js.
 *
 * O resto da rodada (a vez, o relogio, os pontos) mora em sala.js, como nos
 * outros modos; aqui fica o que e so deste modo e da para testar sozinho.
 */

const { REFROES } = require('./refroes');
const { MUSICAS } = require('./musicas');
const { QUESTOES } = require('./questions');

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
  const audioInicio = Math.round((corte - antes) * 10) / 10;
  return {
    nome,
    audio: `/audio/musica-${nome}.mp3`,
    audioInicio,
    audioLimiteMs: Math.round((corte - audioInicio) * 1000),
    frase: r.frase,
    lingua: LINGUAS_VOZ[r.lingua] || 'pt-BR',
    titulo: ficha.titulo,
    artista: ficha.artista
  };
}

module.exports = {
  compararFrase,
  rodadaDe,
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
