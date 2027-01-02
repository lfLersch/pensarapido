'use strict';
require('./provisorio');

/*
 * Modo competitivo: a chave dupla da Copa (com vaga vazia e final unica),
 * os bans, a configuracao da partida que sai deles, o campeonato andando do
 * sorteio ao campeao, e a sala do Tradicional pagando so pelo relogio.
 */

delete process.env.DATABASE_URL;

const chave = require('../server/chave.js');
const {
  Campeonato, limparBan, configDaPartida, validarCriacao, MODOS_COMPETITIVOS, FORA_DO_COMPETITIVO
} = require('../server/campeonato.js');
const { Sala, AVATARES } = require('../server/sala.js');

let falhas = 0;
const conferir = (nome, obtido, esperado) => {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log((ok ? 'ok   ' : 'FALHA'), nome.padEnd(62), JSON.stringify(obtido),
    ok ? '' : '<-- esperava ' + JSON.stringify(esperado));
};

/* ---------------- A chave ---------------- */

/** Joga a chave inteira, com o vencedor escolhido por `quem`. */
function jogarTudo(partidas, quem) {
  let jogos = 0;
  for (let guarda = 0; guarda < 500 && !chave.campeao(partidas); guarda++) {
    const p = chave.prontas(partidas)[0];
    if (!p) return { travou: true, jogos };
    p.estado = 'jogando';
    chave.registrarResultado(partidas, p.id, quem(p));
    jogos++;
  }
  return { travou: false, jogos };
}

for (const n of [2, 3, 4, 5, 6, 7, 8, 9, 13, 16]) {
  const ids = [...Array(n).keys()].map((i) => `j${i}`);
  const partidas = chave.montarChave(ids);
  const { travou, jogos } = jogarTudo(partidas, (p) => (Math.random() < 0.5 ? p.a : p.b));
  const campeao = chave.campeao(partidas);
  const derrotas = chave.derrotas(partidas);
  const vidas = chave.vidas(partidas, ids);
  const vivos = ids.filter((id) => vidas.get(id) > 0);
  const classificacao = chave.classificacao(partidas, ids);
  conferir(`${String(n).padStart(2)} jogadores: chave anda ate o campeao`, !travou && Boolean(campeao), true);
  conferir(`${String(n).padStart(2)} jogadores: so o campeao sobra com vida`, vivos, [campeao]);
  conferir(`${String(n).padStart(2)} jogadores: campeao perdeu no maximo 1`, (derrotas.get(campeao) || 0) <= 1, true);
  conferir(`${String(n).padStart(2)} jogadores: 2n-2 jogos`, jogos, 2 * n - 2);
  conferir(`${String(n).padStart(2)} jogadores: sem final de novo`, partidas.filter((p) => p.chave === 'F').length, 1);
  conferir(`${String(n).padStart(2)} jogadores: classificacao tem todos`, classificacao.length, n);
  const vice = partidas.find((p) => p.chave === 'F').perdedor;
  conferir(`${String(n).padStart(2)} jogadores: quem perdeu a final e o 2o`, classificacao[1], { id: vice, posicao: 2 });
}

// Com 3: uma vaga vazia, e quem caiu contra ela passou direto sem derrota.
{
  const partidas = chave.montarChave(['a', 'b', 'c']);
  const byes = partidas.filter((p) => p.bye && p.chave === 'W');
  conferir('3 jogadores: uma vaga vazia na primeira rodada', byes.length, 1);
  conferir('3 jogadores: quem pegou a vaga vazia passa sem derrota', byes[0].perdedor, null);
}

// Quem cai da W aparece na partida da repescagem antes de o adversario dela sair.
{
  const ps = chave.montarChave(['a', 'b', 'c', 'd']);
  const w1 = ps.find((p) => p.id === 'W1-1');
  chave.registrarResultado(ps, w1.id, w1.a);
  const l1 = ps.find((p) => p.id === 'L1-1');
  conferir('4 jogadores: o perdedor ja aparece na repescagem, esperando', [l1.estado, l1.a, l1.b], ['espera', w1.b, null]);
}

// Grande final: uma partida so, sem vantagem para quem vem da W.
{
  const ps = chave.montarChave(['a', 'b']);
  const f1 = ps.find((p) => p.id === 'F1-1');
  // A W1 decide quem vai para a final pelo lado dos vencedores.
  const w = ps.find((p) => p.id === 'W1-1');
  chave.registrarResultado(ps, w.id, w.a);
  conferir('2 jogadores: final fica pronta com os dois', [f1.estado, f1.a, f1.b], ['pronta', w.a, w.b]);
  const vidas = chave.vidas(ps, ['a', 'b']);
  conferir('na final os dois tem uma vida so', [vidas.get(w.a), vidas.get(w.b)], [1, 1]);
  chave.registrarResultado(ps, f1.id, f1.b);
  conferir('campeao da repescagem ganhou a final: e o campeao', chave.campeao(ps), w.b);
  conferir('quem veio da W e perdeu a final esta fora', chave.vidas(ps, ['a', 'b']).get(w.a), 0);
  conferir('classificacao: quem perdeu a final e o 2o', chave.classificacao(ps, ['a', 'b']), [{ id: w.b, posicao: 1 }, { id: w.a, posicao: 2 }]);
}
{
  const ps = chave.montarChave(['a', 'b']);
  const w = ps.find((p) => p.id === 'W1-1');
  chave.registrarResultado(ps, w.id, w.a);
  chave.registrarResultado(ps, 'F1-1', w.a);
  conferir('campeao da W ganhou a final: e o campeao', chave.campeao(ps), w.a);
}

/* ---------------- Os modos ---------------- */

