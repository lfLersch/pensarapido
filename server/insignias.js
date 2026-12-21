'use strict';

/**
 * Insignias: uma por categoria, e so uma pessoa tem cada uma.
 *
 * Quem COMECA com a insignia e o melhor da categoria em aproveitamento (a
 * parte das rodadas medidas que acertou), entre quem ja tem pelo menos
 * `MIN_RODADAS` nela. Empate vai para quem jogou mais rodadas, depois para a
 * maior nota.
 *
 * Depois disso ela troca de mao no jogo: numa rodada da categoria em que o
 * dono ERRA e um adversario ACERTA, a insignia vai para o adversario (o
 * primeiro a acertar, se foram varios). Quem toma nao precisa das 10 rodadas:
 * tomou do dono, e dela.
 *
 * Contam as mesmas rodadas da nota por categoria (Modo Tempo e Escalada, so
 * quem viu a pergunta abrir): nos leiloes e no Carrossel quem nao acertou nem
 * sempre errou.
 *
 * Categoria sem dono (ninguem tinha 10 rodadas quando o servidor subiu) ganha
 * um assim que alguem chegar la, na primeira rodada dela que terminar.
 *
 * So tem insignia quem entrou com a conta do Google e jogou nos ultimos
 * `DIAS_SEM_JOGAR` dias. Quem nao cumpre isso nao ganha a de largada, nao
 * toma de ninguem (vai para o proximo que acertou, se ele cumprir) e perde a
 * que tinha: a categoria volta para o melhor entre quem cumpre. A revisao
 * roda quando o servidor sobe, de hora em hora, e antes de cada disputa.
 *
 * O dono e guardado pela chave do perfil (a carteirinha, ou a conta do
 * Google). Quem liga a conta depois de ganhar continua dono: a chave antiga
 * passa pela ligacao antes de comparar.
 *
 * Com `DATABASE_URL` mora na tabela `insignias`; sem ela, em
 * `server/dados/insignias.json`.
 */

const fs = require('fs');
const path = require('path');
const banco = require('./banco');
const perfis = require('./perfis');
const { CATEGORIAS: TODAS } = require('./questions');
const { CATEGORIAS_ESTILO } = require('./musicas');

// As musicas tem uma insignia por estilo, no lugar da de "Ouvir musicas".
const CATEGORIAS = [...TODAS.filter((c) => c.id !== 'ouvir'), ...CATEGORIAS_ESTILO];

const ARQUIVO = process.env.INSIGNIAS_ARQUIVO || path.join(__dirname, 'dados', 'insignias.json');
const SALVAR_APOS = 5000;

/** Rodadas medidas na categoria para disputar a insignia de largada. */
const MIN_RODADAS = 10;

/** Dias sem jogar ate perder as insignias. */
const DIAS_SEM_JOGAR = 14;
const MS_SEM_JOGAR = DIAS_SEM_JOGAR * 24 * 60 * 60 * 1000;
const REVISAR_A_CADA = 60 * 60 * 1000;

/** @type {Map<string, { chave: string, nickname: string, desde: number, trocas: number }>} */
const donos = new Map();
const sujos = new Set();
let pendente = null;
let lidos = !banco.ativo();

const categoriaValida = (id) => CATEGORIAS.some((c) => c.id === id);
const dadosDaCategoria = (id) => CATEGORIAS.find((c) => c.id === id) || { id, nome: id, icone: '❓' };
const mesmaPessoa = (a, b) => Boolean(a && b) && perfis.chaveDe(a) === perfis.chaveDe(b);
const aproveitamento = (f) => (f.rodadas ? f.acertos / f.rodadas : 0);
const porcento = (f) => Math.round(1000 * aproveitamento(f)) / 10;

/** Pode ter insignia: conta do Google e jogou nos ultimos DIAS_SEM_JOGAR dias. */
function podeTer(chave, agora = Date.now()) {
  return perfis.ehConta(chave) && agora - perfis.ultimaVezDe(chave) <= MS_SEM_JOGAR;
}

/* ------------------------------ Persistencia ------------------------------ */

function normalizar(bruto) {
  if (!bruto || typeof bruto.chave !== 'string' || !bruto.chave) return null;
  return {
    chave: bruto.chave,
    nickname: String(bruto.nickname || ''),
    desde: Number(bruto.desde) || Date.now(),
    trocas: Number(bruto.trocas) || 0
  };
}

function lerArquivo() {
  try {
    const bruto = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8'));
    for (const [categoria, dono] of Object.entries(bruto || {})) {
      const d = normalizar(dono);
      if (d) donos.set(categoria, d);
    }
  } catch (erro) {
    if (erro.code !== 'ENOENT') console.warn('Nao consegui ler as insignias, comecando do zero:', erro.message);
  }
}

