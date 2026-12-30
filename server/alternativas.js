'use strict';

/**
 * Modo Alternativas: a resposta certa e tres erradas para cada pergunta.
 *
 * O banco foi escrito para digitar, entao as erradas nao estao gravadas —
 * saem do proprio banco na hora da rodada, sorteadas entre as respostas de
 * perguntas parecidas. A errada boa e a que parece certa: "Que filme e
 * este?" oferece outros filmes, "Qual rapper..." outros rappers, "Quem..."
 * outras pessoas. Pergunta que ja traz as suas (`erradas`, como as do
 * Conhecimentos gerais) usa as dela.
 *
 * As tres de cada pergunta, por ordem de preferencia:
 *
 *   1. as `erradas` escritas na pergunta (erradas/<categoria>.txt);
 *   2. numero vira numero vizinho: 1500 da 1498, 1503, 1510; 11 da 9, 12, 13;
 *   3. as outras: respostas do banco que parecem com a certa, pontuadas por
 *      quanto a pergunta delas parece com esta — o mesmo tipo de coisa ("que
 *      PAIS", "qual RAPPER"), o mesmo comeco de enunciado, a mesma parte da
 *      categoria, pessoa com pessoa, imagem com imagem e tamanho parecido.
 *      Entre as melhores entra um pouco de sorte, para a mesma pergunta nao
 *      voltar sempre com as mesmas tres.
 *
 * Na pergunta de imagem a lista de onde sai o sorteio e a da familia dela:
 * "Qual personagem de Naruto e este?" so oferece gente de Naruto (ver
 * familiaDe e erradas/familias.js).
 *
 * Nunca entra como errada o que tambem valeria como certa: a resposta, as
 * formas aceitas, o nome da saga, nem nada que o corretor do chat daria como
 * a mesma coisa. Nem o que o proprio enunciado ja diz.
 *
 * As perguntas de Ouvir musicas que pedem o nome ou o artista continuam com
 * as erradas do mesmo estilo musical (montarOpcoes, em sala.js).
 */

const { CATEGORIAS, QUESTOES } = require('./questions');
const { normalizar, distancia, LIMITE_QUASE } = require('./comparar');
const { LISTAS } = require('./escalada');
const { EXTRAS, MULHERES } = require('./erradas/familias');

const OPCOES = 4;
const ANO_ATUAL = new Date().getFullYear();

