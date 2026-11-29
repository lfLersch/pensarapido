'use strict';

/*
 * Modo streamer: o chat da live (Twitch, Kick) jogando junto com a sala.
 *
 * Nada aqui fala com a Twitch ou o Kick de verdade: o fetch, o WebSocket e a
 * chave do Kick sao de mentira, e o teste confere o que o servidor manda e
 * como reage ao que chega.
 */

process.env.TWITCH_CLIENT_ID = 'cliente-twitch';
process.env.TWITCH_CLIENT_SECRET = 'segredo-twitch';
process.env.KICK_CLIENT_ID = 'cliente-kick';
process.env.KICK_CLIENT_SECRET = 'segredo-kick';
process.env.URL_PUBLICA = 'https://jogo.exemplo';

const crypto = require('crypto');
const http = require('http');
const express = require('express');
const { Sala } = require('../server/sala.js');
const { Plateia, metaDaPlateia } = require('../server/plateia.js');
const dificuldade = require('../server/dificuldade.js');
const twitch = require('../server/twitch.js');
const kick = require('../server/kick.js');
const streamerMod = require('../server/streamer.js');

let falhas = 0;
const conferir = (nome, obtido, esperado) => {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log((ok ? 'ok   ' : 'FALHA'), nome.padEnd(66), JSON.stringify(obtido),
    ok ? '' : '<-- esperava ' + JSON.stringify(esperado));
};
const esperar = (ms = 0) => new Promise((r) => setTimeout(r, ms));

/** Uma sala com o relogio na mao do teste. O primeiro nome e o lider. */
function montar(config = {}, jogadores = ['Tela']) {
  const eventos = [];
  const sala = new Sala('LIVE', Object.assign({
    modo: 'tempo', categorias: ['geografia', 'cinema'], subs: [], fora: [],
    metaPontos: 30, segundosPorPergunta: 20, limiteMusica: 30, presencial: true
  }, config), (evento, dados) => {
    eventos.push({ evento, dados });
    if (sala.plateia) {
      if (evento === 'rodada:resultado') sala.plateia.fecharRodada(dados.resposta);
      if (evento === 'jogo:fim') sala.plateia.fimDaPartida();
    }
  });
  sala.agendado = null;
  sala.agendar = (fn, ms) => { sala.agendado = { fn, ms }; };
  sala.limparTemporizador = () => { sala.agendado = null; };
  jogadores.forEach((nome, i) => sala.entrar(String.fromCharCode(97 + i), nome));
  return { sala, eventos, ultimo: (nome) => [...eventos].reverse().find((e) => e.evento === nome) };
}

function abrir(sala) {
  for (const id of sala.jogadores.keys()) sala.imagemCarregada(id, sala.rodada);
  if (sala.estado === 'categoria') sala.agendado.fn();
}

/** Uma "plataforma" de mentira: guarda o que o jogo mandou para o chat. */
function conexaoFalsa(canal = 'canal_teste') {
  const enviadas = [];
  return { canal, enviadas, fechada: false, enviar(t) { enviadas.push(t); }, fechar() { this.fechada = true; } };
}

function ligarPlateia(sala) {
  const publicados = [];
  sala.plateia = new Plateia(sala, (evento, dados) => publicados.push({ evento, dados }));
  const conexao = conexaoFalsa();
  sala.plateia.ligar('twitch', conexao);
  return { plateia: sala.plateia, conexao, publicados };
}

let relogio = 1000000;
const msg = (id, texto, nome = id, plataforma = 'twitch') =>
  ({ plataforma, id, nome, texto, agora: (relogio += 1000) });

