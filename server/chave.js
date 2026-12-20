'use strict';

/**
 * A chave da Copa: dupla eliminacao, 1 contra 1.
 *
 * Todo mundo comeca na chave dos vencedores (W). Quem perde la cai para a
 * chave dos perdedores (L) — e a "vida extra". Quem perde na L esta fora. O
 * campeao da W e o da L se encontram na grande final (F1), uma partida so: quem
 * vem da W nao tem vantagem, e quem ganhar e o campeao.
 *
 * O chaveamento e sorteado. Com gente que nao fecha uma potencia de 2, sobram
 * vagas vazias (bye): quem cai contra a vaga vazia passa direto, e a vaga
 * vazia continua "descendo" a chave sem ninguem jogar contra ela.
 *
 * Cada lado de uma partida diz de onde vem quem joga ali:
 *   { jogador: id }      ja sabido desde o sorteio
 *   { vencedorDe: id }   quem ganhar aquela partida
 *   { perdedorDe: id }   quem perder aquela partida
 *   null                 vaga vazia
 *
 * Tudo aqui e puro: nada de relogio nem de socket. Quem joga e o campeonato.js.
 */

function embaralhar(lista, aleatorio = Math.random) {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(aleatorio() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

function proximaPotencia(n) {
  let p = 2;
  while (p < n) p *= 2;
  return p;
}

/**
 * Sorteia o chaveamento e monta todas as partidas, das primeiras a final.
 *
 * @param {string[]} ids quem joga (2 ou mais)
 * @returns {object[]} as partidas, na ordem em que a tela desenha
 */
function montarChave(ids, aleatorio = Math.random) {
  const sorteados = embaralhar(ids, aleatorio);
  const n = proximaPotencia(sorteados.length);
  const k = Math.log2(n);
  const partidas = [];

  const nova = (chave, rodada, ordem, a, b) => {
    const p = {
      id: `${chave}${rodada}-${ordem + 1}`,
      chave, rodada, ordem,
      origem: { a, b },
      a: null, b: null,            // quem joga, quando ja se sabe
      estado: 'espera',            // espera | pronta | bans | jogando | fim
      vencedor: null, perdedor: null,
      bye: false,                  // terminou sem jogo (vaga vazia)
      pontos: null                 // { a, b } no fim do jogo
    };
    partidas.push(p);
    return p;
  };

  // Primeira rodada: cada partida tem pelo menos um jogador, e as vagas
  // vazias caem espalhadas por sorteio — nunca duas vazias juntas.
  const metade = n / 2;
  const primeiros = sorteados.slice(0, metade);
  const resto = sorteados.slice(metade);
  const comDois = new Set(embaralhar([...Array(metade).keys()], aleatorio).slice(0, resto.length));
  let r = 0;
  const w = [[]];
  for (let i = 0; i < metade; i++) {
    w[0].push(nova('W', 1, i, { jogador: primeiros[i] }, comDois.has(i) ? { jogador: resto[r++] } : null));
  }
  for (let rodada = 2; rodada <= k; rodada++) {
    const antes = w[rodada - 2];
    const agora = [];
    for (let i = 0; i < antes.length / 2; i++) {
      agora.push(nova('W', rodada, i, { vencedorDe: antes[2 * i].id }, { vencedorDe: antes[2 * i + 1].id }));
    }
    w.push(agora);
  }

  // Chave dos perdedores. Com 2 pessoas ela nao tem partida: quem perde a W
  // ja e o "campeao" da L e vai para a final.
  let campeaoDaL;
  if (k === 1) {
    campeaoDaL = { perdedorDe: w[0][0].id };
  } else {
    let rodadaL = 1;
    let agora = [];
    for (let i = 0; i < w[0].length / 2; i++) {
      agora.push(nova('L', rodadaL, i, { perdedorDe: w[0][2 * i].id }, { perdedorDe: w[0][2 * i + 1].id }));
    }
    for (let rodadaW = 2; rodadaW <= k; rodadaW++) {
      // Quem cai da W entra aqui. A ordem vai invertida para nao repetir
      // logo de cara o confronto que acabou de acontecer.
      const caem = w[rodadaW - 1];
      rodadaL++;
      agora = agora.map((p, i) => nova('L', rodadaL, i,
        { vencedorDe: p.id }, { perdedorDe: caem[caem.length - 1 - i].id }));
      if (rodadaW < k) {
        rodadaL++;
        const juntas = [];
        for (let i = 0; i < agora.length / 2; i++) {
          juntas.push(nova('L', rodadaL, i, { vencedorDe: agora[2 * i].id }, { vencedorDe: agora[2 * i + 1].id }));
        }
        agora = juntas;
      }
    }
    campeaoDaL = { vencedorDe: agora[0].id };
  }

  nova('F', 1, 0, { vencedorDe: w[k - 1][0].id }, campeaoDaL);

  resolver(partidas);
  return partidas;
}

const porId = (partidas, id) => partidas.find((p) => p.id === id);

/** Quem ocupa um lado: { pronto, id } — id null e vaga vazia. */
function ladoDe(partidas, origem) {
  if (!origem) return { pronto: true, id: null };
  if (origem.jogador) return { pronto: true, id: origem.jogador };
  const fonte = porId(partidas, origem.vencedorDe || origem.perdedorDe);
  if (!fonte || fonte.estado !== 'fim') return { pronto: false, id: null };
  return { pronto: true, id: origem.vencedorDe ? fonte.vencedor : fonte.perdedor };
}

/**
 * Anda a chave: preenche quem ja se sabe, passa direto quem caiu contra vaga
 * vazia e marca como `pronta` a partida que tem os dois jogadores.
 */
function resolver(partidas) {
  let mudou = true;
  while (mudou) {
    mudou = false;
    for (const p of partidas) {
      if (p.estado !== 'espera') continue;

      const a = ladoDe(partidas, p.origem.a);
      const b = ladoDe(partidas, p.origem.b);
      // Quem ja se sabe aparece na tela antes do adversario: quem caiu da
      // chave dos vencedores ve na hora onde vai jogar a repescagem.
      p.a = a.id;
      p.b = b.id;
      if (!a.pronto || !b.pronto) continue;
      if (a.id && b.id) {
        p.estado = 'pronta';
      } else {
        // Vaga vazia: quem esta passa direto, e ninguem perde.
        Object.assign(p, { estado: 'fim', bye: true, vencedor: a.id || b.id || null, perdedor: null });
      }
      mudou = true;
    }
  }
}

/** Fecha uma partida com o vencedor e anda a chave. */
function registrarResultado(partidas, idPartida, vencedor, pontos = null) {
  const p = porId(partidas, idPartida);
  if (!p || p.estado === 'fim' || p.estado === 'espera') return { erro: 'Essa partida nao esta em jogo.' };
  if (vencedor !== p.a && vencedor !== p.b) return { erro: 'Esse jogador nao esta nessa partida.' };
  Object.assign(p, {
    estado: 'fim',
    vencedor,
    perdedor: vencedor === p.a ? p.b : p.a,
    pontos
  });
  resolver(partidas);
  return { ok: true, partida: p };
}

/**
 * Separa as partidas em fases que acontecem no mesmo horario. Cada partida
 * fica o mais tarde que da sem atrasar o fim: assim a final dos vencedores
 * cai junto com a semifinal da repescagem, e assim por diante — quem ganha
 * espera a repescagem andar, e ninguem joga duas vezes na mesma fase.
 * Grava `fase` (1, 2, ...) em cada partida e devolve quantas fases sao.
 */
function marcarFases(partidas) {
  const dependentes = new Map(partidas.map((p) => [p.id, []]));
  for (const p of partidas) {
    for (const lado of [p.origem.a, p.origem.b]) {
      const fonte = lado && (lado.vencedorDe || lado.perdedorDe);
      if (fonte) dependentes.get(fonte).push(p.id);
    }
  }
  // Quantas partidas ainda vem depois desta, no caminho mais longo ate a final.
  const ateOFim = new Map();
  const medir = (id) => {
    if (!ateOFim.has(id)) {
      const depois = dependentes.get(id);
      ateOFim.set(id, depois.length ? 1 + Math.max(...depois.map(medir)) : 0);
    }
    return ateOFim.get(id);
  };
  const total = Math.max(...partidas.map((p) => medir(p.id))) + 1;
  for (const p of partidas) p.fase = total - medir(p.id);
  return total;
}

/** Partidas com os dois jogadores esperando para comecar. */
function prontas(partidas) {
  return partidas.filter((p) => p.estado === 'pronta');
}

/** O campeao, quando a chave acabou; senao null. */
function campeao(partidas) {
  const final = partidas.find((p) => p.chave === 'F');
  return final && final.estado === 'fim' ? final.vencedor : null;
}

/** Quantas derrotas cada um tem (byes nao contam). */
function derrotas(partidas) {
  const conta = new Map();
  for (const p of partidas) {
    if (p.estado === 'fim' && p.perdedor) conta.set(p.perdedor, (conta.get(p.perdedor) || 0) + 1);
  }
  return conta;
}

/**
 * Quantas vidas cada um ainda tem: 2 menos as derrotas. Na grande final os
 * dois jogam com uma so — quem vem da W nao leva a vida extra para la — e
 * quem perde a final esta fora.
 */
function vidas(partidas, ids) {
  const conta = derrotas(partidas);
  const final = partidas.find((p) => p.chave === 'F');
  const resultado = new Map();
  for (const id of ids) {
    let n = Math.max(0, 2 - (conta.get(id) || 0));
    if (final && (final.a === id || final.b === id)) n = Math.min(n, 1);
    if (final && final.estado === 'fim' && final.perdedor === id) n = 0;
    resultado.set(id, n);
  }
  return resultado;
}

/**
 * A classificacao final: o campeao, e depois cada um pela ordem em que saiu
 * — quem caiu por ultimo fica mais alto. Quem saiu na mesma rodada da chave
 * divide a colocacao.
 */
function classificacao(partidas, ids) {
  const vencedor = campeao(partidas);
  // A ordem de saida: a posicao da partida em que tomou a segunda derrota.
  const saida = new Map();
  const conta = new Map();
  partidas.forEach((p, indice) => {
    if (p.estado !== 'fim' || !p.perdedor) return;
    const n = (conta.get(p.perdedor) || 0) + 1;
    conta.set(p.perdedor, n);
    // Perder a grande final tambem tira, mesmo sendo a primeira derrota.
    if (n >= 2 || p.chave === 'F') saida.set(p.perdedor, { indice, grupo: `${p.chave}${p.rodada}` });
  });
  const fora = ids.filter((id) => id !== vencedor)
    .sort((x, y) => (saida.get(y) || { indice: -1 }).indice - (saida.get(x) || { indice: -1 }).indice);

  const linhas = [];
  if (vencedor) linhas.push({ id: vencedor, posicao: 1 });
  let posicao = linhas.length;
  let grupoAnterior = null;
  fora.forEach((id) => {
    const grupo = (saida.get(id) || {}).grupo || 'nenhum';
    if (grupo !== grupoAnterior) posicao = linhas.length + 1;
    grupoAnterior = grupo;
    linhas.push({ id, posicao });
  });
  return linhas;
}

module.exports = {
  montarChave, marcarFases, resolver, registrarResultado, prontas, campeao, derrotas, vidas, classificacao, embaralhar
};