async function lerBanco() {
  const { rows } = await banco.consultar('SELECT categoria, dados FROM insignias');
  for (const { categoria, dados } of rows) {
    const d = normalizar(dados);
    if (d) donos.set(categoria, d);
  }
  lidos = true;
  if (sujos.size) agendarSalvamento();
}

function carregar() {
  if (banco.ativo()) return banco.lerComInsistencia('as insignias', lerBanco);
  lerArquivo();
  return Promise.resolve();
}

function gravarArquivo() {
  try {
    fs.mkdirSync(path.dirname(ARQUIVO), { recursive: true });
    fs.writeFileSync(ARQUIVO, JSON.stringify(Object.fromEntries(donos)), 'utf8');
  } catch (erro) {
    console.warn('Nao consegui gravar as insignias:', erro.message);
  }
}

async function gravarBanco() {
  if (!sujos.size || !lidos) return;
  const categorias = [...sujos].filter((c) => donos.has(c));
  const semDono = [...sujos].filter((c) => !donos.has(c));
  sujos.clear();
  try {
    if (semDono.length) await banco.consultar('DELETE FROM insignias WHERE categoria = ANY($1::text[])', [semDono]);
    if (!categorias.length) return;
    await banco.consultar(
      `INSERT INTO insignias (categoria, dados, atualizado_em)
       SELECT c, d::jsonb, now() FROM unnest($1::text[], $2::text[]) AS t(c, d)
       ON CONFLICT (categoria) DO UPDATE SET dados = EXCLUDED.dados, atualizado_em = now()`,
      [categorias, categorias.map((c) => JSON.stringify(donos.get(c)))]
    );
  } catch (erro) {
    for (const c of [...categorias, ...semDono]) sujos.add(c);
    console.warn('Nao consegui gravar as insignias no banco:', erro.message);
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

function marcar(categoria) {
  sujos.add(categoria);
  agendarSalvamento();
}

/* --------------------------------- Regras --------------------------------- */

/**
 * Os melhores da categoria em aproveitamento, com pelo menos `minimo` rodadas,
 * entre quem pode ter insignia. Empate: mais rodadas, depois maior nota.
 */
function melhoresDaCategoria(categoria, limite = 3, minimo = MIN_RODADAS, agora = Date.now()) {
  return perfis.fichasDaCategoria(categoria)
    .filter((f) => f.rodadas >= minimo && f.nickname && podeTer(f.chave, agora))
    .sort((a, b) => aproveitamento(b) - aproveitamento(a) || b.rodadas - a.rodadas || b.nota - a.nota)
    .slice(0, limite)
    .map((f) => ({ chave: f.chave, nickname: f.nickname, rodadas: f.rodadas, acertos: f.acertos, aproveitamento: porcento(f) }));
}

/**
 * Da a insignia de largada a categoria que ainda nao tem dono, se alguem ja
 * tiver as 10 rodadas. Devolve o dono novo (ou null).
 */
function semearCategoria(categoria, agora = Date.now()) {
  if (donos.has(categoria) || !categoriaValida(categoria)) return null;
  const [melhor] = melhoresDaCategoria(categoria, 1, MIN_RODADAS, agora);
  if (!melhor) return null;
  const dono = { chave: melhor.chave, nickname: melhor.nickname, desde: Date.now(), trocas: 0 };
  donos.set(categoria, dono);
  marcar(categoria);
  return dono;
}

/** Semeia todas as categorias sem dono. Devolve quantas ganharam. */
function semear(agora = Date.now()) {
  let novas = 0;
  for (const c of CATEGORIAS) if (semearCategoria(c.id, agora)) novas += 1;
  return novas;
}

/** Tira a insignia de quem nao pode mais ter (sem conta do Google, ou parado). */
function revogarSePreciso(categoria, agora = Date.now()) {
  const dono = donos.get(categoria);
  if (!dono || podeTer(dono.chave, agora)) return null;
  donos.delete(categoria);
  marcar(categoria);
  return dono;
}

/**
 * A revisao: tira as insignias de quem nao pode mais ter e da as categorias
 * que ficaram sem dono para o melhor entre quem pode. Devolve as que sairam.
 */
function revisar(agora = Date.now()) {
  if (!lidos) return [];
  const tiradas = [];
  for (const categoria of [...donos.keys()]) {
    const dono = revogarSePreciso(categoria, agora);
    if (dono) tiradas.push({ categoria, nickname: dono.nickname });
  }
  semear(agora);
  return tiradas;
}

/**
 * Uma rodada medida da categoria terminou.
 *
 * @param {string} categoria
 * @param {Array<{ cliente: string, nickname: string, acertou: boolean, posicao?: number|null }>} rodada
 *   quem viu a pergunta abrir (so com carteirinha)
 * @returns {null | { tipo: 'tomou', categoria, de, para } | { tipo: 'largada', categoria, para }}
 *   o que aconteceu com a insignia, para a sala anunciar
 */
function disputar(categoria, rodada) {
  // Sem ter lido do banco nao se sabe quem e o dono: nada troca de mao.
  if (!lidos || !categoria || !categoriaValida(categoria)) return null;
  const gente = (rodada || []).filter((r) => r && r.cliente);

  revogarSePreciso(categoria);
  const dono = donos.get(categoria);
  if (!dono) {
    const novo = semearCategoria(categoria);
    return novo ? { tipo: 'largada', categoria, para: novo.nickname, chave: novo.chave } : null;
  }

  const doDono = gente.find((r) => mesmaPessoa(r.cliente, dono.chave));
  if (!doDono) return null;
  // O dono joga com outro nickname hoje: a insignia mostra o de agora.
  if (doDono.nickname && doDono.nickname !== dono.nickname) {
    dono.nickname = doDono.nickname;
    marcar(categoria);
  }
  if (doDono.acertou) return null;

  // O primeiro a acertar leva; quem nao pode ter insignia (sem conta do
  // Google) fica de fora, e ela vai para o proximo que acertou.
  const quemAcertou = gente
    .filter((r) => r.acertou && !mesmaPessoa(r.cliente, dono.chave) && podeTer(r.cliente))
    .sort((a, b) => (a.posicao ?? Infinity) - (b.posicao ?? Infinity));
  if (!quemAcertou.length) return null;

  const tomador = quemAcertou[0];
  const anterior = dono.nickname;
  donos.set(categoria, {
    chave: perfis.chaveDe(tomador.cliente),
    nickname: tomador.nickname,
    desde: Date.now(),
    trocas: dono.trocas + 1
  });
  marcar(categoria);
  return { tipo: 'tomou', categoria, de: anterior, para: tomador.nickname, chave: perfis.chaveDe(tomador.cliente) };
}

/* --------------------------------- Leitura -------------------------------- */

/** As categorias cuja insignia esta com quem joga com esta carteirinha. */
function doCliente(cliente) {
  if (!cliente) return [];
  const minhas = [];
  for (const [categoria, dono] of donos) {
    if (mesmaPessoa(cliente, dono.chave)) minhas.push(categoria);
  }
  return minhas;
}

/** As insignias de quem joga com esta carteirinha, para o perfil. */
function verDoCliente(cliente) {
  return doCliente(cliente).map((categoria) => {
    const c = dadosDaCategoria(categoria);
    return { categoria, nome: c.nome, icone: c.icone, desde: donos.get(categoria).desde };
  });
}

/**
 * Todas as categorias: o dono da insignia (com o aproveitamento dele na
 * categoria) e os 3 melhores em aproveitamento (com 10 rodadas ou mais).
 * A chave do perfil nao sai daqui: ela e a carteirinha de alguem. Com
 * `cliente`, o dono que for essa pessoa vem marcado com `eu`.
 */
function quadro(cliente = null) {
  return CATEGORIAS.map((c) => {
    const dono = donos.get(c.id);
    // O aproveitamento do dono na categoria (de agora, nao o de quando ganhou).
    const ficha = dono && perfis.fichasDaCategoria(c.id)
      .find((f) => perfis.chaveDe(f.chave) === perfis.chaveDe(dono.chave));
    return {
      categoria: c.id,
      nome: c.nome,
      icone: c.icone,
      dono: dono
        ? {
            nickname: dono.nickname,
            desde: dono.desde,
            trocas: dono.trocas,
            aproveitamento: ficha ? porcento(ficha) : null,
            rodadas: ficha ? ficha.rodadas : 0,
            // So quem pergunta pela propria carteirinha fica sabendo que e dele.
            eu: Boolean(cliente) && mesmaPessoa(cliente, dono.chave)
          }
        : null,
      melhores: melhoresDaCategoria(c.id, 3).map(({ chave, ...resto }) => resto)
    };
  });
}

/** So para os testes. */
function esquecer() {
  donos.clear();
  sujos.clear();
}

function revisarEContar() {
  const tiradas = revisar();
  for (const t of tiradas) console.log(`Insignia de ${t.categoria} saiu de ${t.nickname} (sem conta do Google ou ${DIAS_SEM_JOGAR}+ dias sem jogar).`);
  return tiradas;
}

const pronto = Promise.all([carregar(), perfis.pronto]).then(() => {
  if (!lidos) return;
  revisarEContar();
  const novas = semear();
  if (novas) console.log(`Insignias de largada: ${novas} categoria(s) ganharam dono.`);
  setInterval(revisarEContar, REVISAR_A_CADA).unref();
});
process.on('exit', () => { if (pendente && !banco.ativo()) gravarArquivo(); });

module.exports = {
  MIN_RODADAS, DIAS_SEM_JOGAR, podeTer, revisar, disputar, semear, melhoresDaCategoria, doCliente, verDoCliente, quadro, salvar, pronto, esquecer
};
