// Refrao de cada musica para o modo "Cante o refrao": quando comeca (em
// segundos no mp3) e a primeira frase dele, so essa frase, nunca a letra
// inteira. Os tempos vieram da transcricao (testes/tempos_audio.py), cada
// frase foi conferida com a letra conhecida; testes/refroes.js sugere novas.
const REFROES = {
  'ai-se-eu-te-pego': { inicio: 49.6, frase: 'Nossa, nossa, assim voce me mata', lingua: 'pt', conferido: true },
  'bad-guy': { inicio: 43.1, frase: "So you're a tough guy", lingua: 'en', conferido: true },
  'deixa-acontecer': { inicio: 31.8, frase: 'Deixa acontecer naturalmente', lingua: 'pt', conferido: true },
  'evidencias': { inicio: 88.6, frase: 'E nessa loucura de dizer que nao te quero', lingua: 'pt', conferido: true },
  'in-the-end': { inicio: 55.3, frase: 'So hard and got so far, but in the end', lingua: 'en', conferido: true },
  'pais-e-filhos': { inicio: 92.3, frase: 'E preciso amar as pessoas como se nao houvesse amanha', lingua: 'pt', conferido: true },
  'shape-of-you': { inicio: 50.4, frase: "I'm in love with the shape of you", lingua: 'en', conferido: true },
  'someone-like-you': { inicio: 73.0, frase: "Never mind, I'll find someone like you", lingua: 'en', conferido: true },
  'tempo-perdido': { inicio: 186.6, frase: 'Somos tao jovens', lingua: 'pt', conferido: true },
  'wonderwall': { inicio: 89.7, frase: "Because maybe you're gonna be the one that saves me", lingua: 'en', conferido: true },
};

module.exports = { REFROES };
