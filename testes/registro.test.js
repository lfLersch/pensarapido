'use strict';
require('./provisorio');

/*
 * Registro das partidas: o que o navegador conta entra com a fase, a
 * suspeita soma so com a pergunta aberta, a pergunta de reserva cai quando o
 * marcado pode vencer, e a partida termina normal, so com o aviso.
 */

const os = require('os');
const path = require('path');
const fs = require('fs');
process.env.PERFIS_ARQUIVO = path.join(os.tmpdir(), `perfis-reg-${process.pid}.json`);
process.env.INSIGNIAS_ARQUIVO = path.join(os.tmpdir(), `insig-reg-${process.pid}.json`);
process.env.PARTIDAS_ARQUIVO = path.join(os.tmpdir(), `partidas-reg-${process.pid}.json`);
process.env.USOS_ARQUIVO = path.join(os.tmpdir(), `usos-reg-${process.pid}.json`);
process.env.DIFICULDADE_ARQUIVO = path.join(os.tmpdir(), `dif-reg-${process.pid}.json`);
delete process.env.DATABASE_URL;
delete process.env.ISCAS;

const { Sala } = require('../server/sala.js');
const partidas = require('../server/partidas.js');

let falhas = 0;
const conferir = (nome, obtido, esperado) => {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log((ok ? 'ok   ' : 'FALHA'), nome.padEnd(62), JSON.stringify(obtido),
    ok ? '' : '<-- esperava ' + JSON.stringify(esperado));
};

function novaSala(codigo) {
  const eventos = [];
  const s = new Sala(codigo, { modo: 'tempo', categorias: ['geografia'], metaPontos: 20, segundosPorPergunta: 20 },
    (evento, dados) => eventos.push({ evento, dados }), () => {});
  s.entrar('a', 'Ana', 'cliente-ana-reg1');
  s.entrar('b', 'Bia', 'cliente-bia-reg2');
  s.iniciar();
  s.limparTemporizador();
  return { s, eventos };
}

/** Abre a pergunta da rodada atual sem esperar o relogio. */
function abrir(s) {
  s.mostrarPergunta();
  s.limparTemporizador();
}

