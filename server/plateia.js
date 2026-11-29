'use strict';

/*
 * Modo streamer: a plateia da live joga junto, pelo chat da Twitch ou do Kick.
 *
 * Quem assiste nao entra na sala. Nao tem socket, cadeira, avatar nem lugar
 * no placar da sala: as mensagens chegam todas por uma conexao so (a da
 * plataforma) e caem aqui. Por isso centenas de pessoas cabem sem pesar: o
 * trabalho e so conferir o texto, e a sala recebe o top 10, nao a lista
 * inteira.
 *
 * A regra: no chat da live todo mundo le a resposta de todo mundo. O
 * primeiro acerto aparece e os outros copiam. Entao so o PRIMEIRO acerto de
 * cada resposta pontua (1 ponto). Quem acerta depois fica contado em
 * "tambem acertaram", sem ponto. Na Escalada cada item da lista tem o seu
 * primeiro.
 */

const { avaliar } = require('./comparar');

const TOP = 10;
// Uma pessoa do chat confere no maximo uma mensagem a cada tanto. O chat da
// plataforma ja tem as proprias travas; esta e so para nao gastar conta com
// quem cola a mesma coisa vinte vezes.
const MS_ENTRE_PALPITES = 800;
const MAX_TEXTO = 120;
// A tela da sala recebe o placar no maximo umas vezes por segundo, nao a
// cada mensagem: num chat cheio seriam centenas de envios.
const MS_PUBLICAR = 400;
// Plataformas que sabem ligar o chat. A tela usa para o icone.
const PLATAFORMAS = {
  twitch: { nome: 'Twitch', icone: '🟣' },
  kick: { nome: 'Kick', icone: '🟢' }
};

/**
 * Quantos acertos a plateia precisa para vencer. A meta da sala esta em
 * pontos da sala (ate 10 por rodada); aqui cada primeiro acerto vale 1, entao
 * a mesma partida pede um decimo: meta 120 sao 12 primeiros lugares.
 */
function metaDaPlateia(metaPontos) {
  return Math.max(1, Math.round((Number(metaPontos) || 120) / 10));
}

class Plateia {
  /**
   * @param {object} sala   a Sala dona da plateia
   * @param {(evento:string, dados:object) => void} emitir  fala com a sala inteira
   */
  constructor(sala, emitir) {
    this.sala = sala;
    this.emitir = emitir;
    /** @type {Map<string, {nome:string, plataforma:string, pontos:number, acertos:number}>} */
    this.pessoas = new Map();
    /** plataforma -> { canal, enviar(texto), fechar() } */
    this.conexoes = new Map();
    this.ultimoPalpite = new Map();
    this.rodada = null;      // a rodada da sala que esta sendo contada
    this.donos = new Map();  // indice do item -> chave de quem acertou primeiro
    this.acertaram = new Set();
    this.ultima = null;      // como foi a rodada que acabou de fechar
    this.campeao = null;
    this.timerPublicar = null;
    this.ultimaPublicacao = 0;
  }

  get ativa() {
    return this.conexoes.size > 0;
  }

  get meta() {
    return metaDaPlateia(this.sala.config.metaPontos);
  }

  /* ---------------------------- Conexoes ---------------------------- */

  /** Liga o chat de uma plataforma. Se ja tinha um, o antigo sai. */
  ligar(plataforma, conexao) {
    const antiga = this.conexoes.get(plataforma);
    if (antiga && antiga !== conexao) antiga.fechar();
    this.conexoes.set(plataforma, conexao);
    this.publicar(true);
  }

  desligar(plataforma) {
    const conexao = this.conexoes.get(plataforma);
    if (!conexao) return false;
    this.conexoes.delete(plataforma);
    conexao.fechar();
    this.publicar(true);
    return true;
  }

  /** A sala acabou: fecha tudo, sem avisar ninguem. */
  encerrar() {
    for (const conexao of this.conexoes.values()) conexao.fechar();
    this.conexoes.clear();
    clearTimeout(this.timerPublicar);
  }

