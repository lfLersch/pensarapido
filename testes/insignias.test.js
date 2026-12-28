'use strict';
require('./provisorio');

/*
 * Insignias por categoria.
 *
 * A insignia comeca com o melhor em aproveitamento (com 10 rodadas ou mais
 * na categoria) e muda de mao quando o dono erra e um adversario acerta.
 * So tem insignia quem entrou com a conta do Google e jogou nos ultimos 14 dias.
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
  // Ana e Cid entram com a conta do Google; Bia joga sem login por enquanto.
  perfis.entrarComConta('cliente-ana-0001', 'g:ana', 'Ana');
  perfis.entrarComConta('cliente-cid-0003', 'g:cid', 'Cid');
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
  conferir('Bia sem conta do Google acertou: nao toma', quadro().cinema, 'Cid');

  // Quem tem a insignia e liga a conta do Google continua dono; quem liga, passa a poder tomar.
  perfis.entrarComConta('cliente-bia-0002', 'g:bia', 'Bia');
  rodada(['b']);
  conferir('Cid errou e Bia (com conta) acertou: vai para a Bia', quadro().cinema, 'Bia');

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

  conferir('Bia tem a de cinema', insignias.doCliente('cliente-bia-0002'), ['cinema']);
  const cinema = (cliente) => insignias.quadro(cliente).find((c) => c.categoria === 'cinema').dono;
  conferir('quadro: dono com o % dele e quantas trocas', [cinema().aproveitamento, cinema().trocas], [85.7, 2]);
  conferir('quadro: "eu" so para a propria carteirinha', [cinema('cliente-bia-0002').eu, cinema('cliente-ana-0001').eu, cinema().eu], [true, false, false]);
  conferir('o quadro nao entrega a carteirinha', JSON.stringify(insignias.quadro()).includes('cliente-'), false);

  insignias.salvar();
  const gravado = require('fs').readFileSync(process.env.INSIGNIAS_ARQUIVO, 'utf8');
  conferir('gravado no arquivo', Object.keys(JSON.parse(gravado)).sort(), ['cinema', 'geografia']);

  // Varios acertam e o primeiro nao tem conta: vai para o primeiro COM conta.
  s.entrar('d', 'Dan', 'cliente-dan-0004');
  historico('cliente-dan-0004', 'Dan', 12, 12);
  conferir('Dan (100%, sem conta) fica fora dos melhores', insignias.melhoresDaCategoria('cinema', 5).map((m) => m.nickname).includes('Dan'), false);
  s.naRodada = new Set(['a', 'b', 'c', 'd']);
  rodada(['d', 'c', 'a']);
  conferir('Bia errou; Dan, Cid e Ana acertaram: vai para o Cid', quadro().cinema, 'Cid');

  // 15 dias depois, ninguem jogou: todo mundo perde, e ninguem pode receber.
  const daqui15 = Date.now() + 15 * 24 * 60 * 60 * 1000;
  const tiradas = insignias.revisar(daqui15).map((t) => t.categoria).sort();
  conferir('15 dias parado: as insignias saem', tiradas, ['cinema', 'geografia']);
  conferir('sem ninguem ativo: ficam sem dono', [quadro().cinema, quadro().geografia], [null, null]);
  conferir('13 dias: ainda pode ter', insignias.podeTer('cliente-ana-0001', Date.now() + 13 * 24 * 60 * 60 * 1000), true);

  // De volta ao agora: a revisao da cinema para o melhor ativo com conta.
  insignias.revisar();
  conferir('revisao devolve ao melhor com conta', quadro().cinema, 'Bia');
  insignias.salvar();
  conferir('arquivo com os donos de agora', Object.keys(JSON.parse(require('fs').readFileSync(process.env.INSIGNIAS_ARQUIVO, 'utf8'))).sort(), ['cinema', 'geografia']);

  // Modos de vitoria clara: quem ficou na frente do dono leva.
  const dono = () => quadro().cinema;
  const disputa = (lista) => insignias.disputar('cinema', lista.map(([cli, nick, marca, ordem]) => ({ cliente: cli, nickname: nick, marca, ordem })));
  conferir('antes: cinema e da Bia', dono(), 'Bia');
  disputa([['cliente-bia-0002', 'Bia', 3], ['cliente-ana-0001', 'Ana', 2]]);
  conferir('carrossel: dono ganhou, nada troca', dono(), 'Bia');
  disputa([['cliente-bia-0002', 'Bia', 1], ['cliente-ana-0001', 'Ana', 3], ['cliente-cid-0003', 'Cid', 3]]);
  conferir('empate la em cima sem ordem: nao e vitoria clara', dono(), 'Bia');
  disputa([['cliente-bia-0002', 'Bia', 1], ['cliente-ana-0001', 'Ana', 2], ['cliente-cid-0003', 'Cid', 3]]);
  conferir('carrossel: Cid sobrou e a Bia caiu antes: vai para o Cid', dono(), 'Cid');
  disputa([['cliente-cid-0003', 'Cid', 6, 2], ['cliente-ana-0001', 'Ana', 10, 3], ['cliente-bia-0002', 'Bia', 10, 1]]);
  conferir('veni: acertou numa dica antes do dono; no empate, o primeiro', dono(), 'Bia');

  // Quem o dono derrotou: conta enquanto ele segura, e zera quando ela troca.
  disputa([['cliente-bia-0002', 'Bia', 3], ['cliente-ana-0001', 'Ana', 2], ['cliente-cid-0003', 'Cid', 1]]);
  disputa([['cliente-bia-0002', 'Bia', 1], ['cliente-ana-0001', 'Ana', 0]]);
  const derrotados = () => insignias.quadro().find((c) => c.categoria === 'cinema').dono.derrotados;
  conferir('derrotados de quem segurou, com as vezes', derrotados(), [{ nickname: 'Ana', vezes: 2 }, { nickname: 'Cid', vezes: 1 }]);
  conferir('placar: derrotados por insignia', insignias.derrotadosDoCliente('cliente-bia-0002').cinema.length, 2);
  disputa([['cliente-bia-0002', 'Bia', 0], ['cliente-ana-0001', 'Ana', 1]]);
  conferir('trocou de mao: Ana leva e a conta zera', [dono(), derrotados()], ['Ana', []]);

  // O Veni nao tem assunto: insignia do modo, e a primeira fica com quem ganhou.
  const veni = (lista) => insignias.disputar('modo-veni', lista.map(([cli, nick, marca, ordem]) => ({ cliente: cli, nickname: nick, marca, ordem })));
  veni([['cliente-ana-0001', 'Ana', 6, 2], ['cliente-cid-0003', 'Cid', 10, 1]]);
  conferir('veni sem dono: fica com quem ganhou a rodada', insignias.quadro().find((c) => c.categoria === 'modo-veni').dono.nickname, 'Cid');

  // Que modo disputa e de que insignia.
  const modoDe = (modo, extra = {}) => {
    const x = new Sala('MOD' + modo.length, { modo, categorias: ['cinema', 'geografia'], metaPontos: 500, segundosPorPergunta: 20, ...extra }, () => {}, () => {});
    ['a', 'b', 'c'].forEach((id) => x.entrar(id, id.toUpperCase(), 'cliente-modo-' + id));
    x.iniciar();
    x.limparTemporizador();
    const cat = x.categoriaDaDisputa(x.perguntaAtual);
    x.limparTemporizador();
    return cat;
  };
  const temCategoria = (cat) => insignias.CATEGORIAS.some((c) => c.id === cat);
  conferir('Modo Tempo disputa', temCategoria(modoDe('tempo')), true);
  conferir('Modo Tempo com alternativas disputa', temCategoria(modoDe('tempo', { resposta: 'alternativas' })), true);
  for (const m of ['carrossel', 'carrossel-cego', 'carrossel-alfa', 'pergunta-secreta', 'ranking']) {
    conferir(`${m} disputa pelo assunto`, temCategoria(modoDe(m)), true);
  }
  conferir('veni disputa a do modo', modoDe('veni'), 'modo-veni');
  conferir('escalada disputa', temCategoria(modoDe('escalada')), true);
  conferir('corrida disputa pelo estilo da musica', String(modoDe('corrida')).startsWith('estilo-'), true);
  for (const m of ['qual-musica', 'leilao-geral', 'cante']) {
    conferir(`${m} nao disputa`, modoDe(m), null);
  }

  // Pergunta secreta: so disputa quem ja teve a vez.
  const sec = new Sala('SEC1', { modo: 'pergunta-secreta', categorias: ['cinema'], metaPontos: 500, segundosPorPergunta: 20 }, () => {}, () => {});
  ['a', 'b', 'c'].forEach((id) => sec.entrar(id, id.toUpperCase(), 'cliente-sec-' + id));
  sec.iniciar();
  sec.limparTemporizador();
  sec.secreta.erraram.add('a');
  sec.acertos = new Map([['b', { ms: 1, pontos: 5, posicao: 1, bonus: 0 }]]);
  conferir('secreta: errou na vez, acertou, nao teve a vez',
    ['a', 'b', 'c'].map((id) => sec.marcaNaDisputa(id) && sec.marcaNaDisputa(id).marca), [0, 1, null]);
  sec.limparTemporizador();

  // Excecao: estes nicknames podem ter insignia sem a conta do Google.
  historico('cliente-eop-0009', 'ÉOPELAS', 10, 12, 'games');
  conferir('sem conta e fora da excecao: nao pode', insignias.podeTer('cliente-dan-0004'), false);
  insignias.revisar();
  conferir('ÉOPELAS sem conta, mas na excecao: pode', insignias.podeTer('cliente-eop-0009'), true);
  conferir('  e parado 15 dias, nao pode', insignias.podeTer('cliente-eop-0009', Date.now() + 15 * 24 * 60 * 60 * 1000), false);
  // A devolucao nao mexe em quem recebeu a insignia depois do corte.
  insignias.devolverInsignias();
  conferir('devolucao: dono recente fica', dono(), 'Ana');

  // Musica: uma insignia por estilo, no lugar da de "Ouvir musicas".
  const ids = insignias.quadro().map((c) => c.categoria);
  conferir('quadro tem os estilos de musica', ['estilo-pop', 'estilo-sertanejo', 'estilo-funk'].every((id) => ids.includes(id)), true);
  conferir('quadro sem "Ouvir musicas"', ids.includes('ouvir'), false);

  for (const f of [process.env.PERFIS_ARQUIVO, process.env.INSIGNIAS_ARQUIVO]) {
    try { require('fs').unlinkSync(f); } catch { /* ja foi */ }
  }
  console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo.');
  process.exit(falhas ? 1 : 0);
});
