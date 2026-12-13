'use strict';

/**
 * As erradas do modo Alternativas, escritas a mao.
 *
 * O banco foi escrito para digitar, e as erradas de quase toda pergunta saem
 * sorteadas entre as respostas de perguntas parecidas (ver alternativas.js).
 * Isso vai bem quando a pergunta tem muitas irmas — "Que filme e este?" tem
 * centenas de filmes para sortear —, mas pergunta avulsa ficava com opcoes
 * absurdas: a distancia da maratona contra "NBA" e "NFL", a esposa do Kuririn
 * contra personagens de One Piece. Para essas, as tres erradas estao aqui.
 *
 * Um arquivo por categoria (`<categoria>.txt`), uma pergunta por linha:
 *
 *   enunciado exatamente como no banco => errada | errada | errada
 *
 * Linha em branco e linha que comeca com # sao ignoradas. Enunciado que nao
 * existe na categoria e erro na hora de carregar, para nao apodrecer quando a
 * pergunta muda (testes/alternativas.test.js confere o resto).
 */

const fs = require('fs');
const path = require('path');

const SEPARADOR = ' => ';

/** { categoria: Map(enunciado -> [tres erradas]) } lido dos arquivos. */
function ler() {
  const porCategoria = {};
  for (const arquivo of fs.readdirSync(__dirname)) {
    if (!arquivo.endsWith('.txt')) continue;
    const categoria = arquivo.slice(0, -4);
    const mapa = new Map();
    const linhas = fs.readFileSync(path.join(__dirname, arquivo), 'utf8').split('\n');
    linhas.forEach((linha, i) => {
      const texto = linha.trim();
      if (!texto || texto.startsWith('#')) return;
      const corte = texto.lastIndexOf(SEPARADOR);
      if (corte < 0) throw new Error(`erradas/${arquivo}:${i + 1}: falta o "${SEPARADOR.trim()}"`);
      const enunciado = texto.slice(0, corte).trim();
      const erradas = texto.slice(corte + SEPARADOR.length).split('|').map((e) => e.trim()).filter(Boolean);
      if (erradas.length !== 3) throw new Error(`erradas/${arquivo}:${i + 1}: sao tres erradas, vieram ${erradas.length}`);
      if (mapa.has(enunciado)) throw new Error(`erradas/${arquivo}:${i + 1}: enunciado repetido`);
      mapa.set(enunciado, erradas);
    });
    porCategoria[categoria] = mapa;
  }
  return porCategoria;
}

/** Poe `erradas` em cada pergunta do banco que tem as suas aqui. */
function aplicar(QUESTOES) {
  for (const [categoria, mapa] of Object.entries(ler())) {
    const perguntas = QUESTOES[categoria];
    if (!perguntas) throw new Error(`erradas/${categoria}.txt: categoria desconhecida`);
    for (const [enunciado, erradas] of mapa) {
      const alvo = perguntas.filter((q) => q.pergunta === enunciado);
      if (!alvo.length) throw new Error(`erradas/${categoria}.txt: pergunta nao encontrada: ${enunciado}`);
      for (const q of alvo) if (!q.erradas) q.erradas = erradas;
    }
  }
}

module.exports = { aplicar, ler, SEPARADOR };
