'use strict';

const path = require('path');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const QRCode = require('qrcode');
const { Server } = require('socket.io');

const {
  Sala, CATEGORIAS, MODOS, FORMAS_RESPOSTA, FORMA_RESPOSTA_PADRAO, MAX_JOGADORES, MAX_TEXTO, gerarCodigo, indicePerguntas,
  categoriasEmJogo, perguntasEscolhidas, LIMITE_MUSICA_PADRAO, TOTAL_MUSICAS_PADRAO,
  MODOS_SORTEAVEIS, PERGUNTAS_ATE_SORTEIO, PERGUNTAS_ATE_SORTEIO_PADRAO, MIN_JOGADORES_EQUIPES,
  SEGUNDOS_SORTEIO, SEGUNDOS_SORTEIO_PADRAO, PROPORCOES_IMAGEM, PROPORCAO_IMAGEM_PADRAO,
  PROPORCOES_MUSICA, PROPORCAO_MUSICA_PADRAO,
  configDaBagunca, FAIXA_PADRAO, FAIXA_MIN_LARGURA, NIVEIS_FAIXA, TITULOS_FAIXA,
  faixaDe, naFaixa, tituloDaFaixa, QUAL_ESCALA_META
} = require('./sala');
const dificuldade = require('./dificuldade');
const usos = require('./usos');
const campeonatosGuardados = require('./campeonatos-guardados');
const acertosAlternativas = require('./acertos-alternativas');
const perfis = require('./perfis');
const insignias = require('./insignias');
const partidas = require('./partidas');
const senso = require('./senso');
const sugestoes = require('./sugestoes');
const estatisticas = require('./estatisticas');
const google = require('./google');
const banco = require('./banco');
const { origemDe } = require('./origem');
const { Campeonato, validarCriacao } = require('./campeonato');
const { NOTAS, VERSAO } = require('./notas');
const { CATEGORIAS_ESTILO } = require('./musicas');
const { GRUPOS } = require('./questions');

const PORTA = process.env.PORT || 3000;
const SEGUNDOS_PERMITIDOS = [15, 20, 30, 45];
// Alternativas: quantos segundos a pergunta fica sozinha antes das opcoes
// aparecerem. Zero e o de sempre, tudo junto.
const SEGUNDOS_ALTERNATIVAS = [0, 2, 3, 5, 8, 10];
const META_MIN = 20;
const META_MAX = 500;
// Por quanto tempo a musica toca, no maximo, e quantas musicas tem a partida
// dos modos musicais que acaba pelo numero delas.
const LIMITES_MUSICA = [15, 20, 30, 45, 60];
const TOTAIS_MUSICAS = [10, 15, 20, 30];
// Sala sem ninguem conectado nao morre na hora: quem caiu tem esse
// tempo para voltar e reencontrar o proprio placar.
const MS_ESPERANDO_VOLTA = 60 * 60 * 1000;
// A que nunca jogou so guarda as regras: espera o bastante para quem criou
// sair, trocar de nick e voltar pelo mesmo codigo.
const MS_ESPERANDO_NO_SAGUAO = 10 * 60 * 1000;
// Quantas salas uma rede lidera ao mesmo tempo. Um computador abrindo uma
// sala por aba enchia o saguao; a casa no mesmo wi-fi joga junta numa so.
const MAX_SALAS_POR_ORIGEM = 1;
// Partida do campeonato: espera os dois entrarem na sala ate este tempo, e
// comeca com quem estiver la.
const MS_ESPERA_PARTIDA = 20 * 1000;
const MS_ANTES_DA_PARTIDA = 3000;
// Campeonato que acabou (ou que ninguem comecou) sai da lista depois disto.
const MS_CAMPEONATO_ACABADO = 3 * 60 * 60 * 1000;
// O convite pode ir dias antes: o mesmo prazo de quem marca a hora.
const MS_CAMPEONATO_PARADO = 7 * 24 * 60 * 60 * 1000;
/** Campeonato em andamento sem ninguem conectado: recolhe depois de um dia. */
const MS_CAMPEONATO_ABANDONADO = 24 * 60 * 60 * 1000;
// Quantas abas uma rede mantem conectadas. Um campeonato presencial (64 pessoas
// no mesmo wi-fi, mais as telas) nao passa disso;
// um script abrindo conexoes para lotar as salas dos outros (20 vagas cada)
// e encher o chat de robos passava.
const MAX_CONEXOES_POR_ORIGEM = 100;

const app = express();
const servidor = http.createServer(app);
const io = new Server(servidor);

app.use(express.static(path.join(__dirname, '..', 'public')));

