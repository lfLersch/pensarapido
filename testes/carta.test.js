'use strict';
require('./provisorio');

/*
 * Carta na manga: um escolhe a palavra e a carta, os outros poem a deles na
 * mesa, e todos menos ele votam. Achar vale 2; cada voto na sua carta vale 1.
 */

const os = require('os');
const path = require('path');
const fs = require('fs');
for (const nome of ['usos', 'perfis', 'senso']) {
  const chave = `${nome.toUpperCase()}_ARQUIVO`;
  process.env[chave] = path.join(os.tmpdir(), `${nome}-carta-${process.pid}.json`);
  process.on('exit', () => fs.rmSync(process.env[chave], { force: true }));
}

const { Sala, MODOS, MODOS_SORTEAVEIS } = require('../server/sala.js');
const { CARTAS, GRUPOS, PALAVRAS_CARTA, tirarCartas } = require('../server/cartas.js');
const { normalizar } = require('../server/comparar.js');

let falhas = 0;
const conferir = (nome, obtido, esperado) => {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log((ok ? 'ok   ' : 'FALHA'), nome.padEnd(62), JSON.stringify(obtido),
    ok ? '' : '<-- esperava ' + JSON.stringify(esperado));
};

/** Uma sala com o relogio na mao do teste. */
function montar(ids = ['ana', 'bia', 'caio', 'duda'], config = {}) {
  const eventos = [];
  const sala = new Sala('CART',
    { categorias: [], subs: [], fora: [], modo: 'carta-na-manga', metaPontos: 9999, segundosPorPergunta: 20, ...config },
    (evento, dados) => eventos.push({ evento, dados }),
    (para, evento, dados) => eventos.push({ para, evento, dados }));
  sala.agendado = null;
  sala.agendar = (fn, ms) => { sala.agendado = { fn, ms }; };
  sala.limparTemporizador = () => { sala.agendado = null; };
  ids.forEach((id) => sala.entrar(id, id[0].toUpperCase() + id.slice(1)));
  const ultimo = (nome, para) => [...eventos].reverse().find((e) => e.evento === nome && (!para || e.para === para))?.dados;
  return { sala, eventos, ultimo };
}

const passar = (sala) => { const { fn } = sala.agendado; sala.agendado = null; fn(); };

/** Rodada aberta com a Ana na vez. */
function aberta(ids, config) {
  const m = montar(ids, config);
  const sortear = m.sala.sortearDaVez;
  m.sala.sortearDaVez = function (...args) {
    return config && config.presencial ? this.jogadores.get('bia') : (sortear.apply(this, args), this.jogadores.get('ana'));
  };
  m.sala.iniciar();
  passar(m.sala);
  return m;
}

const escolher = (sala, id, fase, carta, palavra) => sala.escolherCarta(id, { fase, carta, palavra, final: true });
const indiceDe = (sala, id) => sala.carta.cartas.findIndex((c) => c.dono === id);

/* ---------------- O baralho ---------------- */
{
  conferir('o baralho tem carta para muitas rodadas', CARTAS.length > 700, true);
  conferir('nenhuma foto repetida', new Set(CARTAS.map((c) => c.imagem)).size, CARTAS.length);
  conferir('nenhum nome repetido', new Set(CARTAS.map((c) => normalizar(c.nome))).size, CARTAS.length);
  conferir('toda foto esta no jogo', CARTAS.filter((c) => !c.imagem.startsWith('/img/')
    || !fs.existsSync(path.join(__dirname, '../public', c.imagem))).map((c) => c.imagem), []);
  conferir('dos bosses do RuneScape, so tres', CARTAS.filter((c) => /rs-boss/.test(c.imagem)).map((c) => c.nome).sort(),
    ['King Black Dragon', 'Nex', 'The Nightmare']);
  conferir('so gente e personagem', CARTAS.filter((c) => /(logo|escudo|cena|lugar|item|cidade)-/.test(c.imagem)).map((c) => c.imagem), []);
  conferir('todo grupo tem carta', GRUPOS.every((g) => CARTAS.some((c) => c.grupo === g.id)), true);
  conferir('nenhuma palavra repetida', new Set(PALAVRAS_CARTA.map(normalizar)).size, PALAVRAS_CARTA.length);
  const usadas = new Set();
  const todas = tirarCartas(CARTAS.length, usadas);
  conferir('da para tirar o baralho inteiro sem repetir', new Set(todas).size, CARTAS.length);
  conferir('  e baralho vazio nao trava', tirarCartas(3, usadas), []);
}

