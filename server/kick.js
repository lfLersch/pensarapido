'use strict';

/*
 * Kick: o chat da live entra no jogo por webhook.
 *
 * Diferente da Twitch, o Kick nao abre conexao: ele manda um POST para o
 * nosso servidor a cada mensagem do chat (evento chat.message.sent). O
 * endereco do webhook e um so para o app inteiro, configurado no painel do
 * Kick, entao todas as lives que ligaram o jogo chegam na mesma rota, e quem
 * separa e o id do canal (broadcaster.user_id).
 *
 * 1. O streamer entra com a conta do Kick (OAuth 2.1 com PKCE). Escopos:
 *    user:read (quem e), events:subscribe (receber o chat) e chat:write
 *    (anunciar quem acertou).
 * 2. O servidor inscreve o canal em chat.message.sent.
 * 3. Cada POST chega assinado: conferimos a assinatura (RSA, SHA-256) com a
 *    chave publica do Kick antes de acreditar no que veio. Mensagem repetida
 *    (o Kick pode reenviar) e descartada pelo Kick-Event-Message-Id.
 *
 * Para ligar: crie o app em https://kick.com/settings/developer com a URL de
 * retorno <URL_PUBLICA>/streamer/kick/volta, ligue os webhooks com a URL
 * <URL_PUBLICA>/streamer/kick/webhook e ponha KICK_CLIENT_ID e
 * KICK_CLIENT_SECRET no ambiente. Sem eles, o botao nem aparece.
 */

const crypto = require('crypto');

const URL_AUTORIZAR = 'https://id.kick.com/oauth/authorize';
const URL_TOKEN = 'https://id.kick.com/oauth/token';
const URL_API = 'https://api.kick.com/public/v1';
const ESCOPOS = ['user:read', 'events:subscribe', 'chat:write'];
const EVENTO_CHAT = 'chat.message.sent';
// Mensagem mais velha que isso e reenvio atrasado ou replay: fica de fora.
const MS_IDADE_MAXIMA = 10 * 60 * 1000;
const MAX_IDS_VISTOS = 5000;

const config = () => ({
  clientId: process.env.KICK_CLIENT_ID || '',
  clientSecret: process.env.KICK_CLIENT_SECRET || ''
});

function ativo() {
  const c = config();
  return Boolean(c.clientId && c.clientSecret);
}

/* ------------------------------ Login ------------------------------ */

const base64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** O par do PKCE: o verificador fica com o servidor, o desafio vai no link. */
function novoPkce() {
  const verificador = base64url(crypto.randomBytes(48));
  const desafio = base64url(crypto.createHash('sha256').update(verificador).digest());
  return { verificador, desafio };
}

function urlDeLogin({ state, redirectUri, desafio }) {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: config().clientId,
    redirect_uri: redirectUri,
    scope: ESCOPOS.join(' '),
    state,
    code_challenge: desafio,
    code_challenge_method: 'S256'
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
    throw new Error(`Kick recusou o token (${resp.status}): ${dados.error || dados.message || 'sem detalhe'}`);
  }
  return { access: dados.access_token, refresh: dados.refresh_token || null };
}

/** Troca o "code" da volta do login pelos tokens e descobre quem e o streamer. */
async function entrar({ code, redirectUri, verificador }, fetchImpl = fetch) {
  const tokens = await pedirToken({
    grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: verificador
  }, fetchImpl);
  const resp = await fetchImpl(`${URL_API}/users`, { headers: { Authorization: `Bearer ${tokens.access}` } });
  const dados = await resp.json().catch(() => ({}));
  const usuario = dados.data && dados.data[0];
  if (!resp.ok || !usuario) throw new Error(`Nao deu para ler a conta do Kick (${resp.status}).`);
  return { tokens, usuario: { id: String(usuario.user_id), nome: usuario.name } };
}

/* ----------------------------- Webhook ----------------------------- */

/** Canal (id do streamer) -> quem recebe as mensagens dele. */
const canais = new Map();
const idsVistos = new Set();
let chavePublica = null;   // PEM, vem do Kick e e guardada ate falhar

async function buscarChavePublica(fetchImpl = fetch) {
  const resp = await fetchImpl(`${URL_API}/public-key`);
  const dados = await resp.json().catch(() => ({}));
  const pem = dados.data && dados.data.public_key;
  if (!resp.ok || !pem) throw new Error(`Nao deu para buscar a chave publica do Kick (${resp.status}).`);
  return pem;
}

/** A assinatura e do texto "<id>.<timestamp>.<corpo cru>", com RSA PKCS#1 v1.5 e SHA-256. */
function assinaturaValida(pem, { id, timestamp, assinatura }, corpo) {
  try {
    const verificador = crypto.createVerify('RSA-SHA256');
    verificador.update(`${id}.${timestamp}.`);
    verificador.update(corpo);
    verificador.end();
    return verificador.verify(pem, assinatura, 'base64');
  } catch {
    return false;
  }
}

/**
 * Trata um POST do webhook. Devolve o status HTTP a responder.
 * @param {Record<string,string>} cabecalhos  ja em minusculas (como o Express entrega)
 * @param {Buffer} corpo  o corpo cru, exatamente como chegou
 */