// O QR code da sala no presencial: a tela mostra, o celular aponta e cai no
// saguao com o codigo ja preenchido. So endereços deste proprio jogo.
app.get('/api/qr', async (req, res) => {
  const texto = String(req.query.texto || '');
  if (!texto || texto.length > 200 || !/^https?:\/\//.test(texto)) return res.status(400).end();
  try {
    const svg = await QRCode.toString(texto, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
    res.type('image/svg+xml').set('Cache-Control', 'public, max-age=86400').send(svg);
  } catch {
    res.status(500).end();
  }
});

// O cliente monta as telas de configuração a partir daqui.
app.get('/api/config', (_req, res) => {
  res.json({
    categorias: CATEGORIAS,
    // Os titulos que separam as categorias na tela (cada uma diz o `grupo` dela).
    grupos: GRUPOS.map(({ id, nome, icone }) => ({ id, nome, icone })),
    // Os estilos de musica: a categoria que a pergunta de musica mostra, com nota e insignia proprias.
    estilos: CATEGORIAS_ESTILO,
    // Todas as insignias (as categorias, os estilos e a do Veni), para o placar desenhar o icone.
    insignias: insignias.CATEGORIAS,
    modos: MODOS,
    // Modo Tempo (e as rodadas dele na Bagunca): escrever ou clicar numa alternativa.
    formasResposta: FORMAS_RESPOSTA,
    formaRespostaPadrao: FORMA_RESPOSTA_PADRAO,
    maxJogadores: MAX_JOGADORES,
    maxTexto: MAX_TEXTO,
    segundosPermitidos: SEGUNDOS_PERMITIDOS,
    segundosAlternativas: SEGUNDOS_ALTERNATIVAS,
    // Quanto das perguntas e de imagem e quanto e de texto.
    proporcoesImagem: PROPORCOES_IMAGEM.map(({ id, nome }) => ({ id, nome })),
    proporcaoImagemPadrao: PROPORCAO_IMAGEM_PADRAO,
    // E quanto e de musica.
    proporcoesMusica: PROPORCOES_MUSICA.map(({ id, nome }) => ({ id, nome })),
    proporcaoMusicaPadrao: PROPORCAO_MUSICA_PADRAO,
    limitesMusica: LIMITES_MUSICA,
    limiteMusicaPadrao: LIMITE_MUSICA_PADRAO,
    totaisMusicas: TOTAIS_MUSICAS,
    totalMusicasPadrao: TOTAL_MUSICAS_PADRAO,
    // Bagunca: o que a roleta pode sortear e quantas perguntas entre um sorteio e outro.
    bagunca: {
      modos: MODOS_SORTEAVEIS,
      perguntas: PERGUNTAS_ATE_SORTEIO,
      perguntasPadrao: PERGUNTAS_ATE_SORTEIO_PADRAO,
      // Quanto tempo a regra do modo sorteado fica na tela.
      segundos: SEGUNDOS_SORTEIO,
      segundosPadrao: SEGUNDOS_SORTEIO_PADRAO,
      minEquipes: MIN_JOGADORES_EQUIPES
    },
    // Modo Tempo: a faixa de dificuldade das perguntas e o titulo de cada uma.
    faixa: {
      padrao: FAIXA_PADRAO,
      minLargura: FAIXA_MIN_LARGURA,
      niveis: NIVEIS_FAIXA,
      titulos: TITULOS_FAIXA
    },
    // Na sala de Qual e a musica cada acerto vale ate 1000: a meta vai vezes `escalaQual`.
    meta: { min: META_MIN, max: META_MAX, escalaQual: QUAL_ESCALA_META },
    niveis: dificuldade.NIVEIS,
    versao: VERSAO,
    notas: NOTAS,
    // A aba de sugestoes: o formato de pergunta de cada modo.
    sugestoes: { formatos: sugestoes.FORMATOS, modos: sugestoes.MODOS_SUGESTAO },
    // O ID do cliente do Google nao e segredo: o botao precisa dele na pagina.
    googleClientId: google.ativo() ? google.CLIENT_ID : null
  });
});

// Dificuldade aprendida de cada pergunta, da mais difícil para a mais fácil.
app.get('/api/dificuldades', (_req, res) => {
  // `usos` e o contador do rodizio do sorteio, que anda toda vez que a
  // pergunta entra; `vezes` so conta as rodadas que alimentam a dificuldade.
  res.json(dificuldade.resumo(indicePerguntas())
    .map((linha) => ({ ...linha, usos: usos.usosDe(linha.id) })));
});

// A aba Estatisticas: quantas vezes cada pergunta caiu, o acerto e o tempo
// do acerto, com filtro, busca, ordem e paginas. Sem as respostas.
let indiceDasPerguntas = null;
app.get('/api/estatisticas', (req, res) => {
  indiceDasPerguntas = indiceDasPerguntas || indicePerguntas();
  res.json(estatisticas.consultar(indiceDasPerguntas, req.query));
});

// O que o Senso Comum ja tem: quantas pessoas responderam cada pergunta do
// Maria vai com as outras, e quais ja dao quadro. Sem as respostas.
app.get('/api/senso', (_req, res) => {
  const perguntas = senso.resumo();
  res.json({ minimo: senso.MIN_PESSOAS_SENSO, prontas: perguntas.filter((p) => p.pronta).length, perguntas });
});

// O mesmo, COM o quadro inteiro de cada pergunta (as respostas e as
// porcentagens). As respostas sao o jogo, entao a rota so abre com a chave
// no cabecalho `x-chave`. O repositorio e publico: aqui fica so o SHA-256
// da chave, e a chave mora no .env do PC do dono (fora do git).
// A mesma chave abre a aprovacao das sugestoes (/sugestoes.html). Os testes
// trocam o hash por CHAVE_DONO_SHA256, para nao precisar da chave de verdade.
const HASH_CHAVE_DONO = Buffer.from(/^[0-9a-f]{64}$/.test(process.env.CHAVE_DONO_SHA256 || '')
  ? process.env.CHAVE_DONO_SHA256
  : '0300325afabdc312404628624a7367ab362a10ae085b1bf40931af0340230aa5', 'hex');
function temChaveDoDono(req) {
  const chave = String(req.get('x-chave') || '');
  const hash = crypto.createHash('sha256').update(chave).digest();
  return Boolean(chave) && crypto.timingSafeEqual(hash, HASH_CHAVE_DONO);
}

// O dono do jogo e quem cria campeonato. O repositorio e publico, entao aqui
// fica o SHA-256 do e-mail da conta do Google (que o login confere na hora).
// CAMPEONATO_LIVRE=1 deixa qualquer um criar: so para testar no PC.
const HASH_EMAIL_DONO = /^[0-9a-f]{64}$/.test(process.env.DONO_EMAIL_SHA256 || '')
  ? process.env.DONO_EMAIL_SHA256
  : '3c05f62df18a79f1ff6cf8dd5efb1a464b2c048dd8a845598c1cedb57028a96a';
const ehEmailDoDono = (email) => Boolean(email)
  && crypto.createHash('sha256').update(email).digest('hex') === HASH_EMAIL_DONO;
const podeCriarCampeonato = (cliente) => process.env.CAMPEONATO_LIVRE === '1' || perfis.ehDono(cliente);

app.get('/api/senso/completo', (req, res) => {
  if (!temChaveDoDono(req)) return res.status(404).end();   // para quem nao tem a chave, a rota nem existe
  res.json(senso.resumo().map((p) => ({
    ...p,
    quadro: senso.quadroDaPergunta(p.pergunta).map((r) => ({ texto: r.texto, porcento: r.porcento, pontos: r.pontos }))
  })));
});

/* ------------------------------- Sugestoes ------------------------------- */

// Quem joga sugere uma pergunta; ela espera a aprovacao do dono. A imagem vem
// reduzida pelo navegador, mas ainda e o que pesa: daí o limite de 1 MB.
const corpoDaSugestao = express.json({ limit: '1mb' });
// A categoria vem como 'futebol' ou, com a parte, 'esportes:nba'.
const categoriasValidas = new Set(CATEGORIAS.filter((c) => c.id !== 'ouvir')
  .flatMap((c) => [c.id, ...(c.subs || []).map((s) => `${c.id}:${s.id}`)]));

app.post('/api/sugestoes', corpoDaSugestao, async (req, res) => {
  const { sugestao, erro } = sugestoes.validar(req.body, categoriasValidas);
  if (erro) return res.status(400).json({ erro });
  const origem = origemDe({ headers: req.headers, address: req.socket.remoteAddress });
  if (!sugestoes.podeEnviar(origem)) {
    return res.status(429).json({ erro: 'Muitas sugestoes seguidas. Tente de novo daqui a pouco.' });
  }
  try {
    const id = await sugestoes.guardar(sugestao);
    res.json({ ok: true, id });
  } catch (falha) {
    console.warn('Nao consegui gravar a sugestao:', falha.message);
    res.status(503).json({ erro: 'Nao deu para guardar agora. Tente de novo daqui a pouco.' });
  }
});

// A fila do dono: so com a chave. Para quem nao tem, a rota nem existe.
app.get('/api/sugestoes', async (req, res) => {
  if (!temChaveDoDono(req)) return res.status(404).end();
  try {
    const [lista, contagem] = await Promise.all([
      sugestoes.listar(String(req.query.estado || 'pendente')),
      sugestoes.contagem()
    ]);
    res.json({ contagem, sugestoes: lista });
  } catch (falha) {
    res.status(503).json({ erro: falha.message });
  }
});

app.post('/api/sugestoes/:id', express.json(), async (req, res) => {
  if (!temChaveDoDono(req)) return res.status(404).end();
  try {
    const ok = await sugestoes.decidir(Number(req.params.id), req.body && req.body.estado);
    if (!ok) return res.status(400).json({ erro: 'Sugestao ou estado invalido.' });
    res.json({ ok: true });
  } catch (falha) {
    res.status(503).json({ erro: falha.message });
  }
});

// O registro das partidas: so com a chave do dono (sem ela, a rota nem existe).
app.get('/api/partidas', async (req, res) => {
  if (!temChaveDoDono(req)) return res.status(404).end();
  try {
    res.json(await partidas.listar({ pagina: req.query.pagina, soAviso: req.query.aviso === '1' }));
  } catch (falha) {
    res.status(503).json({ erro: falha.message });
  }
});

app.get('/api/partidas/:id', async (req, res) => {
  if (!temChaveDoDono(req)) return res.status(404).end();
  try {
    const partida = await partidas.ver(req.params.id);
    if (!partida) return res.status(404).json({ erro: 'Partida nao encontrada.' });
    res.json(partida);
  } catch (falha) {
    res.status(503).json({ erro: falha.message });
  }
});

// As insignias: o dono de cada categoria e os 3 melhores em aproveitamento
// (com 10 rodadas ou mais na categoria).
app.get('/api/insignias', (_req, res) => {
  res.json({ minimoRodadas: insignias.MIN_RODADAS, categorias: insignias.quadro() });
});

/** O perfil com as insignias que a pessoa tem agora. */
function perfilCompleto(cliente) {
  return { ...perfis.verPerfil(cliente), insignias: insignias.verDoCliente(cliente) };
}

// Os que mais venceram, de todas as salas e de sempre.
app.get('/api/melhores', (_req, res) => {
  res.json({ jogadores: perfis.melhores(10) });
});

// Salas que ainda aceitam gente, para o saguao listar e a pessoa entrar sem
// precisar que alguem dite o codigo.
app.get('/api/salas', (_req, res) => {
  const abertas = [];
  for (const sala of salas.values()) {
    if (sala.vazia) continue;
    // Partida de campeonato nao e para quem passa: so os dois (ou os inscritos) entram.
    if (sala.campeonato) continue;
    // Partida rolando tambem entra na lista: da para cair e voltar, e quem
    // chega no meio comeca a valer na proxima rodada. O `estado` vai junto
    // para o saguao dizer o que e o que.
    if (sala.jogadores.size >= MAX_JOGADORES) continue;

    const lider = [...sala.jogadores.values()].find((j) => j.lider);
    const modo = MODOS.find((m) => m.id === sala.config.modo);
    // Modo Tempo fora do Normal: o titulo vai junto ("Primata"), porque muda a partida.
    const titulo = sala.config.faixa ? tituloDaFaixa(sala.config.faixa) : null;
    abertas.push({
      codigo: sala.codigo,
      lider: lider ? lider.nickname : '',
      avatar: lider ? lider.avatar : '',
      jogadores: sala.jogadores.size,
      max: MAX_JOGADORES,
      modo: modo ? modo.nome : sala.config.modo,
      icone: modo ? modo.icone : '',
      titulo: titulo && titulo.id !== 'normal' ? titulo.nome : '',
      alternativas: sala.config.resposta === 'alternativas',
      estado: sala.estado
    });
  }
  // Sala mais cheia primeiro: e onde a partida comeca antes.
  abertas.sort((a, b) => b.jogadores - a.jogadores);
  res.json(abertas);
});

// Os campeonatos que ainda nao acabaram, para a tela do competitivo listar.
app.get('/api/campeonatos', (_req, res) => {
  const lista = [...campeonatos.values()]
    .filter((c) => c.estado !== 'cancelado')
    .map((c) => c.resumo())
    .sort((a, b) => (a.estado === 'fim') - (b.estado === 'fim'));
  res.json(lista);
});

/** @type {Map<string, Sala>} */
const salas = new Map();
/** @type {Map<string, Campeonato>} */
const campeonatos = new Map();

function criarSala(config) {
  let codigo;
  do {
    codigo = gerarCodigo();
  } while (salas.has(codigo));

  const sala = new Sala(
    codigo,
    config,
    (evento, dados) => {
      io.to(codigo).emit(evento, dados);
      // Partida de campeonato rolando: o placar ao vivo da chave acompanha.
      if (sala.campeonato && EVENTOS_DE_PONTOS.has(evento)) publicarCampeonatoLogo(sala.campeonato);
      // Partida de campeonato: o fim dela anda a chave.
      if (evento === 'jogo:fim' && sala.campeonato) {
        // Quem saiu no meio aparece no placar da tela, mas nao disputa a chave.
        const placar = (dados.placar || []).filter((l) => !l.saiu).map((l) => ({
          cliente: (sala.jogadores.get(l.id) || {}).cliente || null,
          pontos: l.pontos
        }));
        sala.campeonato.fimDaSala(codigo, placar);
      }
    },
    // Cada socket é dono de uma sala com o próprio id, então dá para falar com
    // uma pessoa só — é assim que a pergunta do Presente Grego chega apenas a
    // quem está leiloando.
    (jogadorId, evento, dados) => {
      const jogador = sala.jogadores.get(jogadorId);
      if (jogador) io.to(jogador.conexao).emit(evento, dados);
    }
  );
  // A sala precisa saber quem ainda esta de pe para reconhecer a cadeira de
  // quem caiu e o servidor ainda nao percebeu.
  sala.estaOnline = (socketId) => io.sockets.sockets.has(socketId);

  salas.set(codigo, sala);
  return sala;
}

/**
 * Anota desde quando a sala esta vazia. Ela nao morre na hora: quem saiu pode
 * voltar pelo mesmo codigo. Quem recolhe e a varredura: a que nunca jogou
 * depois de `MS_ESPERANDO_NO_SAGUAO`, a que tem placar ou cadeira guardada
 * depois de `MS_ESPERANDO_VOLTA`.
 */
function marcarSeVazia(sala) {
  // A sala da partida do campeonato e o campeonato quem fecha.
  if (sala.campeonato) return;
  if (!sala.vazia) {
    sala.vaziaDesde = null;
    return;
  }
  if (!sala.vaziaDesde) sala.vaziaDesde = Date.now();
}

/** Ninguem sentado e nenhuma partida jogada: nao ha placar para guardar. */
const nuncaJogou = (sala) => sala.jogadores.size === 0 && sala.rodada === 0 && sala.estado === 'lobby';

/** Quem abre outra sala desistiu da que deixou vazia: elas nao se acumulam. */
function fecharVaziasDe(origem) {
  if (!origem) return;
  for (const [codigo, sala] of salas) {
    if (sala.origem !== origem || sala.campeonato || !nuncaJogou(sala)) continue;
    sala.destruir();
    salas.delete(codigo);
  }
}

function publicarEstado(sala) {
  io.to(sala.codigo).emit('sala:estado', sala.estadoPublico());
}

/**
 * Quantas salas com gente dentro tem como lider alguem desta rede. Conta o
 * lider, nao quem criou: quem sai passa a coroa adiante, e a sala deixa de
 * ser dele.
 */
function salasLideradasPor(origem) {
  if (!origem) return 0;
  let total = 0;
  for (const sala of salas.values()) {
    const lider = [...sala.jogadores.values()].find((j) => j.lider);
    const conexao = lider && io.sockets.sockets.get(lider.conexao);
    if (conexao && conexao.data.origem === origem) total++;
  }
  return total;
}

/* ------------------------------- Campeonatos ------------------------------- */

const salaDoCampeonato = (codigo) => `camp:${codigo}`;

/** O que cada pessoa ve do campeonato: o estado e quem ela e nele. */
function visaoDoCampeonato(camp, socket) {
  const cliente = socket.data.cliente;
  const eu = camp.participanteDe(cliente);
  const souDono = Boolean(cliente) && (cliente === camp.dono || perfis.ehDono(cliente));
  return {
    ...camp.publico(),
    eu: eu ? eu.id : null,
    souDono,
    // Presencial: este aparelho e a tela do campeonato.
    souTela: Boolean(camp.presencial && cliente && cliente === camp.telaCliente),
    // Presencial: os aparelhos abertos no campeonato que nao jogam, para o dono escolher a tela.
    aparelhos: camp.presencial && souDono ? aparelhosDoCampeonato(camp) : null
  };
}

/** Os aparelhos abertos no campeonato sem inscricao: um deles pode ser a tela. */
function aparelhosDoCampeonato(camp) {
  const vistos = new Map();
  for (const s of io.sockets.sockets.values()) {
    const cliente = s.data.cliente;
    if (s.data.campeonato !== camp.codigo || !cliente || camp.participanteDe(cliente)) continue;
    vistos.set(cliente, { cliente, nome: s.data.nomeAparelho || 'Aparelho sem nome', tela: cliente === camp.telaCliente });
  }
  return [...vistos.values()];
}

/**
 * Campeonato presencial: a tela assiste a partida que esta rolando, sozinha.
 * Os jogadores respondem pelo celular.
 */
function levarTelaParaPartida(camp) {
  if (!camp.presencial || !camp.telaCliente) return;
  // O presencial e so no Tradicional: a partida e a geral.
  const alvo = camp.geral && camp.geral.estado === 'jogando' ? camp.geral : null;
  const sala = alvo && alvo.sala ? salas.get(alvo.sala) : null;
  if (!sala) return;
  for (const s of io.sockets.sockets.values()) {
    if (s.data.campeonato !== camp.codigo || s.data.cliente !== camp.telaCliente) continue;
    if (s.data.codigo || s.data.assistindo === sala.codigo) continue;
    if (s.data.assistindo) {
      const antiga = salas.get(s.data.assistindo);
      if (antiga && antiga.plateia) antiga.plateia.delete(s.id);
      s.leave(s.data.assistindo);
    }
    s.join(sala.codigo);
    s.data.assistindo = sala.codigo;
    if (!sala.plateia) sala.plateia = new Set();
    sala.plateia.add(s.id);
    s.emit('camp:tela', { codigo: sala.codigo, sala: sala.estadoPublico(), reprise: sala.reprise() });
  }
}

/** Os eventos da sala que mexem nos pontos (o placar ao vivo da chave ouve estes). */
const EVENTOS_DE_PONTOS = new Set(['rodada:acertou', 'rodada:resultado']);

/**
 * Publica o campeonato daqui a pouco, juntando os pontos que chegam em rajada
 * (varios acertos na mesma rodada) num envio so.
 */
function publicarCampeonatoLogo(camp) {
  if (camp.publicarLogo) return;
  camp.publicarLogo = setTimeout(() => {
    camp.publicarLogo = null;
    if (campeonatos.get(camp.codigo) === camp) publicarCampeonato(camp);
  }, 400);
  if (camp.publicarLogo.unref) camp.publicarLogo.unref();
}

function publicarCampeonato(camp) {
  campeonatosGuardados.marcar(camp.codigo);
  for (const s of io.sockets.sockets.values()) {
    if (s.data.campeonato === camp.codigo) s.emit('camp:estado', visaoDoCampeonato(camp, s));
  }
}

/** Tira o socket da sala em que estiver (a partida anterior, que ainda mostra o podio). */
function tirarDaSala(s) {
  const sala = s.data.codigo ? salas.get(s.data.codigo) : null;
  if (!sala) return;
  sala.sair(s.data.jogadorId);
  s.leave(sala.codigo);
  s.data.codigo = null;
  marcarSeVazia(sala);
  if (salas.has(sala.codigo)) publicarEstado(sala);
}

/**
 * Liga o socket ao jogador que ele e na sala. O id do jogador fica o mesmo de
 * antes da queda; o socket velho, se ainda parece vivo, sai da sala.
 */
function sentar(s, sala, jogador, conexaoAntiga = null) {
  const velho = conexaoAntiga && conexaoAntiga !== s.id && io.sockets.sockets.get(conexaoAntiga);
  if (velho && velho.data.codigo === sala.codigo) {
    velho.leave(sala.codigo);
    velho.data.codigo = null;
    velho.data.jogadorId = null;
  }
  s.join(sala.codigo);
  s.data.codigo = sala.codigo;
  s.data.jogadorId = jogador.id;
  sala.vaziaDesde = null;
}

/** Senta o participante na sala da partida dele, se estiver online. */
function colocarNaSala(sala, participante) {
  const s = participante.socketId && io.sockets.sockets.get(participante.socketId);
  if (!s) return;
  if (s.data.codigo && s.data.codigo !== sala.codigo) tirarDaSala(s);
  if (s.data.codigo === sala.codigo) return;
  const { jogador, erro, conexaoAntiga } = sala.entrar(s.id, participante.nickname, participante.cliente);
  if (erro) return;
  sentar(s, sala, jogador, conexaoAntiga);
  s.emit('camp:partida', { codigo: sala.codigo, eu: { ...jogador, tela: sala.ehTela(jogador.id) }, sala: sala.estadoPublico() });
}

/**
 * Comeca a partida do campeonato quando todos os jogadores dela estao na
 * sala — ou, passado MS_ESPERA_PARTIDA, com quem estiver. Quem chegar depois
 * entra no meio (e o dono pode dar W.O.).
 */
function comecarPartidaQuandoDer(sala, clientes, desde = Date.now()) {
  if (!salas.has(sala.codigo) || sala.estado !== 'lobby') return;
  const dentro = new Set([...sala.jogadores.values()].filter((j) => j.online).map((j) => j.cliente));
  const todos = clientes.every((c) => dentro.has(c));
  const esgotou = Date.now() - desde >= MS_ESPERA_PARTIDA;
  if ((todos || esgotou) && sala.jogam.size > 0) {
    if (!sala.iniciar().erro) publicarEstado(sala);
    return;
  }
  setTimeout(() => comecarPartidaQuandoDer(sala, clientes, desde), 1000).unref();
}

const ganchosDoCampeonato = {
  publicar: publicarCampeonato,

  // O podio vai para o perfil: 1o, 2o e 3o levam a medalha do campeonato.
  acabou(camp) {
    for (const p of camp.medalhas()) {
      perfis.darMedalha(p.cliente, p.nickname, {
        campeonato: camp.codigo, nome: camp.nome, tipo: camp.tipo, tema: camp.tema,
        posicao: p.posicao, inscritos: camp.participantes.size, quando: camp.acabouEm
      });
    }
  },

  abrirSala(camp, alvo, { config: cru, semTempo, porTempo, porReta }, jogadores) {
    let validacao = validarConfig(cru);
    if (validacao.erro) {
      // Nao devia acontecer (os bans so tiram o que existe), mas a partida nao pode travar.
      console.warn(`Campeonato ${camp.codigo}: configuracao recusada (${validacao.erro}), vai o Modo Tempo.`);
      validacao = validarConfig({ ...cru, modo: 'tempo', categorias: CATEGORIAS.map((c) => c.id), fora: [] });
    }
    // So alternativas: a Bagunca dos dois modos de clicar paga na escala deles.
    const reta = Boolean(porReta) && validacao.config.modo === 'bagunca';
    const sala = criarSala({
      ...validacao.config,
      ...(reta ? { porReta: true, metaPontos: validacao.config.metaPontos * QUAL_ESCALA_META } : {}),
      semTempo: Boolean(semTempo),
      porTempo: Boolean(porTempo),
      // Presencial: o jogo aparece na tela do campeonato e os celulares viram controle.
      presencial: Boolean(camp.presencial),
      competitivo: { campeonato: camp.codigo, nome: camp.nome, tipo: camp.tipo, partida: alvo.id }
    });
    sala.campeonato = camp;
    for (const j of jogadores) colocarNaSala(sala, j);
    publicarEstado(sala);
    // Depois que o campeonato anota o codigo desta sala na partida.
    setImmediate(() => levarTelaParaPartida(camp));
    const clientes = jogadores.map((j) => j.cliente);
    setTimeout(() => comecarPartidaQuandoDer(sala, clientes), MS_ANTES_DA_PARTIDA).unref();
    return sala.codigo;
  },

  // Os pontos de agora da partida, para o placar ao vivo da chave.
  placarAoVivo(codigo) {
    const sala = salas.get(codigo);
    if (!sala) return null;
    // Quem caiu no meio ainda tem os pontos guardados na sala, para a volta.
    return [...sala.jogadores.values(), ...sala.desligados.values()]
      .map((j) => ({ cliente: j.cliente, pontos: j.pontos }));
  },

  fecharSala(codigo) {
    const sala = salas.get(codigo);
    if (!sala) return;
    for (const { conexao } of [...sala.jogadores.values()]) {
      const s = io.sockets.sockets.get(conexao);
      if (!s) continue;
      s.leave(codigo);
      s.data.codigo = null;
      s.emit('camp:voltar', { campeonato: sala.campeonato ? sala.campeonato.codigo : null });
    }
    // Quem so assistia tambem volta para a chave.
    for (const id of sala.plateia || []) {
      const s = io.sockets.sockets.get(id);
      if (!s) continue;
      s.leave(codigo);
      s.data.assistindo = null;
      s.emit('camp:voltar', { campeonato: sala.campeonato ? sala.campeonato.codigo : null });
    }
    sala.destruir();
    salas.delete(codigo);
  }
};

/* --------------------------- Validação de entrada --------------------------- */

function limparNickname(valor) {
  if (typeof valor !== 'string') return null;
  const limpo = valor.replace(/\s+/g, ' ').trim().slice(0, 16);
  return limpo.length >= 2 ? limpo : null;
}

function limparCodigo(valor) {
  if (typeof valor !== 'string') return null;
  const limpo = valor.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
  return limpo.length === 4 ? limpo : null;
}

/** Nunca confia na configuração vinda do cliente. */
function validarConfig(bruta) {
  if (!bruta || typeof bruta !== 'object') return { erro: 'Configuração inválida.' };

  const modo = MODOS.find((m) => m.id === bruta.modo && m.disponivel);
  if (!modo) return { erro: 'Esse modo de jogo ainda não está disponível.' };

  // Os modos musicais só tocam música, venha o que vier marcado.
  const idsValidos = new Set(CATEGORIAS.map((c) => c.id));
  // E os que nem usam pergunta (Eu te conheço) não levam categoria nenhuma.
  const categorias = modo.musical
    ? ['ouvir']
    : modo.semCategorias
      ? []
      : Array.isArray(bruta.categorias)
      ? [...new Set(bruta.categorias.filter((id) => idsValidos.has(id)))]
      : [];
  // Partes vêm como 'categoria:parte' e só valem as que existem de fato.
  // `fora`: partes desmarcadas de uma categoria marcada (saem só elas).
  // `subs`: partes marcadas de uma categoria desmarcada (entram só elas).
  const partesValidas = new Set();
  for (const categoria of CATEGORIAS) {
    for (const sub of categoria.subs || []) partesValidas.add(`${categoria.id}:${sub.id}`);
  }
  const partes = (lista, daMarcada) => (Array.isArray(lista)
    ? [...new Set(lista.filter((s) => partesValidas.has(s)
        && categorias.includes(String(s).split(':')[0]) === daMarcada))]
    : []);
  const fora = modo.musical ? [] : partes(bruta.fora, true);
  const subs = modo.musical ? [] : partes(bruta.subs, false);

  // Modo Tempo: de que faixa de dificuldade saem as perguntas.
  const faixa = modo.id === 'tempo' ? faixaDe(bruta.faixa) : null;

  // Modo Tempo e Bagunca (nas rodadas de Modo Tempo): escrever ou escolher
  // uma de quatro alternativas.
  const aceitaForma = modo.id === 'tempo' || modo.bagunca;
  const resposta = aceitaForma && FORMAS_RESPOSTA.some((f) => f.id === bruta.resposta)
    ? bruta.resposta : FORMA_RESPOSTA_PADRAO;

  // Categoria marcada com todas as partes desmarcadas pode ficar sem nada
  // (Marcas só tem perguntas dentro das partes).
  const escolha = { categorias, subs, fora };
  const comPerguntas = categoriasEmJogo(escolha)
    .filter((id) => perguntasEscolhidas(escolha, id).length > 0);
  if (comPerguntas.length === 0 && !modo.semCategorias) return { erro: 'Escolha pelo menos uma categoria.' };
  // Faixa estreita sobre uma parte pequena também pode não deixar nada.
  if (faixa && !comPerguntas.some((id) => naFaixa(id, perguntasEscolhidas(escolha, id), faixa).length > 0)) {
    return { erro: 'Nenhuma pergunta nessa faixa: marque mais categorias ou alargue a faixa.' };
  }

  // Partida pelo número de músicas só existe nos modos musicais; nos outros
  // quem decide é sempre a meta de pontos.
  const fimPor = modo.musical && bruta.fimPor === 'musicas' ? 'musicas' : 'pontos';
  const total = Number(bruta.totalMusicas);
  const totalMusicas = TOTAIS_MUSICAS.includes(total) ? total : TOTAL_MUSICAS_PADRAO;

  const metaPontos = Number(bruta.metaPontos);
  if (fimPor === 'pontos'
      && (!Number.isInteger(metaPontos) || metaPontos < META_MIN || metaPontos > META_MAX)) {
    return { erro: `A meta deve ser um número entre ${META_MIN} e ${META_MAX}.` };
  }

  // Alternativas: a pergunta sai antes, e as opcoes depois desse tanto.
  const atraso = Number(bruta.segundosAlternativas);
  const segundosAlternativas = resposta === 'alternativas' && SEGUNDOS_ALTERNATIVAS.includes(atraso) ? atraso : 0;

  const segundos = Number(bruta.segundosPorPergunta);
  const segundosPorPergunta = SEGUNDOS_PERMITIDOS.includes(segundos) ? segundos : 20;

  const proporcaoImagem = PROPORCOES_IMAGEM.some((p) => p.id === bruta.proporcaoImagem)
    ? bruta.proporcaoImagem : PROPORCAO_IMAGEM_PADRAO;

  // Quanto de musica: so no Modo Tempo e na Bagunca (nas rodadas de Modo Tempo).
  const proporcaoMusica = aceitaForma && PROPORCOES_MUSICA.some((p) => p.id === bruta.proporcaoMusica)
    ? bruta.proporcaoMusica : PROPORCAO_MUSICA_PADRAO;
  if (proporcaoMusica === 'sem-musica' && comPerguntas.every((id) => id === 'ouvir')) {
    return { erro: 'So Ouvir musicas esta marcada: marque outra categoria ou tire o "Sem musica".' };
  }

  // Jogo presencial: o lider vira a tela da sala e os outros jogam pelo celular.
  const presencial = bruta.presencial === true;

  const limite = Number(bruta.limiteMusica);
  const limiteMusica = LIMITES_MUSICA.includes(limite) ? limite : LIMITE_MUSICA_PADRAO;

  // Bagunca: quantas perguntas ate o sorteio e quais modos entram nele.
  const bagunca = modo.bagunca ? configDaBagunca(bruta) : {};
  if (bagunca.erro) return { erro: bagunca.erro };

  // No Qual e a musica e no Modo Tempo por alternativas cada acerto vale ate
  // 1000, e nao 10: a meta escolhida (60, 120...) vai na mesma escala. Na
  // Bagunca nao: la toda rodada vale ate 10.
  const porReta = modo.id === 'qual-musica' || (modo.id === 'tempo' && resposta === 'alternativas');
  const escala = porReta ? QUAL_ESCALA_META : 1;

  return {
    config: {
      categorias, subs, fora, modo: modo.id,
      metaPontos: (Number.isInteger(metaPontos) ? metaPontos : 120) * escala,
      segundosPorPergunta, limiteMusica, fimPor, totalMusicas, proporcaoImagem, proporcaoMusica, presencial, resposta, segundosAlternativas,
      ...(faixa ? { faixa } : {}),
      ...bagunca
    }
  };
}

/* -------------------------------- Socket.IO -------------------------------- */

/** Quantas abas desta rede estao conectadas agora. */
function conexoesDe(origem) {
  let total = 0;
  for (const outro of io.sockets.sockets.values()) {
    if (outro.data.origem === origem) total++;
  }
  return total;
}

// A porta: de que rede veio a aba, e se essa rede ainda tem vaga. Recusada
// aqui, a aba nao tenta de novo sozinha — o cliente mostra o aviso.
io.use((socket, next) => {
  socket.data.origem = origemDe(socket.handshake);
  if (socket.data.origem && conexoesDe(socket.data.origem) >= MAX_CONEXOES_POR_ORIGEM) {
    return next(new Error('Muitas abas abertas nesta rede. Feche algumas e recarregue a página.'));
  }
  next();
});

io.on('connection', (socket) => {
  // Cada socket participa de no máximo uma sala.
  socket.data.codigo = null;

  // Quem este socket e na sala: o id do jogador sobrevive a troca de socket.
  const meuId = () => socket.data.jogadorId || socket.id;
  const salaDoSocket = () => (socket.data.codigo ? salas.get(socket.data.codigo) : null);

  function responder(callback, payload) {
    if (typeof callback === 'function') callback(payload);
  }

  /** A carteirinha que a aba manda: so serve para reconhecer a mesma aba. */
  function limparCliente(valor) {
    if (typeof valor !== 'string') return null;
    const limpo = valor.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 40);
    return limpo.length >= 8 ? limpo : null;
  }

  socket.on('sala:criar', ({ nickname, config, cliente } = {}, callback) => {
    const nome = limparNickname(nickname);
    if (!nome) return responder(callback, { erro: 'Escolha um nickname de 2 a 16 caracteres.' });
    if (salaDoSocket()) return responder(callback, { erro: 'Você já está em uma sala.' });
    if (salasLideradasPor(socket.data.origem) >= MAX_SALAS_POR_ORIGEM) {
      return responder(callback, {
        erro: 'Já tem uma sala aberta nesta rede, em outra aba ou outro aparelho. Entre nela pela lista do saguão, ou saia dela antes de criar outra.'
      });
    }

    const validacao = validarConfig(config);
    if (validacao.erro) return responder(callback, { erro: validacao.erro });

    fecharVaziasDe(socket.data.origem);
    const sala = criarSala(validacao.config);
    sala.origem = socket.data.origem;
    // A carteirinha vai desde a criacao: quem abre a sala tambem cai da
    // internet, e sem ela o dono voltaria como "Ana (2)".
    const { jogador, erro, conexaoAntiga } = sala.entrar(socket.id, nome, limparCliente(cliente));
    if (erro) {
      marcarSeVazia(sala);
      return responder(callback, { erro });
    }

    sentar(socket, sala, jogador, conexaoAntiga);

    responder(callback, { ok: true, codigo: sala.codigo, eu: { ...jogador, tela: sala.ehTela(jogador.id) }, sala: sala.estadoPublico() });
    publicarEstado(sala);
  });

  socket.on('sala:entrar', ({ nickname, codigo, cliente } = {}, callback) => {
    const nome = limparNickname(nickname);
    if (!nome) return responder(callback, { erro: 'Escolha um nickname de 2 a 16 caracteres.' });

    const cod = limparCodigo(codigo);
    if (!cod) return responder(callback, { erro: 'O código da sala tem 4 caracteres.' });
    if (salaDoSocket()) return responder(callback, { erro: 'Você já está em uma sala.' });

    const sala = salas.get(cod);
    if (!sala) return responder(callback, { erro: 'Não encontramos nenhuma sala com esse código.' });

    // Sala de partida do campeonato: so quem joga aquela partida, com o nome da inscricao.
    let nomeNaSala = nome;
    let iconeNaSala = null;
    if (sala.campeonato) {
      const camp = sala.campeonato;
      const alvo = camp.salas.get(sala.codigo);
      const participante = camp.participanteDe(limparCliente(cliente));
      if (!alvo || !participante || !camp.jogadoresDe(alvo).includes(participante.id)) {
        return responder(callback, { erro: 'Essa sala e de uma partida do campeonato.' });
      }
      nomeNaSala = participante.nickname;
      iconeNaSala = participante.avatar;
    }

    const { jogador, erro, voltou, conexaoAntiga } = sala.entrar(socket.id, nomeNaSala, limparCliente(cliente), { avatar: iconeNaSala });
    if (erro) return responder(callback, { erro });

    sentar(socket, sala, jogador, conexaoAntiga);

    responder(callback, {
      ok: true, codigo: sala.codigo, eu: { ...jogador, tela: sala.ehTela(jogador.id) }, sala: sala.estadoPublico(), voltou,
      // A rodada no ar: quem entra no meio cai direto na pergunta.
      reprise: sala.reprise(jogador.id)
    });
    io.to(sala.codigo).emit('sala:entrou', {
      nickname: jogador.nickname, avatar: jogador.avatar, voltou
    });
    publicarEstado(sala);
  });

  /* ----------------------------- Campeonatos ----------------------------- */

  const campeonatoDoSocket = () => (socket.data.campeonato ? campeonatos.get(socket.data.campeonato) : null);

  /** Entra na sala de eventos do campeonato (e se inscreve, se pediu e ainda da). */
  function entrarNoCampeonato(camp, cliente, nickname, inscrever) {
    if (socket.data.campeonato && socket.data.campeonato !== camp.codigo) sairDoCampeonato();
    socket.join(salaDoCampeonato(camp.codigo));
    socket.data.campeonato = camp.codigo;
    socket.data.cliente = cliente;

    let aviso = null;
    let participante = camp.participanteDe(cliente);
    if (!participante && inscrever) {
      const r = camp.inscrever(cliente, nickname);
      if (r.erro) aviso = r.erro;
      participante = r.participante || null;
    }
    if (participante) {
      participante.socketId = socket.id;
      camp.marcarOnline(cliente, true);
    } else {
      // Quem so abre o campeonato aparece para o dono escolher a tela, com este nome.
      socket.data.nomeAparelho = nickname || socket.data.nomeAparelho || null;
    }
    publicarCampeonato(camp);
    // A tela voltou (ou abriu agora) com uma partida rolando: ja vai para ela.
    if (camp.presencial && cliente === camp.telaCliente) setImmediate(() => levarTelaParaPartida(camp));
    return { ok: true, aviso, campeonato: visaoDoCampeonato(camp, socket), salaAtiva: camp.salaDe(cliente) };
  }

  function sairDoCampeonato() {
    const camp = campeonatoDoSocket();
    if (!camp) return;
    pararDeAssistir();
    socket.leave(salaDoCampeonato(camp.codigo));
    socket.data.campeonato = null;
    const p = camp.participanteDe(socket.data.cliente);
    if (p && p.socketId === socket.id) {
      p.socketId = null;
      camp.marcarOnline(socket.data.cliente, false);
    }
  }

  /*
   * Assistir uma partida do campeonato: o espectador entra so na sala de
   * eventos do Socket.IO e recebe o mesmo que os jogadores. Ele nao vira
   * jogador da sala (fica sem `socket.data.codigo`), entao qualquer resposta,
   * chat ou ban dele o servidor ja recusa.
   */
  function pararDeAssistir() {
    const codigo = socket.data.assistindo;
    if (!codigo) return;
    socket.data.assistindo = null;
    socket.leave(codigo);
    const sala = salas.get(codigo);
    if (sala && sala.plateia) sala.plateia.delete(socket.id);
  }

  socket.on('camp:assistir', ({ partida } = {}, callback) => {
    const camp = campeonatoDoSocket();
    if (!camp) return responder(callback, { erro: 'Voce nao esta em um campeonato.' });
    const alvo = partida === 'geral' ? camp.geral : camp.partidas.find((p) => p.id === partida);
    const sala = alvo && alvo.estado === 'jogando' && alvo.sala ? salas.get(alvo.sala) : null;
    if (!sala) return responder(callback, { erro: 'Essa partida nao esta rolando agora.' });
    const eu = camp.participanteDe(socket.data.cliente);
    if (eu && camp.jogadoresDe(alvo).includes(eu.id)) {
      return responder(callback, { erro: 'Essa partida e sua: entre para jogar.' });
    }
    if (socket.data.codigo) return responder(callback, { erro: 'Saia da sua sala antes de assistir.' });

    pararDeAssistir();
    socket.join(sala.codigo);
    socket.data.assistindo = sala.codigo;
    if (!sala.plateia) sala.plateia = new Set();
    sala.plateia.add(socket.id);
    responder(callback, { ok: true, codigo: sala.codigo, sala: sala.estadoPublico(), reprise: sala.reprise() });
  });

  // Campeonato presencial: o dono escolhe qual aparelho aberto no campeonato e a tela.
  socket.on('camp:tela', ({ cliente } = {}, callback) => {
    const camp = campeonatoDoSocket();
    if (!camp) return responder(callback, { erro: 'Voce nao esta em um campeonato.' });
    const meu = socket.data.cliente;
    if (!(meu && (meu === camp.dono || perfis.ehDono(meu)))) return responder(callback, { erro: 'So quem organiza escolhe a tela.' });
    const alvo = limparCliente(cliente);
    const aparelho = aparelhosDoCampeonato(camp).find((a) => a.cliente === alvo);
    if (!aparelho) return responder(callback, { erro: 'Esse aparelho nao esta aberto no campeonato.' });
    const r = camp.definirTela(alvo, aparelho.nome);
    if (r.erro) return responder(callback, r);
    levarTelaParaPartida(camp);
    responder(callback, { ok: true });
  });

  socket.on('camp:pararDeAssistir', (_dados, callback) => {
    pararDeAssistir();
    responder(callback, { ok: true });
  });

  // A tela pergunta se mostra o "Criar campeonato". O criar confere de novo.
  socket.on('camp:possoCriar', ({ cliente } = {}, callback) => {
    responder(callback, { pode: podeCriarCampeonato(limparCliente(cliente)) });
  });

  socket.on('camp:criar', ({ cliente, nickname, joga, ...bruto } = {}, callback) => {
    const carteirinha = limparCliente(cliente);
    if (!carteirinha) return responder(callback, { erro: 'Navegador sem carteirinha.' });
    if (!podeCriarCampeonato(carteirinha)) {
      return responder(callback, { erro: 'So o dono do jogo cria campeonatos.' });
    }
    const { dados, erro } = validarCriacao(bruto);
    if (erro) return responder(callback, { erro });
    const nome = limparNickname(nickname);
    if (joga && !nome) return responder(callback, { erro: 'Escolha um nickname de 2 a 16 caracteres para jogar.' });

    let codigo;
    do { codigo = gerarCodigo(); } while (campeonatos.has(codigo));
    const camp = new Campeonato({ ...dados, codigo, dono: carteirinha, donoNome: nome || 'Organizador' },
      ganchosDoCampeonato);
    campeonatos.set(codigo, camp);
    // Presencial e quem organiza nao joga: o aparelho dele ja comeca como a tela.
    if (camp.presencial && !joga) camp.definirTela(carteirinha, nome || 'Organizador');
    responder(callback, entrarNoCampeonato(camp, carteirinha, nome, Boolean(joga)));
  });

  socket.on('camp:entrar', ({ codigo, cliente, nickname, inscrever } = {}, callback) => {
    const camp = campeonatos.get(limparCodigo(codigo) || '');
    if (!camp || camp.estado === 'cancelado') return responder(callback, { erro: 'Campeonato nao encontrado.' });
    const carteirinha = limparCliente(cliente);
    if (!carteirinha) return responder(callback, { erro: 'Navegador sem carteirinha.' });
    const nome = limparNickname(nickname);
    if (inscrever && !nome) return responder(callback, { erro: 'Escolha um nickname de 2 a 16 caracteres.' });
    responder(callback, entrarNoCampeonato(camp, carteirinha, nome, Boolean(inscrever)));
  });

  socket.on('camp:desinscrever', (_dados, callback) => {
    const camp = campeonatoDoSocket();
    if (!camp) return responder(callback, { erro: 'Voce nao esta em um campeonato.' });
    if (!camp.desinscrever(socket.data.cliente)) return responder(callback, { erro: 'Nao da para sair agora.' });
    publicarCampeonato(camp);
    responder(callback, { ok: true });
  });

  socket.on('camp:sair', (_dados, callback) => {
    sairDoCampeonato();
    responder(callback, { ok: true });
  });

  const donoDoCampeonato = (camp) => Boolean(camp) && (socket.data.cliente === camp.dono || perfis.ehDono(socket.data.cliente));

  socket.on('camp:iniciar', (_dados, callback) => {
    const camp = campeonatoDoSocket();
    if (!donoDoCampeonato(camp)) return responder(callback, { erro: 'So quem organiza comeca o campeonato.' });
    responder(callback, camp.iniciar());
  });

  socket.on('camp:banir', ({ ban } = {}, callback) => {
    const camp = campeonatoDoSocket();
    if (!camp) return responder(callback, { erro: 'Voce nao esta em um campeonato.' });
    responder(callback, camp.banir(socket.data.cliente, ban));
  });

  // O organizador decide uma partida: W.O., ou sala que travou.
  socket.on('camp:vitoria', ({ partida, jogador } = {}, callback) => {
    const camp = campeonatoDoSocket();
    if (!donoDoCampeonato(camp)) return responder(callback, { erro: 'So quem organiza decide uma partida.' });
    responder(callback, camp.darVitoria(String(partida || ''), String(jogador || '')));
  });

  // Quem organiza pode encurtar o intervalo: os bans da fase abrem na hora.
  socket.on('camp:pularIntervalo', (_dados, callback) => {
    const camp = campeonatoDoSocket();
    if (!donoDoCampeonato(camp)) return responder(callback, { erro: 'So quem organiza mexe no intervalo.' });
    responder(callback, camp.abrirFase());
  });

  // O adversario da minha proxima partida: os numeros do perfil dele e o que
  // ele ja fez neste campeonato, para decidir o que banir.
  socket.on('camp:adversario', (_dados, callback) => {
    const camp = campeonatoDoSocket();
    if (!camp) return responder(callback, { erro: 'Voce nao esta em um campeonato.' });
    const r = camp.adversarioDe(socket.data.cliente);
    if (!r) return responder(callback, { adversario: null });
    const perfil = perfis.verPerfil(r.jogador.cliente);
    responder(callback, {
      adversario: {
        partida: r.partida,
        nickname: r.jogador.nickname,
        avatar: r.jogador.avatar,
        partidas: perfil.partidas,
        vitorias: perfil.vitorias,
        acertos: perfil.acertos,
        geral: {
          nota: perfil.geral.nota, nivel: perfil.geral.nivel,
          provisoria: perfil.geral.provisoria, aproveitamento: perfil.geral.aproveitamento
        },
        // As categorias da melhor para a pior: as de cima sao as que valem banir.
        categorias: perfil.desempenho.map((d) => ({
          id: d.id, nota: d.nota, provisoria: d.provisoria, rodadas: d.rodadas, aproveitamento: d.aproveitamento
        })),
        medalhas: perfil.medalhas.length,
        historico: r.historico
      }
    });
  });

  socket.on('camp:cancelar', (_dados, callback) => {
    const camp = campeonatoDoSocket();
    if (!donoDoCampeonato(camp)) return responder(callback, { erro: 'So quem organiza cancela o campeonato.' });
    responder(callback, camp.cancelar());
  });

  socket.on('sala:iniciar', (_dados, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Você não está em uma sala.' });
    if (!sala.ehLider(meuId())) return responder(callback, { erro: 'Só o líder pode começar.' });

    const { erro } = sala.iniciar();
    if (erro) return responder(callback, { erro });

    responder(callback, { ok: true });
    publicarEstado(sala);
  });

  // Uma única entrada para tudo que a pessoa digita: pode virar acerto,
  // aviso de "quase" ou mensagem de chat — quem decide é o servidor.
  socket.on('sala:palpite', ({ texto } = {}, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Você não está em uma sala.' });
    if (typeof texto !== 'string') return responder(callback, { erro: 'Mensagem inválida.' });

    responder(callback, sala.palpitar(meuId(), texto));
  });

  // Qual e a musica: o clique numa das quatro opcoes.
  socket.on('sala:opcao', ({ indice } = {}, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Você não está em uma sala.' });
    responder(callback, sala.escolherOpcao(meuId(), Number(indice)));
  });

  // Cante o refrao: apertar o microfone (o primeiro leva a vez) e mandar o
  // que foi cantado, ja transcrito pelo navegador.
  socket.on('cante:pedir', (_dados, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Você não está em uma sala.' });
    responder(callback, sala.pedirVezCante(meuId()));
  });

  socket.on('cante:resposta', ({ texto } = {}, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Você não está em uma sala.' });
    responder(callback, sala.respostaCante(meuId(), texto, 'voz'));
  });

  // Eu te conheço: a ordem das cartas. `final` confirma; sem ele e o rascunho.
  socket.on('eu:ordem', ({ ordem, final } = {}, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Você não está em uma sala.' });
    responder(callback, sala.ordenarEu(meuId(), ordem, final === true));
  });

  // Maria vai com as outras: o top 5 escrito. `final` confirma; sem ele e o rascunho.
  socket.on('maria:lista', ({ lista, final } = {}, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Você não está em uma sala.' });
    responder(callback, sala.escreverMaria(meuId(), lista, final === true));
  });

  // Carta na manga: a palavra e a carta, a carta da mesa ou o voto, conforme a
  // fase. `final` confirma; sem ele e so a marcacao.
  socket.on('carta:escolher', (dados, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Você não está em uma sala.' });
    const { fase, carta, palavra, final } = dados || {};
    responder(callback, sala.escolherCarta(meuId(), { fase, carta, palavra, final: final === true }));
  });

  // A imagem (ou a musica) da proxima pergunta terminou de carregar neste navegador. Nao
  // precisa de resposta: o servidor so junta os avisos e abre a pergunta
  // quando todo mundo ja esta com ela.
  socket.on('rodada:imagemPronta', ({ rodada } = {}) => {
    const sala = salaDoSocket();
    if (sala && Number.isInteger(rodada)) sala.imagemCarregada(meuId(), rodada);
  });

  // O lider pausa e continua o jogo.
  socket.on('sala:pausar', (_dados, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Você não está em uma sala.' });
    responder(callback, sala.pausar(meuId()));
  });

  socket.on('sala:continuar', (_dados, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Você não está em uma sala.' });
    responder(callback, sala.continuar(meuId()));
  });

  // Voto para pular a rodada. Metade mais um fecha a conta.
  socket.on('sala:pular', (_dados, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Você não está em uma sala.' });

    responder(callback, sala.votarPular(meuId()));
  });

  // Presente Grego: o lance diz quantas respostas o PARCEIRO vai conseguir.
  socket.on('sala:apostar', ({ aposta } = {}, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Você não está em uma sala.' });

    const valor = Number(aposta);
    if (!Number.isInteger(valor) || valor < 1) {
      return responder(callback, { erro: 'A aposta é um número inteiro a partir de 1.' });
    }

    responder(callback, sala.apostar(meuId(), valor));
  });

  socket.on('sala:passar', (_dados, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Voce nao esta em uma sala.' });

    const { erro } = sala.passar(meuId());
    if (erro) return responder(callback, { erro });
    responder(callback, { ok: true });
  });

  socket.on('sala:duvidar', (_dados, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Você não está em uma sala.' });

    responder(callback, sala.duvidar(meuId()));
  });

  // O que o navegador conta enquanto a partida roda. Nao tem resposta.
  socket.on('sala:atividade', (dados) => {
    const sala = salaDoSocket();
    if (sala && dados && typeof dados === 'object') sala.anotarAtividade(meuId(), dados);
  });

  // O perfil desta carteirinha: numeros de sempre e conquistas.
  socket.on('perfil:ver', ({ cliente } = {}, callback) => {
    responder(callback, { perfil: perfilCompleto(limparCliente(cliente)) });
  });

  // O quadro das insignias, com as da propria pessoa marcadas.
  socket.on('insignias:ver', ({ cliente } = {}, callback) => {
    responder(callback, { minimoRodadas: insignias.MIN_RODADAS, categorias: insignias.quadro(limparCliente(cliente)) });
  });

  // Login com Google: o servidor confere o bilhete antes de ligar a conta.
  socket.on('conta:entrar', async ({ credencial, cliente } = {}, callback) => {
    const carteirinha = limparCliente(cliente);
    if (!carteirinha) return responder(callback, { erro: 'Navegador sem carteirinha.' });
    try {
      const { conta, nome, email } = await google.verificar(credencial);
      const novas = perfis.entrarComConta(carteirinha, conta, nome, { dono: ehEmailDoDono(email) });
      responder(callback, { perfil: perfilCompleto(carteirinha), conquistas: novas });
    } catch (erro) {
      console.warn('Login com Google recusado:', erro.message);
      responder(callback, { erro: 'Nao deu para entrar com o Google. Tente de novo.' });
    }
  });

  socket.on('conta:sair', ({ cliente } = {}, callback) => {
    const carteirinha = limparCliente(cliente);
    perfis.sairDaConta(carteirinha);
    responder(callback, { perfil: perfilCompleto(carteirinha) });
  });

  // Filtros de categoria: `filtros` vem null para quem nao entrou com o Google.
  socket.on('filtros:ver', ({ cliente } = {}, callback) => {
    responder(callback, { filtros: perfis.verFiltros(limparCliente(cliente)) });
  });

  socket.on('filtros:salvar', ({ cliente, filtro } = {}, callback) => {
    responder(callback, perfis.salvarFiltro(limparCliente(cliente), filtro));
  });

  socket.on('filtros:apagar', ({ cliente, id } = {}, callback) => {
    responder(callback, perfis.apagarFiltro(limparCliente(cliente), id));
  });

  socket.on('sala:novoJogo', (_dados, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Você não está em uma sala.' });
    if (!sala.ehLider(meuId())) return responder(callback, { erro: 'Só o líder pode reiniciar.' });

    sala.voltarAoLobby();
    responder(callback, { ok: true });
    publicarEstado(sala);
  });

  // Depois da partida (ou na espera) o lider muda as regras na mesma sala.
  socket.on('sala:configurar', ({ config } = {}, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Você não está em uma sala.' });
    if (!sala.ehLider(meuId())) return responder(callback, { erro: 'Só o líder muda as regras.' });

    const validacao = validarConfig(config);
    if (validacao.erro) return responder(callback, { erro: validacao.erro });

    const { erro } = sala.reconfigurar(meuId(), validacao.config);
    if (erro) return responder(callback, { erro });

    responder(callback, { ok: true, sala: sala.estadoPublico() });
    io.to(sala.codigo).emit('sala:reconfigurada');
    publicarEstado(sala);
  });

  // Presencial: o lider escolhe qual aparelho da sala e a tela (a TV). A tela nao joga.
  socket.on('sala:tela', ({ jogadorId } = {}, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Voce nao esta em uma sala.' });
    if (typeof jogadorId !== 'string') return responder(callback, { erro: 'Aparelho invalido.' });
    const r = sala.definirTela(meuId(), jogadorId);
    if (r.erro) return responder(callback, r);
    publicarEstado(sala);
    responder(callback, { ok: true });
  });

  socket.on('sala:expulsar', ({ jogadorId } = {}, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Voce nao esta em uma sala.' });
    if (typeof jogadorId !== 'string') return responder(callback, { erro: 'Jogador invalido.' });

    const { conexao } = sala.jogadores.get(jogadorId) || {};
    const { erro, jogador } = sala.expulsar(meuId(), jogadorId);
    if (erro) return responder(callback, { erro });

    // Avisa quem foi tirado e o desliga da sala, para nao continuar recebendo
    // os eventos da partida.
    const alvo = io.sockets.sockets.get(conexao);
    if (alvo) {
      alvo.emit('sala:expulso');
      alvo.leave(sala.codigo);
      alvo.data.codigo = null;
    }

    io.to(sala.codigo).emit('sala:saiu', { nickname: jogador.nickname, expulso: true });
    responder(callback, { ok: true });
    marcarSeVazia(sala);
    if (salas.has(sala.codigo)) publicarEstado(sala);
  });

  socket.on('sala:equipe', ({ equipeId } = {}, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Voce nao esta em uma sala.' });

    const { erro } = sala.trocarEquipe(meuId(), equipeId);
    if (erro) return responder(callback, { erro });

    responder(callback, { ok: true });
    publicarEstado(sala);
  });

  // O + e o − do saguao: quantas equipes e de que tamanho.
  socket.on('sala:formato', ({ campo, delta } = {}, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Voce nao esta em uma sala.' });
    if (campo !== 'equipes' && campo !== 'tamanho') {
      return responder(callback, { erro: 'So da para mudar quantas equipes ou o tamanho delas.' });
    }
    if (delta !== 1 && delta !== -1) return responder(callback, { erro: 'Mude de um em um.' });

    const r = sala.mudarFormato(meuId(), campo, delta);
    if (r.erro) return responder(callback, { erro: r.erro });

    responder(callback, r);
    publicarEstado(sala);
  });

  socket.on('sala:trocarAvatar', ({ avatar } = {}, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { erro: 'Voce nao esta em uma sala.' });
    if (typeof avatar !== 'string') return responder(callback, { erro: 'Icone invalido.' });

    const r = sala.trocarAvatar(meuId(), avatar);
    if (r.erro) return responder(callback, { erro: r.erro });
    // Na partida do campeonato, o icone novo vai junto para o podio.
    if (sala.campeonato) sala.campeonato.trocarAvatar((sala.jogadores.get(meuId()) || {}).cliente, r.avatar);

    responder(callback, r);
    publicarEstado(sala);
  });

  socket.on('sala:sair', (_dados, callback) => {
    const sala = salaDoSocket();
    if (!sala) return responder(callback, { ok: true });

    const jogador = sala.sair(meuId());
    socket.leave(sala.codigo);
    socket.data.codigo = null;

    if (jogador) io.to(sala.codigo).emit('sala:saiu', { nickname: jogador.nickname });
    marcarSeVazia(sala);
    if (salas.has(sala.codigo)) publicarEstado(sala);

    responder(callback, { ok: true });
  });

  // A aba acordou e quer saber se a conexao ainda esta de pe.
  socket.on('vivo', (callback) => responder(callback, { ok: true }));

  // A conexao caiu: a pessoa continua na sala, com a cadeira e os pontos. So o
  // botao de sair (ou o lider) tira alguem.
  socket.on('disconnect', () => {
    pararDeAssistir();
    sairDoCampeonato();
    const sala = salaDoSocket();
    if (!sala) return;

    const jogador = sala.desconectar(meuId(), socket.id);
    socket.data.codigo = null;
    if (!jogador) return;

    io.to(sala.codigo).emit('sala:caiu', { nickname: jogador.nickname });
    marcarSeVazia(sala);
    publicarEstado(sala);
  });
});