// O tipo de coisa que a pergunta pede, na palavra depois do "Qual"/"Que".
// Estas nao dizem nada sobre a resposta: "Qual e o NOME do..." pode ser tudo.
const TIPOS_VAZIOS = new Set([
  'e', 'era', 'foi', 'sao', 'eram', 'o', 'a', 'os', 'as', 'um', 'uma', 'nome', 'destes', 'desses',
  'destas', 'dessas', 'deste', 'desse', 'desta', 'dessa', 'esta', 'este', 'isto', 'tipo', 'fica'
]);
const PAPEIS_DE_PESSOA = new Set([
  'ator', 'atriz', 'cantor', 'cantora', 'jogador', 'jogadora', 'piloto', 'tecnico', 'treinador',
  'diretor', 'diretora', 'escritor', 'escritora', 'autor', 'autora', 'pintor', 'pintora',
  'cientista', 'presidente', 'rapper', 'youtuber', 'influenciador', 'influenciadora',
  'apresentador', 'apresentadora', 'humorista', 'filosofo', 'compositor', 'compositora',
  'artista', 'lutador', 'lutadora', 'tenista', 'nadador', 'nadadora', 'atleta', 'goleiro',
  'personagem', 'imperador', 'imperatriz', 'rei', 'rainha', 'papa', 'general', 'inventor',
  'astronauta', 'musico', 'baterista', 'guitarrista', 'vocalista', 'heroi', 'vila', 'vilao',
  'ninja', 'detetive', 'santo', 'santa', 'sambista', 'agente', 'navegador', 'campeao',
  'famoso', 'famosa', 'profeta', 'apostolo', 'deus', 'deusa', 'mc', 'dj', 'jogadores',
  'homem', 'mulher', 'menino', 'menina', 'filho', 'filha', 'irmao', 'irma', 'pai', 'mae',
  'jornalista', 'streamer', 'politico', 'cineasta', 'poeta', 'poetisa', 'medico', 'medica',
  'explorador', 'fundador', 'criador', 'dono', 'mestre', 'vencedor', 'vencedora', 'participante'
]);
// Lista da Escalada com menos itens que isto nao serve de fonte de erradas.
const MIN_LISTA = 4;
// De que temas da Escalada cada categoria aceita vizinhos. Sem isso o nome
// confunde: a Eva da Biblia caia na lista de material escolar (EVA), e a
// Ines Brasil na de paises.
const TEMAS_DA_CATEGORIA = {
  bandeiras: ['geografia'],
  geografia: ['geografia', 'lugares'],
  matematica: ['escola'],
  esportes: ['esportes', 'futebol'],
  futebol: ['futebol', 'esportes'],
  anime: ['anime'],
  musica: ['musica'],
  ouvir: ['musica'],
  rap: ['musica'],
  cinema: ['cinema', 'filmes'],
  series: ['cinema'],
  cs: ['cs'],
  harrypotter: ['harrypotter'],
  frases: ['cinema', 'filmes'],
  complete: [],
  herois: ['cinema', 'filmes'],
  reality: ['mainstream'],
  internet: ['mainstream'],
  historia: ['historia', 'geografia'],
  brasil: ['mainstream', 'historia', 'comidas'],
  tvbr: ['mainstream'],
  kings: [],
  arte: ['historia', 'gerais'],
  biblia: [],
  ciencia: ['ciencia', 'natureza', 'animais', 'escola'],
  games: ['games'],
  lol: ['games'],
  runescape: [],
  mainstream: ['mainstream'],
  marcas: ['mainstream', 'objetos', 'economia'],
  animais: ['animais', 'natureza'],
  comidas: ['comidas'],
  gerais: null   // de tudo um pouco: qualquer tema serve
};

/** O texto em palavras minusculas, sem acento nem pontuacao. */
const palavras = (texto) => String(texto || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9%]+/g, ' ').trim().split(' ').filter(Boolean);

/** "Que PAIS...", "Em qual CIDADE...", "Qual e a CAPITAL...": o tipo, ou null. */
function tipoDaPergunta(ps) {
  let i = 0;
  // "Em qual", "De que", "Para qual", "Com que"...
  if (['em', 'de', 'da', 'do', 'para', 'com', 'a', 'por', 'na', 'no'].includes(ps[0])) i = 1;
  if (!['qual', 'que', 'quais', 'quem'].includes(ps[i])) return null;
  if (ps[i] === 'quem') return null;
  for (let k = i + 1; k < Math.min(ps.length, i + 5); k++) {
    if (!TIPOS_VAZIOS.has(ps[k])) return ps[k];
  }
  return null;
}

/** Resposta que e so um numero: "1500", "3,14", "-2". */
const NUMERO = /^-?\d+(?:[.,]\d+)*$/;
/** Numero com moeda na frente ou unidade atras: "R$ 60", "45 minutos", "540°", "100°C". */
// A unidade comeca minuscula ou e simbolo: "21 Savage" e "50 Cent" sao nomes,
// e "22 Savage" seria uma opcao inventada.
const NUMERO_COM_UNIDADE = /^((?:R\$|US\$|€|\$)\s?)?(\d+(?:[.,]\d+)*)(\s*(?:[%°º]|[a-z]).*)?$/;
/** A pergunta pede um numero: quantos, em que ano, qual o numero, a distancia... */
const PEDE_NUMERO = / (quantos|quantas|quanto|ano|anos|numero|valor|resultado|distancia|altura|temperatura|velocidade|porcentagem|placar|graus|nota|idade|seculo|duracao|dura|mede|pesa|custa) /;
/** Fracao: "1/6", "3/4". */
const FRACAO = /^(\d+)\/(\d+)$/;

