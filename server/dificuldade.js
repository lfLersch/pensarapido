'use strict';

/**
 * Dificuldade adaptativa das perguntas.
 *
 * Cada pergunta começa com a dificuldade escrita em questions.js (campo `dif`),
 * e o servidor vai ajustando esse número conforme as partidas acontecem:
 *
 *   - quanto MENOS gente acerta, mais a dificuldade SOBE;
 *   - quanto MAIS demoram para acertar, mais a dificuldade SOBE;
 *   - quanto MENOS a sala acerta do que as notas dela prometiam, mais SOBE.
 *
 * O terceiro ponto fecha o circulo com o perfil: a dificuldade mexe na nota
 * de cada jogador (perfis.js), e a nota de quem jogou mexe na dificuldade.
 * Errar entre craques diz mais que errar entre novatos.
 *
 * A dificuldade NÃO altera a pontuação. Ela ordena o sorteio (a partida
 * começa pelas fáceis) e pesa na nota por categoria do perfil.
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const banco = require('./banco');

const ARQUIVO = process.env.DIFICULDADE_ARQUIVO || path.join(__dirname, 'dados', 'estatisticas.json');
const SALVAR_APOS = 5000; // junta as escritas em disco a cada 5s

// Quanto cada fator pesa na dificuldade observada numa rodada.
const PESO_ACERTO = 0.65;
const PESO_TEMPO = 0.35;

// Peso mínimo de uma rodada nova: garante que a dificuldade continue
// acompanhando mudanças mesmo depois de muitas partidas.
const PESO_MINIMO = 0.10;

// A dificuldade escrita em questions.js entra como se já viesse de algumas
// rodadas. Sem isso, a primeira partida sozinha jogaria o valor para o extremo
// (uma rodada em que ninguém acerta valeria 100 na hora).
const RODADAS_DA_BASE = 4;

// A chance de acerto que a nota promete, a mesma conta do perfil: nota igual
// a dificuldade e meio a meio, 10 pontos acima sao 73%, 10 abaixo 27%.
const ESCALA_NOTA = 10;

// Quantos pontos a surpresa da sala vale. A surpresa vai de -1 (todos que
// deviam errar acertaram) a +1 (todos que deviam acertar erraram).
//
// Na simulacao de `testes/circulo.test.js`, uma pergunta dificil jogada so
// por craques e uma facil jogada so por novatos (as duas com uns 73% de
// acerto) ficavam 5 a 11 pontos separadas sem este ajuste, e 14 a 20 com 50.
// Passando de 80, uma rodada sozinha pesa demais.
const PESO_SURPRESA = 50;

const NIVEIS = [
  { ate: 30,  nome: 'Fácil',         cor: '#22c55e' },
  { ate: 55,  nome: 'Média',         cor: '#eab308' },
  { ate: 75,  nome: 'Difícil',       cor: '#f97316' },
  { ate: 101, nome: 'Muito difícil', cor: '#ef4444' }
];

/** @type {Map<string, {vezes:number, jogadores:number, acertos:number, dificuldade:number, tempoMedio:number}>} */
const estatisticas = new Map();
/** Com banco, so vai para la o que mudou desde a ultima gravacao. */
const sujos = new Set();
let pendente = null;

/* ------------------------------ Persistência ------------------------------ */

function lerArquivo() {
  try {
    const bruto = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8'));
    for (const [id, dados] of Object.entries(bruto)) {
      if (dados && typeof dados.dificuldade === 'number') estatisticas.set(id, dados);
    }
  } catch (erro) {
    if (erro.code !== 'ENOENT') {
      console.warn('Não consegui ler as estatísticas, começando do zero:', erro.message);
    }
  }
}

/** So grava no banco depois de ler: gravar sem ter lido apagaria o historico. */
let lido = !banco.ativo();

async function lerBanco() {
  const { rows } = await banco.consultar(
    'SELECT id, vezes, jogadores, acertos, dificuldade, tempo_medio FROM perguntas_stats'
  );
  for (const linha of rows) {
    // Rodada registrada antes da leitura terminar fica so se ja partiu de
    // mais historico que o banco; senao (o banco estava fora e ela comecou
    // do zero) vale o banco, que sabe muito mais sobre a pergunta.
    const atual = estatisticas.get(linha.id);
    if (atual && atual.vezes >= linha.vezes) continue;
    estatisticas.set(linha.id, {
      vezes: linha.vezes,
      jogadores: linha.jogadores,
      acertos: linha.acertos,
      dificuldade: linha.dificuldade,
      tempoMedio: linha.tempo_medio
    });
  }
  lido = true;
  if (sujos.size) agendarSalvamento();
}