// Varredura das salas abandonadas: as que esvaziaram e ninguem voltou.
setInterval(() => {
  for (const [codigo, sala] of salas) {
    if (!sala.vazia || sala.campeonato) continue;
    // `vaziaDesde` e a hora em que a ultima pessoa saiu; a sala que nunca teve
    // ninguem cai pela hora em que foi criada.
    const espera = nuncaJogou(sala) ? MS_ESPERANDO_NO_SAGUAO : MS_ESPERANDO_VOLTA;
    if ((sala.vaziaDesde || sala.criadaEm) < Date.now() - espera) {
      sala.destruir();
      salas.delete(codigo);
    }
  }
  // Campeonato acabado sai da lista depois de umas horas; o que ninguem comecou, depois de uma semana.
  for (const [codigo, camp] of campeonatos) {
    // Ele e guardado, entao o largado no meio voltaria para sempre a cada reinicio.
    const largado = camp.estado === 'andamento' && ![...camp.participantes.values()].some((p) => p.online);
    if (largado !== Boolean(camp.vazioDesde)) {
      camp.vazioDesde = largado ? Date.now() : null;
      campeonatosGuardados.marcar(codigo);
    }
    if (largado && camp.vazioDesde < Date.now() - MS_CAMPEONATO_ABANDONADO) camp.cancelar();
    const acabado = camp.estado === 'fim' || camp.estado === 'cancelado';
    if ((acabado && (camp.acabouEm || camp.criadoEm) < Date.now() - MS_CAMPEONATO_ACABADO)
        // Com hora marcada, o "parado" conta a partir dela.
        || (camp.estado === 'inscricao' && (camp.inicioEm || camp.criadoEm) < Date.now() - MS_CAMPEONATO_PARADO)) {
      campeonatos.delete(codigo);
      campeonatosGuardados.marcar(codigo);
    }
  }
}, 60 * 1000).unref();