(async () => {
  const { s, eventos } = novaSala('REG1');
  const reg = s.registro;
  conferir('a partida abre um registro', Boolean(reg), true);

  // Na tela do tema: entra no registro, mas nao pesa.
  s.anotarAtividade('a', { tipo: 'saiu', como: 'janela' });
  s.anotarAtividade('a', { tipo: 'voltou', duracaoMs: 800 });
  conferir('saiu e voltou na tela do tema', reg.eventos.map((e) => [e.tipo, e.fase]), [['saiu', 'tema'], ['voltou', 'tema']]);
  conferir('voltou traz quanto tempo ficou fora', typeof reg.eventos[1].duracaoMs, 'number');
  conferir('na tela do tema nao soma suspeita', reg.jogadores.a.suspeita, 0);

  // Tipo desconhecido e ignorado.
  s.anotarAtividade('a', { tipo: 'qualquer' });
  conferir('tipo desconhecido fica de fora', reg.eventos.length, 2);

  abrir(s);
  conferir('a pergunta da rodada 1 e normal', Boolean(s.perguntaAtual.isca), false);
  s.anotarAtividade('a', { tipo: 'copiou', alvo: 'pergunta', tamanho: 40 });
  conferir('copiou a pergunta aberta: suspeita 3', reg.jogadores.a.suspeita, 3);
  conferir('com 3 fica marcada', reg.jogadores.a.suspeito, true);
  s.anotarAtividade('b', { tipo: 'copiou', alvo: 'chat', tamanho: 5 });
  conferir('copiar do chat nao pesa', reg.jogadores.b.suspeita, 0);
  conferir('o evento guarda a fase e o tempo nela', [reg.eventos[2].fase, typeof reg.eventos[2].msNaFase], ['pergunta', 'number']);

  // Ana sai da tela com a pergunta aberta e acerta depois.
  s.anotarAtividade('a', { tipo: 'saiu', como: 'aba' });
  s.anotarAtividade('a', { tipo: 'voltou', duracaoMs: 4000 });
  s.palpitar('a', s.perguntaAtual.resposta);
  s.limparTemporizador();
  if (s.estado === 'pergunta') s.encerrarRodada();
  s.limparTemporizador();
  conferir('a rodada entra no registro', reg.rodadas.length, 1);
  conferir('acertou depois de sair: +2 (e +1 de sair)', reg.jogadores.a.suspeita, 6);

  // Ana chega perto da meta: a proxima pergunta e a de reserva.
  s.jogadores.get('a').pontos = 15;
  s.comecarRodada();
  s.limparTemporizador();
  conferir('ela pode vencer: cai a pergunta de reserva', Boolean(s.perguntaAtual.isca), true);
  conferir('da categoria da sala', s.perguntaAtual.categoria.id, 'geografia');
  const mandada = eventos.filter((e) => e.evento === 'rodada:categoria').pop().dados;
  conferir('a tela do tema nao entrega nada', JSON.stringify(mandada).includes('isca'), false);

  abrir(s);
  s.jogadores.get('a').ultimaMensagem = 0; // a pausa anti-spam do chat
  const aberta = eventos.filter((e) => e.evento === 'rodada:pergunta').pop().dados;
  conferir('a pergunta mandada nao entrega nada', JSON.stringify(aberta).includes('isca'), false);
  s.palpitar('a', s.perguntaAtual.resposta);
  s.limparTemporizador();
  if (s.estado === 'pergunta') s.encerrarRodada();
  s.limparTemporizador();
  conferir('acertou a de reserva: fica anotado', [reg.isca.para, reg.isca.acertou], ['Ana', true]);
  conferir('a de reserva nao mexe na nota da categoria', s.categoriaMedida(reg.rodadas[1]) === null, true);

  // A partida termina normal (Ana venceu) e leva o aviso.
  if (s.estado !== 'fim') s.terminar();
  const fim = eventos.filter((e) => e.evento === 'jogo:fim').pop();
  conferir('a partida termina normal', Boolean(fim), true);
  conferir('com o aviso, sem explicacao', fim.dados.aviso, true);
  conferir('Ana venceu', reg.vencedores, ['Ana']);
  const avisos = eventos.filter((e) => e.evento === 'chat:mensagem').map((e) => e.dados.texto).join(' ');
  conferir('o chat nao fala nada disso', /isca|suspeit|registro/i.test(avisos), false);

  // Depois do fim, nada mais entra.
  const antes = reg.eventos.length;
  s.anotarAtividade('a', { tipo: 'saiu' });
  conferir('depois do fim nada entra', reg.eventos.length, antes);

  const lista = await partidas.listar({ soAviso: true });
  conferir('o dono ve a partida na lista com aviso', lista.partidas.map((p) => [p.codigo, p.aviso, p.isca && p.isca.acertou]), [['REG1', true, true]]);
  const inteira = await partidas.ver(lista.partidas[0].id);
  conferir('e o registro inteiro', [inteira.rodadas.length, inteira.rodadas[1].isca], [2, true]);

  // Partida limpa: sem aviso e sem pergunta de reserva.
  const limpa = novaSala('REG2');
  abrir(limpa.s);
  limpa.s.anotarAtividade('a', { tipo: 'saiu', como: 'janela' });
  limpa.s.anotarAtividade('a', { tipo: 'voltou' });
  limpa.s.encerrarRodada();
  limpa.s.limparTemporizador();
  limpa.s.jogadores.get('a').pontos = 15;
  limpa.s.comecarRodada();
  limpa.s.limparTemporizador();
  conferir('sem marcada: pergunta normal', Boolean(limpa.s.perguntaAtual.isca), false);
  limpa.s.terminar();
  const fimLimpa = limpa.eventos.filter((e) => e.evento === 'jogo:fim').pop();
  conferir('partida limpa: sem aviso', fimLimpa.dados.aviso, undefined);
  const todas = await partidas.listar();
  conferir('as duas no registro, a mais nova primeiro', todas.partidas.map((p) => [p.codigo, p.aviso]), [['REG2', false], ['REG1', true]]);

  for (const k of ['PERFIS_ARQUIVO', 'INSIGNIAS_ARQUIVO', 'PARTIDAS_ARQUIVO', 'USOS_ARQUIVO', 'DIFICULDADE_ARQUIVO']) {
    try { fs.unlinkSync(process.env[k]); } catch { /* ja foi */ }
  }
  console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo.');
  process.exit(falhas ? 1 : 0);
})();