/* ---------------- O modo ---------------- */
{
  conferir('o modo existe', MODOS.find((m) => m.id === 'carta-na-manga').disponivel, true);
  conferir('entra na roleta da Bagunca', MODOS_SORTEAVEIS.includes('carta-na-manga'), true);
  conferir('com dois nao comeca', Boolean(montar(['ana', 'bia']).sala.iniciar().erro), true);
  const cabe = (n) => {
    const { sala } = montar(['ana', 'bia', 'caio'].slice(0, n), { modo: 'bagunca', modosBagunca: ['carta-na-manga'] });
    return sala.modosQueCabem().includes('carta-na-manga');
  };
  conferir('na Bagunca, so com 3 ou mais', [cabe(2), cabe(3)], [false, true]);
}

/* ---------------- Uma rodada inteira ---------------- */
{
  const { sala, eventos, ultimo } = aberta();
  const mao = ultimo('carta:mao', 'ana');
  conferir('quem esta na vez recebe 3 palavras e 10 cartas', [mao.palavras.length, new Set(mao.cartas).size], [3, 10]);
  conferir('  em 1 minuto', sala.agendado.ms, 60000);
  conferir('  e so ele ve', eventos.filter((e) => e.evento === 'carta:mao').map((e) => e.para), ['ana']);
  conferir('  a mesa nao recebe a mao nem as palavras', JSON.stringify(ultimo('rodada:pergunta')).includes(mao.palavras[0]), false);

  conferir('os outros esperam', Boolean(escolher(sala, 'bia', 'vez', 0, 0).erro), true);
  conferir('sem palavra nao confirma', Boolean(escolher(sala, 'ana', 'vez', 4).erro), true);
  conferir('sem carta nao confirma', Boolean(escolher(sala, 'ana', 'vez', 10, 0).erro), true);
  conferir('carta torta nao vale', Boolean(escolher(sala, 'ana', 'vez', '4', 0).erro), true);
  conferir('palavra e carta: confirma', escolher(sala, 'ana', 'vez', 4, 1).travou, true);
  sala.jogadores.get('bia').ultimaMensagem = 0;
  conferir('o chat fecha durante a rodada', Boolean(sala.palpitar('bia', 'oi').erro), true);

  passar(sala);
  const mesa = ultimo('carta:fase');
  conferir('a palavra sai para todos', [mesa.fase, mesa.palavra], ['mesa', mao.palavras[1]]);
  const maos = ['bia', 'caio', 'duda'].map((id) => ultimo('carta:mao', id).cartas);
  conferir('cada um dos outros recebe 3', maos.map((m) => m.length), [3, 3, 3]);
  conferir('  e nenhuma carta se repete na rodada', new Set([...mao.cartas, ...maos.flat()]).size, 19);
  conferir('quem estava na vez nao escolhe de novo', Boolean(escolher(sala, 'ana', 'mesa', 0).erro), true);
  conferir('clique atrasado da fase anterior nao vale', Boolean(escolher(sala, 'bia', 'vez', 0, 0).erro), true);
  ['bia', 'caio', 'duda'].forEach((id) => escolher(sala, id, 'mesa', 2));

  passar(sala);
  const voto = ultimo('carta:fase');
  conferir('as quatro cartas vao para a mesa', [voto.fase, voto.cartas.length], ['voto', 4]);
  conferir('  sem dizer de quem e cada uma', voto.cartas.every((c) => Object.keys(c).join() === 'imagem,nome'), true);
  conferir('  a de cada um e a que ele escolheu', ['ana', 'bia'].map((id) => voto.cartas[indiceDe(sala, id)].nome), [mao.cartas[4].nome, maos[0][2].nome]);
  conferir('  e cada um sabe qual e a sua', ultimo('carta:minha', 'bia').indice, indiceDe(sala, 'bia'));
  conferir('na propria nao da para votar', Boolean(escolher(sala, 'bia', 'voto', indiceDe(sala, 'bia')).erro), true);
  conferir('quem estava na vez nao vota', Boolean(escolher(sala, 'ana', 'voto', indiceDe(sala, 'bia')).erro), true);
  escolher(sala, 'bia', 'voto', indiceDe(sala, 'ana'));
  escolher(sala, 'caio', 'voto', indiceDe(sala, 'ana'));
  escolher(sala, 'duda', 'voto', indiceDe(sala, 'bia'));

  passar(sala);
  const res = ultimo('rodada:resultado');
  const ganhou = Object.fromEntries(res.detalhes.map((d) => [d.jogadorId, d.ganhou]));
  conferir('ana: 2 votos na carta dela', ganhou.ana, 2);
  conferir('bia: achou (2) e levou 1 voto', ganhou.bia, 3);
  conferir('caio: achou', ganhou.caio, 2);
  conferir('duda: errou e ninguem votou nela', ganhou.duda, 0);
  conferir('o placar soma', sala.jogadores.get('bia').pontos, 3);
  conferir('o resultado conta de quem era cada carta', [res.carta.cartas[res.carta.certa].dono.id,
    res.carta.cartas[res.carta.certa].votos.map((v) => v.id)], ['ana', ['bia', 'caio']]);
  conferir('todo mundo confirmou: nenhum relogio cheio', sala.agendado.ms, 12000);
}