/** Tres fracoes perto da certa: 1/6 da 1/3, 1/5, 2/6... */
function fracoesVizinhas(a, b) {
  const saida = [];
  const vistas = new Set([`${a}/${b}`]);
  for (const [x, y] of embaralhar([[a, b + 1], [a, b - 1], [a + 1, b], [a, b * 2], [a * 2, b], [a, b + 2]])) {
    if (x <= 0 || y <= 0 || x === y) continue;
    const s = `${x}/${y}`;
    if (vistas.has(s)) continue;
    vistas.add(s);
    saida.push(s);
  }
  return saida;
}

/* ------------------------------ O que cada uma e ------------------------------ */

const chaveDe = (categoria, q) => [categoria, q.pergunta, q.resposta, q.imagem || q.audio || ''].join('|');

let porChave = null;   // chave -> traços da pergunta
let porTipo = null;    // tipo -> traços de todas as categorias
let porCategoria = null;
let porFamilia = null;  // enunciado de imagem -> as formas das respostas dele
let listasDe = null;   // forma normalizada -> as listas da Escalada que a tem

function tracosDe(categoria, q) {
  const ps = palavras(q.pergunta);
  const tipo = tipoDaPergunta(ps);
  const pessoa = categoria === 'futebol' || ps[0] === 'quem' || (tipo !== null && PAPEIS_DE_PESSOA.has(tipo));
  return {
    categoria,
    q,
    resposta: q.resposta,
    norm: normalizar(q.resposta),
    comeco: ps.slice(0, 3).join(' '),
    comecoLongo: ps.slice(0, 5).join(' '),
    tipo,
    pessoa,
    sub: q.sub || null,
    midia: q.imagem ? 'imagem' : q.audio ? 'audio' : 'texto',
    numerica: NUMERO.test(String(q.resposta).trim()),
    nPalavras: palavras(q.resposta).length
  };
}

/** O enunciado sem dizer se e homem ou mulher: "e esta" e "e este" sao irmas. */
const neutro = (pergunta) => palavras(pergunta).map((p) => (/^es[ts][ae]s?$/.test(p) ? 'este' : p)).join(' ');
const exato = (pergunta) => palavras(pergunta).join(' ');

const mulheres = new Set(MULHERES.map(normalizar));

/**
 * Quanto cada forma ganha por ser da familia da imagem. Vem antes de tudo o
 * mesmo enunciado ("Qual personagem de Friends e esta?"), depois os nomes
 * escritos a mao para ele (erradas/familias.js) e depois o enunciado irmao
 * ("...e este?"). So quando os tres acabam entra o resto do banco. Pergunta
 * sem imagem nem audio nao tem familia: null.
 */
function familiaDe(alvo) {
  if (alvo.midia === 'texto') return null;
  const ganho = new Map();
  const irmas = porFamilia.get(`${alvo.categoria}|~${neutro(alvo.q.pergunta)}`) || [];
  const mesmas = porFamilia.get(`${alvo.categoria}|${exato(alvo.q.pergunta)}`) || [];
  for (const n of irmas) ganho.set(n, 30);
  for (const e of EXTRAS[alvo.q.pergunta] || []) ganho.set(normalizar(e), 45);
  for (const n of mesmas) ganho.set(n, 60);
  // "Quem e este musico?" com a foto da Shakira: outras cantoras primeiro.
  const mulher = mulheres.has(alvo.norm);
  for (const [n, g] of ganho) if (mulheres.has(n) !== mulher) ganho.set(n, g - 25);
  return ganho;
}

