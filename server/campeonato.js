'use strict';

/**
 * Modo competitivo: campeonatos.
 *
 * Dois tipos:
 *  - Copa: chave dupla 1 contra 1 sorteada (chave.js). Quem perde uma vez cai
 *    para a chave dos perdedores; perdeu de novo, esta fora.
 *  - Tradicional: todo mundo numa sala so, e os pontos saem so do relogio —
 *    acertar depois de alguem nao tira ponto, porque com muita gente a conta
 *    "1 a menos por quem acertou antes" decide mais que o conhecimento.
 *
 * Antes de cada partida cada jogador bane 1 modo, ate 2 categorias e ate 2
 * partes de categorias. A partida e uma Bagunca com os modos que sobraram, e as
 * perguntas saem de todas as categorias menos as banidas.
 *
 * Presencial: todo mundo no mesmo lugar, e o jogo aparece numa tela so (a
 * TV). Quem organiza escolhe qual aparelho e a tela; ela assiste a partida
 * sozinha e os jogadores respondem pelo celular. E so no Tradicional: todo
 * mundo na mesma sala, sem 1 contra 1.
 *
 * So o dono do jogo cria campeonato (quem e o dono, o index.js confere pela
 * conta do Google). Esta classe nao fala com socket nem cria sala: ela pede
 * isso aos `ganchos`, o que deixa testar sem servidor.
 */

const { CATEGORIAS } = require('./questions');
const { TEMAS, TEMA_PADRAO, temaValido, temaParaCriar } = require('./temas');
const { MODOS, MODOS_SORTEAVEIS, PERGUNTAS_ATE_SORTEIO_PADRAO, AVATARES, QUAL_ESCALA_META } = require('./sala');

// Quem fica do 1o ao 3o leva medalha para o perfil.
const POSICOES_COM_MEDALHA = 3;
const chave = require('./chave');

const TIPOS = ['copa', 'tradicional'];
const METAS = [60, 90, 120, 150, 200];
const META_PADRAO = 90;
const SEGUNDOS = [15, 20, 30];
const SEGUNDOS_PADRAO = 20;
const MAX_NOME = 40;
const MAX_PARTICIPANTES = 64;
/** Quanto tempo cada um tem para banir antes da partida. */
const MS_BANS = 60 * 1000;
/**
 * O intervalo entre as fases da Copa, em minutos: comeca quando a ultima
 * partida da fase acaba. Da para olhar o adversario (para decidir o ban) e
 * respirar. Depois dele vem o minuto dos bans, e entao a partida.
 */
const INTERVALOS = [1, 2, 3, 5, 10];
const INTERVALO_PADRAO = 1;
/** Ate quando da para marcar a hora de comecar. */
const MS_MAX_ATE_COMECAR = 7 * 24 * 60 * 60 * 1000;
/** Depois do fim da partida, quanto a tela do podio fica antes de voltar a chave. */
const MS_VOLTA = 8 * 1000;
/** O servidor reiniciou no intervalo: o minimo para quem joga reconectar. */
const MS_VOLTA_DO_REINICIO = 30 * 1000;
/** Quantas categorias inteiras, e quantas partes delas, cada um pode banir. */
const MAX_CATEGORIAS_BANIDAS = 2;
const MAX_PARTES_BANIDAS = 2;

/**
 * Modos fora do competitivo, e por que. Os de equipe nao cabem num 1 contra 1;
 * o Eu te conheço e o Maria pontuam por pensar igual ao outro, o que nao e
 * disputa; o Cante o refrao ainda esta em beta.
 */
const FORA_DO_COMPETITIVO = {
  'presente-grego': 'Precisa de equipes',
  'dando-dicas': 'Precisa de equipes',
  'eu-te-conheco': 'Precisa de mais gente',
  maria: 'Precisa de mais gente',
  'carta-na-manga': 'Precisa de mais gente',
  cante: 'Em beta'
};

/** O que entra na roleta do competitivo: o Modo Tempo e os sorteaveis da Bagunca que cabem. */
const MODOS_COMPETITIVOS = ['tempo', ...MODOS_SORTEAVEIS]
  .filter((id) => !FORA_DO_COMPETITIVO[id])
  .filter((id) => {
    const modo = MODOS.find((m) => m.id === id);
    return modo && modo.disponivel && !modo.equipes;
  });

/**
 * Campeonato so de alternativas, para jogar no celular: os dois modos em que
 * a resposta e um toque. O Modo Tempo vem com quatro alternativas em vez do chat.
 */
const MODOS_DE_ALTERNATIVAS = ['tempo', 'qual-musica'];
const modosDoCampeonato = (soAlternativas) => (soAlternativas ? MODOS_DE_ALTERNATIVAS : MODOS_COMPETITIVOS);

