'use strict';

/**
 * O registro de uma partida: as rodadas e o que cada navegador contou que
 * aconteceu enquanto ela rolava (saiu da tela, voltou, copiou, colou, abriu
 * o menu, selecionou o texto da pergunta...). Nada e bloqueado: so anotado,
 * com a fase em que aconteceu (tela do tema, pergunta aberta, resultado) e
 * quanto tempo depois de a fase comecar.
 *
 * Cada coisa feita com a pergunta aberta soma pontos de suspeita. Quem passa
 * de LIMIAR fica marcado; se essa pessoa chegar perto de vencer no Modo
 * Tempo, a rodada seguinte e uma pergunta de reserva (iscas.js) que so se
 * acerta pesquisando. A partida segue normal de qualquer jeito: no fim, so
 * aparece um aviso sem explicacao, e o registro vai para o dono
 * (partidas.js, /partidas.html).
 */

const dificuldade = require('./dificuldade');
const iscas = require('./iscas');
const partidas = require('./partidas');
const perfis = require('./perfis');

const TIPOS = new Set(['saiu', 'voltou', 'copiou', 'recortou', 'colou', 'menu', 'arrastou', 'selecionou', 'tecla', 'print']);
const ALVOS = new Set(['pergunta', 'imagem', 'opcoes', 'chat', 'outro']);

/** Pontos de suspeita de cada coisa feita com a pergunta aberta. */
const PESOS = {
  copiou: 3, recortou: 3, colou: 2, menu: 2, arrastou: 2, print: 2, tecla: 2, selecionou: 1, saiu: 1
};
/** Saiu da tela com a pergunta aberta e acertou depois de voltar. */
const PESO_ACERTOU_DEPOIS_DE_SAIR = 2;
/** A partir daqui a pessoa fica marcada. */
const LIMIAR = 3;
/** Protecao contra navegador mandando sem parar. */
const MAX_EVENTOS_POR_JOGADOR = 400;

const FASES = { categoria: 'tema', pergunta: 'pergunta', resultado: 'resultado', leilao: 'leilao', sorteio: 'sorteio' };

function novo(sala) {
  return {
    codigo: sala.codigo,
    modo: sala.config.modo,
    inicio: Date.now(),
    fim: null,
    config: {
      categorias: sala.config.categorias || [],
      metaPontos: sala.config.metaPontos || null,
      segundos: sala.config.segundosPorPergunta || null
    },
    jogadores: {},
    rodadas: [],
    eventos: [],
    isca: null,
    aviso: false,
    vencedores: []
  };
}

function fichaDe(reg, jogador) {
  let f = reg.jogadores[jogador.id];
  if (!f) {
    f = reg.jogadores[jogador.id] = {
      nickname: jogador.nickname,
      perfil: jogador.cliente ? perfis.chaveDe(jogador.cliente) : null,
      pontos: 0,
      suspeita: 0,
      suspeito: false,
      eventos: 0,
      saiu: null
    };
  }
  f.nickname = jogador.nickname;
  return f;
}

function somarSuspeita(reg, f, pontos) {
  if (!pontos) return;
  f.suspeita += pontos;
  if (!f.suspeito && f.suspeita >= LIMIAR) {
    f.suspeito = true;
    reg.aviso = true;
  }
}

const inteiro = (v, max) => (Number.isFinite(Number(v)) ? Math.max(0, Math.min(max, Math.round(Number(v)))) : null);

/** O que um navegador contou. Volta sem fazer nada se nao der para anotar. */
function anotar(sala, socketId, dados) {
  const reg = sala.registro;
  if (!reg || reg.fim || !dados || !TIPOS.has(dados.tipo)) return;
  const jogador = sala.jogadores.get(socketId);
  if (!jogador) return;
  const f = fichaDe(reg, jogador);
  if (f.eventos >= MAX_EVENTOS_POR_JOGADOR) return;
  f.eventos += 1;

  const agora = Date.now();
  const fase = FASES[sala.estado] || sala.estado;
  const evento = {
    t: agora,
    id: socketId,
    quem: jogador.nickname,
    tipo: dados.tipo,
    fase,
    rodada: sala.rodada,
    msNaFase: sala.estadoDesde ? agora - sala.estadoDesde : null
  };
  if (ALVOS.has(dados.alvo)) evento.alvo = dados.alvo;
  const tamanho = inteiro(dados.tamanho, 100000);
  if (tamanho !== null) evento.tamanho = tamanho;
  if (dados.tipo === 'tecla' && typeof dados.detalhe === 'string') evento.detalhe = dados.detalhe.slice(0, 24);
  if (dados.tipo === 'saiu' && (dados.como === 'aba' || dados.como === 'janela')) evento.como = dados.como;

  if (dados.tipo === 'saiu') {
    f.saiu = { t: agora, fase, rodada: sala.rodada };
  } else if (dados.tipo === 'voltou') {
    // O tempo fora medido aqui (o do navegador vai junto, para comparar).
    if (f.saiu) {
      evento.duracaoMs = agora - f.saiu.t;
      evento.saiuNa = f.saiu.fase;
      evento.saiuNaRodada = f.saiu.rodada;
    }
    const contado = inteiro(dados.duracaoMs, 24 * 3600 * 1000);
    if (contado !== null) evento.duracaoNavegadorMs = contado;
    f.saiu = null;
  }
  reg.eventos.push(evento);

  // So pesa o que foi feito com a pergunta aberta. Copiar a propria mensagem
  // do chat nao conta.
  if (fase === 'pergunta' && !(evento.alvo === 'chat' && dados.tipo !== 'colou')) {
    somarSuspeita(reg, f, PESOS[dados.tipo] || 0);
  }
}

