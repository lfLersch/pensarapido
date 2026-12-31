'use strict';

/**
 * Os campeonatos, guardados para voltarem quando o servidor reinicia.
 *
 * O convite e mandado dias antes: sem isto, um deploy no meio apagava o
 * campeonato e os inscritos, e o link do convite morria. Guarda o que
 * `Campeonato.guardado()` devolve — a inscricao, a chave, a fase — e, na
 * subida, `Campeonato.restaurar()` remonta. A sala da partida que estava
 * rolando nao volta: essa partida recomeca pelos bans.
 */

const fs = require('fs');
const path = require('path');
const banco = require('./banco');
const { Campeonato } = require('./campeonato');

const ARQUIVO = process.env.CAMPEONATOS_ARQUIVO || path.join(__dirname, 'dados', 'campeonatos.json');
const SALVAR_APOS = 1000; // curto: uma inscricao perdida e alguem fora do campeonato

/** @type {Map<string, Campeonato>} o mapa do index.js */
let campeonatos = new Map();
/** codigo -> o texto da ultima gravacao, para so gravar o que mudou de verdade */
const gravados = new Map();
/** codigo dos que mudaram, e dos que sairam (para apagar) */
const sujos = new Set();
let pendente = null;
/** So grava no banco depois de ler, como os outros contadores. */
let lido = !banco.ativo();

function restaurar(dados, ganchos) {
  if (!dados || !dados.codigo || campeonatos.has(dados.codigo)) return;
  try {
    campeonatos.set(dados.codigo, Campeonato.restaurar(dados, ganchos));
    gravados.set(dados.codigo, JSON.stringify(dados));
  } catch (erro) {
    // Um campeonato estragado nao pode impedir o servidor de subir.
    console.warn(`Nao consegui restaurar o campeonato ${dados.codigo}:`, erro.message);
  }
}

/**
 * Le os campeonatos guardados para dentro do mapa. Resolve quando a subida
 * pode seguir.
 */
function carregar(mapa, ganchos) {
  campeonatos = mapa;
  if (banco.ativo()) {
    return banco.lerComInsistencia('os campeonatos', async () => {
      const { rows } = await banco.consultar('SELECT dados FROM campeonatos');
      for (const { dados } of rows) restaurar(dados, ganchos);
      lido = true;
      if (sujos.size) agendar();
    });
  }
  try {
    for (const dados of Object.values(JSON.parse(fs.readFileSync(ARQUIVO, 'utf8')))) restaurar(dados, ganchos);
  } catch (erro) {
    if (erro.code !== 'ENOENT') console.warn('Nao consegui ler os campeonatos:', erro.message);
  }
  return Promise.resolve();
}

/** O campeonato mudou (ou saiu do mapa): grava daqui a pouco. */
function marcar(codigo) {
  sujos.add(codigo);
  agendar();
}

function agendar() {
  if (pendente) return;
  pendente = setTimeout(salvar, SALVAR_APOS);
  pendente.unref();
}

const guardavel = (codigo) => {
  const camp = campeonatos.get(codigo);
  return camp && camp.estado !== 'cancelado' ? camp : null;
};

async function gravarNoBanco(codigo) {
  const camp = guardavel(codigo);
  if (!camp) {
    await banco.consultar('DELETE FROM campeonatos WHERE codigo = $1', [codigo]);
    gravados.delete(codigo);
    return;
  }
  const texto = JSON.stringify(camp.guardado());
  if (gravados.get(codigo) === texto) return;
  await banco.consultar(
    `INSERT INTO campeonatos (codigo, dados, atualizado_em)
     VALUES ($1, $2::jsonb, now())
     ON CONFLICT (codigo) DO UPDATE SET dados = EXCLUDED.dados, atualizado_em = now()`,
    [codigo, texto]
  );
  gravados.set(codigo, texto);
}

let fila = Promise.resolve();

/** Uma gravacao por vez: duas juntas poderiam deixar no banco a mais velha. */
function salvar() {
  if (pendente) clearTimeout(pendente);
  pendente = null;
  fila = fila.then(gravar);
  return fila;
}

async function gravar() {
  if (!sujos.size || !lido) return;
  const codigos = [...sujos];
  sujos.clear();
  if (banco.ativo()) {
    for (const codigo of codigos) {
      try {
        await gravarNoBanco(codigo);
      } catch (erro) {
        console.warn(`Nao consegui gravar o campeonato ${codigo}:`, erro.message);
        sujos.add(codigo);
      }
    }
    if (sujos.size) setTimeout(agendar, 5000).unref(); // banco fora: tenta de novo sem martelar
    return;
  }
  try {
    const tudo = Object.fromEntries([...campeonatos.keys()].filter(guardavel).map((c) => [c, campeonatos.get(c).guardado()]));
    fs.mkdirSync(path.dirname(ARQUIVO), { recursive: true });
    fs.writeFileSync(ARQUIVO, JSON.stringify(tudo), 'utf8');
  } catch (erro) {
    console.warn('Nao consegui gravar os campeonatos:', erro.message);
  }
}

module.exports = { carregar, marcar, salvar };
