'use strict';

/*
 * Carta na manga: o baralho.
 *
 * As cartas sao as fotos que o jogo ja tem de gente e de personagem.
 * Nada aqui e escrito a mao: toda pergunta de imagem que pede o nome de quem
 * aparece ("Quem e este...", "Qual personagem...") vira carta,
 * entao foto nova no banco entra no baralho sozinha.
 *
 * So entram as fotos que estao em public/img: cada rodada abre dezenas de uma
 * vez, e as que vem da Wikipedia podem demorar ou falhar.
 *
 * A mesma foto pode ter varias perguntas (o ator e o personagem): vale o nome
 * do personagem. E quem tem mais de uma foto vira uma carta so.
 */

const { QUESTOES } = require('./questions');
const { normalizar } = require('./comparar');

const PEDE_PERSONAGEM = new RegExp('^(Qual e o nome d(est[ae]|[ao]) personagem'
  + '|(Qual|Que) (personagem|ninja|treinador|heroi|heroina|super-heroi|super-heroina|vila|medico|Pokemon'
  + '|peixinho|gato|ratinho|cachorro|ornitorrinco)\\b)');
const PEDE_BOSS = /^Que boss\b/;
const PEDE_PESSOA = /^Quem e /;

// Cada grupo e uma parte do baralho, e o peso diz quanto ele aparece na mao:
// sem isso um terco das cartas seria jogador de futebol, que e o que mais tem.
const GRUPOS = [
  { id: 'personagem', nome: 'Personagens', peso: 6 },
  { id: 'pessoa', nome: 'Famosos', peso: 4 },
  { id: 'atleta', nome: 'Atletas', peso: 2 }
];

const ATLETA = /^Quem e est[ae] (jogador|jogadora|atleta|tenista|ex-jogador|jogador de basquete|piloto|piloto de MotoGP|surfista|skatista|lutadora|golfista)\?/;

function grupoDa(pergunta) {
  if (PEDE_PERSONAGEM.test(pergunta) || PEDE_BOSS.test(pergunta)) return 'personagem';
  if (ATLETA.test(pergunta)) return 'atleta';
  return PEDE_PESSOA.test(pergunta) ? 'pessoa' : null;
}

function montarBaralho() {
  const ordem = GRUPOS.map((g) => g.id);
  const candidatas = Object.values(QUESTOES).flat()
    .filter((q) => q.imagem && q.imagem.startsWith('/') && q.resposta)
    .map((q) => ({ imagem: q.imagem, nome: q.resposta, grupo: grupoDa(q.pergunta) }))
    .filter((c) => c.grupo)
    // O personagem vem antes do ator: na foto dos dois, e o nome dele que fica.
    .sort((a, b) => ordem.indexOf(a.grupo) - ordem.indexOf(b.grupo));
  const imagens = new Set();
  const nomes = new Set();
  const cartas = [];
  for (const carta of candidatas) {
    const nome = normalizar(carta.nome);
    if (imagens.has(carta.imagem) || nomes.has(nome)) continue;
    imagens.add(carta.imagem);
    nomes.add(nome);
    cartas.push(carta);
  }
  return cartas;
}

const CARTAS = montarBaralho();

/**
 * Tira `quantas` cartas do baralho, todas diferentes e nenhuma em `usadas`
 * (as que ja sairam na partida). Cada carta sorteia primeiro o grupo, pelo
 * peso. As que saem entram em `usadas`; quem chama garante que ha bastante.
 *
 * @param {number} quantas
 * @param {Set<object>} usadas
 */
function tirarCartas(quantas, usadas) {
  const mao = [];
  while (mao.length < quantas) {
    const montes = GRUPOS
      .map((g) => ({ peso: g.peso, cartas: CARTAS.filter((c) => c.grupo === g.id && !usadas.has(c)) }))
      .filter((m) => m.cartas.length);
    if (!montes.length) break;
    let sorte = Math.random() * montes.reduce((soma, m) => soma + m.peso, 0);
    const monte = montes.find((m) => (sorte -= m.peso) < 0) || montes[montes.length - 1];
    const carta = monte.cartas[Math.floor(Math.random() * monte.cartas.length)];
    usadas.add(carta);
    mao.push(carta);
  }
  return mao;
}

/* As palavras que o jogador da vez recebe. Sao ideias, nao objetos: precisam
   caber em muita gente ao mesmo tempo, senao so uma carta combina e nao ha
   duvida. Nada de xingamento nem de crime: as cartas tem gente de verdade. */