function indexar() {
  if (porChave) return;
  porChave = new Map();
  porTipo = new Map();
  porCategoria = new Map();
  porFamilia = new Map();
  for (const c of CATEGORIAS) {
    const lista = [];
    for (const q of QUESTOES[c.id] || []) {
      const t = tracosDe(c.id, q);
      porChave.set(chaveDe(c.id, q), t);
      lista.push(t);
      if (t.midia !== 'texto') {
        for (const k of [exato(q.pergunta), '~' + neutro(q.pergunta)]) {
          const chave = `${c.id}|${k}`;
          if (!porFamilia.has(chave)) porFamilia.set(chave, new Set());
          porFamilia.get(chave).add(t.norm);
        }
      }
      if (t.tipo) {
        if (!porTipo.has(t.tipo)) porTipo.set(t.tipo, []);
        porTipo.get(t.tipo).push(t);
      }
    }
    porCategoria.set(c.id, lista);
  }
  listasDe = new Map();
  for (const lista of LISTAS) {
    if (lista.respostas.length < MIN_LISTA) continue;
    // "... que comecam com a letra G" junta Gucci com Gillette: so a letra e igual.
    if (/\bletra\b/i.test(lista.pergunta)) continue;
    const itens = lista.respostas.map((r) => [].concat(r));
    itens.tema = lista.tema;
    for (const formas of itens) {
      for (const forma of formas) {
        const k = normalizar(forma);
        if (!k) continue;
        if (!listasDe.has(k)) listasDe.set(k, new Set());
        listasDe.get(k).add(itens);
      }
    }
  }
}

/* ------------------------------ Numeros vizinhos ------------------------------ */

const embaralhar = (lista) => {
  const copia = lista.slice();
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
};

/**
 * Tres numeros perto da resposta, que enganam quem nao sabe. Ano fica perto
 * do ano (e nunca no futuro); numero pequeno anda de 1 em 1; numero grande
 * anda no passo da casa dele (144 da 134, 154, 164) e numero redondo
 * continua redondo (1000 da 900, 1100, 1200).
 */
function numerosVizinhos(texto, pergunta, quantos = OPCOES - 1) {
  const virgula = texto.includes(',');
  const valor = Number(texto.replace(',', '.'));
  // "300.000" e trezentos mil: ponto seguido de tres algarismos separa milhar.
  const milhar = /^\d{1,3}(\.\d{3})+$/.test(texto);
  if (milhar) {
    return numerosVizinhos(texto.replace(/\./g, ''), pergunta, quantos)
      .map((n) => n.replace(/\B(?=(\d{3})+(?!\d))/g, '.'));
  }
  const casas = (texto.split(/[.,]/)[1] || '').length;
  const escrever = (n) => {
    const s = casas ? n.toFixed(casas) : String(Math.round(n));
    return virgula ? s.replace('.', ',') : s;
  };

  let passos;
  const ehAno = !casas && valor >= 1000 && valor <= ANO_ATUAL + 5 && /\bano\b|\bem que ano\b|\bseculo\b/i.test(palavras(pergunta).join(' '));
  if (ehAno) {
    passos = [1, 2, 3, 4, 5, 6, 8, 10].map((d) => [d, -d]).flat();
  } else if (casas) {
    // O passo vai na casa do numero, nao na ultima decimal: 42,195 da 41,195
    // e 43,195, e nao 42,196 (que ninguem poe como errada); 3,14 da 3,24.
    const ordem = Math.floor(Math.log10(Math.abs(valor) || 1));
    const passo = Math.max(10 ** -casas, 10 ** (ordem - 1), ordem >= 1 ? 1 : 0);
    passos = [1, 2, 3, 5].map((d) => [d * passo, -d * passo]).flat();
  } else if (Math.abs(valor) <= 20) {
    passos = [1, 2, 3, 4].map((d) => [d, -d]).flat();
  } else {
    // A casa do numero: 144 anda de 10 em 10, 8848 de 100 em 100. Numero
    // redondo (1000, 250) anda no passo dos zeros dele.
    const digitos = String(Math.abs(Math.round(valor))).length;
    let passo = 10 ** Math.max(0, digitos - 2);
    while (valor % (passo * 10) === 0 && passo * 10 < Math.abs(valor)) passo *= 10;
    passos = [1, 2, 3].map((d) => [d * passo, -d * passo]).flat();
  }

  const saida = [];
  const vistos = new Set([escrever(valor)]);
  for (const passo of embaralhar(passos)) {
    const n = valor + passo;
    // Quantidade nao fica negativa, nem zero quando a certa nao e zero.
    if (valor >= 0 && n <= 0) continue;
    if (ehAno && n > ANO_ATUAL) continue;
    const s = escrever(n);
    if (vistos.has(s)) continue;
    vistos.add(s);
    saida.push(s);
    if (saida.length >= quantos) break;
  }
  return saida;
}

