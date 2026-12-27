'use strict';
require('./provisorio');

/*
 * Insignias por categoria.
 *
 * A insignia comeca com o melhor em aproveitamento (com 10 rodadas ou mais
 * na categoria) e muda de mao quando o dono erra e um adversario acerta.
 */

const os = require('os');
const path = require('path');
process.env.PERFIS_ARQUIVO = path.join(os.tmpdir(), `perfis-insig-${process.pid}.json`);
process.env.INSIGNIAS_ARQUIVO = path.join(os.tmpdir(), `insignias-${process.pid}.json`);
delete process.env.DATABASE_URL;

const { Sala } = require('../server/sala.js');
const perfis = require('../server/perfis.js');
const insignias = require('../server/insignias.js');

let falhas = 0;
const conferir = (nome, obtido, esperado) => {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log((ok ? 'ok   ' : 'FALHA'), nome.padEnd(60), JSON.stringify(obtido),
    ok ? '' : '<-- esperava ' + JSON.stringify(esperado));
};

/** Rodadas medidas direto no perfil: `acertos` de `total` em cinema. */
function historico(cliente, nickname, acertos, total, categoria = 'cinema') {
  for (let i = 0; i < total; i++) {
    perfis.anotarRodada(cliente, nickname, {
      acertou: i < acertos, ms: null, primeiro: false, dificuldade: 50, categoria, sequencia: 0, medeCategoria: true
    });
  }
}

