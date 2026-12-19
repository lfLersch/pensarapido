'use strict';

/*
 * Acha o refrao de cada musica nas transcricoes do `tempos_audio.py` e grava
 * em server/refroes.js o segundo em que ele comeca e a primeira frase dele,
 * para o modo Cante o refrao.
 *
 *   npm run refroes                   (le transcricoes/tempos/*.json)
 *   npm run refroes -- outra/pasta    (le outra pasta)
 *
 * O refrao e o trecho que mais se repete (o verso volta no maximo duas vezes,
 * o refrao tres ou quatro), recuado ate onde as repeticoes comecam a ser
 * iguais. A frase vai dali ate a primeira pausa ou pontuacao.
 *
 * O que ja esta em server/refroes.js com `conferido: true` nao e tocado: foi
 * corrigido a mao (o whisper erra palavra, e as vezes acha a ponte em vez do
 * refrao). O resto e refeito a cada vez.
 *
 * So guarda uma frase por musica: a letra inteira nao entra no repositorio.
 */

const fs = require('fs');
const path = require('path');

const RAIZ = path.join(__dirname, '..');
const ARQUIVO = path.join(RAIZ, 'server', 'refroes.js');

// Tamanho da sequencia que serve de ancora: a que mais se repete e o refrao.
const ANCORA = 6;
// Palavras de enfeite: sequencia so com elas nao e refrao.
const ENFEITES = new Set(['na', 'oh', 'ooh', 'ah', 'eh', 'uh', 'yeah', 'la', 'hey', 'whoa', 'uoh',
  'o', 'e', 'ai', 'ei', 'hmm', 'mm', 'ha', 'oi', 'ye', 'yeh', 'woah', 'baby', 'uh-huh', 'uou']);
// A frase acaba numa pausa maior que isso, ou numa pontuacao depois de MIN palavras.
const PAUSA_FRASE = 0.7;
const MIN_FRASE = 3;
const MAX_FRASE = 10;
// O refrao precisa de tempo antes para tocar: os que caem antes disso usam a repeticao seguinte.
const MIN_INICIO = 8;

const normal = (texto) => String(texto)
  .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9']+/g, '').replace(/'/g, '');

/** Mesma palavra, perdoando um erro de letra do whisper em palavra comprida. */
function parecidas(a, b) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  // Um erro: troca, falta ou sobra de uma letra.
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
}

// Frases que o whisper inventa em trecho sem voz (o tempos_audio.py ja tira
// as que reconhece, mas as transcricoes antigas ainda podem ter).
const INVENTADAS = ['legendas pela comunidade amara.org', 'amara.org', 'thanks for watching',
  'thank you for watching', 'obrigado por assistir', 'obrigada por assistir', 'inscreva-se no canal'];

/**
 * Tira as frases de INVENTADAS. Compara as letras sem espaco nem pontuacao,
 * porque o whisper as vezes escreve "Amara .org" em duas palavras.
 */
function semInventadas(w) {
  const alvos = INVENTADAS.map((f) => f.replace(/[^a-z0-9]/g, ''));
  const fora = new Set();
  for (let i = 0; i < w.length; i++) {
    let junto = '';
    for (let j = i; j < w.length && junto.length < 40; j++) {
      junto += w[j].n;
      if (alvos.includes(junto)) for (let k = i; k <= j; k++) fora.add(k);
    }
  }
  return w.filter((_, i) => !fora.has(i));
}

/**
 * O refrao de uma lista de palavras ({inicio, fim, palavra}): o segundo em que
 * comeca e a primeira frase. null se nada se repete.
 *
 * Duas etapas. A ancora e a sequencia de ANCORA palavras que mais se repete:
 * o refrao volta 3, 4 vezes, o verso no maximo 2 ("Ai Se Eu Te Pego" repete
 * o verso inteiro, e por isso o maior bloco repetido nao serve). A ancora
 * costuma cair no meio do refrao ("assim voce me mata"); dali volta para tras
 * enquanto as outras repeticoes continuam iguais, ate o comeco ("Nossa,
 * nossa").
 */