/* ------------------------------ As parecidas ------------------------------ */

/** Os algarismos da forma, na ordem: "42,195 km" -> "42195". */
const algarismos = (forma) => forma.replace(/\D+/g, '');

/** Duas formas que o corretor do chat confundiria. */
function confunde(a, b) {
  if (!a || !b) return false;
  if (a === b) return true;
  // Numero diferente e outra coisa, como no chat: "43,195 km" nao e erro de
  // digitacao de "42,195 km", nem "Toy Story 2" de "Toy Story 3".
  if (algarismos(a) !== algarismos(b)) return false;
  const maior = Math.max(a.length, b.length);
  if (Math.abs(a.length - b.length) > LIMITE_QUASE * maior) return false;
  return distancia(a, b) / maior <= LIMITE_QUASE;
}

/** Quanto a pergunta da candidata parece com a da certa (maior, melhor). */
function nota(alvo, c) {
  let n = 0;
  if (alvo.tipo && c.tipo === alvo.tipo) n += 6;
  if (c.comeco === alvo.comeco) n += 4;
  if (c.comecoLongo === alvo.comecoLongo) n += 2;
  if (c.categoria === alvo.categoria) n += 3;
  // "De quem e este logo?" e um enunciado so para carro, roupa e comida: na
  // imagem e o sub que diz o que ela mostra.
  if (alvo.sub && c.sub === alvo.sub) n += alvo.midia === 'imagem' && c.midia === 'imagem' ? 8 : 2;
  if (c.midia === alvo.midia) n += 1;
  if (c.pessoa === alvo.pessoa) n += alvo.pessoa ? 3 : 1;
  else n -= 4;
  if (c.numerica !== alvo.numerica) n -= 6;
  n -= Math.min(3, Math.abs(c.nPalavras - alvo.nPalavras));
  return n;
}

/**
 * As tres erradas de uma pergunta, ou null se o banco nao tem com o que
 * montar (nunca aconteceu com o banco de hoje; testes/alternativas.test.js
 * confere todas).
 *
 * @param {string} categoria  o id da categoria da pergunta
 * @param {object} q          a pergunta, como esta no banco (ou uma copia dela)
 */
