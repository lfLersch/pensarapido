'use strict';

/*
 * Os temas de campeonato: mudam a taca, as medalhas e a cara do podio. Moram
 * aqui porque o campeonato (que valida) e o perfil (que guarda a medalha)
 * precisam da mesma lista. Tema novo: acrescente aqui, no TEMAS_CAMP e no
 * ARTE_DO_TEMA das telas, e ponha as imagens em /img/copa.
 */
const TEMAS = ['classico', 'anonovo', 'natal', 'verao'];
const TEMA_PADRAO = 'classico';
/**
 * Os temas de campeonato novo: o classico e o de Ano-Novo. O de Natal e o do
 * Solsticio de verao sairam, mas continuam aqui para as medalhas que ja foram dadas com eles.
 */
const TEMAS_PARA_CRIAR = ['classico', 'anonovo'];

/** O tema, se existir; senao, o classico. */
const temaValido = (tema) => (TEMAS.includes(tema) ? tema : TEMA_PADRAO);
/** O tema de um campeonato novo: so os que ainda dao para escolher. */
const temaParaCriar = (tema) => (TEMAS_PARA_CRIAR.includes(tema) ? tema : TEMA_PADRAO);

module.exports = { TEMAS, TEMA_PADRAO, TEMAS_PARA_CRIAR, temaValido, temaParaCriar };