/** Os modos como a tela de bans mostra: os que valem e os desligados, com o motivo. */
function modosParaBanir(soAlternativas = false) {
  if (soAlternativas) {
    return MODOS.filter((m) => MODOS_DE_ALTERNATIVAS.includes(m.id)).map((m) => ({
      id: m.id, nome: m.nome, icone: m.icone, liberado: true, motivo: null
    }));
  }
  return MODOS
    .filter((m) => !m.bagunca && m.id !== 'equipes' && (MODOS_COMPETITIVOS.includes(m.id) || FORA_DO_COMPETITIVO[m.id]))
    .map((m) => ({
      id: m.id,
      nome: m.nome,
      icone: m.icone,
      liberado: MODOS_COMPETITIVOS.includes(m.id),
      motivo: FORA_DO_COMPETITIVO[m.id] || null
    }));
}

const IDS_CATEGORIAS = new Set(CATEGORIAS.map((c) => c.id));
const PARTES = new Set(CATEGORIAS.flatMap((c) => (c.subs || []).map((s) => `${c.id}:${s.id}`)));

/**
 * Confere o ban vindo do cliente: no maximo 1 modo, 2 categorias e 2
 * partes. Tudo opcional — quem nao quer banir nada, nao bane.
 */
function limparBan(bruto, soAlternativas = false) {
  const b = bruto && typeof bruto === 'object' ? bruto : {};
  const modo = modosDoCampeonato(soAlternativas).includes(b.modo) ? b.modo : null;
  if (b.modo && !modo) return { erro: 'Esse modo nao pode ser banido.' };
  // `categoria` (uma so) e o formato antigo do cliente: ainda vale.
  const pedidas = Array.isArray(b.categorias) ? b.categorias : b.categoria ? [b.categoria] : [];
  const categorias = [...new Set(pedidas.filter((c) => IDS_CATEGORIAS.has(c)))];
  if (categorias.length !== new Set(pedidas).size) return { erro: 'Categoria invalida.' };
  if (categorias.length > MAX_CATEGORIAS_BANIDAS) return { erro: `No maximo ${MAX_CATEGORIAS_BANIDAS} categorias.` };
  const subs = Array.isArray(b.subs) ? [...new Set(b.subs.filter((s) => PARTES.has(s)))] : [];
  if (Array.isArray(b.subs) && subs.length !== new Set(b.subs).size) return { erro: 'Parte de categoria invalida.' };
  if (subs.length > MAX_PARTES_BANIDAS) return { erro: `No maximo ${MAX_PARTES_BANIDAS} partes.` };
  return { ban: { modo, categorias, subs } };
}

/** Conta quantas vezes cada coisa foi banida. */
function contar(lista) {
  const conta = new Map();
  for (const item of lista) if (item) conta.set(item, (conta.get(item) || 0) + 1);
  return conta;
}

/**
 * O que sobra de uma lista depois dos bans. Se os bans levarem tudo (no
 * Tradicional, com muita gente, da), fica o que foi menos banido.
 */
function sobra(todos, conta) {
  const livres = todos.filter((id) => !conta.has(id));
  if (livres.length) return livres;
  const menor = Math.min(...todos.map((id) => conta.get(id) || 0));
  return todos.filter((id) => (conta.get(id) || 0) === menor);
}

/**
 * A configuracao da partida a partir dos bans. Sai "crua", no formato que o
 * cliente mandaria: o index.js passa pela mesma validacao das salas normais.
 */
function configDaPartida(bans, { metaPontos, segundosPorPergunta, soAlternativas = false }) {
  const modos = sobra(modosDoCampeonato(soAlternativas), contar(bans.map((b) => b.modo)));
  const categorias = sobra(CATEGORIAS.map((c) => c.id), contar(bans.flatMap((b) => b.categorias || [])));
  const fora = [...new Set(bans.flatMap((b) => b.subs || []))]
    .filter((s) => categorias.includes(s.split(':')[0]));
  const comTempo = modos.includes('tempo');
  const outros = modos.filter((id) => id !== 'tempo');
  const base = { categorias, subs: [], fora, metaPontos, segundosPorPergunta, proporcaoImagem: 'livre' };

  if (soAlternativas) {
    // Um dos dois banido: a partida e o outro, sem roleta. Com os dois, a
    // Bagunca paga na escala deles (`porReta`): 1000 a 100, so pelo relogio.
    const soUm = modos.length === 1;
    return {
      config: {
        ...base,
        resposta: 'alternativas',
        ...(soUm ? { modo: modos[0] } : { modo: 'bagunca', modosBagunca: outros, perguntasAteSorteio: PERGUNTAS_ATE_SORTEIO_PADRAO })
      },
      modos,
      semTempo: !comTempo,
      porReta: !soUm
    };
  }

  // So sobrou o Modo Tempo: a partida e ele, sem roleta.
  if (!outros.length) return { config: { ...base, modo: 'tempo' }, modos, semTempo: false };
  return {
    config: {
      ...base,
      modo: 'bagunca',
      modosBagunca: outros,
      // Sem o Modo Tempo, toda rodada e sorteada — e ele nao entra na roleta.
      perguntasAteSorteio: comTempo ? PERGUNTAS_ATE_SORTEIO_PADRAO : 0
    },
    modos,
    semTempo: !comTempo
  };
}

