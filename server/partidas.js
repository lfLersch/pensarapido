'use strict';

/**
 * O registro de cada partida, para o dono do jogo avaliar depois.
 *
 * A sala monta o registro enquanto joga (rodadas, quem acertou e quando, e o
 * que cada navegador contou que aconteceu: perdeu o foco, voltou, copiou,
 * abriu o menu...). Quando a partida termina, ele vem para ca e fica guardado.
 * Nada disso aparece no jogo: so o dono, com a chave, ve em /partidas.html.
 *
 * Com `DATABASE_URL` mora na tabela `partidas`; sem ela, em
 * `server/dados/partidas.json` (so as ultimas MAX_ARQUIVO).
 */

const fs = require('fs');
const path = require('path');
const banco = require('./banco');

const ARQUIVO = process.env.PARTIDAS_ARQUIVO || path.join(__dirname, 'dados', 'partidas.json');
const MAX_ARQUIVO = 500;
const POR_PAGINA = 30;

/** No modo arquivo: as partidas, da mais nova para a mais velha. */
let lista = null;

function lerArquivo() {
  if (lista) return lista;
  try {
    const bruto = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8'));
    lista = Array.isArray(bruto) ? bruto : [];
  } catch (erro) {
    if (erro.code !== 'ENOENT') console.warn('Nao consegui ler as partidas:', erro.message);
    lista = [];
  }
  return lista;
}

function gravarArquivo() {
  try {
    fs.mkdirSync(path.dirname(ARQUIVO), { recursive: true });
    fs.writeFileSync(ARQUIVO, JSON.stringify(lista), 'utf8');
  } catch (erro) {
    console.warn('Nao consegui gravar as partidas:', erro.message);
  }
}

/** O resumo que a lista mostra, sem os eventos. */
function resumoDe(r) {
  return {
    id: r.id,
    codigo: r.codigo,
    modo: r.modo,
    inicio: r.inicio,
    fim: r.fim,
    aviso: Boolean(r.aviso),
    rodadas: (r.rodadas || []).length,
    eventos: (r.eventos || []).length,
    vencedores: r.vencedores || [],
    jogadores: Object.values(r.jogadores || {}).map((j) => ({
      nickname: j.nickname, pontos: j.pontos, suspeita: j.suspeita || 0, suspeito: Boolean(j.suspeito)
    })),
    isca: r.isca ? { para: r.isca.para, acertou: Boolean(r.isca.acertou) } : null
  };
}

/** Guarda o registro de uma partida que terminou. Erros ficam no log, a partida segue. */
async function guardar(registro) {
  if (!registro) return;
  const r = { ...registro, id: registro.id || `${registro.inicio}-${registro.codigo}` };
  if (banco.ativo()) {
    try {
      await banco.consultar(
        `INSERT INTO partidas (id, inicio, aviso, dados) VALUES ($1, to_timestamp($2 / 1000.0), $3, $4::jsonb)
         ON CONFLICT (id) DO UPDATE SET aviso = EXCLUDED.aviso, dados = EXCLUDED.dados`,
        [r.id, r.inicio, Boolean(r.aviso), JSON.stringify(r)]
      );
    } catch (erro) {
      console.warn('Nao consegui guardar a partida:', erro.message);
    }
    return;
  }
  const todas = lerArquivo();
  const i = todas.findIndex((p) => p.id === r.id);
  if (i >= 0) todas.splice(i, 1);
  todas.unshift(r);
  if (todas.length > MAX_ARQUIVO) todas.length = MAX_ARQUIVO;
  gravarArquivo();
}

/** Uma pagina da lista, mais nova primeiro. `soAviso` fica so com as marcadas. */
async function listar({ pagina = 1, soAviso = false } = {}) {
  const p = Math.max(1, Number(pagina) || 1);
  if (banco.ativo()) {
    const { rows } = await banco.consultar(
      `SELECT dados FROM partidas ${soAviso ? 'WHERE aviso' : ''}
       ORDER BY inicio DESC LIMIT $1 OFFSET $2`,
      [POR_PAGINA + 1, (p - 1) * POR_PAGINA]
    );
    return { partidas: rows.slice(0, POR_PAGINA).map((r) => resumoDe(r.dados)), mais: rows.length > POR_PAGINA };
  }
  const todas = lerArquivo().filter((r) => !soAviso || r.aviso);
  const fatia = todas.slice((p - 1) * POR_PAGINA, p * POR_PAGINA + 1);
  return { partidas: fatia.slice(0, POR_PAGINA).map(resumoDe), mais: fatia.length > POR_PAGINA };
}

/** O registro inteiro de uma partida. */
async function ver(id) {
  if (banco.ativo()) {
    const { rows } = await banco.consultar('SELECT dados FROM partidas WHERE id = $1', [String(id)]);
    return rows[0] ? rows[0].dados : null;
  }
  return lerArquivo().find((r) => r.id === String(id)) || null;
}

module.exports = { guardar, listar, ver, resumoDe };