/** Resolve quando as estatísticas já foram lidas (do banco ou do arquivo). */
function carregar() {
  if (banco.ativo()) return banco.lerComInsistencia('as estatisticas das perguntas', lerBanco);
  lerArquivo();
  return Promise.resolve();
}

function gravarArquivo() {
  try {
    fs.mkdirSync(path.dirname(ARQUIVO), { recursive: true });
    fs.writeFileSync(ARQUIVO, JSON.stringify(Object.fromEntries(estatisticas), null, 2), 'utf8');
  } catch (erro) {
    console.warn('Não consegui gravar as estatísticas:', erro.message);
  }
}

async function gravarBanco() {
  if (!sujos.size || !lido) return;
  const ids = [...sujos];
  sujos.clear();
  const linhas = ids.map((id) => estatisticas.get(id));
  try {
    await banco.consultar(
      `INSERT INTO perguntas_stats (id, vezes, jogadores, acertos, dificuldade, tempo_medio)
       SELECT * FROM unnest($1::text[], $2::int[], $3::int[], $4::int[], $5::real[], $6::int[])
       ON CONFLICT (id) DO UPDATE SET
         vezes = EXCLUDED.vezes,
         jogadores = EXCLUDED.jogadores,
         acertos = EXCLUDED.acertos,
         dificuldade = EXCLUDED.dificuldade,
         tempo_medio = EXCLUDED.tempo_medio,
         atualizado_em = now()`,
      [
        ids,
        linhas.map((d) => d.vezes),
        linhas.map((d) => d.jogadores),
        linhas.map((d) => d.acertos),
        linhas.map((d) => d.dificuldade),
        linhas.map((d) => d.tempoMedio)
      ]
    );
  } catch (erro) {
    for (const id of ids) sujos.add(id); // tenta de novo na próxima
    console.warn('Não consegui gravar as estatísticas no banco:', erro.message);
  }
}

function salvar() {
  if (pendente) clearTimeout(pendente);
  pendente = null;
  if (banco.ativo()) return gravarBanco();
  gravarArquivo();
  return Promise.resolve();
}

function agendarSalvamento() {
  if (pendente) return;
  pendente = setTimeout(salvar, SALVAR_APOS);
  pendente.unref();
}

/* -------------------------------- Consulta -------------------------------- */

/**
 * Identificador estável de uma pergunta (muda se o enunciado ou a resposta mudar).
 *
 * A resposta entra no id porque várias perguntas repetem o mesmo enunciado —
 * "De quem é essa bandeira?" e "Quem é este jogador?" aparecem dezenas de vezes.
 * Sem ela, todas dividiriam a mesma estatística.
 */
function idDe(categoria, pergunta, resposta = '') {
  return crypto.createHash('sha1')
    .update(`${categoria}|${pergunta}|${resposta}`)
    .digest('hex')
    .slice(0, 10);
}

function nivelDe(valor) {
  return NIVEIS.find((n) => valor < n.ate) || NIVEIS[NIVEIS.length - 1];
}

/** Dificuldade atual da pergunta: a aprendida, ou a base se ainda não jogou. */
function dificuldadeDe(id, base) {
  const dados = estatisticas.get(id);
  return dados ? dados.dificuldade : base;
}

function estatisticaDe(id) {
  return estatisticas.get(id) || null;
}

/* -------------------------------- Registro -------------------------------- */

/** Chance de acertar uma pergunta desta dificuldade com esta nota. */
function chanceDeAcerto(nota, dificuldade) {
  return 1 / (1 + Math.exp((dificuldade - nota) / ESCALA_NOTA));
}

/**
 * O quanto a sala foi pior do que as notas dela prometiam, de -1 a +1.
 *
 * Cada pessoa tem uma chance esperada (a nota contra a dificuldade de antes
 * da rodada). Errar o que era para acertar soma; acertar o que era para
 * errar subtrai. Nota provisoria pesa na proporcao da confianca: quem nunca
 * jogou a categoria nao diz nada sobre a pergunta.
 */
function surpresaDaSala(sala, dificuldadeAtual) {
  if (!sala || !sala.length) return 0;
  const soma = sala.reduce((total, j) => {
    const esperado = chanceDeAcerto(j.nota, dificuldadeAtual);
    return total + j.confianca * (esperado - (j.acertou ? 1 : 0));
  }, 0);
  return soma / sala.length;
}