conferir('modos de equipe fora do competitivo', MODOS_COMPETITIVOS.filter((id) => ['presente-grego', 'dando-dicas'].includes(id)), []);
conferir('Cante o refrao fora (beta)', Boolean(FORA_DO_COMPETITIVO.cante), true);
conferir('O mais perto fora do competitivo', MODOS_COMPETITIVOS.includes('ranking'), false);
conferir('Modo Tempo entra no competitivo', MODOS_COMPETITIVOS.includes('tempo'), true);
conferir('Bagunca e Senso nao sao modo para banir', MODOS_COMPETITIVOS.filter((id) => ['bagunca', 'senso-comum'].includes(id)), []);

/* ---------------- Os bans ---------------- */

conferir('ban vazio vale', limparBan({}).ban, { categorias: [], subs: [], antiban: null });
conferir('o ban de modo acabou: pagina antiga manda e ele e ignorado', limparBan({ modo: 'escalada', categoria: 'futebol' }).ban,
  { categorias: ['futebol'], subs: [], antiban: null });
conferir('ban de 3 categorias, 2 partes e 1 antiban juntos',
  limparBan({ categorias: ['futebol', 'anime', 'cinema'], subs: ['esportes:nba', 'anime:naruto'], antiban: 'geografia' }).ban,
  { categorias: ['futebol', 'anime', 'cinema'], subs: ['esportes:nba', 'anime:naruto'], antiban: 'geografia' });
conferir('quatro categorias: recusa', Boolean(limparBan({ categorias: ['futebol', 'anime', 'cinema', 'geografia'] }).erro), true);
conferir('categoria que nao existe: recusa', Boolean(limparBan({ categorias: ['futebol', 'xyz'] }).erro), true);
conferir('ban de duas partes', limparBan({ subs: ['esportes:nba', 'anime:naruto'] }).ban.subs, ['esportes:nba', 'anime:naruto']);
conferir('tres partes: recusa', Boolean(limparBan({ subs: ['esportes:nba', 'anime:naruto', 'esportes:f1'] }).erro), true);
conferir('antiban que nao existe (ou em lista): recusa', ['xyz', 'esportes:nba', ['futebol', 'anime']].map((antiban) => Boolean(limparBan({ antiban }).erro)), [true, true, true]);
conferir('banir e proteger a mesma categoria: recusa', Boolean(limparBan({ categorias: ['futebol'], antiban: 'futebol' }).erro), true);
conferir('banir uma parte da que protege: recusa', Boolean(limparBan({ subs: ['esportes:nba'], antiban: 'esportes' }).erro), true);

const regras = { metaPontos: 90, segundosPorPergunta: 20 };
{
  const { config, modos } = configDaPartida([
    { categorias: ['futebol', 'cinema', 'geografia'], subs: [], antiban: 'anime' },
    { categorias: [], subs: ['esportes:nba', 'anime:naruto'], antiban: 'futebol' }
  ], regras);
  conferir('partida: Bagunca com todos os modos do competitivo', [config.modo, modos, config.modosBagunca.length], ['bagunca', MODOS_COMPETITIVOS, MODOS_COMPETITIVOS.length - 1]);
  conferir('partida: sem as categorias banidas', ['cinema', 'geografia'].some((c) => config.categorias.includes(c)), false);
  conferir('partida: o antiban do outro segura a categoria', config.categorias.includes('futebol'), true);
  conferir('partida: partes banidas saem, menos as da protegida', config.fora, ['esportes:nba']);
  conferir('partida: com Modo Tempo entre os sorteios', config.perguntasAteSorteio > 0, true);
}
{
  // Todo mundo banindo tudo (Tradicional cheio): fica o menos banido.
  const { CATEGORIAS } = require('../server/questions.js');
  const bans = CATEGORIAS.map((c) => ({ categorias: [c.id] }));
  bans.push({ categorias: ['futebol'] });
  conferir('tudo banido: sobra o que foi menos banido', configDaPartida(bans, regras).config.categorias.length, CATEGORIAS.length - 1);
  conferir('tudo banido: a protegida fica sozinha', configDaPartida([...bans, { antiban: 'futebol' }], regras).config.categorias, ['futebol']);
}

/* ---------------- Icone fixo ---------------- */
{
  const sala = new Sala('ICON', { competitivo: { campeonato: 'X' } }, () => {}, () => {});
  conferir('icones: 80, sem repetir', [AVATARES.length, new Set(AVATARES).size], [80, 80]);
  const pedido = AVATARES[7];
  conferir('sala: entra com o icone do campeonato', sala.entrar('s1', 'Ana', 'cli-a', { avatar: pedido }).jogador.avatar, pedido);
  conferir('sala: icone ja usado pega outro', sala.entrar('s2', 'Bia', 'cli-b', { avatar: pedido }).jogador.avatar !== pedido, true);
  conferir('sala: icone que nao existe e ignorado', AVATARES.includes(sala.entrar('s3', 'Caio', 'cli-c', { avatar: 'x' }).jogador.avatar), true);

  const { camp } = campeonatoDeTeste('copa');
  camp.inscrever('cli-a', 'Ana');
  camp.trocarAvatar('cli-a', AVATARES[20]);
  conferir('campeonato: trocar o icone na partida vale dali em diante', camp.participanteDe('cli-a').avatar, AVATARES[20]);
  camp.trocarAvatar('cli-a', 'nao-existe');
  conferir('campeonato: icone invalido nao troca', camp.participanteDe('cli-a').avatar, AVATARES[20]);
}

/* ---------------- Criacao ---------------- */

