'use strict';

/**
 * Perguntas de reserva para o registro de partidas (ver registro.js).
 *
 * Sao perguntas de verdade, com resposta certa, mas de nome comprido e
 * dificil de guardar: quem nao sabe so acerta copiando o texto e pesquisando.
 *
 * Com a variavel ISCAS (uma lista JSON de { categoria, pergunta, resposta,
 * aceita }) o servidor usa a lista dela no lugar desta: o repositorio e
 * publico, e a lista de verdade pode morar so no Render.
 */

const PADRAO = [
  { categoria: 'geografia', pergunta: 'Qual e a capital da republica russa de Kabardino-Balkaria?', resposta: 'Nalchik', aceita: ['Naltchik', 'Nalchique'] },
  { categoria: 'geografia', pergunta: 'Qual e a capital do estado alemao de Mecklemburgo-Pomerania Ocidental?', resposta: 'Schwerin', aceita: [] },
  { categoria: 'geografia', pergunta: 'Qual e a capital da regiao autonoma chinesa de Ningxia Hui?', resposta: 'Yinchuan', aceita: [] },
  { categoria: 'geografia', pergunta: 'Qual e a capital da republica russa do Bascortostao?', resposta: 'Ufa', aceita: [] },
  { categoria: 'geografia', pergunta: 'Qual e a capital da republica russa da Udmurtia?', resposta: 'Izhevsk', aceita: ['Ijevsk'] },
  { categoria: 'geografia', pergunta: 'Qual e a capital do estado alemao da Saxonia-Anhalt?', resposta: 'Magdeburgo', aceita: ['Magdeburg'] },
  { categoria: 'geografia', pergunta: 'Em que pais fica a colina Taumatawhakatangihangakoauauotamateaturipukakapikimaungahoronukupokaiwhenuakitanatahu?', resposta: 'Nova Zelandia', aceita: ['New Zealand'] },
  { categoria: 'ciencia', pergunta: 'Qual e o nome popular da ave Pseudoseisura cristata, da Caatinga?', resposta: 'Casaca-de-couro', aceita: ['Casaca de couro'] }
];

function lista() {
  try {
    const bruta = JSON.parse(process.env.ISCAS || 'null');
    if (Array.isArray(bruta)) {
      const boas = bruta.filter((q) => q && q.pergunta && q.resposta && q.categoria);
      if (boas.length) return boas;
    }
  } catch { /* variavel mal formada: fica a padrao */ }
  return PADRAO;
}

/**
 * Uma pergunta para a sala: de preferencia de uma categoria que ela joga,
 * para nao destoar. `ja` sao as perguntas ja usadas nesta partida.
 */
function sortear(categoriasDaSala, ja = new Set()) {
  const todas = lista().filter((q) => !ja.has(q.pergunta));
  if (!todas.length) return null;
  const daSala = todas.filter((q) => categoriasDaSala.includes(q.categoria));
  const bolo = daSala.length ? daSala : todas;
  return bolo[Math.floor(Math.random() * bolo.length)];
}

module.exports = { sortear, lista };