/**
 * Confere o que o dono mandou para criar o campeonato.
 * @returns {{ dados } | { erro }}
 */
function validarCriacao(bruto) {
  const b = bruto && typeof bruto === 'object' ? bruto : {};
  const nome = typeof b.nome === 'string' ? b.nome.replace(/\s+/g, ' ').trim().slice(0, MAX_NOME) : '';
  if (nome.length < 3) return { erro: 'De um nome ao campeonato (3 letras ou mais).' };
  if (!TIPOS.includes(b.tipo)) return { erro: 'Escolha Copa ou Tradicional.' };
  // O presencial e so no Tradicional: uma partida so, todo mundo na tela.
  const presencial = b.presencial === true;
  const tipo = presencial ? 'tradicional' : b.tipo;
  const meta = Number(b.metaPontos);
  const seg = Number(b.segundosPorPergunta);
  const intervalo = Number(b.intervaloMin);
  // Hora de comecar: opcional. Sem ela, quem organiza sorteia quando quiser.
  let inicioEm = null;
  if (b.inicioEm !== undefined && b.inicioEm !== null && b.inicioEm !== '') {
    inicioEm = Number(b.inicioEm);
    if (!Number.isFinite(inicioEm)) return { erro: 'Hora de comecar invalida.' };
    if (inicioEm < Date.now() + 30 * 1000) return { erro: 'Essa hora ja passou: escolha uma hora mais para frente.' };
    if (inicioEm > Date.now() + MS_MAX_ATE_COMECAR) return { erro: 'Marque o comeco para daqui a no maximo 7 dias.' };
  }
  return {
    dados: {
      nome,
      tipo,
      metaPontos: METAS.includes(meta) ? meta : META_PADRAO,
      segundosPorPergunta: SEGUNDOS.includes(seg) ? seg : SEGUNDOS_PADRAO,
      tema: temaParaCriar(b.tema),
      soAlternativas: b.soAlternativas === true,
      presencial,
      // De teste: joga igual, mas sem taca e sem medalha no perfil.
      valendo: b.valendo !== false,
      intervaloMin: INTERVALOS.includes(intervalo) ? intervalo : INTERVALO_PADRAO,
      inicioEm
    }
  };
}

class Campeonato {
  /**
   * @param {{codigo:string, nome:string, tipo:string, metaPontos:number, segundosPorPergunta:number, dono:string, donoNome:string}} dados
   * @param {object} ganchos
   *   publicar(camp)                         o estado mudou
   *   abrirSala(camp, alvo, cru, jogadores)  cria a sala da partida; devolve o codigo dela
   *   fecharSala(codigo)                     a partida acabou e a sala pode sumir
   *   acabou(camp)                           saiu a classificacao final (medalhas)
   *   agendar(fn, ms) / cancelar(h)          relogio (os testes trocam)
   */
  constructor(dados, ganchos) {
    Object.assign(this, {
      codigo: dados.codigo,
      nome: dados.nome,
      tipo: dados.tipo,
      metaPontos: dados.metaPontos,
      segundosPorPergunta: dados.segundosPorPergunta,
      tema: temaValido(dados.tema),
      soAlternativas: dados.soAlternativas === true,
      presencial: dados.presencial === true,
      valendo: dados.valendo !== false,
      intervaloMin: INTERVALOS.includes(dados.intervaloMin) ? dados.intervaloMin : INTERVALO_PADRAO,
      inicioEm: Number.isFinite(dados.inicioEm) ? dados.inicioEm : null,
      dono: dados.dono,
      donoNome: dados.donoNome || ''
    });
    this.ganchos = {
      publicar: () => {},
      abrirSala: () => null,
      fecharSala: () => {},
      placarAoVivo: () => null,
      acabou: () => {},
      agendar: (fn, ms) => { const t = setTimeout(fn, ms); if (t.unref) t.unref(); return t; },
      cancelar: (t) => clearTimeout(t),
      ...ganchos
    };
    this.criadoEm = Date.now();
    this.estado = 'inscricao';   // inscricao | andamento | fim | cancelado
    /** @type {Map<string, {id, cliente, nickname, avatar, online}>} */
    this.participantes = new Map();
    this.proximoId = 1;
    this.partidas = [];          // Copa
    this.geral = null;           // Tradicional: a partida unica
    this.salas = new Map();      // codigo da sala -> partida (ou this.geral)
    this.classificacao = null;   // [{ id, posicao, pontos? }]
    this.acabouEm = null;
    this.vazioDesde = null;      // em andamento e ninguem conectado (o index.js recolhe)
    // Copa: a fase da vez. { numero, estado: 'intervalo' | 'partidas', prazo, relogio }
    this.fase = null;
    this.totalFases = 0;
    // Deu a hora marcada com menos de 2 inscritos: espera quem organiza.
    this.horaPassou = false;
    // Presencial: a carteirinha do aparelho que e a tela, e o nome dele.
    this.telaCliente = null;
    this.telaNome = '';
    this.relogioInicio = this.inicioEm
      ? this.ganchos.agendar(() => this.iniciarNaHora(), Math.max(0, this.inicioEm - Date.now()))
      : null;
  }