conferir('criar: nome curto recusa', Boolean(validarCriacao({ nome: 'a', tipo: 'copa' }).erro), true);
conferir('criar: tipo invalido recusa', Boolean(validarCriacao({ nome: 'Copa X', tipo: 'liga' }).erro), true);
conferir('criar: meta fora da lista vira a padrao', validarCriacao({ nome: 'Copa X', tipo: 'copa', metaPontos: 7 }).dados.metaPontos, 90);
// O Natal e o Solsticio sairam: campeonato novo e classico ou de Ano-Novo.
conferir('criar: tema de Ano-Novo vale', validarCriacao({ nome: 'Copa da virada', tipo: 'copa', tema: 'anonovo' }).dados.tema, 'anonovo');
conferir('criar: tema de Natal saiu, vira o classico', validarCriacao({ nome: 'Copa Pensinha de Natal', tipo: 'copa', tema: 'natal' }).dados.tema, 'classico');
conferir('criar: tema do Solsticio saiu, vira o classico', validarCriacao({ nome: 'Copa de hoje', tipo: 'copa', tema: 'verao' }).dados.tema, 'classico');
{
  // Todo tema precisa da taca e das tres medalhas, e de aparecer nas telas.
  const fs = require('fs');
  const path = require('path');
  const publico = (...p) => path.join(__dirname, '..', 'public', ...p);
  const { TEMAS } = require('../server/temas.js');
  const app = fs.readFileSync(publico('js', 'app.js'), 'utf8');
  const tela = fs.readFileSync(publico('js', 'campeonato.js'), 'utf8');
  const artes = Object.fromEntries([...app.match(/ARTE_DO_TEMA = \{([^}]*)\}/)[1].matchAll(/(\w+): '(\w+)'/g)].map((m) => [m[1], m[2]]));
  const faltando = TEMAS.flatMap((t) => [`taca-${artes[t]}.svg`, ...[1, 2, 3].map((n) => `medalha-${artes[t]}-${n}.svg`)])
    .filter((arq) => !fs.existsSync(publico('img', 'copa', arq)));
  conferir('temas: todos tem taca e medalhas', faltando, []);
  const { TEMAS_PARA_CRIAR } = require('../server/temas.js');
  const oferecidos = [...tela.match(/TEMAS_PARA_CRIAR_CAMP = \[([^\]]*)\]/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
  conferir('temas: a tela de criar oferece os que o servidor aceita', oferecidos, TEMAS_PARA_CRIAR);
  conferir('temas: todos (os antigos tambem) sabem se desenhar', TEMAS.filter((t) => !tela.includes(`{ id: '${t}', icone:`)), []);
}
conferir('criar: tema desconhecido vira o classico', validarCriacao({ nome: 'Copa X', tipo: 'copa', tema: 'pascoa' }).dados.tema, 'classico');

/* ---------------- O campeonato andando ---------------- */

function campeonatoDeTeste(tipo, extra = {}) {
  const relogios = [];
  const aoVivo = new Map();
  const abertas = [];
  const fechadas = [];
  const acabados = [];
  let n = 0;
  const camp = new Campeonato({ codigo: 'TEST', nome: 'Teste', tipo, tema: 'natal', metaPontos: 90, segundosPorPergunta: 20, dono: 'dono', ...extra }, {
    acabou: (c) => acabados.push(c.medalhas().map((m) => [m.nickname, m.posicao])),
    agendar: (fn) => { relogios.push(fn); return relogios.length; },
    cancelar: () => {},
    abrirSala: (_c, alvo, cru, jogadores) => {
      const codigo = `S${++n}`;
      abertas.push({ codigo, alvo, cru, jogadores: jogadores.map((j) => j.id) });
      return codigo;
    },
    fecharSala: (codigo) => fechadas.push(codigo),
    // A sala "de mentira" do teste: os pontos de agora ficam neste mapa.
    placarAoVivo: (codigo) => (aoVivo.has(codigo) ? aoVivo.get(codigo) : null)
  });
  return { camp, relogios, abertas, fechadas, acabados, aoVivo };
}