insignias.pronto.then(() => {
  // Ana: 9 de 10 (90%). Bia: 8 de 8 (100%, mas so 8 rodadas). Cid: 14 de 20 (70%).
  historico('cliente-ana-0001', 'Ana', 9, 10);
  historico('cliente-bia-0002', 'Bia', 8, 8);
  historico('cliente-cid-0003', 'Cid', 14, 20);
  historico('cliente-cid-0003', 'Cid', 3, 3, 'geografia');

  const melhores = insignias.melhoresDaCategoria('cinema', 3).map((m) => [m.nickname, m.aproveitamento]);
  conferir('melhores de cinema: so quem tem 10 rodadas, por %', melhores, [['Ana', 90], ['Cid', 70]]);

  insignias.semear();
  const quadro = () => Object.fromEntries(insignias.quadro().map((c) => [c.categoria, c.dono && c.dono.nickname]));
  conferir('largada: a insignia de cinema e da Ana', quadro().cinema, 'Ana');
  conferir('geografia sem ninguem com 10 rodadas: sem dono', quadro().geografia, null);
  conferir('Ana tem a de cinema', insignias.doCliente('cliente-ana-0001'), ['cinema']);

  // Numa sala: Ana (dona) erra, Bia acerta em segundo e Cid em primeiro.
  const avisos = [];
  const eventos = [];
  const s = new Sala('INS1', {
    modo: 'tempo', categorias: ['cinema'], metaPontos: 500, segundosPorPergunta: 20
  }, (evento, dados) => {
    if (evento === 'chat:mensagem') avisos.push(dados.texto);
    else eventos.push({ evento, dados });
  }, () => {});
  s.entrar('a', 'Ana', 'cliente-ana-0001');
  s.entrar('b', 'Bia', 'cliente-bia-0002');
  s.entrar('c', 'Cid', 'cliente-cid-0003');
  s.iniciar();
  s.limparTemporizador();
  s.naRodada = new Set(['a', 'b', 'c']);

  const placarInsignias = () => Object.fromEntries(s.placar().map((j) => [j.nickname, j.insignias]).sort());
  conferir('o placar mostra a insignia da Ana', placarInsignias(), { Ana: ['cinema'], Bia: [], Cid: [] });

  function rodada(acertam) {
    s.acertos = new Map(acertam.map((id, i) => [id, { ms: 3000, pontos: 10, posicao: i + 1, bonus: 0 }]));
    for (const id of acertam) s.jogadores.get(id).acertos += 1;
    s.anotarRodadaNosPerfis({ categoria: { id: 'cinema' } }, 50);
  }

  rodada(['a', 'b']);
  conferir('dona acertou: continua com ela', quadro().cinema, 'Ana');

  rodada([]);
  conferir('ninguem acertou: continua com ela', quadro().cinema, 'Ana');

  rodada(['c', 'b']);
  conferir('dona errou, Cid acertou primeiro: vai para o Cid', quadro().cinema, 'Cid');
  conferir('aviso no chat', avisos.filter((t) => t.includes('insignia')).pop(), '🏅 Cid tomou a insignia de 🎬 Cinema & TV de Ana!');
  conferir('evento para a sala', eventos.filter((e) => e.evento === 'insignia:troca').map((e) => [e.dados.de, e.dados.para]), [['Ana', 'Cid']]);
  conferir('placar atualizado', placarInsignias(), { Ana: [], Bia: [], Cid: ['cinema'] });

  // Fora da rodada (chegou no meio) nao perde.
  s.naRodada = new Set(['a', 'b']);
  rodada(['a']);
  conferir('dono fora da rodada: nao perde', quadro().cinema, 'Cid');

  // Leilao e afins nao medem a categoria: nada troca.
  s.naRodada = new Set(['a', 'b', 'c']);
  const medeTodos = s.rodadaMedeTodos;
  s.rodadaMedeTodos = () => false;
  rodada(['b']);
  s.rodadaMedeTodos = medeTodos;
  conferir('rodada que nao mede: nao troca', quadro().cinema, 'Cid');

  rodada(['b']);
  conferir('Cid errou e Bia acertou: vai para a Bia', quadro().cinema, 'Bia');

  // Geografia ganha dono assim que alguem chega nas 10 rodadas.
  historico('cliente-cid-0003', 'Cid', 6, 6, 'geografia');
  const geo = new Sala('INS2', { modo: 'tempo', categorias: ['geografia'], metaPontos: 500, segundosPorPergunta: 20 },
    (evento, dados) => { if (evento === 'chat:mensagem') avisos.push(dados.texto); }, () => {});
  geo.entrar('c', 'Cid', 'cliente-cid-0003');
  geo.iniciar();
  geo.limparTemporizador();
  geo.naRodada = new Set(['c']);
  geo.acertos = new Map();
  geo.anotarRodadaNosPerfis({ categoria: { id: 'geografia' } }, 50);
  conferir('geografia: a decima rodada da o primeiro dono', quadro().geografia, 'Cid');

  // Quem tem a insignia e liga a conta do Google continua dono.
  perfis.entrarComConta('cliente-bia-0002', 'g:bia', 'Bia');
  conferir('Bia ligou a conta: continua dona', insignias.doCliente('cliente-bia-0002'), ['cinema']);
  const cinema = (cliente) => insignias.quadro(cliente).find((c) => c.categoria === 'cinema').dono;
  conferir('quadro: dono com o % dele e quantas trocas', [cinema().aproveitamento, cinema().trocas], [84.6, 2]);
  conferir('quadro: "eu" so para a propria carteirinha', [cinema('cliente-bia-0002').eu, cinema('cliente-ana-0001').eu, cinema().eu], [true, false, false]);
  conferir('o quadro nao entrega a carteirinha', JSON.stringify(insignias.quadro()).includes('cliente-'), false);

  insignias.salvar();
  const gravado = require('fs').readFileSync(process.env.INSIGNIAS_ARQUIVO, 'utf8');
  conferir('gravado no arquivo', Object.keys(JSON.parse(gravado)).sort(), ['cinema', 'geografia']);

  for (const f of [process.env.PERFIS_ARQUIVO, process.env.INSIGNIAS_ARQUIVO]) {
    try { require('fs').unlinkSync(f); } catch { /* ja foi */ }
  }
  console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo.');
  process.exit(falhas ? 1 : 0);
});