// Com banco, os contadores chegam por rede: so abre a porta depois de le-los,
// senao a primeira partida sortearia como se nada tivesse rodado ainda.
Promise.all([dificuldade.pronto, usos.pronto, acertosAlternativas.pronto, perfis.pronto, senso.pronto, insignias.pronto,
  campeonatosGuardados.carregar(campeonatos, ganchosDoCampeonato)]).then(() => {
  servidor.listen(PORTA, () => {
    const onde = banco.ativo() ? 'banco de dados' : 'arquivos em server/dados';
    console.log(`\n  🧠 PensaRápido rodando em http://localhost:${PORTA} (dados: ${onde})\n`);
  });
});

// O Render manda SIGTERM a cada deploy: grava o que falta antes de sair.
let saindo = false;
async function encerrar() {
  if (saindo) return;
  saindo = true;
  try {
    await Promise.all([dificuldade.salvar(), usos.salvar(), acertosAlternativas.salvar(), perfis.salvar(), senso.salvar(), insignias.salvar(), campeonatosGuardados.salvar()]);
    await banco.fechar();
  } catch (erro) {
    console.warn('Erro ao gravar antes de sair:', erro.message);
  }
  process.exit(0);
}
process.on('SIGTERM', encerrar);
process.on('SIGINT', encerrar);