  /* ------------------------------- Guardar ------------------------------- */

  /** Tudo o que e preciso para remontar o campeonato depois de um reinicio. */
  guardado() {
    // Relogio e sala sao deste processo; o ban e um Map, e vai como pares.
    const alvo = ({ relogio, sala, bans, ...resto }) => ({ ...resto, bans: bans ? [...bans] : null });
    return {
      codigo: this.codigo,
      nome: this.nome,
      tipo: this.tipo,
      metaPontos: this.metaPontos,
      segundosPorPergunta: this.segundosPorPergunta,
      tema: this.tema,
      soAlternativas: this.soAlternativas,
      presencial: this.presencial,
      valendo: this.valendo,
      intervaloMin: this.intervaloMin,
      inicioEm: this.inicioEm,
      dono: this.dono,
      donoNome: this.donoNome,
      criadoEm: this.criadoEm,
      estado: this.estado,
      participantes: [...this.participantes.values()].map(({ id, cliente, nickname, avatar }) => ({ id, cliente, nickname, avatar })),
      proximoId: this.proximoId,
      partidas: this.partidas.map(alvo),
      geral: this.geral ? alvo(this.geral) : null,
      classificacao: this.classificacao,
      acabouEm: this.acabouEm,
      vazioDesde: this.vazioDesde,
      fase: this.fase ? { numero: this.fase.numero, estado: this.fase.estado, prazo: this.fase.prazo } : null,
      totalFases: this.totalFases,
      horaPassou: this.horaPassou,
      telaCliente: this.telaCliente,
      telaNome: this.telaNome
    };
  }

  /**
   * Remonta o que `guardado()` salvou. Todo mundo volta offline, ate reconectar.
   * O intervalo segue de onde estava; a partida que bania ou jogava perdeu a
   * sala com o servidor, entao abre os bans de novo.
   */
  static restaurar(dados, ganchos) {
    const camp = new Campeonato(dados, ganchos);
    const alvo = ({ bans, ...resto }) => ({ ...resto, ...(bans ? { bans: new Map(bans) } : {}) });
    Object.assign(camp, {
      criadoEm: dados.criadoEm,
      estado: dados.estado,
      participantes: new Map(dados.participantes.map((p) => [p.id, { ...p, online: false }])),
      proximoId: dados.proximoId,
      partidas: dados.partidas.map(alvo),
      geral: dados.geral ? alvo(dados.geral) : null,
      classificacao: dados.classificacao,
      acabouEm: dados.acabouEm,
      vazioDesde: dados.vazioDesde,
      fase: dados.fase ? { ...dados.fase, relogio: null } : null,
      totalFases: dados.totalFases,
      horaPassou: dados.horaPassou,
      telaCliente: dados.telaCliente,
      telaNome: dados.telaNome
    });
    // A hora marcada so vale para quem ainda esperava por ela.
    if (camp.relogioInicio && (camp.estado !== 'inscricao' || camp.horaPassou)) {
      camp.ganchos.cancelar(camp.relogioInicio);
      camp.relogioInicio = null;
    }
    if (camp.estado !== 'andamento') return camp;

    if (camp.fase && camp.fase.estado === 'intervalo') {
      // Da um tempo para todo mundo reconectar, mesmo se o intervalo venceu no reinicio.
      const ms = Math.max(MS_VOLTA_DO_REINICIO, camp.fase.prazo - Date.now());
      camp.fase.prazo = Date.now() + ms;
      camp.fase.relogio = camp.ganchos.agendar(() => camp.abrirFase(), ms);
    }
    for (const a of [camp.geral, ...camp.partidas]) {
      if (a && (a.estado === 'bans' || a.estado === 'jogando')) camp.abrirBans(a);
    }
    return camp;
  }

  /* ------------------------------ Inscricao ------------------------------ */

  participanteDe(cliente) {
    if (!cliente) return null;
    return [...this.participantes.values()].find((p) => p.cliente === cliente) || null;
  }

