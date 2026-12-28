'use strict';
require('./provisorio');

/*
 * Modo O mais perto: uma lista em ordem e uma posicao de referencia.
 *
 * A rodada diz "o 7o e Mexico" e cada um diz um item da lista; no fim, quem
 * caiu mais perto do 7o leva 10, o seguinte 9, e distancias iguais empatam.
 * Cada pessoa responde uma vez so — quem chuta fora da lista gastou a vez. A
 * referencia e o que outro ja disse nao contam, senao bastava copiar.
 */

const { Sala } = require('../server/sala.js');
const { RANKINGS } = require('../server/rankings.js');
const { avaliar, normalizar } = require('../server/comparar.js');

let falhas = 0;
const conferir = (nome, obtido, esperado) => {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log((ok ? 'ok   ' : 'FALHA'), nome.padEnd(54), JSON.stringify(obtido),
    ok ? '' : '<-- esperava ' + JSON.stringify(esperado));
};

function novaSala(quantos = 2) {
  const eventos = [];
  const sala = new Sala('RK01',
    { categorias: ['bandeiras'], subs: [], fora: [], modo: 'ranking', metaPontos: 9999, segundosPorPergunta: 20 },
    (evento, dados) => eventos.push({ evento, dados }));
  for (const [id, nome] of [['ana', 'Ana'], ['bia', 'Bia'], ['caio', 'Caio']].slice(0, quantos)) {
    sala.entrar(id, nome);
  }
  sala.iniciar();
  sala.limparTemporizador();
  sala.mostrarPergunta();
  sala.limparTemporizador();
  return { sala, eventos };
}

/** Fecha a rodada e abre a seguinte, sem esperar os relogios. */
function virarRodada(sala) {
  sala.encerrarRodada();
  sala.limparTemporizador();
  sala.proximaRodada();
  sala.limparTemporizador();
  sala.mostrarPergunta();
  sala.limparTemporizador();
}

const dizer = (sala, quem, texto) => {
  sala.jogadores.get(quem).ultimaMensagem = 0;
  const r = sala.palpitar(quem, texto);
  sala.limparTemporizador();
  return r;
};

const ultima = (eventos, nome) => eventos.filter((e) => e.evento === nome).pop().dados;

/* ---------------- O banco ---------------- */
{
  conferir('tem lista que chegue', RANKINGS.length >= 4, true);

  const curtas = RANKINGS.filter((r) => r.itens.length < 20);
  conferir('nenhuma lista com menos de 20 itens', curtas.map((r) => r.id), []);

  const semFonte = RANKINGS.filter((r) => !r.fonte);
  conferir('toda lista diz de onde veio', semFonte.map((r) => r.id), []);

  // Dois itens que o corretor confunde fariam a mesma resposta valer posicoes
  // diferentes conforme a ordem da varredura.
  const ambiguos = [];
  for (const lista of RANKINGS) {
    for (let i = 0; i < lista.itens.length; i++) {
      for (let j = i + 1; j < lista.itens.length; j++) {
        const a = lista.itens[i];
        const b = lista.itens[j];
        if (avaliar(a.oficial, b.oficial, b.variantes || []).veredito === 'certo') {
          ambiguos.push(`${lista.id}: ${a.oficial} = ${b.oficial}`);
        }
      }
    }
  }
  conferir('nenhum par de itens indistinguivel', ambiguos, []);

  const repetidos = [];
  for (const lista of RANKINGS) {
    const vistos = new Set();
    for (const it of lista.itens) {
      const chave = normalizar(it.oficial);
      if (vistos.has(chave)) repetidos.push(`${lista.id}: ${it.oficial}`);
      vistos.add(chave);
    }
  }
  conferir('nenhum item repetido dentro da lista', repetidos, []);
}

/** Fixa a referencia da rodada no indice `alvo`, como se o sorteio tivesse dado ele. */
function fixarAlvo(sala, alvo) {
  sala.perguntaAtual.alvo = alvo;
  sala.itensUsados = new Set([alvo]);
}

/* ---------------- A referencia ---------------- */
{
  const { sala, eventos } = novaSala();
  const p = sala.perguntaAtual;
  const pergunta = eventos.find((e) => e.evento === 'rodada:pergunta').dados;

  conferir('a referencia nunca e a primeira nem a ultima',
    p.alvo >= 1 && p.alvo <= p.itens.length - 2, true);
  conferir('a mesa recebe a posicao e o item da referencia',
    [pergunta.ranking.posicao, pergunta.ranking.referencia], [p.alvo + 1, p.itens[p.alvo].oficial]);
  conferir('  e o tamanho da lista', pergunta.ranking.total, p.itens.length);
  conferir('o enunciado diz a posicao e o item',
    p.pergunta.includes(`o ${p.alvo + 1}o e ${p.itens[p.alvo].oficial}`), true);
  conferir('  sem o "Cite um dos" da lista', /^Cite/.test(p.pergunta), false);
  conferir('a rodada pede uma resposta so', pergunta.necessarias, 1);

  const ref = dizer(sala, 'ana', p.itens[p.alvo].oficial);
  conferir('dizer a propria referencia nao vale', [ref.veredito, ref.motivo], ['repetido', 'referencia']);
  conferir('  e nao gasta a vez', dizer(sala, 'ana', p.itens[p.alvo + 1].oficial).distancia, 1);
  sala.destruir();
}

