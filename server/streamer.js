'use strict';

/*
 * Modo streamer: liga o chat da live (Twitch, Kick) a uma sala.
 *
 * O caminho do login:
 *   1. O lider clica "Conectar Twitch". O socket pede `streamer:login` e
 *      recebe um link nosso, /streamer/twitch/entrar?state=…, com um `state`
 *      de uso unico que lembra de que sala e de que socket veio o pedido.
 *   2. A janela abre esse link, que manda para a tela de login da plataforma.
 *   3. A plataforma volta em /streamer/twitch/volta?code=…&state=…. O
 *      servidor confere o `state`, troca o code pelos tokens (o segredo do app
 *      nunca sai do servidor), liga o chat e responde uma pagina que fecha
 *      sozinha.
 *
 * Os tokens ficam so na memoria, presos a sala: a sala acabou, a conexao
 * fecha. Nada vai para o banco.
 *
 * Variaveis de ambiente: URL_PUBLICA (o endereco do site, para as URLs de
 * retorno), TWITCH_CLIENT_ID/SECRET e KICK_CLIENT_ID/SECRET.
 */

const crypto = require('crypto');
const express = require('express');
const { Plateia, PLATAFORMAS } = require('./plateia');
const twitch = require('./twitch');
const kick = require('./kick');

const MS_VALIDADE_STATE = 10 * 60 * 1000;
const plataformas = { twitch, kick };

/** state -> { codigo, socketId, plataforma, verificador, expira } */
const pedidos = new Map();

function urlPublica(porta) {
  return (process.env.URL_PUBLICA || `http://localhost:${porta}`).replace(/\/+$/, '');
}

/** O que a tela precisa saber para mostrar os botoes. */
function disponiveis() {
  return { twitch: twitch.ativo(), kick: kick.ativo() };
}

function limparPedidosVencidos(agora = Date.now()) {
  for (const [state, p] of pedidos) if (p.expira < agora) pedidos.delete(state);
}