  /** Manda o mesmo texto para o chat de todas as plataformas ligadas. */
  anunciar(texto) {
    for (const conexao of this.conexoes.values()) {
      Promise.resolve()
        .then(() => conexao.enviar(texto))
        .catch(() => {});   // o chat pode recusar (slow mode, token); o jogo segue
    }
  }

  /* ----------------------------- Partida ----------------------------- */

  /** Partida nova: o placar da plateia zera junto com o da sala. */
  novaPartida() {
    this.pessoas.clear();
    this.rodada = null;
    this.donos.clear();
    this.acertaram.clear();
    this.ultima = null;
    this.campeao = null;
    this.publicar(true);
  }

  /**
   * A rodada no ar aceita palpite da plateia? So as de resposta digitada.
   * Ficam de fora as que tem outro jeito de responder (opcoes, cartas, top 5)
   * e as em que so uma pessoa responde (leiloes, Dando dicas).
   */
  rodadaAberta() {
    const s = this.sala;
    if (s.pausa || s.estado !== 'pergunta') return false;
    return this.modoAceita();
  }

  /** O tipo da rodada atual (na Bagunca, o sorteado) e de resposta digitada? */
  modoAceita() {
    const s = this.sala;
    if (!s.perguntaAtual || !Array.isArray(s.perguntaAtual.itens) || !s.perguntaAtual.itens.length) return false;
    return !(s.ehVeni() || s.ehDandoDicas() || s.ehLeilao() || s.ehEuTeConheco()
      || s.ehMaria() || s.ehSenso() || s.ehQualMusica());
  }

  /** Comecou outra rodada na sala: os primeiros lugares sao outros. */
  acompanharRodada() {
    if (this.rodada === this.sala.rodada) return;
    this.rodada = this.sala.rodada;
    this.donos.clear();
    this.acertaram.clear();
  }

  /**
   * Uma mensagem do chat da live.
   * @param {{plataforma:string, id:string, nome:string, texto:string}} msg
   * @returns {'fora'|'devagar'|'chat'|'quase'|'primeiro'|'tarde'|'repetido'}
   */
  receber({ plataforma, id, nome, texto, agora = Date.now() }) {
    if (!id || typeof texto !== 'string') return 'fora';
    const limpo = texto.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXTO);
    // Comando de bot (!pontos, !discord) nunca e palpite.
    if (!limpo || limpo.startsWith('!')) return 'chat';
    if (!this.rodadaAberta()) return 'fora';

    const chave = `${plataforma}:${id}`;
    if (agora - (this.ultimoPalpite.get(chave) || 0) < MS_ENTRE_PALPITES) return 'devagar';
    this.ultimoPalpite.set(chave, agora);