  inscrever(cliente, nickname) {
    const ja = this.participanteDe(cliente);
    if (ja) {
      ja.online = true;
      return { participante: ja };
    }
    if (this.estado !== 'inscricao') return { erro: 'As inscricoes deste campeonato ja fecharam.' };
    if (this.presencial && cliente === this.telaCliente) return { erro: 'Este aparelho e a tela do campeonato: ele nao joga.' };
    if (this.participantes.size >= MAX_PARTICIPANTES) return { erro: 'O campeonato esta lotado.' };
    const usado = (nome) => [...this.participantes.values()].some((p) => p.nickname.toLowerCase() === nome.toLowerCase());
    let nome = nickname;
    for (let n = 2; usado(nome); n++) nome = `${nickname} (${n})`;
    // Um icone so dele no campeonato inteiro: e o que vai nas partidas e no podio.
    const usados = new Set([...this.participantes.values()].map((p) => p.avatar));
    const avatar = AVATARES.find((a) => !usados.has(a)) || AVATARES[this.participantes.size % AVATARES.length];
    const participante = { id: `j${this.proximoId++}`, cliente, nickname: nome, avatar, online: true };
    this.participantes.set(participante.id, participante);
    this.ganchos.publicar(this);
    return { participante };
  }

  desinscrever(cliente) {
    const p = this.participanteDe(cliente);
    if (!p || this.estado !== 'inscricao') return false;
    this.participantes.delete(p.id);
    this.ganchos.publicar(this);
    return true;
  }

  /** Trocou de icone na sala da partida: o novo vale para o resto do campeonato. */
  trocarAvatar(cliente, avatar) {
    const p = this.participanteDe(cliente);
    if (!p || !AVATARES.includes(avatar) || p.avatar === avatar) return;
    p.avatar = avatar;
    this.ganchos.publicar(this);
  }

  marcarOnline(cliente, online) {
    const p = this.participanteDe(cliente);
    if (p && p.online !== online) {
      p.online = online;
      this.ganchos.publicar(this);
    }
  }

  /**
   * Presencial: quem organiza escolhe o aparelho que e a tela (pela
   * carteirinha dele). Quem esta inscrito joga, entao nao pode ser a tela.
   */
  definirTela(cliente, nome) {
    if (!this.presencial) return { erro: 'Este campeonato nao e presencial.' };
    if (!cliente) return { erro: 'Aparelho invalido.' };
    if (this.participanteDe(cliente)) return { erro: 'Esse aparelho esta inscrito: quem joga nao pode ser a tela.' };
    this.telaCliente = cliente;
    this.telaNome = String(nome || 'Tela').slice(0, 40);
    this.ganchos.publicar(this);
    return { ok: true };
  }

  /* ------------------------------- Inicio ------------------------------- */

  /** Chegou a hora marcada. */
  iniciarNaHora() {
    this.relogioInicio = null;
    if (this.estado !== 'inscricao') return;
    if (this.participantes.size >= 2) {
      this.iniciar();
      return;
    }
    this.horaPassou = true;
    this.ganchos.publicar(this);
  }

  iniciar() {
    if (this.estado !== 'inscricao') return { erro: 'O campeonato ja comecou.' };
    if (this.participantes.size < 2) return { erro: 'Precisa de pelo menos 2 inscritos.' };
    if (this.relogioInicio) this.ganchos.cancelar(this.relogioInicio);
    this.relogioInicio = null;
    this.estado = 'andamento';
    if (this.tipo === 'copa') {
      this.partidas = chave.montarChave([...this.participantes.keys()]);
      this.totalFases = chave.marcarFases(this.partidas);
      this.proximaFase();
    } else {
      this.geral = { id: 'geral', jogadores: [...this.participantes.keys()], estado: 'pronta' };
      this.abrirBans(this.geral);
    }
    this.ganchos.publicar(this);
    return { ok: true };
  }

  /* -------------------------------- Bans -------------------------------- */

  /* -------------------------------- Fases -------------------------------- */

  /**
   * A proxima fase com partida de verdade (as so de vaga vazia passam reto)
   * comeca pelo intervalo. Quando ele acaba, abrem os bans de todas as
   * partidas dela juntas.
   */
  proximaFase() {
    if (this.fase && this.fase.relogio) this.ganchos.cancelar(this.fase.relogio);
    const pendentes = this.partidas.filter((p) => p.estado !== 'fim');
    if (!pendentes.length) {
      this.fase = null;
      return;
    }
    const numero = Math.min(...pendentes.map((p) => p.fase));
    const ms = this.intervaloMin * 60 * 1000;
    this.fase = {
      numero,
      estado: 'intervalo',
      prazo: Date.now() + ms,
      relogio: this.ganchos.agendar(() => this.abrirFase(), ms)
    };
  }

  /** Acabou o intervalo (ou quem organiza pulou): bans de todas as partidas da fase. */
  abrirFase() {
    if (!this.fase || this.fase.estado !== 'intervalo') return { erro: 'Nao ha intervalo agora.' };
    if (this.fase.relogio) this.ganchos.cancelar(this.fase.relogio);
    Object.assign(this.fase, { estado: 'partidas', prazo: null, relogio: null });
    for (const p of this.partidas) {
      if (p.fase === this.fase.numero && p.estado === 'pronta') this.abrirBans(p);
    }
    this.ganchos.publicar(this);
    return { ok: true };
  }


