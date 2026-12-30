'use strict';

/**
 * Filtros de categoria: uma marcacao de categorias com nome, para nao marcar
 * tudo de novo a cada sala.
 *
 * Os PRONTOS sao iguais para todo mundo. Os de cada pessoa moram no perfil da
 * conta do Google (ver perfis.js), entao so existem para quem entrou com ela.
 *
 * A escolha tem o mesmo formato da configuracao da sala:
 *  - `categorias`: as marcadas, inteiras;
 *  - `fora`: partes desmarcadas de uma categoria marcada;
 *  - `subs`: partes marcadas de uma categoria desmarcada.
 */

const { CATEGORIAS } = require('./questions');

const MAX_FILTROS = 20;
const MAX_NOME = 24;

const FILTROS_PRONTOS = [
  {
    id: 'pronto:kids',
    nome: 'Kids',
    icone: '🧒',
    categorias: ['animais', 'brasil'],
    // De Brasil e nostalgia sobra o que nao tem parte: Saci, Curupira, Iara...
    fora: ['brasil:girias', 'brasil:nostalgia', 'brasil:carnaval'],
    subs: [
      'cinema:desenhos',
      'comidas:frutas', 'comidas:vegetais', 'comidas:lanches',
      'herois:marvel', 'herois:dc',
      'games:nintendo', 'games:minecraft', 'games:mobile',
      'anime:pokemon',
      'series:chaves', 'series:icarly', 'series:teen'
    ]
  },
  {
    // O que o brasileiro medio de mais de 40 anos sabe: TV aberta, novela,
    // futebol, ditado, Biblia, comida e Show do Milhao.
    id: 'pronto:brasileirinho',
    nome: 'Brasileirinho',
    icone: '☕',
    categorias: ['tvbr', 'brasil', 'complete', 'futebol', 'biblia', 'comidas', 'gerais'],
    // Campeao da Champions de 1973 nao e coisa que todo mundo sabe.
    fora: ['futebol:europeu'],
    subs: ['cinema:novelas', 'series:chaves', 'frases:novelas', 'frases:internet', 'reality:bbb']
  }
];

/** So o que existe de fato, sem repeticao. null se nao sobrar nada marcado. */
function limparEscolha(bruta) {
  if (!bruta || typeof bruta !== 'object') return null;
  const lista = (valor) => (Array.isArray(valor) ? valor : []);
  const pedidas = new Set(lista(bruta.categorias));
  const categorias = CATEGORIAS.filter((c) => pedidas.has(c.id)).map((c) => c.id);
  const partes = (pedido, daMarcada) => {
    const quer = new Set(lista(pedido));
    return CATEGORIAS.filter((c) => pedidas.has(c.id) === daMarcada)
      .flatMap((c) => (c.subs || []).map((s) => `${c.id}:${s.id}`))
      .filter((parte) => quer.has(parte));
  };
  const escolha = { categorias, fora: partes(bruta.fora, true), subs: partes(bruta.subs, false) };
  return escolha.categorias.length || escolha.subs.length ? escolha : null;
}

const limparNome = (nome) => (typeof nome === 'string'
  ? [...nome.replace(/\s+/g, ' ').trim()].slice(0, MAX_NOME).join('').trim() : '');

const mesmoNome = (a, b) => a.toLowerCase() === b.toLowerCase();

/**
 * Poe um filtro na lista de alguem. Nome que a pessoa ja usou atualiza o
 * filtro antigo, em vez de criar outro igual.
 *
 * @returns {{erro:string}|{filtros:object[], filtro:object, atualizado:boolean}}
 */
function guardar(filtros, bruto) {
  const nome = limparNome(bruto && bruto.nome);
  if (!nome) return { erro: 'De um nome para o filtro.' };
  if (FILTROS_PRONTOS.some((f) => mesmoNome(f.nome, nome))) {
    return { erro: `"${nome}" ja e um filtro pronto do jogo. Escolha outro nome.` };
  }
  const escolha = limparEscolha(bruto);
  if (!escolha) return { erro: 'Marque pelo menos uma categoria.' };

  const antigo = filtros.find((f) => mesmoNome(f.nome, nome));
  if (!antigo && filtros.length >= MAX_FILTROS) {
    return { erro: `Da para salvar ate ${MAX_FILTROS} filtros. Apague um para salvar outro.` };
  }
  const id = antigo ? antigo.id : `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
  const filtro = { id, nome, ...escolha };
  return {
    filtro,
    atualizado: Boolean(antigo),
    filtros: antigo ? filtros.map((f) => (f === antigo ? filtro : f)) : [...filtros, filtro]
  };
}

module.exports = { FILTROS_PRONTOS, MAX_FILTROS, MAX_NOME, limparEscolha, guardar };