{
  const { camp, abertas, acabados, aoVivo } = campeonatoDeTeste('copa');
  for (const nome of ['Ana', 'Bia', 'Caio', 'Duda']) camp.inscrever(`cli-${nome}`, nome);
  const icones = [...camp.participantes.values()].map((p) => p.avatar);
  conferir('copa: cada inscrito ganha um icone so dele', new Set(icones).size, 4);
  conferir('copa: o icone vai para a tela', camp.publico().participantes.map((p) => p.avatar), icones);
  conferir('copa: o tema vai para a tela', camp.publico().tema, 'natal');
  conferir('copa: inscricao com nome repetido ganha numero', camp.inscrever('cli-x', 'Ana').participante.nickname, 'Ana (2)');
  camp.desinscrever('cli-x');
  conferir('copa: comeca com 4', camp.iniciar().ok, true);
  conferir('copa: comeca pelo intervalo da fase 1', [camp.fase.numero, camp.fase.estado], [1, 'intervalo']);
  conferir('copa: no intervalo ninguem bane ainda', camp.partidas.filter((p) => p.estado === 'bans').length, 0);
  conferir('copa: no intervalo da para ver o adversario', Boolean(camp.adversarioDe('cli-Ana')), true);
  camp.abrirFase();
  conferir('copa: nao entra mais ninguem', Boolean(camp.inscrever('cli-y', 'Zeca').erro), true);
  const banindo = camp.partidas.filter((p) => p.estado === 'bans');
  conferir('copa: duas partidas banindo', banindo.length, 2);

  // Os dois de uma partida banem: ela abre a sala na hora.
  const p = banindo[0];
  const cliente = (id) => camp.participantes.get(id).cliente;
  camp.banir(cliente(p.a), { categorias: ['futebol', 'cinema'] });
  conferir('copa: um baniu, a partida espera o outro', p.estado, 'bans');
  conferir('copa: ban fica escondido ate fechar', camp.publico().partidas.find((x) => x.id === p.id).bans, null);
  camp.banir(cliente(p.b), { subs: ['esportes:nba'], antiban: 'cinema' });
  conferir('copa: os dois baniram, abre a sala', [p.estado, abertas.length], ['jogando', 1]);
  conferir('copa: a sala sai sem a banida e com a protegida', ['futebol', 'cinema'].map((c) => abertas[0].cru.config.categorias.includes(c)), [false, true]);
  conferir('copa: o antiban aparece quando a partida abre', camp.publico().partidas.find((x) => x.id === p.id).bans.map((b) => b.antiban), [null, 'cinema']);
  conferir('copa: pontos normais (nao e o Tradicional)', abertas[0].cru.porTempo, false);
  conferir('copa: quem nao joga a partida nao bane', Boolean(camp.banir(cliente(p.a), {}).erro), true);

  // Placar ao vivo: a chave mostra os pontos de agora da partida rolando.
  conferir('copa: sem placar da sala, sem ao vivo', camp.publico().partidas.find((x) => x.id === p.id).aoVivo, null);
  aoVivo.set('S1', [{ cliente: cliente(p.a), pontos: 30 }, { cliente: 'quem-nao-e-do-campeonato', pontos: 99 }]);
  conferir('copa: placar ao vivo por lado', camp.publico().partidas.find((x) => x.id === p.id).aoVivo, { a: 30, b: 0 });

  // Fim da sala: o primeiro do placar ganha.
  camp.fimDaSala('S1', [{ cliente: cliente(p.b), pontos: 90 }, { cliente: cliente(p.a), pontos: 40 }]);
  conferir('copa: o fim da sala registra o vencedor', [p.estado, p.vencedor, p.pontos], ['fim', p.b, { a: 40, b: 90 }]);
  conferir('copa: acabou, o ao vivo some', camp.publico().partidas.find((x) => x.id === p.id).aoVivo, null);

  // O dono da W.O. na outra partida, ainda banindo.
  const outra = banindo[1];
  conferir('copa: W.O.', camp.darVitoria(outra.id, outra.a).ok, true);
  conferir('copa: a fase 1 acabou, vem o intervalo da 2', [camp.fase.numero, camp.fase.estado], [2, 'intervalo']);
  conferir('copa: o adversario mostra o que ele ja fez', camp.adversarioDe(cliente(outra.a)).historico.map((h) => [h.venceu, h.placar]), [[true, [90, 40]]]);
  camp.abrirFase();
  conferir('copa: a W2 e a L1 abrem os bans juntas', camp.partidas.filter((x) => x.estado === 'bans').map((x) => x.id).sort(), ['L1-1', 'W2-1']);

  // Joga o resto por W.O. ate o campeao.
  for (let guarda = 0; guarda < 20 && camp.estado !== 'fim'; guarda++) {
    if (camp.fase.estado === 'intervalo') camp.abrirFase();
    const proxima = camp.partidas.find((x) => x.estado === 'bans');
    camp.darVitoria(proxima.id, proxima.a);
  }
  conferir('copa: acaba com campeao e classificacao', [camp.estado, camp.classificacao.length], ['fim', 4]);
  conferir('copa: avisa o fim uma vez so', acabados.length, 1);
  conferir('copa: medalha para o 1o, o 2o e o 3o', acabados[0].map(([, pos]) => pos), [1, 2, 3]);
  const podio = camp.classificacao.slice(0, 3).map((l) => camp.participantes.get(l.id).nickname);
  conferir('copa: as medalhas sao de quem subiu no podio', acabados[0].map(([nome]) => nome), podio);
}

/* ---------------- Campeonato presencial: uma tela so ---------------- */
{
  conferir('criar: presencial', validarCriacao({ nome: 'Copa da sala', tipo: 'copa', presencial: true }).dados.presencial, true);
  conferir('criar: presencial e so no Tradicional', validarCriacao({ nome: 'Copa da sala', tipo: 'copa', presencial: true }).dados.tipo, 'tradicional');
  conferir('criar: sem marcar nao e presencial', validarCriacao({ nome: 'Copa X', tipo: 'copa' }).dados.presencial, false);

  const { camp } = campeonatoDeTeste('tradicional', { presencial: true });
  for (const nome of ['Ana', 'Bia', 'Caio', 'Duda']) camp.inscrever(`cli-${nome}`, nome);
  conferir('presencial: quem esta inscrito nao vira a tela', Boolean(camp.definirTela('cli-Ana', 'Ana').erro), true);
  conferir('presencial: a TV vira a tela', camp.definirTela('cli-tv', 'TV da sala').ok, true);
  conferir('  e aparece para todos', camp.publico().telaNome, 'TV da sala');
  conferir('  a tela nao se inscreve', Boolean(camp.inscrever('cli-tv', 'TV').erro), true);
  conferir('presencial: comeca', camp.iniciar().ok, true);
  conferir('  sem 1 contra 1: a partida geral com os quatro', camp.geral && camp.geral.jogadores.length, 4);
  conferir('  e nenhuma partida da chave', camp.partidas.length, 0);

  const { camp: normal } = campeonatoDeTeste('copa');
  conferir('sem presencial nao tem tela', Boolean(normal.definirTela('cli-tv', 'TV').erro), true);
}