(async () => {
/* ---------------- 1. So com a plateia ---------------- */
{
  const { sala } = montar();
  conferir('so a tela e sem live: nao comeca', Boolean(sala.iniciar().erro), true);
  ligarPlateia(sala);
  conferir('  com a live ligada, comeca so com o chat', sala.iniciar().ok, true);
}
{
  const { sala } = montar({ modo: 'carrossel' });
  ligarPlateia(sala);
  conferir('modo de vez (Carrossel) nao roda so com o chat', Boolean(sala.iniciar().erro), true);
}

/* ---------------- 2. So o primeiro acerto pontua ---------------- */
{
  const { sala } = montar();
  const { plateia, conexao } = ligarPlateia(sala);
  conferir('antes da pergunta, o chat nao vale', plateia.receber(msg('1', 'qualquer')), 'fora');
  sala.iniciar();
  abrir(sala);
  const resposta = sala.perguntaAtual.itens[0].oficial;
  conferir('conversa e so conversa', plateia.receber(msg('1', 'kkkkkk que dificil')), 'chat');
  conferir('comando de bot nunca e palpite', plateia.receber(msg('1', '!' + resposta)), 'chat');
  conferir('o primeiro acerto pontua', plateia.receber(msg('2', resposta, 'Bia')), 'primeiro');
  conferir('  quem copia depois nao pontua', plateia.receber(msg('3', resposta, 'Caio')), 'tarde');
  conferir('  o mesmo de novo e repetido', plateia.receber(msg('2', resposta, 'Bia')), 'repetido');
  const r = plateia.receber({ plataforma: 'twitch', id: '4', nome: 'Duda', texto: 'a', agora: relogio });
  plateia.receber({ plataforma: 'twitch', id: '4', nome: 'Duda', texto: resposta, agora: relogio + 10 });
  conferir('  quem metralha o chat espera um pouco', [r, plateia.receber({ plataforma: 'twitch', id: '4', nome: 'Duda', texto: resposta, agora: relogio + 20 })], ['chat', 'devagar']);
  conferir('o placar da plateia', plateia.top(), [{ nome: 'Bia', plataforma: 'twitch', pontos: 1 }]);
  conferir('o mesmo id em outra plataforma e outra pessoa',
    plateia.receber(msg('2', resposta, 'Bia', 'kick')), 'tarde');

  sala.encerrarRodada();
  await esperar();
  conferir('a rodada fecha e o chat recebe o resultado', conexao.enviadas.length, 1);
  conferir('  com quem foi o primeiro', /Bia foi o primeiro/.test(conexao.enviadas[0]), true);
  conferir('  e quantos acertaram', /\(3 acertaram\)/.test(conexao.enviadas[0]), true);
  conferir('  e a resposta', conexao.enviadas[0].includes(resposta), true);
  conferir('na tela do resultado o chat nao vale', plateia.receber(msg('5', resposta)), 'fora');
}

/* ---------------- 3. A plateia nao mexe na dificuldade ---------------- */
{
  const { sala } = montar();
  ligarPlateia(sala);
  sala.iniciar();
  abrir(sala);
  const original = dificuldade.registrar;
  let registrou = 0;
  dificuldade.registrar = (...args) => { registrou++; return original(...args); };
  sala.encerrarRodada();
  dificuldade.registrar = original;
  conferir('sala so com a plateia: a dificuldade so e lida', registrou, 0);
}

/* ---------------- 4. A meta da plateia encerra a partida ---------------- */
{
  conferir('meta 120 da sala = 12 acertos da plateia', metaDaPlateia(120), 12);
  const { sala, ultimo } = montar({ metaPontos: 20 });   // 2 acertos
  const { plateia, conexao } = ligarPlateia(sala);
  sala.iniciar();
  for (let rodada = 1; rodada <= 2; rodada++) {
    abrir(sala);
    plateia.receber(msg('9', sala.perguntaAtual.itens[0].oficial, 'Zeca'));
    sala.encerrarRodada();
    if (rodada === 1) {
      conferir('um acerto ainda nao basta', ultimo('rodada:resultado').dados.acabou, false);
      sala.agendado.fn();   // proxima rodada
    }
  }
  conferir('  o segundo chega na meta: acabou', ultimo('rodada:resultado').dados.acabou, true);
  sala.agendado.fn();
  await esperar();
  conferir('  a partida termina', sala.estado, 'fim');
  conferir('  e o chat fica sabendo quem ganhou', /Melhor do chat: Zeca, com 2 acertos/.test(conexao.enviadas.at(-1)), true);
  conferir('  a tela recebe o campeao', plateia.publico().campeao, { nome: 'Zeca', plataforma: 'twitch', pontos: 2 });
  plateia.novaPartida();
  conferir('partida nova zera a plateia', [plateia.top(), plateia.publico().campeao], [[], null]);
}

/* ---------------- 5. Escalada: cada item tem o seu primeiro ---------------- */
{
  const { sala } = montar({ modo: 'escalada' });
  const { plateia } = ligarPlateia(sala);
  sala.iniciar();
  // Pula para uma rodada de lista.
  sala.perguntaAtual = { itens: [{ oficial: 'Brasil', variantes: [] }, { oficial: 'Argentina', variantes: [] }], necessarias: 2 };
  sala.estado = 'pergunta';
  conferir('Escalada: Ana leva Brasil', plateia.receber(msg('a', 'brasil', 'Ana')), 'primeiro');
  conferir('  Bia leva Argentina', plateia.receber(msg('b', 'Argentina', 'Bia')), 'primeiro');
  conferir('  Caio chega tarde nas duas', plateia.receber(msg('c', 'brasil', 'Caio')), 'tarde');
}

/* ---------------- 6. Modos que a plateia nao joga ---------------- */
{
  const { sala } = montar({ modo: 'qual-musica', categorias: ['ouvir'] }, ['Tela', 'Ana']);
  const { plateia, conexao } = ligarPlateia(sala);
  sala.iniciar();
  abrir(sala);
  conferir('Qual e a musica (opcoes): o chat fica de fora', plateia.receber(msg('1', 'qualquer')), 'fora');
  sala.encerrarRodada();
  await esperar();
  conferir('  e o resultado nem vai para o chat', conexao.enviadas.length, 0);
}

/* ---------------- 7. Ligar e desligar ---------------- */
{
  const { sala } = montar();
  const { plateia, conexao, publicados } = ligarPlateia(sala);
  conferir('ligada, a tela fica sabendo do canal', publicados.at(-1).dados.conexoes, [{ plataforma: 'twitch', canal: 'canal_teste' }]);
  const outra = conexaoFalsa('outro');
  plateia.ligar('twitch', outra);
  conferir('ligar de novo a mesma plataforma fecha a anterior', conexao.fechada, true);
  plateia.desligar('twitch');
  conferir('desligar fecha a conexao', [outra.fechada, plateia.ativa], [true, false]);
  const k = conexaoFalsa();
  plateia.ligar('kick', k);
  sala.destruir();
  conferir('a sala fechou: a live desliga junto', k.fechada, true);
}

/* ---------------- 8. Twitch: EventSub ---------------- */
{
  const sockets = [];
  class WsFalso {
    constructor(url) { this.url = url; this.fechado = false; sockets.push(this); }
    close() { this.fechado = true; if (this.onclose) this.onclose(); }
    receber(obj) { this.onmessage({ data: JSON.stringify(obj) }); }
  }
  const chamadas = [];
  let recusar = 0;
  const fetchFalso = async (url, opcoes = {}) => {
    chamadas.push({ url, opcoes });
    if (url.includes('/oauth2/token')) {
      return { ok: true, status: 200, json: async () => ({ access_token: 'novo', refresh_token: 'r2' }) };
    }
    if (recusar > 0) { recusar--; return { ok: false, status: 401, json: async () => ({ message: 'invalid token' }) }; }
    return { ok: true, status: url.includes('eventsub') ? 202 : 200, json: async () => ({}) };
  };
  const recebidas = [];
  const status = [];
  const conta = { tokens: { access: 'velho', refresh: 'r1' }, usuario: { id: '42', login: 'streamer', nome: 'Streamer' } };
  const conexao = twitch.conectar(conta, {
    aoMensagem: (m) => recebidas.push(m), aoStatus: (s) => status.push(s),
    fetchImpl: fetchFalso, WebSocketImpl: WsFalso
  });
  conferir('Twitch: abre o EventSub', sockets[0].url, 'wss://eventsub.wss.twitch.tv/ws');
  recusar = 1;   // o token venceu: a primeira inscricao volta 401
  sockets[0].receber({ metadata: { message_type: 'session_welcome' }, payload: { session: { id: 'sessao-1', keepalive_timeout_seconds: 10 } } });
  await esperar(5);
  const inscricoes = chamadas.filter((c) => c.url.endsWith('/eventsub/subscriptions'));
  const corpo = JSON.parse(inscricoes.at(-1).opcoes.body);
  conferir('  inscreve no chat do canal com a sessao', [corpo.type, corpo.condition, corpo.transport],
    ['channel.chat.message', { broadcaster_user_id: '42', user_id: '42' }, { method: 'websocket', session_id: 'sessao-1' }]);
  conferir('  401: renova o token e tenta de novo', [inscricoes.length, inscricoes[1].opcoes.headers.Authorization], [2, 'Bearer novo']);
  conferir('  e avisa que ligou', status.at(-1), { ok: true });

  const notificacao = (quem, texto) => ({
    metadata: { message_type: 'notification' },
    payload: { subscription: { type: 'channel.chat.message' },
      event: { chatter_user_id: quem, chatter_user_login: 'fulano', chatter_user_name: 'Fulano', message: { text: texto } } }
  });
  sockets[0].receber(notificacao('7', 'Brasil'));
  sockets[0].receber(notificacao('42', 'Brasil'));
  conferir('  a mensagem do chat vira palpite', recebidas, [{ plataforma: 'twitch', id: '7', nome: 'Fulano', texto: 'Brasil' }]);

  sockets[0].receber({ metadata: { message_type: 'session_reconnect' }, payload: { session: { reconnect_url: 'wss://novo' } } });
  conferir('  session_reconnect abre a URL nova', sockets[1].url, 'wss://novo');
  sockets[0].receber(notificacao('8', 'na troca'));
  conferir('  e a velha ainda entrega o chat ate a nova dar oi', recebidas.length, 2);
  sockets[1].receber({ metadata: { message_type: 'session_welcome' }, payload: { session: { id: 'sessao-2' } } });
  await esperar(5);
  conferir('  depois do welcome a velha fecha, sem inscrever de novo',
    [sockets[0].fechado, chamadas.filter((c) => c.url.endsWith('/eventsub/subscriptions')).length], [true, 2]);

  await conexao.enviar('oi chat');
  const envio = chamadas.at(-1);
  conferir('  o jogo escreve no chat', [envio.url, JSON.parse(envio.opcoes.body)],
    ['https://api.twitch.tv/helix/chat/messages', { broadcaster_id: '42', sender_id: '42', message: 'oi chat' }]);
  conexao.fechar();
  conferir('  fechar fecha o socket e nao reconecta', [sockets[1].fechado, sockets.length], [true, 2]);

  const url = new URL(twitch.urlDeLogin({ state: 'abc', redirectUri: 'https://jogo.exemplo/streamer/twitch/volta' }));
  conferir('  o link de login pede so os escopos do chat', url.searchParams.get('scope'), 'user:read:chat user:write:chat');
}

/* ---------------- 9. Kick: webhook assinado ---------------- */
{
  kick._zerar();
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = publicKey.export({ type: 'spki', format: 'pem' });
  let buscasDaChave = 0;
  const chamadas = [];
  let respostaInscricao = { data: [{ name: 'chat.message.sent', version: 1, subscription_id: 'sub-1' }] };
  const fetchFalso = async (url, opcoes = {}) => {
    chamadas.push({ url, opcoes });
    if (url.endsWith('/public-key')) { buscasDaChave++; return { ok: true, status: 200, json: async () => ({ data: { public_key: pem } }) }; }
    if (url.endsWith('/events/subscriptions') && (opcoes.method || 'GET') === 'GET') {
      return { ok: true, status: 200, json: async () => ({ data: [{ id: 'sobra', event: 'chat.message.sent', broadcaster_user_id: 77 }] }) };
    }
    if (url.endsWith('/events/subscriptions') && opcoes.method === 'POST') {
      return { ok: true, status: 200, json: async () => respostaInscricao };
    }
    return { ok: true, status: 200, json: async () => ({}) };
  };

  const recebidas = [];
  const conexao = await kick.conectar(
    { tokens: { access: 't', refresh: null }, usuario: { id: '77', nome: 'canal_kick' } },
    { aoMensagem: (m) => recebidas.push(m), fetchImpl: fetchFalso }
  );
  const apagou = chamadas.find((c) => c.opcoes.method === 'DELETE');
  conferir('Kick: tira a inscricao que sobrou de antes', apagou && apagou.url.endsWith('?id=sobra'), true);
  const pedido = JSON.parse(chamadas.find((c) => c.opcoes.method === 'POST').opcoes.body);
  conferir('  inscreve o canal no chat por webhook', pedido,
    { broadcaster_user_id: 77, events: [{ name: 'chat.message.sent', version: 1 }], method: 'webhook' });

  const agora = Date.parse('2026-11-29T12:00:00Z');
  const assinar = (id, timestamp, corpo) =>
    crypto.sign('sha256', Buffer.from(`${id}.${timestamp}.${corpo}`), privateKey).toString('base64');
  const enviarWebhook = (id, corpoObj, mexer = {}) => {
    const corpo = JSON.stringify(corpoObj);
    const timestamp = mexer.timestamp || '2026-11-29T12:00:00Z';
    const cab = {
      'kick-event-message-id': id,
      'kick-event-message-timestamp': timestamp,
      'kick-event-signature': mexer.assinatura || assinar(id, timestamp, corpo),
      'kick-event-type': 'chat.message.sent',
      'kick-event-version': '1'
    };
    return kick.receberWebhook(cab, Buffer.from(mexer.corpo || corpo), { fetchImpl: fetchFalso, agora });
  };
  const evento = (quem, texto, canal = 77) => ({
    message_id: 'm', broadcaster: { user_id: canal, username: 'canal_kick' },
    sender: { user_id: quem, username: `user${quem}` }, content: texto
  });

  conferir('  assinatura certa: 200', await enviarWebhook('01A', evento(5, 'Brasil')), 200);
  conferir('  e o palpite chega', recebidas, [{ plataforma: 'kick', id: '5', nome: 'user5', texto: 'Brasil' }]);
  conferir('  o mesmo id de novo e descartado', [await enviarWebhook('01A', evento(5, 'Brasil')), recebidas.length], [200, 1]);
  conferir('  corpo mexido: 401', await enviarWebhook('01B', evento(5, 'Brasil'), { corpo: JSON.stringify(evento(5, 'Peru')) }), 401);
  conferir('  e a chave foi buscada de novo uma vez (pode ter trocado)', buscasDaChave, 2);
  conferir('  mensagem velha (replay) e ignorada', [await enviarWebhook('01C', evento(6, 'x'), { timestamp: '2026-11-29T10:00:00Z' }), recebidas.length], [200, 1]);
  await enviarWebhook('01D', evento(77, 'eu mesmo'));
  conferir('  o proprio streamer fica de fora', recebidas.length, 1);
  conferir('  canal que ninguem ligou so recebe 200', [await enviarWebhook('01E', evento(5, 'x', 999)), recebidas.length], [200, 1]);
  await enviarWebhook('01F', evento(8, 'Brasil [emote:123:KEKW]'));
  conferir('  emote sai do texto', recebidas.at(-1).texto.trim(), 'Brasil');

  await conexao.enviar('oi chat');
  conferir('  o jogo escreve no chat', JSON.parse(chamadas.at(-1).opcoes.body),
    { broadcaster_user_id: 77, content: 'oi chat', type: 'user' });
  conexao.fechar();
  await esperar(5);
  conferir('  fechar apaga a inscricao', chamadas.at(-1).opcoes.method === 'DELETE' && chamadas.at(-1).url.endsWith('?id=sub-1'), true);
  await enviarWebhook('01G', evento(9, 'depois'));
  conferir('  e o chat para de chegar', recebidas.length, 2);

  respostaInscricao = { data: [{ name: 'chat.message.sent', version: 1, error: 'webhooks are not enabled for app' }] };
  let erro = '';
  try { await kick.conectar({ tokens: { access: 't' }, usuario: { id: '78', nome: 'x' } }, { aoMensagem() {}, fetchImpl: fetchFalso }); }
  catch (e) { erro = e.message; }
  conferir('  webhook desligado no painel: erro que da para entender', erro, 'Os webhooks do app nao estao ligados no painel do Kick.');

  const url = new URL(kick.urlDeLogin({ state: 's', redirectUri: 'https://jogo.exemplo/streamer/kick/volta', desafio: 'd' }));
  conferir('  o link de login usa PKCE', [url.searchParams.get('code_challenge_method'), url.searchParams.get('scope')],
    ['S256', 'user:read events:subscribe chat:write']);
  const pkce = kick.novoPkce();
  conferir('  o desafio e o SHA-256 do verificador',
    pkce.desafio, crypto.createHash('sha256').update(pkce.verificador).digest('base64url'));
}

/* ---------------- 10. O login, de ponta a ponta ---------------- */
{
  const app = express();
  const emitidos = [];
  const io = { to: (alvo) => ({ emit: (evento, dados) => emitidos.push({ alvo, evento, dados }) }) };
  const salas = new Map();
  const { sala } = montar({}, ['Tela', 'Ana']);
  salas.set(sala.codigo, sala);
  const st = streamerMod.montar({ app, io, salas, porta: 0 });

  // Um socket de mentira: guarda os handlers e chama como o Socket.IO chamaria.
  const handlers = {};
  const socketDe = (id) => ({ id, on: (ev, fn) => { handlers[`${id}:${ev}`] = fn; } });
  const pedir = (id, ev, dados) => new Promise((r) => handlers[`${id}:${ev}`](dados, r));
  st.aoConectar(socketDe('a'), () => sala, (cb, p) => cb(p));
  st.aoConectar(socketDe('b'), () => sala, (cb, p) => cb(p));

  conferir('so o lider conecta a live', (await pedir('b', 'streamer:login', { plataforma: 'twitch' })).erro, 'So o lider conecta a live.');
  const { url } = await pedir('a', 'streamer:login', { plataforma: 'twitch' });
  conferir('  o lider recebe o link do servidor', url.startsWith('/streamer/twitch/entrar?state='), true);

  const servidor = http.createServer(app).listen(0);
  const porta = servidor.address().port;
  const get = (caminho) => new Promise((r) => http.get(`http://127.0.0.1:${porta}${caminho}`, (res) => {
    let corpo = ''; res.on('data', (c) => { corpo += c; }); res.on('end', () => r({ status: res.statusCode, local: res.headers.location, corpo }));
  }));

  const ida = await get(url);
  const destino = new URL(ida.local);
  conferir('  o link manda para a Twitch com o mesmo state e a volta certa',
    [ida.status, destino.host, destino.searchParams.get('state') === url.split('state=')[1], destino.searchParams.get('redirect_uri')],
    [302, 'id.twitch.tv', true, 'https://jogo.exemplo/streamer/twitch/volta']);

  // A troca do code e a conexao, de mentira.
  const entrarOriginal = twitch.entrar;
  const conectarOriginal = twitch.conectar;
  let codeRecebido = null;
  twitch.entrar = async ({ code }) => { codeRecebido = code; return { tokens: {}, usuario: { id: '1', nome: 'MeuCanal' } }; };
  const conexao = conexaoFalsa('MeuCanal');
  twitch.conectar = async () => conexao;
  const state = destino.searchParams.get('state');
  const volta = await get(`/streamer/twitch/volta?code=CODIGO&state=${state}`);
  conferir('  a volta troca o code e liga o chat da sala', [volta.status, codeRecebido, sala.plateia && sala.plateia.ativa], [200, 'CODIGO', true]);
  conferir('  a pagina avisa e fecha sozinha', /MeuCanal ja esta jogando/.test(volta.corpo) && /window\.close/.test(volta.corpo), true);
  conferir('  a sala recebe o placar da plateia', emitidos.some((e) => e.alvo === 'LIVE' && e.evento === 'plateia:estado'), true);
  const deNovo = await get(`/streamer/twitch/volta?code=CODIGO&state=${state}`);
  conferir('  o state e de uso unico', deNovo.status, 400);
  const forjado = await get('/streamer/twitch/volta?code=X&state=inventado');
  conferir('  state inventado nao entra', forjado.status, 400);
  twitch.entrar = entrarOriginal;
  twitch.conectar = conectarOriginal;

  conferir('  quem nao e lider nao desliga', (await pedir('b', 'streamer:desligar', { plataforma: 'twitch' })).erro, 'So o lider desliga a live.');
  conferir('  o lider desliga', [(await pedir('a', 'streamer:desligar', { plataforma: 'twitch' })).ok, conexao.fechada], [true, true]);
  conferir('  a pagina escapa o que vem de fora', streamerMod.paginaDeVolta('<b>', '<script>', false).includes('<script>'), false);
  servidor.close();
}

console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
})();