  /** As partidas da fase da vez acabaram todas? */
  faseAcabou() {
    return Boolean(this.fase) && this.partidas
      .filter((p) => p.fase === this.fase.numero)
      .every((p) => p.estado === 'fim');
  }

  /** A posicao da fase da vez entre as que tem partida de verdade ("fase 2 de 5"). */
  contagemDasFases() {
    const reais = [...new Set(this.partidas.filter((p) => !p.bye).map((p) => p.fase))].sort((a, b) => a - b);
    const atual = this.fase ? reais.indexOf(this.fase.numero) + 1 : 0;
    return { atual: Math.max(atual, 0), total: reais.length };
  }

  jogadoresDe(alvo) {
    return alvo === this.geral ? alvo.jogadores : [alvo.a, alvo.b];
  }

  abrirBans(alvo) {
    alvo.estado = 'bans';
    alvo.bans = new Map();
    alvo.prazo = Date.now() + MS_BANS;
    alvo.relogio = this.ganchos.agendar(() => this.fecharBans(alvo), MS_BANS);
  }

  /** A partida em que este jogador esta banindo agora, se houver. */
  banindoAgora(id) {
    if (this.geral && this.geral.estado === 'bans' && this.geral.jogadores.includes(id)) return this.geral;
    return this.partidas.find((p) => p.estado === 'bans' && (p.a === id || p.b === id)) || null;
  }

  banir(cliente, bruto) {
    const p = this.participanteDe(cliente);
    if (!p) return { erro: 'Voce nao esta inscrito neste campeonato.' };
    const alvo = this.banindoAgora(p.id);
    if (!alvo) return { erro: 'Nao e hora de banir.' };
    const { ban, erro } = limparBan(bruto, this.soAlternativas);
    if (erro) return { erro };
    alvo.bans.set(p.id, ban);
    if (this.jogadoresDe(alvo).every((id) => alvo.bans.has(id))) this.fecharBans(alvo);
    else this.ganchos.publicar(this);
    return { ok: true };
  }

  fecharBans(alvo) {
    if (alvo.estado !== 'bans') return;
    this.ganchos.cancelar(alvo.relogio);
    alvo.relogio = null;
    const { config, modos, semTempo, porReta } = configDaPartida([...alvo.bans.values()], this);
    alvo.modos = modos;
    alvo.categorias = config.categorias;
    alvo.estado = 'jogando';
    const jogadores = this.jogadoresDe(alvo).map((id) => this.participantes.get(id));
    alvo.sala = this.ganchos.abrirSala(this, alvo, { config, semTempo, porReta, porTempo: this.tipo === 'tradicional' }, jogadores) || null;
    if (alvo.sala) this.salas.set(alvo.sala, alvo);
    this.ganchos.publicar(this);
  }

  /* --------------------------------- Fim --------------------------------- */

  /**
   * A sala de uma partida terminou.
   * @param {string} codigoSala
   * @param {{cliente:string, pontos:number}[]} placar do primeiro ao ultimo
   */
  fimDaSala(codigoSala, placar) {
    const alvo = this.salas.get(codigoSala);
    if (!alvo || alvo.estado !== 'jogando') return;
    const idDe = (cliente) => (this.participanteDe(cliente) || {}).id;
    const pontos = new Map(placar.map((l) => [idDe(l.cliente), l.pontos]));

    if (alvo === this.geral) {
      // Quem saiu da sala antes do fim fica embaixo, na ordem da inscricao.
      const ordem = placar.map((l) => idDe(l.cliente)).filter((id) => id && alvo.jogadores.includes(id));
      for (const id of alvo.jogadores) if (!ordem.includes(id)) ordem.push(id);
      let posicao = 0;
      let anterior = null;
      this.classificacao = ordem.map((id, i) => {
        const pts = pontos.has(id) ? pontos.get(id) : null;
        if (pts !== anterior) posicao = i + 1;
        anterior = pts;
        return { id, posicao, pontos: pts };
      });
      alvo.estado = 'fim';
      this.encerrar();
    } else {
      // Quem esta no topo do placar e e um dos dois. Se os dois sairam, fica o lado a.
      const vencedor = placar.map((l) => idDe(l.cliente)).find((id) => id === alvo.a || id === alvo.b) || alvo.a;
      this.registrar(alvo, vencedor, { a: pontos.get(alvo.a) ?? null, b: pontos.get(alvo.b) ?? null });
    }
    this.ganchos.agendar(() => this.ganchos.fecharSala(codigoSala), MS_VOLTA);
    this.salas.delete(codigoSala);
    this.ganchos.publicar(this);
  }