{
  const { camp, abertas, relogios } = campeonatoDeTeste('tradicional');
  for (const nome of ['Ana', 'Bia', 'Caio']) camp.inscrever(`cli-${nome}`, nome);
  camp.iniciar();
  conferir('tradicional: todo mundo bane junto', camp.geral.estado, 'bans');
  camp.banir('cli-Ana', { categorias: ['futebol'] });
  // O relogio dos bans acaba: abre com o que foi banido ate ali.
  relogios[0]();
  conferir('tradicional: o tempo acabou, abre a sala com todos', [camp.geral.estado, abertas[0].jogadores.length], ['jogando', 3]);
  conferir('tradicional: pontos pelo tempo', abertas[0].cru.porTempo, true);
  conferir('tradicional: a categoria banida sai', abertas[0].cru.config.categorias.includes('futebol'), false);
  camp.fimDaSala('S1', [{ cliente: 'cli-Caio', pontos: 90 }, { cliente: 'cli-Ana', pontos: 50 }]);
  conferir('tradicional: classificacao pelo placar, quem saiu embaixo',
    camp.classificacao.map((l) => [camp.participantes.get(l.id).nickname, l.posicao]),
    [['Caio', 1], ['Ana', 2], ['Bia', 3]]);
}

/* ---------------- Fases, hora marcada, teste ---------------- */

// As fases: ninguem joga duas vezes na mesma, e tudo de que uma partida depende vem antes.
for (const n of [2, 3, 4, 5, 6, 8, 11, 16]) {
  const ps = chave.montarChave([...Array(n).keys()].map((i) => `j${i}`));
  chave.marcarFases(ps);
  const porId = new Map(ps.map((p) => [p.id, p]));
  const antes = ps.every((p) => [p.origem.a, p.origem.b].every((lado) => {
    const fonte = lado && (lado.vencedorDe || lado.perdedorDe);
    return !fonte || porId.get(fonte).fase < p.fase;
  }));
  conferir(`${String(n).padStart(2)} jogadores: cada partida vem depois do que ela espera`, antes, true);
}
{
  const ps = chave.montarChave([...Array(8).keys()].map((i) => `j${i}`));
  chave.marcarFases(ps);
  const fase = (id) => ps.find((p) => p.id === id).fase;
  conferir('8 jogadores: final dos vencedores junto com a semi da repescagem', fase('W3-1'), fase('L3-1'));
  conferir('8 jogadores: W2 junto com a L1', fase('W2-1'), fase('L1-1'));
  conferir('8 jogadores: a grande final e a ultima', fase('F1-1'), Math.max(...ps.map((p) => p.fase)));
}

conferir('criar: hora no passado recusa', Boolean(validarCriacao({ nome: 'Copa X', tipo: 'copa', inicioEm: Date.now() - 60000 }).erro), true);
conferir('criar: hora daqui a 8 dias recusa', Boolean(validarCriacao({ nome: 'Copa X', tipo: 'copa', inicioEm: Date.now() + 8 * 864e5 }).erro), true);
{
  const quando = Date.now() + 3600e3;
  const { dados } = validarCriacao({ nome: 'Copa X', tipo: 'copa', inicioEm: quando, valendo: false, intervaloMin: 3 });
  conferir('criar: hora, teste e intervalo', [dados.inicioEm, dados.valendo, dados.intervaloMin], [quando, false, 3]);
  const padrao = validarCriacao({ nome: 'Copa X', tipo: 'copa' }).dados;
  conferir('criar: sem dizer, vale, 1 minuto de intervalo e sem hora', [padrao.valendo, padrao.intervaloMin, padrao.inicioEm], [true, 1, null]);
}

// Hora marcada: comeca sozinho; com menos de 2, espera quem organiza.
function campeonatoComHora(extra = {}) {
  const relogios = [];
  const camp = new Campeonato({ codigo: 'HORA', nome: 'Na hora', tipo: 'copa', metaPontos: 90, segundosPorPergunta: 20, dono: 'dono', inicioEm: Date.now() + 60000, ...extra }, {
    agendar: (fn, ms) => { relogios.push({ fn, ms }); return relogios.length; },
    cancelar: () => {}
  });
  return { camp, relogios };
}
{
  const { camp, relogios } = campeonatoComHora();
  conferir('hora marcada: agenda o comeco', relogios.length === 1 && relogios[0].ms > 50000, true);
  camp.inscrever('cli-a', 'Ana');
  relogios[0].fn();
  conferir('hora marcada: com 1 inscrito nao comeca', [camp.estado, camp.horaPassou], ['inscricao', true]);
  camp.inscrever('cli-b', 'Bia');
  conferir('hora marcada: quem organiza ainda comeca na mao', camp.iniciar().ok, true);
}
{
  const { camp, relogios } = campeonatoComHora({ intervaloMin: 2 });
  for (const nome of ['Ana', 'Bia', 'Caio']) camp.inscrever(`cli-${nome}`, nome);
  relogios[0].fn();
  conferir('hora marcada: deu a hora, sorteia sozinho', camp.estado, 'andamento');
  conferir('hora marcada: o intervalo e o escolhido', relogios[1].ms, 2 * 60000);
}

// De teste: acaba igual, mas sem medalha.
{
  const acabados = [];
  const camp = new Campeonato({ codigo: 'TSTE', nome: 'Treino', tipo: 'copa', metaPontos: 90, segundosPorPergunta: 20, dono: 'dono', valendo: false }, {
    agendar: () => 1, cancelar: () => {}, acabou: (c) => acabados.push(c.medalhas())
  });
  camp.inscrever('cli-a', 'Ana');
  camp.inscrever('cli-b', 'Bia');
  camp.iniciar();
  for (let guarda = 0; guarda < 10 && camp.estado !== 'fim'; guarda++) {
    if (camp.fase.estado === 'intervalo') camp.abrirFase();
    const p = camp.partidas.find((x) => x.estado === 'bans');
    camp.darVitoria(p.id, p.a);
  }
  conferir('teste: acaba com classificacao', [camp.estado, camp.classificacao.length], ['fim', 2]);
  conferir('teste: nao da medalha', acabados, [[]]);
  conferir('teste: a tela sabe que e de teste', camp.publico().valendo, false);
}

