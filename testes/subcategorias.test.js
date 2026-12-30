'use strict';
require('./provisorio');

/*
 * Escolha de partes (subcategorias) na criacao da sala.
 *
 * A categoria marcada comeca com todas as partes marcadas. Desmarcar uma parte
 * tira so ela (`fora`); marcar uma parte com a categoria desmarcada traz so
 * aquela parte (`subs`).
 */

const { QUESTOES } = require('../server/questions.js');
const { categoriasEmJogo, perguntasEscolhidas } = require('../server/sala.js');

let falhas = 0;
const conferir = (nome, obtido, esperado) => {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log((ok ? 'ok   ' : 'FALHA'), nome.padEnd(60), JSON.stringify(obtido),
    ok ? '' : '<-- esperava ' + JSON.stringify(esperado));
};

const cinema = QUESTOES.cinema;
const contar = (filtro) => cinema.filter(filtro).length;

/* ---------- categoria marcada: inteira ---------- */
{
  const config = { categorias: ['cinema'], subs: [], fora: [] };
  conferir('categoria marcada vem inteira', perguntasEscolhidas(config, 'cinema').length, cinema.length);
  conferir('config antiga sem subs nem fora tambem vem inteira',
    perguntasEscolhidas({ categorias: ['cinema'] }, 'cinema').length, cinema.length);
}

/* ---------- desmarcar uma parte tira so ela ---------- */
{
  const config = { categorias: ['cinema'], subs: [], fora: ['cinema:desenhos'] };
  const vieram = perguntasEscolhidas(config, 'cinema');
  conferir('sem desenhos: nenhum desenho', vieram.filter((p) => p.sub === 'desenhos').length, 0);
  conferir('sem desenhos: o resto da categoria continua',
    vieram.length, contar((p) => p.sub !== 'desenhos'));
  conferir('perguntas sem parte continuam', vieram.filter((p) => !p.sub).length, contar((p) => !p.sub));
}

/* ---------- so a parte, com a categoria desmarcada ---------- */
{
  const config = { categorias: [], subs: ['cinema:desenhos'], fora: [] };
  const vieram = perguntasEscolhidas(config, 'cinema');
  conferir('so desenhos: vem so desenho', vieram.every((p) => p.sub === 'desenhos'), true);
  conferir('so desenhos: vem todos os desenhos', vieram.length, contar((p) => p.sub === 'desenhos'));
  conferir('a categoria da parte entra no sorteio', categoriasEmJogo(config), ['cinema']);
}

/* ---------- misturando ---------- */
{
  const config = { categorias: ['bandeiras'], subs: ['esportes:nba'], fora: [] };
  conferir('categoria inteira + parte de outra', categoriasEmJogo(config), ['bandeiras', 'esportes']);
  conferir('da outra vem so a parte',
    perguntasEscolhidas(config, 'esportes').every((p) => p.sub === 'nba'), true);
  conferir('categoria que nao foi escolhida fica de fora', perguntasEscolhidas(config, 'cinema').length, 0);
}

/* ---------- toda parte existe e tem pergunta ---------- */
{
  // Series saiu de dentro de Cinema & TV com 19 partes. Pergunta com `sub`
  // que a categoria nao tem nunca sai com so as partes marcadas; parte sem
  // pergunta faz o servidor recusar a sala.
  const { CATEGORIAS } = require('../server/questions.js');
  const orfas = [];
  const vazias = [];
  const magras = [];
  for (const c of CATEGORIAS) {
    const ids = new Set((c.subs || []).map((s) => s.id));
    for (const p of QUESTOES[c.id] || []) {
      if (p.sub && !ids.has(p.sub)) orfas.push(`${c.id}:${p.sub} "${p.pergunta}"`);
    }
    for (const s of c.subs || []) {
      const n = (QUESTOES[c.id] || []).filter((p) => p.sub === s.id).length;
      if (!n) vazias.push(`${c.id}:${s.id}`);
      // As categorias que nasceram divididas; nas outras ha parte pequena
      // de proposito (os bosses do RuneScape).
      if (['series', 'cs', 'harrypotter'].includes(c.id) && n < 8) magras.push(`${c.id}:${s.id} (${n})`);
    }
  }
  conferir('toda pergunta aponta para uma parte que existe', orfas, []);
  conferir('nenhuma parte esta vazia', vazias, []);
  conferir('as partes de Series, CS e Harry Potter tem pelo menos 8', magras, []);
}

/* ---------- Ouvir musicas ---------- */
{
  const ouvir = perguntasEscolhidas({ categorias: ['ouvir'] }, 'ouvir');
  conferir('Ouvir musicas: todas as perguntas tem audio', ouvir.every((p) => p.audio), true);
  // Cada trecho pergunta o nome da musica e, quase sempre, quem canta. Versao
  // de outro interprete (nao de quem lancou a musica) so pergunta o nome.
  // Tema de serie ou anime pode perguntar tambem de onde ele e.
  const porTrecho = {};
  for (const p of ouvir) (porTrecho[p.audio] = porTrecho[p.audio] || []).push(p.pergunta);
  const trechos = Object.values(porTrecho);
  conferir('cada trecho tem 1 ou 2 perguntas (3 se for tema de serie ou anime)',
    trechos.every((ps) => ps.length >= 1 && ps.length <= (ps.some((p) => /^De qual (serie|anime)/.test(p)) ? 3 : 2)), true);
  conferir('  e sempre a do nome da musica',
    trechos.every((ps) => ps.some((p) => !/canta/.test(p))), true);
  conferir('Musica nao tem mais audio', QUESTOES.musica.some((p) => p.audio), false);
}

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO CERTO');
process.exit(falhas ? 1 : 0);