/** Pagina curtinha que a janela do login mostra no fim. */
function paginaDeVolta(titulo, texto, ok) {
  const seguro = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>${seguro(titulo)}</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0d0a1f;color:#f4f2ff;
font-family:system-ui,sans-serif;text-align:center;padding:16px}h1{font-size:1.4rem}p{color:#a79fc9}</style></head>
<body><main><h1>${ok ? '✅' : '⚠️'} ${seguro(titulo)}</h1><p>${seguro(texto)}</p></main>
${ok ? '<script>setTimeout(function(){window.close()},1500)</script>' : ''}</body></html>`;
}

/**
 * Pendura as rotas no Express e devolve o que o index precisa.
 * @param {{app:import('express').Express, io:import('socket.io').Server, salas:Map, porta:number|string}} opcoes
 */
function montar({ app, io, salas, porta }) {
  const base = () => urlPublica(porta);
  const redirectDe = (plataforma) => `${base()}/streamer/${plataforma}/volta`;

  function plateiaDa(sala) {
    if (!sala.plateia) {
      sala.plateia = new Plateia(sala, (evento, dados) => io.to(sala.codigo).emit(evento, dados));
    }
    return sala.plateia;
  }

  // 2. Da nossa rota para a tela de login da plataforma.
  app.get('/streamer/:plataforma/entrar', (req, res) => {
    const plataforma = req.params.plataforma;
    const modulo = plataformas[plataforma];
    const pedido = pedidos.get(String(req.query.state || ''));
    if (!modulo || !modulo.ativo() || !pedido || pedido.plataforma !== plataforma || pedido.expira < Date.now()) {
      return res.status(400).send(paginaDeVolta('Link vencido', 'Volte ao jogo e clique em conectar de novo.', false));
    }
    let url;
    if (plataforma === 'kick') {
      const pkce = kick.novoPkce();
      pedido.verificador = pkce.verificador;
      url = kick.urlDeLogin({ state: req.query.state, redirectUri: redirectDe('kick'), desafio: pkce.desafio });
    } else {
      url = twitch.urlDeLogin({ state: req.query.state, redirectUri: redirectDe('twitch') });
    }
    res.redirect(url);
  });

  // 3. A volta do login: confere, troca o code, liga o chat.
  app.get('/streamer/:plataforma/volta', async (req, res) => {
    const plataforma = req.params.plataforma;
    const modulo = plataformas[plataforma];
    const state = String(req.query.state || '');
    const pedido = pedidos.get(state);
    pedidos.delete(state);   // uso unico, deu certo ou nao
    const nome = PLATAFORMAS[plataforma] ? PLATAFORMAS[plataforma].nome : 'plataforma';

    if (!modulo || !pedido || pedido.plataforma !== plataforma || pedido.expira < Date.now()) {
      return res.status(400).send(paginaDeVolta('Link vencido', 'Volte ao jogo e clique em conectar de novo.', false));
    }
    if (req.query.error || !req.query.code) {
      return res.send(paginaDeVolta('Login cancelado', `O ${nome} nao foi conectado.`, false));
    }
    const sala = salas.get(pedido.codigo);
    if (!sala || !sala.ehLider(pedido.socketId)) {
      return res.status(400).send(paginaDeVolta('Sala nao encontrada', 'A sala fechou ou voce nao e mais o lider.', false));
    }

    try {
      const conta = await modulo.entrar({
        code: String(req.query.code), redirectUri: redirectDe(plataforma), verificador: pedido.verificador
      });
      const plateia = plateiaDa(sala);
      const avisar = ({ ok, erro, fim }) => {
        io.to(pedido.socketId).emit('plateia:aviso', { plataforma, ok, erro: erro || null });
        if (fim) plateia.desligar(plataforma);
      };
      const conexao = await modulo.conectar(conta, {
        aoMensagem: (msg) => plateia.receber(msg),
        aoStatus: avisar
      });
      // A sala pode ter fechado enquanto o login rolava.
      if (!salas.has(sala.codigo)) {
        conexao.fechar();
        return res.send(paginaDeVolta('Sala fechada', 'A sala acabou antes do login terminar.', false));
      }
      plateia.ligar(plataforma, conexao);
      res.send(paginaDeVolta(`${nome} conectado`, `O chat de ${conexao.canal} ja esta jogando. Pode fechar esta janela.`, true));
    } catch (erro) {
      console.error(`[streamer] ${plataforma}:`, erro.message);
      res.status(502).send(paginaDeVolta('Nao deu para conectar', erro.message, false));
    }
  });

  // O webhook do Kick: o corpo tem que chegar cru, senao a assinatura nao bate.
  app.post('/streamer/kick/webhook', express.raw({ type: '*/*', limit: '64kb' }), async (req, res) => {
    const status = await kick.receberWebhook(req.headers, req.body).catch(() => 500);
    res.status(status).end();
  });

  /** Os eventos de socket do modo streamer, para cada conexao. */
  function aoConectar(socket, salaDoSocket, responder) {
    socket.on('streamer:login', ({ plataforma } = {}, callback) => {
      const sala = salaDoSocket();
      if (!sala) return responder(callback, { erro: 'Voce nao esta em uma sala.' });
      if (!sala.ehLider(socket.id)) return responder(callback, { erro: 'So o lider conecta a live.' });
      const modulo = plataformas[plataforma];
      if (!modulo || !modulo.ativo()) return responder(callback, { erro: 'Essa plataforma nao esta configurada no servidor.' });

      limparPedidosVencidos();
      const state = crypto.randomBytes(24).toString('hex');
      pedidos.set(state, {
        codigo: sala.codigo, socketId: socket.id, plataforma, verificador: null,
        expira: Date.now() + MS_VALIDADE_STATE
      });
      responder(callback, { ok: true, url: `/streamer/${plataforma}/entrar?state=${state}` });
    });

    socket.on('streamer:desligar', ({ plataforma } = {}, callback) => {
      const sala = salaDoSocket();
      if (!sala || !sala.ehLider(socket.id)) return responder(callback, { erro: 'So o lider desliga a live.' });
      if (!sala.plateia || !sala.plateia.desligar(plataforma)) return responder(callback, { erro: 'Essa live nao estava ligada.' });
      responder(callback, { ok: true });
    });

    // Quem entra na sala (ou volta) recebe o placar da plateia na hora.
    socket.on('plateia:ver', (_dados, callback) => {
      const sala = salaDoSocket();
      responder(callback, sala && sala.plateia ? sala.plateia.publico() : null);
    });
  }

  /** O que a sala emite e interessa a plateia: fim de rodada e de partida. */
  function aoEventoDaSala(sala, evento, dados) {
    const plateia = sala.plateia;
    if (!plateia) return;
    if (evento === 'rodada:resultado') plateia.fecharRodada(dados && dados.resposta);
    else if (evento === 'jogo:fim') plateia.fimDaPartida();
  }

  return { aoConectar, aoEventoDaSala, disponiveis };
}

module.exports = { montar, disponiveis, paginaDeVolta, _pedidos: pedidos };