    this.acompanharRodada();
    const itens = this.sala.perguntaAtual.itens;
    let quase = false;
    let tarde = false;
    let repetido = false;
    for (let i = 0; i < itens.length; i++) {
      const r = avaliar(limpo, itens[i].oficial, itens[i].variantes || []);
      if (r.veredito === 'quase') quase = true;
      if (r.veredito !== 'certo') continue;
      const dono = this.donos.get(i);
      if (dono === chave) { repetido = true; continue; }
      if (dono) { tarde = true; continue; }
      // O primeiro! Este item agora e dele.
      this.donos.set(i, chave);
      this.acertaram.add(chave);
      const pessoa = this.pessoa(chave, plataforma, nome);
      pessoa.pontos += 1;
      pessoa.acertos += 1;
      this.publicar();
      return 'primeiro';
    }
    if (tarde) {
      this.pessoa(chave, plataforma, nome);
      this.acertaram.add(chave);
      this.publicar();
      return 'tarde';
    }
    if (repetido) return 'repetido';
    return quase ? 'quase' : 'chat';
  }

  pessoa(chave, plataforma, nome) {
    let pessoa = this.pessoas.get(chave);
    if (!pessoa) {
      pessoa = { nome: String(nome || 'anonimo').slice(0, 25), plataforma, pontos: 0, acertos: 0 };
      this.pessoas.set(chave, pessoa);
    } else if (nome) {
      pessoa.nome = String(nome).slice(0, 25);   // trocou o nome de exibicao
    }
    return pessoa;
  }

  /** A sala fechou a rodada: conta como foi e avisa o chat. */
  fecharRodada(resposta) {
    if (this.rodada !== this.sala.rodada) {
      // Ninguem do chat escreveu nada valendo: a rodada nem foi aberta aqui.
      this.acompanharRodada();
    }
    const primeiros = [...new Set(this.donos.values())]
      .map((chave) => this.pessoas.get(chave))
      .filter(Boolean)
      .map((p) => p.nome);
    this.ultima = {
      rodada: this.sala.rodada,
      primeiros,
      acertaram: this.acertaram.size
    };
    // Rodada que a plateia nem jogava (leilao, cartas, opcoes) nao vai para o chat.
    if (this.ativa && resposta && this.modoAceita()) {
      const quem = primeiros.length
        ? `🏆 ${primeiros.slice(0, 3).join(', ')} ${primeiros.length === 1 ? 'foi o primeiro' : 'pontuaram'}`
          + (this.acertaram.size > primeiros.length ? ` (${this.acertaram.size} acertaram)` : '')
        : 'ninguem do chat acertou';
      this.anunciar(limitar(`✅ Rodada ${this.sala.rodada}: ${resposta} — ${quem}`));
    }
    this.publicar(true);
  }

  chegouNaMeta() {
    for (const p of this.pessoas.values()) if (p.pontos >= this.meta) return true;
    return false;
  }

  /** A partida acabou: anuncia quem do chat foi melhor. */
  fimDaPartida() {
    const [primeiro] = this.top(1);
    this.campeao = primeiro || null;
    if (this.ativa) {
      this.anunciar(primeiro
        ? `🏁 Fim de jogo! Melhor do chat: ${primeiro.nome}, com ${primeiro.pontos} ${primeiro.pontos === 1 ? 'acerto' : 'acertos'}.`
        : '🏁 Fim de jogo! Ninguem do chat pontuou desta vez.');
    }
    this.publicar(true);
  }

  /* ------------------------------- Tela ------------------------------- */

  top(n = TOP) {
    return [...this.pessoas.values()]
      .filter((p) => p.pontos > 0)
      .sort((a, b) => b.pontos - a.pontos || a.nome.localeCompare(b.nome))
      .slice(0, n)
      .map(({ nome, plataforma, pontos }) => ({ nome, plataforma, pontos }));
  }

  publico() {
    return {
      ativa: this.ativa,
      conexoes: [...this.conexoes].map(([plataforma, c]) => ({ plataforma, canal: c.canal })),
      meta: this.meta,
      top: this.top(),
      pessoas: this.pessoas.size,
      ultima: this.ultima,
      campeao: this.campeao
    };
  }

  /** Manda o placar para a sala, sem mandar mais que umas vezes por segundo. */
  publicar(agora = false) {
    const enviar = () => {
      this.timerPublicar = null;
      this.ultimaPublicacao = Date.now();
      this.emitir('plateia:estado', this.publico());
    };
    if (agora) {
      clearTimeout(this.timerPublicar);
      return enviar();
    }
    if (this.timerPublicar) return;
    const falta = Math.max(0, MS_PUBLICAR - (Date.now() - this.ultimaPublicacao));
    this.timerPublicar = setTimeout(enviar, falta);
    if (this.timerPublicar.unref) this.timerPublicar.unref();
  }
}

/** Os chats aceitam ate 500 caracteres por mensagem. */
function limitar(texto, max = 480) {
  return texto.length > max ? texto.slice(0, max - 1) + '…' : texto;
}

module.exports = { Plateia, metaDaPlateia, PLATAFORMAS, MS_ENTRE_PALPITES, limitar };