function acharRefrao(palavras) {
  const w = semInventadas(palavras.map((p) => ({ ...p, n: normal(p.palavra) })).filter((p) => p.n));
  if (w.length < ANCORA * 3) return null;

  const repete = (i, j) => {
    let n = 0;
    while (n < ANCORA && i + n < w.length && j + n < w.length && parecidas(w[i + n].n, w[j + n].n)) n++;
    return n >= ANCORA;
  };
  // Para cada palavra, onde mais a sequencia que comeca nela aparece.
  const pares = w.map((_, i) => {
    const trecho = w.slice(i, i + ANCORA).map((p) => p.n);
    if (trecho.length < ANCORA || new Set(trecho).size < 3 || trecho.every((t) => ENFEITES.has(t))) return [];
    const outras = [];
    for (let j = 0; j < w.length; j++) if (Math.abs(i - j) >= ANCORA && repete(i, j)) outras.push(j);
    return outras;
  });
  const maximo = Math.max(...pares.map((p) => p.length));
  if (maximo < 1) return null;

  // A primeira ancora cujo refrao deixa tempo de musica antes dele.
  let s = null;
  for (let i = 0; i < w.length && s === null; i++) {
    const outras = pares[i];
    if (outras.length !== maximo) continue;
    let comeco = i;
    for (let d = 1; i - d >= 0; d++) {
      const base = i - d;
      // Pausa grande no meio: o refrao nao atravessa o verso.
      if (w[base + 1].inicio - w[base].fim > 2) break;
      const iguais = outras.filter((j) => j - d >= 0 && Math.abs(j - d - base) >= ANCORA
        && parecidas(w[j - d].n, w[base].n)).length;
      // Basta duas repeticoes concordarem: o refrao de "Ai Se Eu Te Pego" tem
      // duas metades que acabam igual ("Nossa, nossa" e "Delicia, delicia,
      // assim voce me mata"), e cada uma so bate com metade das outras.
      if (iguais < Math.min(2, outras.length)) break;
      comeco = base;
    }
    if (w[comeco].inicio >= MIN_INICIO) s = comeco;
  }
  if (s === null) return null;
  const fimDoBloco = s + ANCORA;

  // "oh baby" antes do refrao repete junto, mas nao e a frase para cantar.
  while (s < fimDoBloco - MIN_FRASE && ENFEITES.has(w[s].n)) s++;
  // O comeco da frase pode ter ficado de fora (o whisper ouviu o "I tried
  // it" de "In the End" diferente na primeira vez): ate tres palavras
  // coladas antes, vindas depois de uma pausa, entram — senao a musica
  // pararia depois delas e entregaria o comeco.
  for (let k = 1; k <= 3 && s - k >= 0; k++) {
    const colada = [...Array(k).keys()].every((d) => w[s - d].inicio - w[s - d - 1].fim < 0.35);
    const pausaAntes = s - k - 1 < 0 || w[s - k].inicio - w[s - k - 1].fim > 0.5;
    if (colada && pausaAntes) {
      s -= k;
      break;
    }
  }

  const frase = [w[s]];
  for (let i = s + 1; i < w.length && frase.length < MAX_FRASE; i++) {
    if (w[i].inicio - w[i - 1].fim > PAUSA_FRASE) break;
    if (frase.length >= MIN_FRASE && /[.,!?;]$/.test(w[i - 1].palavra)) break;
    frase.push(w[i]);
  }
  return {
    inicio: Math.round(w[s].inicio * 10) / 10,
    frase: frase.map((p) => p.palavra).join(' ').replace(/[.,!?;]+$/, ''),
    repete: maximo + 1
  };
}

/** O que esta gravado em server/refroes.js agora. */
function lerGravados() {
  try {
    delete require.cache[require.resolve(ARQUIVO)];
    return { ...require(ARQUIVO).REFROES };
  } catch {
    return {};
  }
}

function gravar(refroes) {
  const linhas = Object.keys(refroes).sort().map((nome) => {
    const r = refroes[nome];
    const extra = (r.conferido ? ', conferido: true' : '') + (r.fora ? ', fora: true' : '');
    // Sem acento, como o resto dos dados do jogo: a comparacao ignora acento.
    const frase = String(r.frase).normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return `  ${JSON.stringify(nome).replace(/"/g, "'")}: { inicio: ${r.inicio}, frase: ${
      JSON.stringify(frase)}, lingua: '${r.lingua}'${extra} },`;
  });
  fs.writeFileSync(ARQUIVO, `'use strict';

/*
 * O refrao de cada musica, para o modo Cante o refrao: o segundo em que ele
 * comeca no arquivo public/audio/musica-<nome>.mp3, a primeira frase dele e a
 * lingua (para o reconhecimento de voz do navegador).
 *
 * Gerado por \`npm run refroes\` a partir das transcricoes do whisper. Linha
 * com \`conferido: true\` foi corrigida a mao e o script nao mexe nela; com
 * \`fora: true\` foi conferida e nao deu para confirmar a frase, e o jogo nao usa.
 * So a primeira frase: a letra inteira nao fica aqui.
 */

const REFROES = {
${linhas.join('\n')}
};

module.exports = { REFROES };
`);
}

// O whisper as vezes erra a lingua de musica em ingles ("ru", "ko"). Fora de
// pt, en e es, vale o estilo da musica: pop, rock e hiphop sao em ingles.
const LINGUAS = ['pt', 'en', 'es'];
const INTERNACIONAIS = new Set(['pop', 'rock', 'hiphop']);
function linguaDe(nome, lingua) {
  if (LINGUAS.includes(lingua)) return lingua;
  const { MUSICAS } = require('../server/musicas');
  return MUSICAS[nome] && INTERNACIONAIS.has(MUSICAS[nome].estilo) ? 'en' : 'pt';
}

function main() {
  const pasta = path.resolve(process.argv[2] || path.join(RAIZ, 'transcricoes', 'tempos'));
  if (!fs.existsSync(pasta)) {
    console.log(`Nao achei ${pasta}. Transcreva primeiro (transcrever-musicas.bat).`);
    process.exit(1);
  }
  const refroes = lerGravados();
  let novos = 0;
  let semRefrao = 0;
  for (const arquivo of fs.readdirSync(pasta).filter((a) => a.endsWith('.json')).sort()) {
    const nome = arquivo.replace(/\.json$/, '');
    if (refroes[nome] && refroes[nome].conferido) continue;
    const dados = JSON.parse(fs.readFileSync(path.join(pasta, arquivo), 'utf8'));
    if (!dados.palavras || !dados.palavras.length || !dados.palavras[0].palavra) continue;
    const r = acharRefrao(dados.palavras);
    if (!r) {
      semRefrao += 1;
      console.log(`  ${nome}: nao achei refrao`);
      continue;
    }
    refroes[nome] = { inicio: r.inicio, frase: r.frase, lingua: linguaDe(nome, dados.lingua) };
    novos += 1;
    console.log(`  ${nome}: ${r.inicio}s, repete ${r.repete}x — "${r.frase}"`);
  }
  gravar(refroes);
  console.log(`Pronto: ${novos} refroes gravados em server/refroes.js (${semRefrao} sem refrao).`);
  console.log('Confira as frases e marque conferido: true nas que corrigir a mao.');
}

if (require.main === module) main();

module.exports = { acharRefrao, normal, parecidas, lerGravados, gravar };