/**
 * A dificuldade que UMA rodada sugere, de 0 a 100.
 *
 *   bruta     = 100 x (0,65 x quem errou + 0,35 x tempo)
 *   surpresa  = media de confianca x (chance esperada - acertou)
 *   observada = bruta + 50 x surpresa
 *
 * `sala` e quem viu a pergunta abrir: { nota, confianca, acertou } de cada
 * um, com a nota da categoria da pergunta. Sem sala (modos em que nem todos
 * respondem) nao ha surpresa, e fica so a bruta, como era antes.
 */
function dificuldadeObservada({ jogadores, tempos, duracaoMs, sala, dificuldadeAtual }) {
  const acertos = tempos.length;
  const parteAcerto = 1 - acertos / jogadores;

  // Quem não acertou conta como se tivesse levado a rodada inteira.
  const parteTempo = acertos === 0
    ? 1
    : tempos.reduce((soma, ms) => soma + Math.min(1, ms / duracaoMs), 0) / acertos;

  const bruta = 100 * (PESO_ACERTO * parteAcerto + PESO_TEMPO * parteTempo);
  const ajuste = PESO_SURPRESA * surpresaDaSala(sala, dificuldadeAtual);
  return Math.min(100, Math.max(0, bruta + ajuste));
}

/**
 * O que a estatistica da pergunta vira depois de uma rodada. Nao guarda nada:
 * `registrar` guarda, e a simulacao dos testes usa esta direto.
 */
function proximaEstatistica(anterior, base, rodada) {
  const atual = anterior || { vezes: 0, jogadores: 0, acertos: 0, dificuldade: base, tempoMedio: 0 };
  const { jogadores, tempos } = rodada;
  const observada = dificuldadeObservada({ ...rodada, dificuldadeAtual: atual.dificuldade });

  const peso = Math.max(PESO_MINIMO, 1 / (atual.vezes + RODADAS_DA_BASE));
  const dificuldade = Math.min(100, Math.max(0,
    atual.dificuldade + (observada - atual.dificuldade) * peso
  ));

  const somaTempos = atual.tempoMedio * atual.acertos + tempos.reduce((s, t) => s + t, 0);
  const totalAcertos = atual.acertos + tempos.length;

  return {
    vezes: atual.vezes + 1,
    jogadores: atual.jogadores + jogadores,
    acertos: totalAcertos,
    dificuldade: Math.round(dificuldade * 10) / 10,
    tempoMedio: totalAcertos ? Math.round(somaTempos / totalAcertos) : 0
  };
}

/**
 * Registra o resultado de uma rodada e devolve a dificuldade atualizada.
 *
 * @param {string} id           id da pergunta
 * @param {number} base         dificuldade inicial escrita em questions.js
 * @param {object} rodada
 * @param {number} rodada.jogadores  quantas pessoas podiam responder
 * @param {number[]} rodada.tempos   ms de cada acerto (só de quem acertou)
 * @param {number} rodada.duracaoMs  tempo total que a pergunta ficou no ar
 * @param {object[]} [rodada.sala] { nota, confianca, acertou } de quem viu a pergunta abrir
 */
function registrar(id, base, rodada) {
  const { jogadores, duracaoMs } = rodada;
  if (!jogadores || jogadores < 1 || !duracaoMs) return dificuldadeDe(id, base);

  estatisticas.set(id, proximaEstatistica(estatisticas.get(id), base, rodada));
  sujos.add(id);
  agendarSalvamento();
  return estatisticas.get(id).dificuldade;
}

/** Tudo que já foi aprendido, para inspeção via /api/dificuldades. */
function resumo(perguntasPorId) {
  const linhas = [];
  for (const [id, meta] of perguntasPorId) {
    const dados = estatisticas.get(id);
    const valor = dados ? dados.dificuldade : meta.base;
    linhas.push({
      id,
      categoria: meta.categoria,
      pergunta: meta.pergunta,
      base: meta.base,
      dificuldade: valor,
      nivel: nivelDe(valor).nome,
      vezes: dados ? dados.vezes : 0,
      taxaAcerto: dados && dados.jogadores ? Math.round((dados.acertos / dados.jogadores) * 100) : null,
      tempoMedioMs: dados ? dados.tempoMedio : null
    });
  }
  return linhas.sort((a, b) => b.dificuldade - a.dificuldade);
}

const pronto = carregar();
// So vale para o arquivo: gravar no banco e assincrono e nao cabe no `exit`
// (o index.js grava antes de sair quando recebe SIGTERM).
process.on('exit', () => { if (pendente && !banco.ativo()) gravarArquivo(); });

module.exports = {
  idDe, registrar, dificuldadeDe, estatisticaDe, nivelDe, resumo, salvar, pronto, NIVEIS,
  dificuldadeObservada, proximaEstatistica, surpresaDaSala, chanceDeAcerto,
  ESCALA_NOTA, PESO_SURPRESA
};