/**
 * A rodada terminou: entra no registro com quem acertou e quando. Quem saiu
 * da tela com a pergunta aberta e acertou depois de voltar soma suspeita.
 */
function fecharRodada(sala, pergunta, acertaram) {
  const reg = sala.registro;
  if (!reg || reg.fim || !pergunta) return;
  const abriu = sala.inicioPergunta || null;
  const acertos = [];
  for (const [id, a] of sala.acertos) {
    const jogador = sala.jogadores.get(id);
    if (!jogador) continue;
    acertos.push({ id, quem: jogador.nickname, ms: Number.isFinite(a.ms) ? a.ms : null, pontos: a.pontos ?? null, posicao: a.posicao ?? null });
  }

  for (const a of acertos) {
    if (!acertaram.has(a.id)) continue;
    const quando = abriu !== null && a.ms !== null ? abriu + a.ms : Date.now();
    const saiuAntes = reg.eventos.some((e) => e.id === a.id && e.rodada === sala.rodada
      && e.tipo === 'saiu' && e.fase === 'pergunta' && e.t <= quando);
    if (saiuAntes) {
      const jogador = sala.jogadores.get(a.id);
      const f = fichaDe(reg, jogador);
      reg.eventos.push({ t: quando, id: a.id, quem: a.quem, tipo: 'acertou-depois-de-sair', fase: 'pergunta', rodada: sala.rodada, msNaFase: a.ms });
      somarSuspeita(reg, f, PESO_ACERTOU_DEPOIS_DE_SAIR);
    }
  }

  reg.rodadas.push({
    rodada: sala.rodada,
    modo: sala.modo,
    categoria: pergunta.categoria ? pergunta.categoria.nome || pergunta.categoria.id : null,
    pergunta: pergunta.pergunta || null,
    resposta: pergunta.resposta || null,
    imagem: pergunta.imagem || null,
    isca: Boolean(pergunta.isca),
    abriu,
    naRodada: sala.naRodada ? sala.naRodada.size : null,
    acertos
  });

  if (pergunta.isca && reg.isca) {
    reg.isca.rodada = sala.rodada;
    reg.isca.acertou = acertaram.has(reg.isca.id);
    reg.isca.acertaram = acertos.filter((a) => acertaram.has(a.id)).map((a) => a.quem);
    if (reg.isca.acertou) reg.aviso = true;
  }
}

/**
 * A pergunta de reserva, se for a hora: Modo Tempo, nenhuma usada ainda na
 * partida, e alguem marcado que vence se acertar esta rodada.
 */
function iscaDaRodada(sala, pontosMaxRodada) {
  const reg = sala.registro;
  if (!reg || reg.isca || sala.modo !== 'tempo' || sala.ehMusical() || sala.ehAlternativas()) return null;
  const meta = sala.config.metaPontos;
  if (!meta || sala.fimPorMusicas()) return null;

  const alvo = [...sala.jogam.values()].find((j) => {
    const f = reg.jogadores[j.id];
    return f && f.suspeito && j.pontos < meta && j.pontos + pontosMaxRodada >= meta;
  });
  if (!alvo) return null;

  const bruta = iscas.sortear(sala.categoriasDaSala());
  if (!bruta) return null;
  reg.isca = { id: alvo.id, para: alvo.nickname, pergunta: bruta.pergunta, resposta: bruta.resposta, acertou: false };
  return bruta;
}

/** Fim da partida: fecha o registro e guarda. Devolve se a partida leva o aviso. */
function finalizar(sala, vencedores = [], extra = {}) {
  const reg = sala.registro;
  if (!reg || reg.fim) return false;
  reg.fim = Date.now();
  reg.vencedores = vencedores;
  Object.assign(reg, extra);
  for (const j of sala.jogadores.values()) {
    if (!reg.jogadores[j.id]) continue;
    reg.jogadores[j.id].pontos = j.pontos;
  }
  for (const f of Object.values(reg.jogadores)) delete f.saiu;
  // Partida sem nenhuma rodada nao tem o que avaliar.
  if (reg.rodadas.length) partidas.guardar(reg);
  return Boolean(reg.aviso);
}

/** A pergunta de reserva no formato das outras (o mesmo de perguntaSimples). */
function montarPergunta(bruta, categoria) {
  const id = dificuldade.idDe(bruta.categoria, bruta.pergunta, bruta.resposta);
  return {
    id,
    pergunta: bruta.pergunta,
    imagem: null,
    audio: null,
    audioInicio: null,
    opcoes: null,
    opcaoCerta: null,
    letra: null,
    resposta: bruta.resposta,
    aceita: bruta.aceita || [],
    itens: [{ oficial: bruta.resposta, variantes: bruta.aceita || [] }],
    saga: null,
    necessarias: 1,
    fixo: true,
    categoria,
    difBase: 90,
    dificuldade: 90,
    isca: true
  };
}

module.exports = { novo, anotar, fecharRodada, iscaDaRodada, finalizar, montarPergunta, LIMIAR, PESOS };