function erradasDe(categoria, q) {
  indexar();
  const resposta = String(q.resposta || '').trim();
  if (!resposta) return null;

  if (Array.isArray(q.erradas) && q.erradas.length >= OPCOES - 1) {
    return embaralhar(q.erradas).slice(0, OPCOES - 1);
  }

  // O que vale como certa: nada disso pode aparecer entre as erradas.
  const valem = [resposta, ...(q.aceita || []), ...[].concat(q.saga || [])].map(normalizar).filter(Boolean);
  const enunciado = ' ' + palavras(q.pergunta).join(' ') + ' ';

  // Numero vizinho so quando a pergunta pede um numero. "Que filme e este?"
  // -> 300 nao vira 200 e 600: vira outros filmes.
  const pedeNumero = categoria === 'matematica' || PEDE_NUMERO.test(enunciado);
  // O vizinho tambem passa pelo que vale: "8 mil" aceita "9 mil" (a dublagem
  // e o meme falam numeros diferentes), e ai o 9 mil nao pode ser errada.
  const tres = (lista) => {
    const livres = lista.filter((n) => !valem.some((v) => confunde(v, normalizar(n))));
    return livres.length >= OPCOES - 1 ? livres.slice(0, OPCOES - 1) : null;
  };
  let numericas = null;
  if (pedeNumero && NUMERO.test(resposta)) {
    numericas = tres(numerosVizinhos(resposta, q.pergunta, Infinity));
  }
  const comUnidade = pedeNumero && !numericas && resposta.match(NUMERO_COM_UNIDADE);
  if (comUnidade && (comUnidade[1] || comUnidade[3])) {
    const [, antes = '', numero, depois = ''] = comUnidade;
    numericas = tres(numerosVizinhos(numero, q.pergunta, Infinity).map((n) => antes + n + depois));
  }
  const fracao = !numericas && resposta.match(FRACAO);
  if (fracao) numericas = tres(fracoesVizinhas(Number(fracao[1]), Number(fracao[2])));
  if (numericas) return numericas;

  const alvo = porChave.get(chaveDe(categoria, q)) || tracosDe(categoria, q);
  // Da propria categoria e, de fora dela, so do mesmo tipo de coisa.
  const candidatas = new Set(porCategoria.get(categoria) || []);
  if (alvo.tipo) for (const t of porTipo.get(alvo.tipo) || []) candidatas.add(t);

  // A certa esta numa lista da Escalada ("Cite planetas", "Cite filmes da
  // Pixar")? Os vizinhos dela na lista sao da mesma especie, e quanto menor
  // a lista, mais de perto: Marte com Venus e Jupiter.
  const daLista = [];
  const listas = new Set();
  // So pela resposta escrita: a forma aceita pode ser um sobrenome solto
  // ("Brasil" da Ines Brasil) que cai numa lista de outra coisa.
  const temas = TEMAS_DA_CATEGORIA[categoria];
  for (const l of listasDe.get(normalizar(resposta)) || []) {
    if (temas === null || (temas || []).includes(l.tema)) listas.add(l);
  }
  for (const itens of listas) {
    const perto = itens.length <= 40 ? 2 : 0;
    for (const formas of itens) {
      const oficial = formas[0];
      daLista.push({
        resposta: oficial,
        norm: normalizar(oficial),
        formas: formas.map(normalizar),
        base: 13 + perto - Math.min(3, Math.abs(palavras(oficial).length - alvo.nPalavras))
          - (NUMERO.test(oficial) !== alvo.numerica ? 6 : 0)
      });
    }
  }

  const familia = familiaDe(alvo);
  const melhor = new Map();   // forma normalizada -> { resposta, norm, n }
  const pesar = (resposta, norm, formas, n) => {
    if (!norm) return;
    if (valem.some((v) => formas.some((f) => confunde(v, f))
      || (v.length >= 4 && norm.includes(v)) || (norm.length >= 4 && v.includes(norm)))) return;
    // O enunciado que ja fala da opcao: "Qual pais vizinho do Brasil..." sem o Brasil.
    if (enunciado.includes(' ' + palavras(resposta).join(' ') + ' ')) return;
    if (familia) n += familia.get(norm) || 0;
    const ja = melhor.get(norm);
    if (!ja || ja.n < n) melhor.set(norm, { resposta, norm, n });
  };
  for (const c of candidatas) pesar(c.resposta, c.norm, [c.norm, ...(c.q.aceita || []).map(normalizar)], nota(alvo, c));
  for (const c of daLista) pesar(c.resposta, c.norm, c.formas, c.base);
  if (familia) for (const e of EXTRAS[q.pergunta] || []) pesar(e, normalizar(e), [normalizar(e)], 13);

  const notas = [...melhor.values()].map((c) => ({ c, n: c.n + Math.random() * 2.5 }));
  notas.sort((a, b) => b.n - a.n);

  const escolhidas = [];
  for (const { c } of notas) {
    if (escolhidas.some((e) => confunde(normalizar(e), c.norm))) continue;
    escolhidas.push(c.resposta);
    if (escolhidas.length === OPCOES - 1) return escolhidas;
  }
  return null;
}

/**
 * A pergunta pronta para o modo: as quatro opcoes embaralhadas e qual e a
 * certa. Null se nao der para montar.
 */
function montarAlternativas(categoria, q) {
  const erradas = erradasDe(categoria, q);
  if (!erradas) return null;
  const opcoes = embaralhar([q.resposta, ...erradas]);
  return { opcoes, certa: opcoes.indexOf(q.resposta) };
}

module.exports = { montarAlternativas, erradasDe, numerosVizinhos, OPCOES };