/* ---------------- A sala do competitivo ---------------- */

{
  const sala = new Sala('TT01', {
    modo: 'tempo', categorias: ['futebol'], subs: [], fora: [], metaPontos: 90, segundosPorPergunta: 20,
    porTempo: true, competitivo: { campeonato: 'TEST' }
  }, () => {}, () => {});
  sala.entrar('s1', 'Ana', 'c1');
  conferir('sala do campeonato: ninguem e lider', sala.ehLider('s1'), false);
  conferir('Tradicional: o terceiro a acertar nao perde ponto', sala.posicaoQueConta(3), 1);
  sala.destruir();
}
{
  const sala = new Sala('TT02', {
    modo: 'bagunca', categorias: ['futebol'], subs: [], fora: [], metaPontos: 90, segundosPorPergunta: 20,
    modosBagunca: ['escalada'], perguntasAteSorteio: 0, competitivo: { campeonato: 'TEST' }
  }, () => {}, () => {});
  sala.entrar('s1', 'Ana', 'c1');
  sala.entrar('s2', 'Bia', 'c2');
  conferir('Copa: a posicao continua pesando', sala.posicaoQueConta(2), 2);
  sala.destruir();
}

/* ---------------- So alternativas (para jogar no celular) ---------------- */
{
  const so = { ...regras, soAlternativas: true };
  conferir('so alternativas: opcao guardada na criacao', [true, undefined, 'sim'].map((v) =>
    validarCriacao({ nome: 'Copa X', tipo: 'copa', soAlternativas: v }).dados.soAlternativas), [true, false, false]);

  const livre = configDaPartida([], so);
  conferir('so alternativas: os dois modos de clicar', livre.modos, ['tempo', 'qual-musica']);
  conferir('so alternativas: Bagunca com alternativas', [livre.config.modo, livre.config.modosBagunca, livre.config.resposta, livre.porReta],
    ['bagunca', ['qual-musica'], 'alternativas', true]);
  conferir('so alternativas: categorias banidas continuam saindo', configDaPartida([{ categorias: ['futebol'] }], so).config.categorias.includes('futebol'), false);
  conferir('sem a opcao, a partida segue escrita', configDaPartida([], regras).config.resposta, undefined);

  const camp = new Campeonato({ codigo: 'CELU', nome: 'Celular', tipo: 'copa', ...so, dono: 'dono' }, { agendar: () => 0, cancelar: () => {} });
  conferir('so alternativas: a tela recebe a meta na escala de 1000', camp.publico().metaPontos, 9000);
  conferir('a tela recebe os limites dos bans', [camp.publico().maxCategorias, camp.publico().maxPartes], [3, 2]);
}
for (const [nome, porTempo] of [['Copa', false], ['Tradicional', true]]) {
  const sala = new Sala('RETA', {
    ...configDaPartida([], { ...regras, soAlternativas: true }).config, limiteMusica: 30, metaPontos: 9000, porReta: true, porTempo,
    competitivo: { campeonato: 'TEST', nome: 'Teste', tipo: 'copa', partida: 'W1-1' }
  }, () => {});
  sala.agendar = (fn) => { sala.proximo = fn; };
  sala.limparTemporizador = () => {};
  sala.entrar('a', 'Ana');
  sala.entrar('b', 'Bia');
  sala.iniciar();
  const vistos = {};
  // Joga ate ver os dois modos: a Ana acerta com 3s, a Bia com 6s.
  for (let passo = 0; passo < 200 && Object.keys(vistos).length < 2; passo++) {
    for (const id of sala.jogadores.keys()) sala.imagemCarregada(id, sala.rodada);
    if (sala.estado === 'pergunta' && !sala.acertos.size) {
      const antes = ['a', 'b'].map((id) => sala.jogadores.get(id).pontos);
      const certa = sala.perguntaAtual.opcaoCerta;
      conferir(`${nome}: rodada de ${sala.modo} tem quatro opcoes`, sala.perguntaAtual.opcoes.length, 4);
      sala.inicioPergunta = Date.now() - 3000;
      sala.escolherOpcao('a', certa);
      sala.inicioPergunta = Date.now() - 6000;
      sala.escolherOpcao('b', certa);
      vistos[sala.modo] = ['a', 'b'].map((id, i) => Math.round((sala.jogadores.get(id).pontos - antes[i]) / 10) * 10);
      sala.encerrarRodada();
      continue;
    }
    const f = sala.proximo;
    sala.proximo = null;
    if (!f) break;
    f();
  }
  // 1000 a 100 em linha reta: 20s na pergunta, 30s na musica.
  conferir(`${nome}: Modo Tempo paga pelo relogio`, vistos.tempo, [870, 730]);
  conferir(`${nome}: Qual e a musica paga pelo relogio`, vistos['qual-musica'], [910, 820]);
  sala.destruir();
}

/* ---------------- Duelo da Copa: quem ganha a rodada leva 5, o outro nada ---------------- */

const { Sala: SalaDoDuelo, calcularPontos: pontosDoRelogio } = require('../server/sala.js');