async function receberWebhook(cabecalhos, corpo, { fetchImpl = fetch, agora = Date.now() } = {}) {
  const meta = {
    id: cabecalhos['kick-event-message-id'],
    timestamp: cabecalhos['kick-event-message-timestamp'],
    assinatura: cabecalhos['kick-event-signature'],
    tipo: cabecalhos['kick-event-type']
  };
  if (!meta.id || !meta.timestamp || !meta.assinatura || !Buffer.isBuffer(corpo)) return 400;

  const quando = Date.parse(meta.timestamp);
  if (Number.isFinite(quando) && Math.abs(agora - quando) > MS_IDADE_MAXIMA) return 200;

  // A chave pode ter trocado: se nao bate com a guardada, busca de novo uma vez.
  let ok = false;
  try {
    if (!chavePublica) chavePublica = await buscarChavePublica(fetchImpl);
    ok = assinaturaValida(chavePublica, meta, corpo);
    if (!ok) {
      chavePublica = await buscarChavePublica(fetchImpl);
      ok = assinaturaValida(chavePublica, meta, corpo);
    }
  } catch {
    return 503;   // sem chave nao da para confiar; o Kick tenta de novo depois
  }
  if (!ok) return 401;

  if (idsVistos.has(meta.id)) return 200;
  idsVistos.add(meta.id);
  if (idsVistos.size > MAX_IDS_VISTOS) idsVistos.delete(idsVistos.values().next().value);

  if (meta.tipo !== EVENTO_CHAT) return 200;
  let ev;
  try { ev = JSON.parse(corpo.toString('utf8')); } catch { return 400; }
  const canal = ev.broadcaster && canais.get(String(ev.broadcaster.user_id));
  // Canal que ninguem ligou (sobra de um servidor reiniciado): so agradece.
  if (!canal || !ev.sender) return 200;
  // O proprio streamer fica de fora: e a conta que anuncia o resultado.
  if (String(ev.sender.user_id) === canal.id) return 200;
  canal.aoMensagem({
    plataforma: 'kick',
    id: String(ev.sender.user_id),
    nome: ev.sender.username,
    // Emote chega como [emote:123:NOME]: nao e palpite de ninguem.
    texto: String(ev.content || '').replace(/\[emote:\d+:[^\]]*\]/g, ' ')
  });
  return 200;
}

/* ----------------------------- Conexao ----------------------------- */

/**
 * Liga o chat do canal. Devolve { canal, enviar(texto), fechar() } — o formato
 * que a plateia espera de qualquer plataforma.
 */
async function conectar(conta, { aoMensagem, aoStatus = () => {}, fetchImpl = fetch } = {}) {
  const tokens = { ...conta.tokens };
  const eu = conta.usuario;
  let fechado = false;
  let inscricoes = [];

  async function api(metodo, caminho, corpo) {
    const chamar = () => fetchImpl(`${URL_API}${caminho}`, {
      method: metodo,
      headers: { Authorization: `Bearer ${tokens.access}`, 'Content-Type': 'application/json' },
      body: corpo ? JSON.stringify(corpo) : undefined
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

  // Inscricao que sobrou de antes (servidor reiniciado no meio da live)
  // continua mandando o chat para ca: tira antes de pedir outra, para nao
  // chegar tudo em dobro.
  try {
    const resp = await api('GET', '/events/subscriptions');
    const dados = await resp.json().catch(() => ({}));
    const velhas = (dados.data || [])
      .filter((s) => s.event === EVENTO_CHAT && String(s.broadcaster_user_id) === eu.id)
      .map((s) => s.id);
    if (velhas.length) {
      await api('DELETE', `/events/subscriptions?${velhas.map((id) => `id=${encodeURIComponent(id)}`).join('&')}`);
    }
  } catch { /* se nao deu para limpar, segue: no pior caso o id repetido barra */ }

  const resp = await api('POST', '/events/subscriptions', {
    broadcaster_user_id: Number(eu.id),
    events: [{ name: EVENTO_CHAT, version: 1 }],
    method: 'webhook'
  });
  const dados = await resp.json().catch(() => ({}));
  const resultado = (dados.data || []).find((s) => s.name === EVENTO_CHAT);
  if (!resp.ok || !resultado || resultado.error || !resultado.subscription_id) {
    const motivo = (resultado && resultado.error) || dados.message || `HTTP ${resp.status}`;
    throw new Error(/webhooks are not enabled/i.test(motivo)
      ? 'Os webhooks do app nao estao ligados no painel do Kick.'
      : `Kick recusou a inscricao no chat: ${motivo}`);
  }
  inscricoes = [resultado.subscription_id];

  // Um canal so recebe numa sala por vez: a conexao nova toma o lugar.
  const anterior = canais.get(eu.id);
  if (anterior) anterior.fecharLocal();
  const registro = { id: eu.id, aoMensagem, fecharLocal: () => { fechado = true; } };
  canais.set(eu.id, registro);
  aoStatus({ ok: true });

  function fechar() {
    if (fechado) return;
    fechado = true;
    if (canais.get(eu.id) === registro) canais.delete(eu.id);
    const ids = inscricoes;
    inscricoes = [];
    if (ids.length) {
      api('DELETE', `/events/subscriptions?${ids.map((id) => `id=${encodeURIComponent(id)}`).join('&')}`).catch(() => {});
    }
  }

  async function enviar(texto) {
    if (fechado) return;
    await api('POST', '/chat', { broadcaster_user_id: Number(eu.id), content: texto, type: 'user' });
  }

  return { canal: eu.nome, enviar, fechar };
}

/** So para os testes: esquece canais, ids e a chave guardada. */
function _zerar() {
  canais.clear();
  idsVistos.clear();
  chavePublica = null;
}

module.exports = {
  ativo, novoPkce, urlDeLogin, entrar, conectar, receberWebhook, assinaturaValida, ESCOPOS, _zerar
};
