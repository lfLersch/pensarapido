'use strict';

/**
 * Quanto cada pergunta e acertada nas rodadas por alternativas.
 *
 * Fica separado de `dificuldade.js` de proposito: com quatro opcoes, um em
 * cada quatro acerta no chute. Somado aos acertos de quem escreveu, o numero
 * subiria sem a pergunta ficar mais facil. Aqui ele so alimenta a coluna
 * "Alternativas" da aba Estatisticas, e nao mexe na dificuldade.
 */

const fs = require('fs');
const path = require('path');
const banco = require('./banco');

const ARQUIVO = process.env.ALTERNATIVAS_ARQUIVO || path.join(__dirname, 'dados', 'alternativas.json');
const SALVAR_APOS = 5000; // junta as escritas a cada 5s

/** @type {Map<string, {respostas:number, acertos:number}>} */
const contagem = new Map();
/** Com banco, so vai para la o que mudou desde a ultima gravacao. */
const sujos = new Set();
let pendente = null;

function somar(id, respostas, acertos) {
  const atual = contagem.get(id) || { respostas: 0, acertos: 0 };
  contagem.set(id, { respostas: atual.respostas + respostas, acertos: atual.acertos + acertos });
}

/* ------------------------------ Persistência ------------------------------ */

function lerArquivo() {
  try {
    const bruto = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8'));
    for (const [id, d] of Object.entries(bruto)) {
      if (d && d.respostas > 0 && d.acertos >= 0) somar(id, d.respostas, d.acertos);
    }
  } catch (erro) {
    if (erro.code !== 'ENOENT') {
      console.warn('Nao consegui ler os acertos das alternativas, comecando do zero:', erro.message);
    }
  }
}

/** So grava no banco depois de ler: gravar sem ter lido apagaria o historico. */
let lido = !banco.ativo();

async function lerBanco() {
  const { rows } = await banco.consultar('SELECT id, respostas, acertos FROM perguntas_alternativas');
  // Soma em vez de sobrescrever: o que foi jogado antes da leitura terminar
  // (ou enquanto o banco estava fora) nao se perde.
  for (const { id, respostas, acertos } of rows) somar(id, respostas, acertos);
  lido = true;
  if (sujos.size) agendarSalvamento();
}

function carregar() {
  if (banco.ativo()) return banco.lerComInsistencia('os acertos das alternativas', lerBanco);
  lerArquivo();
  return Promise.resolve();
}

function gravarArquivo() {
  try {
    fs.mkdirSync(path.dirname(ARQUIVO), { recursive: true });
    fs.writeFileSync(ARQUIVO, JSON.stringify(Object.fromEntries(contagem)), 'utf8');
  } catch (erro) {
    console.warn('Nao consegui gravar os acertos das alternativas:', erro.message);
  }
}

async function gravarBanco() {
  if (!sujos.size || !lido) return;
  const ids = [...sujos];
  sujos.clear();
  const linhas = ids.map((id) => contagem.get(id));
  try {
    await banco.consultar(
      `INSERT INTO perguntas_alternativas (id, respostas, acertos)
       SELECT * FROM unnest($1::text[], $2::int[], $3::int[])
       ON CONFLICT (id) DO UPDATE SET respostas = EXCLUDED.respostas, acertos = EXCLUDED.acertos`,
      [ids, linhas.map((d) => d.respostas), linhas.map((d) => d.acertos)]
    );
  } catch (erro) {
    for (const id of ids) sujos.add(id); // tenta de novo na proxima
    console.warn('Nao consegui gravar os acertos das alternativas no banco:', erro.message);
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

/* -------------------------------- Contagem -------------------------------- */

/** Uma rodada por alternativas acabou: quantos podiam responder e quantos acertaram. */
function registrar(id, { respostas, acertos }) {
  if (!id || !(respostas > 0)) return;
  somar(id, respostas, acertos);
  sujos.add(id);
  agendarSalvamento();
}

/** { respostas, acertos } da pergunta, ou null se ela nunca caiu por alternativas. */
function acertosDe(id) {
  return contagem.get(id) || null;
}

const pronto = carregar();
// So vale para o arquivo: o index.js grava no banco quando recebe SIGTERM.
process.on('exit', () => { if (pendente && !banco.ativo()) gravarArquivo(); });

module.exports = { registrar, acertosDe, salvar, pronto };