/** Sala de 2 com o relogio na mao do teste; `copa` liga o duelo, `porTempo` e o Tradicional. */
function salaDeDuelo(config, { copa = true, porTempo = false } = {}) {
  const sala = new SalaDoDuelo('DUE1', {
    metaPontos: 9999, segundosPorPergunta: 20, limiteMusica: 30, ...config,
    ...(copa ? { competitivo: { campeonato: 'TEST', nome: 'Teste', tipo: 'copa', partida: 'W1-1' } } : {}),
    porTempo
  }, () => {});
  sala.agendado = null;
  sala.agendar = (fn, ms) => { sala.agendado = { fn, ms }; };
  sala.limparTemporizador = () => { sala.agendado = null; };
  sala.entrar('a', 'Ana');
  sala.entrar('b', 'Bia');
  sala.iniciar();
  for (const id of sala.jogadores.keys()) sala.imagemCarregada(id, sala.rodada);
  if (sala.estado === 'categoria' && sala.agendado) sala.agendado.fn();
  return sala;
}
const pontosDe = (sala) => ['a', 'b'].map((id) => sala.jogadores.get(id).pontos);

for (const modo of ['carrossel', 'carrossel-cego']) {
  const duelo = salaDeDuelo({ modo, categorias: ['geografia'] });
  duelo.eliminados = ['b'];
  duelo.vivos = new Set(['a']);
  duelo.pagarCarrossel();
  conferir(`duelo: ${modo} paga 5 a quem sobra e 0 a quem saiu`, pontosDe(duelo), [5, 0]);
  duelo.destruir();

  const normal = salaDeDuelo({ modo, categorias: ['geografia'] }, { copa: false });
  normal.eliminados = ['b'];
  normal.vivos = new Set(['a']);
  normal.pagarCarrossel();
  conferir(`fora da Copa: ${modo} segue 10 e 9`, pontosDe(normal), [10, 9]);
  normal.destruir();
}
{
  // Alfabetizado: as letras acabaram com os dois de pe, empate na frente.
  const duelo = salaDeDuelo({ modo: 'carrossel', categorias: ['geografia'] });
  duelo.eliminados = [];
  duelo.vivos = new Set(['a', 'b']);
  duelo.pagarCarrossel();
  conferir('duelo: empate na frente, os dois levam 5', pontosDe(duelo), [5, 5]);
  duelo.destruir();
}
{
  const duelo = salaDeDuelo({ modo: 'leilao-geral', categorias: ['geografia'] });
  conferir('duelo: o Leilao Geral promete 5 a quem entregar', duelo.premioDoLeilaoGeral(), 5);
  duelo.leilao = { respondedor: 'a', entregues: new Set([1, 2]), aposta: 2 };
  duelo.pagarLeilaoGeral();
  conferir('duelo: entregou o lance, leva 5 e o outro nada', pontosDe(duelo), [5, 0]);
  duelo.leilao = { respondedor: 'a', entregues: new Set([1]), aposta: 3 };
  duelo.pagarLeilaoGeral();
  conferir('duelo: nao entregou, o outro leva 5', pontosDe(duelo), [5, 5]);
  duelo.destruir();
  const normal = salaDeDuelo({ modo: 'leilao-geral', categorias: ['geografia'] }, { copa: false });
  conferir('fora da Copa: o Leilao Geral segue pagando 10', normal.premioDoLeilaoGeral(), 10);
  normal.destruir();
  const tradicional = salaDeDuelo({ modo: 'leilao-geral', categorias: ['geografia'] }, { porTempo: true });
  conferir('no Tradicional (todo mundo junto) nao e duelo', tradicional.premioDoLeilaoGeral(), 10);
  tradicional.destruir();
}
{
  // A Corrida musical funciona como o Modo Tempo: na Copa tambem paga pelo relogio.
  const copa = salaDeDuelo({ modo: 'corrida', categorias: ['bandeiras'] });
  conferir('na Copa a Corrida musical nao e duelo', copa.ehDuelo(), false);
  copa.inicioPergunta = Date.now() - 7000;
  conferir('na Copa a Corrida segue o relogio', copa.palpitar('a', copa.perguntaAtual.resposta).pontos, pontosDoRelogio(7000, 1));
  copa.destruir();
  const normal = salaDeDuelo({ modo: 'corrida', categorias: ['bandeiras'] }, { copa: false });
  normal.inicioPergunta = Date.now() - 7000;
  conferir('fora da Copa: a Corrida segue o relogio', normal.palpitar('a', normal.perguntaAtual.resposta).pontos, pontosDoRelogio(7000, 1));
  normal.destruir();
}
{
  // O mais perto e a Escalada pagam pela colocacao: no duelo, so quem ganhou.
  const perto = salaDeDuelo({ modo: 'ranking', categorias: ['geografia'] });
  perto.pagarPorColocacao(new Map([['a', 40], ['b', 39]]));
  conferir('duelo: O mais perto paga 5 a quem chegou mais perto e 0 ao outro', pontosDe(perto), [5, 0]);
  perto.destruir();

  const escalada = salaDeDuelo({ modo: 'escalada', categorias: ['geografia'] });
  escalada.progresso = new Map([['a', new Set([1, 2, 3])], ['b', new Set([4])]]);
  escalada.pagarEscalada();
  conferir('duelo: Escalada paga 5 a quem lembrou mais e 0 ao outro', pontosDe(escalada), [5, 0]);
  escalada.destruir();
}
{
  const veni = salaDeDuelo({ modo: 'veni', categorias: ['geografia'] });
  conferir('duelo: o 1 eh bom 2 ok 3 eh demais vale 5 em qualquer dica', [0, 1, 2].map((i) => veni.valeVeni(i)), [5, 5, 5]);
  veni.destruir();
  const normal = salaDeDuelo({ modo: 'veni', categorias: ['geografia'] }, { copa: false });
  conferir('fora da Copa: o 1 eh bom segue 10, 6 e 3', [0, 1, 2].map((i) => normal.valeVeni(i)), [10, 6, 3]);
  normal.destruir();
}
{
  const secreta = salaDeDuelo({ modo: 'pergunta-secreta', categorias: ['geografia'] });
  if (!secreta.secreta) secreta.secreta = { reveladas: 1, daVez: 'a' };
  secreta.pararVez = () => {};
  secreta.acertoSecreto('a', secreta.jogadores.get('a'));
  conferir('duelo: Pergunta secreta paga 5 a quem acerta', pontosDe(secreta), [5, 0]);
  secreta.destruir();
}
{
  // Os do relogio continuam normais na Copa.
  const tempo = salaDeDuelo({ modo: 'tempo', categorias: ['geografia'] });
  conferir('na Copa o Modo Tempo nao e duelo', tempo.ehDuelo(), false);
  tempo.inicioPergunta = Date.now() - 7000;
  conferir('  e segue pagando pelo relogio', tempo.palpitar('a', tempo.perguntaAtual.resposta).pontos, pontosDoRelogio(7000, 1));
  tempo.destruir();
  const qual = salaDeDuelo({ modo: 'qual-musica', categorias: ['ouvir'] });
  conferir('na Copa o Qual e a musica (alternativas) nao e duelo', qual.ehDuelo(), false);
  qual.destruir();
}

