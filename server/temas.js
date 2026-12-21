'use strict';

/*
 * Os temas de campeonato: mudam a taca, as medalhas e a cara do podio. Moram
 * aqui porque o campeonato (que valida) e o perfil (que guarda a medalha)
 * precisam da mesma lista. Tema novo: acrescente aqui, no TEMAS_CAMP e no
 * ARTE_DO_TEMA das telas, e ponha as imagens em /img/copa.
 */
const TEMAS = ['classico', 'natal', 'verao'];
const TEMA_PADRAO = 'classico';

/** O tema, se existir; senao, o classico. */
const temaValido = (tema) => (TEMAS.includes(tema) ? tema : TEMA_PADRAO);

module.exports = { TEMAS, TEMA_PADRAO, temaValido };