/* ---------------- Quem chega mais perto ---------------- */
{
  const { sala } = novaSala(3);
  fixarAlvo(sala, 6);                         // o 7o da lista
  const itens = sala.perguntaAtual.itens;

  conferir('o 8o fica a 1 da referencia', dizer(sala, 'ana', itens[7].oficial).distancia, 1);
  conferir('o 6o tambem', dizer(sala, 'bia', itens[5].oficial).distancia, 1);
  conferir('o 10o fica a 3', dizer(sala, 'caio', itens[9].oficial).distancia, 3);
  conferir('  e nada vira ponto na hora', sala.jogadores.get('ana').pontos, 0);

  sala.encerrarRodada();
  sala.limparTemporizador();
  conferir('6o e 8o empatam em 1o com 10, o 10o leva 8',
    ['ana', 'bia', 'caio'].map((id) => sala.jogadores.get(id).pontos), [10, 10, 8]);
  sala.destruir();
}

/* ---------------- Longe tambem pontua, fora nao ---------------- */
{
  const { sala } = novaSala(2);
  fixarAlvo(sala, 1);
  const itens = sala.perguntaAtual.itens;
  dizer(sala, 'ana', itens[itens.length - 1].oficial);
  dizer(sala, 'bia', 'xilofone quadrado de nuvem');
  sala.encerrarRodada();
  sala.limparTemporizador();
  conferir('quem disse o ultimo da lista ainda leva 10 sozinho',
    [sala.jogadores.get('ana').pontos, sala.jogadores.get('bia').pontos], [10, 0]);
  sala.destruir();
}

/* ---------------- Uma resposta por pessoa, sem copiar ---------------- */
{
  const { sala, eventos } = novaSala(3);
  fixarAlvo(sala, 10);
  const itens = sala.perguntaAtual.itens;

  dizer(sala, 'ana', itens[11].oficial);
  const chat = eventos.filter((e) => e.evento === 'chat:mensagem' && e.dados.tipo === 'acerto').pop().dados;
  conferir('o acerto vai no chat so com o nome', chat.texto, itens[11].oficial);
  conferir('quem ja respondeu nao responde de novo',
    dizer(sala, 'ana', itens[9].oficial).veredito, 'bloqueado');

  const copia = dizer(sala, 'bia', itens[11].oficial);
  conferir('copiar a resposta de outro nao conta', [copia.veredito, copia.motivo], ['repetido', 'dito']);
  conferir('  mas repetir nao gasta a vez', dizer(sala, 'bia', itens[9].oficial).distancia, 1);

  const fora = dizer(sala, 'caio', 'xilofone quadrado de nuvem');
  conferir('chutar fora da lista gasta a vez', [fora.veredito, fora.gastou], ['errado', true]);
  conferir('  e depois disso nao da para tentar de novo',
    dizer(sala, 'caio', itens[12].oficial).veredito, 'bloqueado');
  conferir('com todo mundo servido, a rodada fecha sozinha', sala.todosAcertaram(), true);
  sala.destruir();
}

/* ---------------- Uma lista por rodada ---------------- */
{
  const { sala } = novaSala(2);
  const ids = [sala.perguntaAtual.id];
  for (let i = 0; i < 3; i++) {
    virarRodada(sala);
    ids.push(sala.perguntaAtual.id);
  }
  conferir('cada rodada traz uma lista nova', new Set(ids).size, ids.length);
  sala.destruir();
}

/* ---------------- O resultado mostra a vizinhanca ---------------- */
{
  const { sala, eventos } = novaSala(2);
  fixarAlvo(sala, 6);
  const itens = sala.perguntaAtual.itens;
  dizer(sala, 'ana', itens[8].oficial);
  sala.encerrarRodada();
  sala.limparTemporizador();

  const resultado = ultima(eventos, 'rodada:resultado');
  conferir('o resultado lista do 2o ao 12o', resultado.listaCompleta.length, 11);
  conferir('  com a referencia marcada', resultado.listaCompleta[5], `7. ${itens[6].oficial} ◀`);
  conferir('  e diz qual era a referencia',
    resultado.resposta.includes(`o 7o, ${itens[6].oficial}`), true);
  conferir('  e o que cada um disse, com a posicao',
    resultado.resposta.includes(`Ana: ${itens[8].oficial} (9o, a 2)`), true);
  sala.destruir();
}

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO CERTO');
process.exit(falhas ? 1 : 0);
