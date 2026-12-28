'use strict';
require('./provisorio');

/*
 * Imagem ou texto: a sala escolhe quanto das perguntas e de imagem. "So
 * imagens" so tira pergunta com imagem, "so texto" nenhuma, e 5:1, 2:1, 1:1...
 * espalham os dois tipos nessa proporcao.
 */

const { Sala, PROPORCOES_IMAGEM, PROPORCOES_MUSICA } = require('../server/sala.js');

let falhas = 0;
const conferir = (nome, obtido, esperado) => {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log((ok ? 'ok   ' : 'FALHA'), nome.padEnd(62), JSON.stringify(obtido),
    ok ? '' : '<-- esperava ' + JSON.stringify(esperado));
};

/** As `n` primeiras perguntas de uma sala de Modo Tempo: true = com imagem. */
function sorteadas(proporcaoImagem, n, categorias = ['cinema', 'geografia', 'matematica', 'futebol']) {
  const sala = new Sala('PROP', {
    modo: 'tempo', categorias, subs: [], fora: [], metaPontos: 9999, segundosPorPergunta: 20,
    ...(proporcaoImagem ? { proporcaoImagem } : {})
  }, () => {}, () => {});
  const tipos = [];
  for (let i = 0; i < n; i++) tipos.push(Boolean(sala.perguntaSimples().imagem));
  sala.destruir();
  return tipos;
}
const imagens = (tipos) => tipos.filter(Boolean).length;

conferir('as opcoes vao de so imagens a so texto, com Normal de padrao',
  PROPORCOES_IMAGEM.map((p) => p.id), ['livre', 'so-imagem', '5-1', '2-1', '1-1', '1-2', '1-5', 'so-texto']);

const soImagem = sorteadas('so-imagem', 30);
conferir('so imagens: as 30 perguntas tem imagem', imagens(soImagem), 30);
const soTexto = sorteadas('so-texto', 30);
conferir('so texto: nenhuma das 30 tem imagem', imagens(soTexto), 0);

conferir('1:1: 15 de 30 com imagem', imagens(sorteadas('1-1', 30)), 15);
conferir('2:1: 20 de 30 com imagem', imagens(sorteadas('2-1', 30)), 20);
conferir('5:1: 25 de 30 com imagem', imagens(sorteadas('5-1', 30)), 25);
conferir('1:5: 5 de 30 com imagem', imagens(sorteadas('1-5', 30)), 5);

const dois = sorteadas('2-1', 9);
conferir('2:1 espalhado: imagem, imagem, texto, e de novo', dois,
  [true, true, false, true, true, false, true, true, false]);

// Sem nada do tipo pedido nas categorias marcadas, vale qualquer uma.
conferir('so imagens com so Matematica: segue com texto, sem travar',
  sorteadas('so-imagem', 5, ['matematica']).length, 5);

/* ---------------- Quanto de musica ---------------- */

/** As `n` primeiras perguntas: 'm' musica, 'i' imagem, 't' texto. */
function comMusica(config, n) {
  const sala = new Sala('PROM', {
    modo: 'tempo', categorias: ['cinema', 'geografia'], subs: [], fora: [], metaPontos: 9999, segundosPorPergunta: 20,
    ...config
  }, () => {}, () => {});
  const tipos = [];
  for (let i = 0; i < n; i++) {
    const q = sala.perguntaSimples();
    tipos.push(q.audio ? 'm' : q.imagem ? 'i' : 't');
  }
  sala.destruir();
  return tipos;
}
const quantas = (tipos, t) => tipos.filter((x) => x === t).length;
const COM_OUVIR = ['cinema', 'geografia', 'ouvir'];

conferir('musica: de so musicas a sem musica, com Normal de padrao',
  PROPORCOES_MUSICA.map((p) => p.id), ['livre', 'so-musica', '2-1', '1-1', '1-2', '1-5', '1-10', 'sem-musica']);
conferir('Normal sem a categoria: nenhuma musica', quantas(comMusica({}, 30), 'm'), 0);
conferir('Normal com a categoria: cai na vez dela', quantas(comMusica({ categorias: COM_OUVIR }, 30), 'm') > 0, true);
for (const [id, certo] of [['so-musica', 30], ['2-1', 20], ['1-1', 15], ['1-2', 10], ['1-5', 5], ['sem-musica', 0]]) {
  conferir(`${id}: ${certo} de 30, sem a categoria marcada`, quantas(comMusica({ proporcaoMusica: id }, 30), 'm'), certo);
  conferir('  e o mesmo com ela marcada',
    quantas(comMusica({ proporcaoMusica: id, categorias: COM_OUVIR }, 30), 'm'), certo);
}
conferir('1:10: 3 de 33', quantas(comMusica({ proporcaoMusica: '1-10' }, 33), 'm'), 3);
conferir('1:2 espalhado, sem bloco de musica',
  comMusica({ proporcaoMusica: '1-2' }, 9).map((t) => t === 'm'),
  [false, true, false, false, true, false, false, true, false]);
const mista = comMusica({ proporcaoMusica: '1-2', proporcaoImagem: '1-1' }, 30);
conferir('junto com imagem 1:1: 10 musicas, 10 imagens, 10 textos',
  ['m', 'i', 't'].map((t) => quantas(mista, t)), [10, 10, 10]);
conferir('so Ouvir musicas marcada e 1:5: segue so com musica',
  quantas(comMusica({ proporcaoMusica: '1-5', categorias: ['ouvir'] }, 10), 'm'), 10);
conferir('por alternativas: a musica vem com as opcoes', (() => {
  const sala = new Sala('PROA', { modo: 'tempo', categorias: ['cinema'], subs: [], fora: [], metaPontos: 9999,
    segundosPorPergunta: 20, resposta: 'alternativas', proporcaoMusica: 'so-musica' }, () => {}, () => {});
  const q = sala.perguntaSimples();
  sala.destruir();
  return [Boolean(q.audio), q.opcoes.length];
})(), [true, 4]);

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO CERTO');
process.exit(falhas ? 1 : 0);