  /**
   * Os pontos de agora de uma partida rolando (o index.js le da sala dela).
   * Na Copa vem { a, b }; no Tradicional, a lista do maior para o menor.
   */
  placarAoVivo(alvo) {
    if (!alvo || alvo.estado !== 'jogando' || !alvo.sala) return null;
    const placar = this.ganchos.placarAoVivo(alvo.sala);
    if (!placar) return null;
    const idDe = (cliente) => (this.participanteDe(cliente) || {}).id;
    const linhas = placar.map((l) => ({ id: idDe(l.cliente), pontos: l.pontos })).filter((l) => l.id);
    if (alvo === this.geral) return linhas.sort((x, y) => y.pontos - x.pontos);
    const pontos = new Map(linhas.map((l) => [l.id, l.pontos]));
    return { a: pontos.get(alvo.a) ?? 0, b: pontos.get(alvo.b) ?? 0 };
  }

  registrar(partida, vencedor, pontos) {
    const r = chave.registrarResultado(this.partidas, partida.id, vencedor, pontos);
    if (r.erro) return r;
    const campeao = chave.campeao(this.partidas);
    if (campeao) {
      if (this.fase && this.fase.relogio) this.ganchos.cancelar(this.fase.relogio);
      this.fase = null;
      this.classificacao = chave.classificacao(this.partidas, [...this.participantes.keys()]);
      this.encerrar();
    } else if (this.faseAcabou()) {
      // A ultima partida da fase acabou: comeca a contar o intervalo da proxima.
      this.proximaFase();
    }
    return r;
  }

  /**
   * O dono decide uma partida na mao: W.O. de quem nao apareceu, ou a sala
   * que travou. Vale com a partida banindo ou jogando.
   */
  darVitoria(idPartida, idJogador) {
    const p = this.partidas.find((x) => x.id === idPartida);
    if (!p || (p.estado !== 'bans' && p.estado !== 'jogando' && p.estado !== 'pronta')) {
      return { erro: 'Essa partida nao esta em jogo.' };
    }
    if (idJogador !== p.a && idJogador !== p.b) return { erro: 'Esse jogador nao esta nessa partida.' };
    if (p.relogio) this.ganchos.cancelar(p.relogio);
    const sala = p.sala;
    if (sala) this.salas.delete(sala);
    const r = this.registrar(p, idJogador, null);
    if (r.erro) return r;
    p.wo = true;
    if (sala) this.ganchos.fecharSala(sala);
    this.ganchos.publicar(this);
    return { ok: true };
  }

  /** Saiu a classificacao: acabou, e quem subiu no podio leva a medalha. */
  encerrar() {
    this.estado = 'fim';
    this.acabouEm = Date.now();
    this.ganchos.acabou(this);
  }

  /** Quem leva medalha: do 1o ao 3o (empatados levam a mesma). O de teste nao da. */
  medalhas() {
    if (!this.valendo) return [];
    return (this.classificacao || [])
      .filter((l) => l.posicao <= POSICOES_COM_MEDALHA)
      .map((l) => ({ ...this.participantes.get(l.id), posicao: l.posicao }))
      .filter((p) => p.cliente);
  }

  cancelar() {
    if (this.estado === 'fim' || this.estado === 'cancelado') return { erro: 'O campeonato ja acabou.' };
    for (const alvo of [...this.partidas, this.geral].filter(Boolean)) {
      if (alvo.relogio) this.ganchos.cancelar(alvo.relogio);
    }
    for (const sala of this.salas.keys()) this.ganchos.fecharSala(sala);
    this.salas.clear();
    if (this.fase && this.fase.relogio) this.ganchos.cancelar(this.fase.relogio);
    if (this.relogioInicio) this.ganchos.cancelar(this.relogioInicio);
    this.relogioInicio = null;
    this.fase = null;
    this.estado = 'cancelado';
    this.acabouEm = Date.now();
    this.ganchos.publicar(this);
    return { ok: true };
  }

  /** A sala em que este jogador tem partida rolando agora. */
  salaDe(cliente) {
    const p = this.participanteDe(cliente);
    if (!p) return null;
    for (const [codigo, alvo] of this.salas) {
      if (this.jogadoresDe(alvo).includes(p.id)) return codigo;
    }
    return null;
  }

  /**
   * Contra quem este jogador joga agora, ou joga a seguir: a partida dele na
   * fase da vez ou, se ela ja passou, a proxima que ja tem os dois lados.
   */
  adversarioDe(cliente) {
    const eu = this.participanteDe(cliente);
    if (!eu || this.tipo !== 'copa' || this.estado !== 'andamento') return null;
    const minha = this.partidas
      .filter((p) => (p.a === eu.id || p.b === eu.id) && p.a && p.b && p.estado !== 'fim')
      .sort((x, y) => x.fase - y.fase)[0];
    if (!minha) return null;
    const outro = this.participantes.get(minha.a === eu.id ? minha.b : minha.a);
    if (!outro) return null;
    // O que ele ja fez neste campeonato: com quem jogou, o placar e o que baniu.
    const historico = this.partidas
      .filter((p) => p.estado === 'fim' && !p.bye && (p.a === outro.id || p.b === outro.id))
      .sort((x, y) => x.fase - y.fase)
      .map((p) => {
        const ladoDele = p.a === outro.id ? 'a' : 'b';
        const contra = p[ladoDele === 'a' ? 'b' : 'a'];
        return {
          partida: p.id,
          contra: contra ? this.participantes.get(contra).nickname : null,
          venceu: p.vencedor === outro.id,
          wo: Boolean(p.wo),
          placar: p.pontos ? [p.pontos[ladoDele], p.pontos[ladoDele === 'a' ? 'b' : 'a']] : null,
          baniu: p.bans ? p.bans.get(outro.id) || null : null
        };
      });
    return { partida: minha.id, fase: minha.fase, jogador: outro, historico };
  }