/* ---------------- Guardar e voltar depois do reinicio ---------------- */
{
  const relogios = [];
  const ganchos = {
    agendar: (fn, ms) => { const r = { fn, ms }; relogios.push(r); return r; },
    cancelar: (r) => { const i = relogios.indexOf(r); if (i >= 0) relogios.splice(i, 1); },
    abrirSala: (c, alvo) => `S-${alvo.id}`
  };
  // Passa pelo JSON, como no banco: Map ou funcao que escapasse sumiria aqui.
  const reiniciar = (c) => {
    relogios.length = 0;
    return Campeonato.restaurar(JSON.parse(JSON.stringify(c.guardado())), ganchos);
  };
  const criar = (tipo, mais = {}) => new Campeonato({ codigo: 'ABCD', nome: 'Copa', tipo, metaPontos: 90,
    segundosPorPergunta: 20, dono: 'dono', donoNome: 'Luiz', ...mais }, ganchos);
  const semOnline = (c) => JSON.stringify(c.guardado());

  let c = criar('copa', { inicioEm: Date.now() + 3600 * 1000 });
  ['a', 'b', 'c', 'd'].forEach((x) => c.inscrever(`cli-${x}`, `Nome ${x}`));
  let volta = reiniciar(c);
  conferir('reinicio na inscricao: tudo igual', semOnline(volta), semOnline(c));
  conferir('  a hora marcada continua valendo', relogios.length, 1);
  conferir('  quem volta e reconhecido, sem duplicar', [volta.inscrever('cli-a', 'Outro').participante.nickname, volta.participantes.size], ['Nome a', 4]);
  conferir('  gente nova ganha id novo', volta.inscrever('cli-e', 'Eva').participante.id, 'j5');
  volta.desinscrever('cli-e');

  volta.horaPassou = true;
  reiniciar(volta);
  conferir('  hora ja passada nao sorteia sozinha depois', relogios.length, 0);

  c.iniciar();
  c.fase.prazo = Date.now() - 1000; // o intervalo venceu com o servidor fora
  volta = reiniciar(c);
  conferir('reinicio no intervalo: 30s para reconectar', [volta.fase.estado, relogios.length, relogios[0].ms], ['intervalo', 1, 30000]);
  relogios[0].fn();
  const daFase = () => volta.partidas.filter((p) => p.fase === volta.fase.numero && !p.bye);
  conferir('  e os bans abrem', daFase().every((p) => p.estado === 'bans'), true);

  const [p1, p2] = daFase();
  const cli = (id) => volta.participantes.get(id).cliente;
  for (const p of [p1, p2]) for (const id of [p.a, p.b]) volta.banir(cli(id), { categorias: ['geografia'] });
  volta.fimDaSala(p1.sala, [{ cliente: cli(p1.a), pontos: 90 }, { cliente: cli(p1.b), pontos: 40 }]);
  volta = reiniciar(volta);
  const [q1, q2] = [p1, p2].map((p) => volta.partidas.find((x) => x.id === p.id));
  conferir('reinicio com partida rolando: a que acabou fica', [q1.estado, q1.vencedor, q1.pontos], ['fim', p1.a, { a: 90, b: 40 }]);
  conferir('  o ban dela continua no historico', q1.bans.get(p1.a).categorias, ['geografia']);
  conferir('  a que rolava volta aos bans, zerada', [q2.estado, q2.bans.size, relogios.length], ['bans', 0, 1]);
  conferir('  e o estado para a tela monta', volta.publico().partidas.length, volta.partidas.length);

  // Segue ate o campeao, reiniciando a cada partida.
  for (let guarda = 0; guarda < 40 && volta.estado !== 'fim'; guarda++) {
    if (volta.fase.estado === 'intervalo') volta.abrirFase();
    const p = volta.partidas.find((x) => x.estado === 'bans');
    volta.fecharBans(p);
    volta.fimDaSala(p.sala, [{ cliente: cli(p.a), pontos: 90 }, { cliente: cli(p.b), pontos: 1 }]);
    volta = reiniciar(volta);
  }
  conferir('reiniciando a cada partida, chega ao campeao', [volta.estado, volta.classificacao.length, volta.medalhas().length], ['fim', 4, 3]);

  c = criar('tradicional');
  ['a', 'b', 'c'].forEach((x) => c.inscrever(`cli-${x}`, `Nome ${x}`));
  c.iniciar();
  c.fecharBans(c.geral);
  volta = reiniciar(c);
  conferir('Tradicional: a partida recomeca pelos bans', [volta.geral.estado, volta.geral.jogadores.length], ['bans', 3]);
}

console.log(falhas ? `\n${falhas} falha(s).` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