/* ---------------- O tempo acabou ---------------- */
{
  const { sala, ultimo } = aberta();
  sala.escolherCarta('ana', { fase: 'vez', palavra: 2 });
  passar(sala);
  conferir('sem confirmar, vale a palavra marcada', ultimo('carta:fase').palavra, ultimo('carta:mao', 'ana').palavras[2]);
  sala.escolherCarta('bia', { fase: 'mesa', carta: 1 });
  passar(sala);
  conferir('quem nao escolheu entra com uma da mao dele', ultimo('carta:fase').cartas.length, 4);
  conferir('  e quem marcou, com a marcada', ultimo('carta:fase').cartas[indiceDe(sala, 'bia')].nome, ultimo('carta:mao', 'bia').cartas[1].nome);
  sala.escolherCarta('bia', { fase: 'voto', carta: indiceDe(sala, 'ana') });
  passar(sala);
  const de = (id) => ultimo('rodada:resultado').detalhes.find((d) => d.jogadorId === id);
  conferir('voto marcado vale; quem nao votou, zero', [de('bia').ganhou, de('ana').ganhou, de('caio').carta.votou], [2, 1, false]);
}

/* ---------------- Gente saindo ---------------- */
{
  const { sala, ultimo } = aberta();
  sala.sair('ana');
  conferir('saiu antes de escolher: rodada cancelada', ultimo('rodada:resultado').titulo, 'Rodada cancelada');
}
{
  const { sala, ultimo } = aberta();
  escolher(sala, 'ana', 'vez', 0, 0);
  sala.sair('ana');
  passar(sala);
  passar(sala);
  conferir('saiu depois de confirmar: a carta dela continua', ultimo('carta:fase').cartas.length, 4);
  escolher(sala, 'bia', 'voto', indiceDe(sala, 'ana'));
  passar(sala);
  conferir('  e achar ainda vale 2', sala.jogadores.get('bia').pontos, 2);
}
{
  const { sala, ultimo } = aberta();
  escolher(sala, 'ana', 'vez', 0, 0);
  passar(sala);
  escolher(sala, 'bia', 'mesa', 0);
  escolher(sala, 'caio', 'mesa', 0);
  sala.sair('duda');
  conferir('saiu quem faltava: a fase fecha', sala.agendado.ms, 700);
  sala.sair('caio');
  conferir('sobrou um so para votar: cancelada', ultimo('rodada:resultado').titulo, 'Rodada cancelada');
  passar(sala);
  conferir('  e com dois na sala a partida acaba', sala.estado, 'fim');
}
{
  const { sala, ultimo } = montar();
  sala.iniciar();
  sala.sair(sala.carta.narrador);
  passar(sala);
  conferir('saiu na tela da categoria: cancelada, sem travar', ultimo('rodada:resultado').titulo, 'Rodada cancelada');
}
{
  const { sala } = aberta();
  sala.entrar('eva', 'Eva');
  escolher(sala, 'ana', 'vez', 0, 0);
  passar(sala);
  conferir('quem chega no meio espera a proxima', Boolean(escolher(sala, 'eva', 'mesa', 0).erro), true);
  sala.pularRodada();
  conferir('pular a rodada nao trava', sala.estado, 'resultado');
}

/* ---------------- Presencial ---------------- */
{
  const { sala, ultimo } = aberta(['ana', 'bia', 'caio', 'duda'], { presencial: true });
  conferir('a tela nao joga', Boolean(escolher(sala, 'ana', 'vez', 0, 0).erro), true);
  escolher(sala, 'bia', 'vez', 0, 0);
  passar(sala);
  passar(sala);
  conferir('  nem poe carta na mesa', ultimo('carta:fase').cartas.length, 3);
}

/* ---------------- Partida longa ---------------- */
{
  const { sala } = montar();
  sala.iniciar();
  const vezes = {};
  let repetiu = 0;
  let maos = new Set();
  for (let r = 0; r < 120; r++) {
    vezes[sala.carta.narrador] = (vezes[sala.carta.narrador] || 0) + 1;
    // A mao da vez sai com a rodada: menos usadas que antes, o baralho voltou.
    if (sala.cartasUsadas.size < maos.size) maos = new Set();
    for (let k = 0; k < 4; k++) passar(sala);
    for (const c of [...sala.carta.maos.values()].flat()) { if (maos.has(c)) repetiu++; maos.add(c); }
    passar(sala);
  }
  conferir('120 rodadas: todos na vez o mesmo tanto', Object.values(vezes), [30, 30, 30, 30]);
  conferir('  e carta so repete depois do baralho acabar', repetiu, 0);
}

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO CERTO');
process.exit(falhas ? 1 : 0);