  /* ------------------------------- Publico ------------------------------- */

  /** O estado para a tela. Nada de carteirinha: ela e o que reconhece a pessoa. */
  publico() {
    const vidas = this.tipo === 'copa' ? chave.vidas(this.partidas, [...this.participantes.keys()]) : new Map();
    // Os bans so aparecem quando a fase fecha, para ninguem banir em resposta.
    const fase = (alvo) => ({
      estado: alvo.estado,
      prazo: alvo.estado === 'bans' ? alvo.prazo : null,
      // O relogio do navegador pode estar adiantado: a tela conta a partir disto.
      restaMs: alvo.estado === 'bans' ? Math.max(0, alvo.prazo - Date.now()) : null,
      baniram: alvo.bans ? [...alvo.bans.keys()] : [],
      bans: alvo.bans && alvo.estado !== 'bans' ? [...alvo.bans].map(([id, b]) => ({ id, ...b })) : null,
      modos: alvo.modos || null,
      sala: alvo.sala || null
    });
    return {
      codigo: this.codigo,
      nome: this.nome,
      tipo: this.tipo,
      tema: this.tema,
      estado: this.estado,
      soAlternativas: this.soAlternativas,
      presencial: this.presencial,
      telaNome: this.telaCliente ? this.telaNome : null,
      // Nas alternativas o acerto vale ate 1000, e a meta vai na mesma escala.
      metaPontos: this.metaPontos * (this.soAlternativas ? QUAL_ESCALA_META : 1),
      segundosPorPergunta: this.segundosPorPergunta,
      donoNome: this.donoNome,
      valendo: this.valendo,
      intervaloMin: this.intervaloMin,
      inicioEm: this.inicioEm,
      inicioRestaMs: this.inicioEm && this.estado === 'inscricao' ? Math.max(0, this.inicioEm - Date.now()) : null,
      horaPassou: this.horaPassou,
      fase: this.fase ? {
        numero: this.fase.numero,
        estado: this.fase.estado,
        restaMs: this.fase.prazo ? Math.max(0, this.fase.prazo - Date.now()) : null,
        ...this.contagemDasFases()
      } : null,
      participantes: [...this.participantes.values()].map((p) => ({
        id: p.id, nickname: p.nickname, avatar: p.avatar, online: p.online, vidas: vidas.has(p.id) ? vidas.get(p.id) : 2
      })),
      partidas: this.partidas.map((p) => ({
        id: p.id, chave: p.chave, rodada: p.rodada, ordem: p.ordem,
        a: p.a, b: p.b, vencedor: p.vencedor, bye: p.bye, wo: Boolean(p.wo), pontos: p.pontos, fase: p.fase,
        aoVivo: this.placarAoVivo(p),
        ...fase(p)
      })),
      geral: this.geral ? { jogadores: this.geral.jogadores, aoVivo: this.placarAoVivo(this.geral), ...fase(this.geral) } : null,
      classificacao: this.classificacao,
      modosParaBanir: modosParaBanir(this.soAlternativas),
      maxPartes: MAX_PARTES_BANIDAS,
      maxCategorias: MAX_CATEGORIAS_BANIDAS
    };
  }

  /** Para a lista de campeonatos. */
  resumo() {
    return {
      codigo: this.codigo,
      nome: this.nome,
      tipo: this.tipo,
      tema: this.tema,
      valendo: this.valendo,
      soAlternativas: this.soAlternativas,
      presencial: this.presencial,
      inicioEm: this.inicioEm,
      estado: this.estado,
      inscritos: this.participantes.size,
      donoNome: this.donoNome
    };
  }
}

module.exports = {
  Campeonato, validarCriacao, limparBan, configDaPartida, modosParaBanir,
  MODOS_COMPETITIVOS, MODOS_DE_ALTERNATIVAS, FORA_DO_COMPETITIVO, TIPOS, TEMAS, TEMA_PADRAO, POSICOES_COM_MEDALHA, METAS, META_PADRAO, SEGUNDOS, SEGUNDOS_PADRAO,
  MS_BANS, MS_VOLTA, MAX_PARTES_BANIDAS, MAX_CATEGORIAS_BANIDAS, INTERVALOS, INTERVALO_PADRAO, MS_MAX_ATE_COMECAR
};
