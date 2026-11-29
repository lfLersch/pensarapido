'use strict';

/*
 * Twitch: o chat da live entra no jogo pelo EventSub.
 *
 * 1. O streamer entra com a conta da Twitch (OAuth, "authorization code").
 *    Pedimos dois escopos: user:read:chat (ler o chat) e user:write:chat
 *    (o jogo anunciar quem acertou).
 * 2. O servidor abre um WebSocket com o EventSub, recebe o id da sessao e
 *    se inscreve em channel.chat.message do canal do streamer.
 * 3. Cada mensagem do chat chega como "notification" e vai para a plateia.
 *
 * O token vale umas horas: quando a Twitch recusa (401), renovamos com o
 * refresh token e tentamos de novo. Se a Twitch pede reconexao
 * (session_reconnect), abrimos a URL nova e so fechamos a velha depois do
 * "welcome" — as inscricoes vao junto. Se a conexao cai, abrimos outra e
 * inscrevemos de novo.
 *
 * Para ligar: crie o app em https://dev.twitch.tv/console/apps com a URL de
 * retorno <URL_PUBLICA>/streamer/twitch/volta e ponha TWITCH_CLIENT_ID e
 * TWITCH_CLIENT_SECRET no ambiente. Sem eles, o botao nem aparece.
 */

const URL_AUTORIZAR = 'https://id.twitch.tv/oauth2/authorize';
const URL_TOKEN = 'https://id.twitch.tv/oauth2/token';
const URL_API = 'https://api.twitch.tv/helix';
const URL_EVENTSUB = 'wss://eventsub.wss.twitch.tv/ws';
const ESCOPOS = ['user:read:chat', 'user:write:chat'];
// Se nada chega (nem keepalive) nesse tempo a mais do combinado, a conexao
// morreu calada: abre outra.
const MS_FOLGA_KEEPALIVE = 5000;
const MS_ESPERA_RECONECTAR = [1000, 3000, 10000, 30000];

const config = () => ({
  clientId: process.env.TWITCH_CLIENT_ID || '',
  clientSecret: process.env.TWITCH_CLIENT_SECRET || ''
});

function ativo() {
  const c = config();
  return Boolean(c.clientId && c.clientSecret);
}

function urlDeLogin({ state, redirectUri }) {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: config().clientId,
    redirect_uri: redirectUri,
    scope: ESCOPOS.join(' '),
    state,
    // Sempre mostra a tela da Twitch: quem divide o PC com outra conta escolhe a certa.
    force_verify: 'true'
  });
  return `${URL_AUTORIZAR}?${params}`;
}

async function pedirToken(campos, fetchImpl = fetch) {
  const c = config();
  const resp = await fetchImpl(URL_TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: c.clientId, client_secret: c.clientSecret, ...campos })
  });
  const dados = await resp.json().catch(() => ({}));
  if (!resp.ok || !dados.access_token) {
    throw new Error(`Twitch recusou o token (${resp.status}): ${dados.message || 'sem detalhe'}`);
  }
  return { access: dados.access_token, refresh: dados.refresh_token || null };
}

/** Troca o "code" da volta do login pelos tokens e descobre quem e o streamer. */
async function entrar({ code, redirectUri }, fetchImpl = fetch) {
  const tokens = await pedirToken({ code, grant_type: 'authorization_code', redirect_uri: redirectUri }, fetchImpl);
  const resp = await fetchImpl(`${URL_API}/users`, {
    headers: { Authorization: `Bearer ${tokens.access}`, 'Client-Id': config().clientId }
  });
  const dados = await resp.json().catch(() => ({}));
  const usuario = dados.data && dados.data[0];
  if (!resp.ok || !usuario) throw new Error(`Nao deu para ler a conta da Twitch (${resp.status}).`);
  return {
    tokens,
    usuario: { id: usuario.id, login: usuario.login, nome: usuario.display_name || usuario.login }
  };
}

/**
 * Liga o chat do canal. Devolve { canal, enviar(texto), fechar() } — o formato
 * que a plateia espera de qualquer plataforma.
 *
 * @param {{tokens:{access:string, refresh:string|null}, usuario:{id:string, login:string, nome:string}}} conta
 * @param {{aoMensagem:Function, aoStatus?:Function, fetchImpl?:Function, WebSocketImpl?:Function, urlEventSub?:string}} opcoes
 */