const PALAVRAS_CARTA = [
  // Jeito de ser
  'Preguiça', 'Coragem', 'Teimosia', 'Elegância', 'Mistério', 'Ciúme', 'Vaidade', 'Timidez', 'Paciência',
  'Curiosidade', 'Lealdade', 'Ambição', 'Inocência', 'Sabedoria', 'Drama', 'Deboche', 'Charme', 'Carisma',
  'Disciplina', 'Rebeldia', 'Exagero', 'Simplicidade', 'Orgulho', 'Generosidade', 'Azar', 'Sorte', 'Pressa',
  'Desastrado', 'Distraído', 'Mandão', 'Sonhador', 'Romântico', 'Ranzinza', 'Fofoqueiro', 'Convencido',
  'Desconfiado', 'Competitivo', 'Brincalhão', 'Certinho', 'Cara de pau', 'Enrolado', 'Pão-duro', 'Exibido',
  // Sentimentos
  'Saudade', 'Alegria', 'Raiva', 'Medo', 'Vergonha', 'Paz', 'Solidão', 'Esperança', 'Tédio', 'Ansiedade',
  'Surpresa', 'Alívio', 'Nostalgia', 'Euforia', 'Arrependimento', 'Paixão', 'Gratidão', 'Inveja', 'Cansaço',
  // Papeis na vida
  'Herói', 'Vilão', 'Líder', 'Melhor amigo', 'Vizinho barulhento', 'Professor', 'Chefe', 'Sogra', 'Padrinho',
  'Irmão mais velho', 'Caçula', 'Tio do pavê', 'Vovó', 'Primeiro amor', 'Crush', 'Ex', 'Colega de quarto',
  'Motorista', 'Cozinheiro', 'Detetive', 'Espião', 'Pirata', 'Mágico', 'Rei', 'Rainha', 'Cientista maluco',
  'Médico', 'Palhaço', 'Poeta', 'Filósofo', 'Guarda-costas', 'Síndico', 'Influencer', 'Turista', 'Estagiário',
  'Aniversariante', 'Noivo', 'Juiz', 'Político', 'Astronauta', 'Bailarino', 'Vendedor', 'Coach',
  // Situacoes
  'Segunda-feira', 'Sexta à noite', 'Domingo de manhã', 'Férias', 'Ressaca', 'Churrasco', 'Festa surpresa',
  'Primeiro encontro', 'Casamento', 'Karaokê', 'Prova surpresa', 'Entrevista de emprego', 'Fila de banco',
  'Trânsito', 'Acampamento', 'Naufrágio', 'Ilha deserta', 'Apocalipse zumbi', 'Final de campeonato',
  'Reunião de família', 'Amigo secreto', 'Carnaval', 'Festa à fantasia', 'Dieta', 'Academia', 'Insônia',
  'Mudança', 'Viagem no tempo', 'Fuga', 'Vingança', 'Reencontro', 'Despedida', 'Pegadinha', 'Fofoca',
  'Grupo da família', 'Selfie', 'Propaganda', 'Reality show', 'Novela mexicana', 'Filme de terror',
  'Comédia romântica', 'Plantão', 'Greve', 'Promoção', 'Boleto', 'Loteria', 'Tempestade', 'Praia',
  // Ideias
  'Poder', 'Riqueza', 'Fama', 'Liberdade', 'Segredo', 'Mentira', 'Verdade', 'Destino', 'Caos', 'Ordem',
  'Magia', 'Força', 'Velocidade', 'Silêncio', 'Barulho', 'Infância', 'Juventude', 'Velhice', 'Futuro',
  'Passado', 'Sonho', 'Pesadelo', 'Justiça', 'Traição', 'Amizade', 'Família', 'Rivalidade', 'Vitória',
  'Derrota', 'Recomeço', 'Obsessão', 'Superação', 'Perigo', 'Aventura', 'Luxo', 'Genialidade', 'Loucura',
  'Lenda', 'Ícone', 'Moda', 'Rock and roll', 'Realeza', 'Selvagem', 'Fofura', 'Brilho', 'Sombra',
  'Fogo', 'Gelo', 'Energia', 'Fome', 'Sono', 'Dinheiro', 'Tecnologia', 'Natureza', 'Tradição', 'Revolução',
  // Impressoes
  'Cara de sono', 'Cabelo impecável', 'Sorriso falso', 'Olhar penetrante', 'Voz marcante', 'Boa companhia',
  'Péssimo motorista', 'Dança bem', 'Cozinha mal', 'Chega atrasado', 'Chora em filme', 'Ronca alto',
  'Conta piada ruim', 'Nunca perde', 'Sabe demais', 'Fala demais', 'Come escondido', 'Dorme em pé',
  'Não larga o celular', 'Guarda rancor', 'Bom de briga', 'Acorda cedo', 'Vive no mundo da lua'
];

module.exports = { CARTAS, GRUPOS, PALAVRAS_CARTA, tirarCartas };