function conectar(conta, { aoMensagem, aoStatus = () => {}, fetchImpl = fetch, WebSocketImpl, urlEventSub = URL_EVENTSUB } = {}) {
  const WS = WebSocketImpl || require('ws');
  const tokens = { ...conta.tokens };
  const eu = conta.usuario;
  let fechado = false;
  let ws = null;
  let timerVida = null;
  let timerReconectar = null;
  let tentativas = 0;

  const cabecalhos = () => ({
    Authorization: `Bearer ${tokens.access}`,
    'Client-Id': config().clientId,
    'Content-Type': 'application/json'
  });

  /** Chamada a API com uma renovacao de token no meio, se precisar. */
  async function api(caminho, corpo) {
    const chamar = () => fetchImpl(`${URL_API}${caminho}`, {
      method: 'POST', headers: cabecalhos(), body: JSON.stringify(corpo)
    });
    let resp = await chamar();
    if (resp.status === 401 && tokens.refresh) {
      const novos = await pedirToken({ grant_type: 'refresh_token', refresh_token: tokens.refresh }, fetchImpl);
      tokens.access = novos.access;
      if (novos.refresh) tokens.refresh = novos.refresh;
      resp = await chamar();
    }
    return resp;
  }

  async function inscrever(sessaoId) {
    const resp = await api('/eventsub/subscriptions', {
      type: 'channel.chat.message',
      version: '1',
      condition: { broadcaster_user_id: eu.id, user_id: eu.id },
      transport: { method: 'websocket', session_id: sessaoId }
    });
    if (resp.status !== 202 && !resp.ok) {
      const dados = await resp.json().catch(() => ({}));
      throw new Error(`Twitch recusou a inscricao no chat (${resp.status}): ${dados.message || 'sem detalhe'}`);
    }
  }

  function vigiar(segundos) {
    clearTimeout(timerVida);
    if (fechado || !segundos) return;
    timerVida = setTimeout(() => {
      // Ficou mudo alem do combinado: abre outra conexao do zero.
      if (ws) ws.close();
    }, segundos * 1000 + MS_FOLGA_KEEPALIVE);
  }

  function abrir(url, { reconexao = false } = {}) {
    const anterior = ws;
    const socket = new WS(url);
    let keepalive = 10;
    ws = socket;

    socket.onmessage = (evento) => {
      if (fechado) return;
      let msg;
      try { msg = JSON.parse(typeof evento.data === 'string' ? evento.data : evento.data.toString()); } catch { return; }
      const tipo = msg.metadata && msg.metadata.message_type;
      // Durante a troca de sessao a conexao velha ainda entrega mensagens do
      // chat ate a nova dar o "welcome": essas valem. O resto dela, nao.
      if (socket !== ws && tipo !== 'notification') return;
      if (socket === ws) vigiar(keepalive);

      if (tipo === 'session_welcome') {
        keepalive = msg.payload.session.keepalive_timeout_seconds || keepalive;
        vigiar(keepalive);
        tentativas = 0;
        if (reconexao) {
          // A Twitch levou as inscricoes para esta sessao: a velha pode sair.
          if (anterior) { anterior.onclose = null; anterior.close(); }
          aoStatus({ ok: true });
          return;
        }
        inscrever(msg.payload.session.id)
          .then(() => aoStatus({ ok: true }))
          .catch((erro) => {
            // Sem inscricao a Twitch derruba a conexao, e reabrir daria no
            // mesmo erro para sempre: para aqui e o streamer conecta de novo.
            aoStatus({ ok: false, erro: erro.message, fim: true });
            fechar();
          });
      } else if (tipo === 'session_reconnect') {
        abrir(msg.payload.session.reconnect_url, { reconexao: true });
      } else if (tipo === 'notification') {
        const ev = msg.payload && msg.payload.event;
        if (!ev || msg.payload.subscription.type !== 'channel.chat.message') return;
        // As mensagens do proprio streamer ficam de fora: e a mesma conta que
        // anuncia o resultado, e ele ve a tela antes da live.
        if (ev.chatter_user_id === eu.id) return;
        aoMensagem({
          plataforma: 'twitch',
          id: ev.chatter_user_id,
          nome: ev.chatter_user_name || ev.chatter_user_login,
          texto: (ev.message && ev.message.text) || ''
        });
      } else if (tipo === 'revocation') {
        aoStatus({ ok: false, erro: 'A Twitch cancelou o acesso ao chat. Conecte de novo.', fim: true });
        fechar();
      }
    };

    socket.onclose = () => {
      if (fechado || socket !== ws) return;
      clearTimeout(timerVida);
      aoStatus({ ok: false, erro: 'Conexao com o chat da Twitch caiu. Reconectando…' });
      const espera = MS_ESPERA_RECONECTAR[Math.min(tentativas, MS_ESPERA_RECONECTAR.length - 1)];
      tentativas++;
      timerReconectar = setTimeout(() => abrir(urlEventSub), espera);
    };
    socket.onerror = () => {};   // o onclose vem logo depois e cuida disso
  }

  function fechar() {
    if (fechado) return;
    fechado = true;
    clearTimeout(timerVida);
    clearTimeout(timerReconectar);
    if (ws) { ws.onclose = null; ws.close(); }
  }

  async function enviar(texto) {
    if (fechado) return;
    await api('/chat/messages', { broadcaster_id: eu.id, sender_id: eu.id, message: texto });
  }

  abrir(urlEventSub);
  return { canal: eu.nome, enviar, fechar };
}

module.exports = { ativo, urlDeLogin, entrar, conectar, ESCOPOS };
