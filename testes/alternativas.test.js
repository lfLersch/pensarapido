'use strict';
require('./provisorio');

/*
 * Modo Alternativas e o banco de Conhecimentos gerais.
 *
 * Toda pergunta do banco tem que sair com quatro opcoes honestas: a certa e
 * tres erradas diferentes entre si, sem nenhuma que o corretor do chat daria
 * como certa. O clique vale de 1000 a 100 pelo relogio, um por pessoa, e as
 * perguntas que dependem das opcoes ("Qual destes...") ficam so neste modo.
 */

const { Sala, pontosQualMusica, QUAL_ESCALA_META, MODOS, FORMAS_RESPOSTA, FORMA_RESPOSTA_PADRAO } = require('../server/sala.js');
const { CATEGORIAS, QUESTOES } = require('../server/questions.js');
const { erradasDe, montarAlternativas, numerosVizinhos } = require('../server/alternativas.js');
const { EXTRAS, MULHERES } = require('../server/erradas/familias.js');
const { tipoMusical } = require('../server/sala.js');
const { QUESTOES_MILHAO } = require('../server/questoes-milhao.js');
const { normalizar, distancia } = require('../server/comparar.js');
const dificuldade = require('../server/dificuldade.js');
const acertosAlternativas = require('../server/acertos-alternativas.js');

let falhas = 0;
const conferir = (nome, obtido, esperado) => {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log((ok ? 'ok   ' : 'FALHA'), nome.padEnd(64), JSON.stringify(obtido).slice(0, 300),
    ok ? '' : '<-- esperava ' + JSON.stringify(esperado));
};

/** O corretor do chat daria as duas como a mesma resposta? Numero diferente
 *  e outra coisa, como no chat: "PlayStation 4" nao acerta "PlayStation 5". */
const parecidas = (a, b) => {
  const x = normalizar(a);
  const y = normalizar(b);
  if (x === y) return true;
  if (x.replace(/\D+/g, '') !== y.replace(/\D+/g, '')) return false;
  return distancia(x, y) / Math.max(x.length, y.length) < 0.1;
};

/* ---------------- 1. Toda pergunta sai com quatro opcoes honestas ---------------- */
{
  const semOpcoes = [];
  const repetidas = [];
  const certaNaErrada = [];
  let total = 0;
  // Imagem so oferece gente da mesma familia: as respostas do mesmo enunciado
  // (ou do irmao, "e este"/"e esta") e os nomes de erradas/familias.js.
  const deFora = [];
  const neutro = (p) => p.toLowerCase().replace(/\besta\b/g, 'este');
  const familias = new Map();
  const temImagem = new Set();
  for (const c of CATEGORIAS) {
    for (const q of QUESTOES[c.id] || []) {
      if (!q.imagem) continue;
      temImagem.add(q.pergunta);
      const k = c.id + '|' + neutro(q.pergunta);
      if (!familias.has(k)) familias.set(k, new Set());
      for (const n of [q.resposta, ...(EXTRAS[q.pergunta] || [])]) familias.get(k).add(normalizar(n));
    }
  }
  for (const c of CATEGORIAS) {
    for (const q of QUESTOES[c.id] || []) {
      total++;
      const erradas = erradasDe(c.id, q);
      if (!erradas || erradas.length !== 3) { semOpcoes.push(`${c.id}: ${q.pergunta} -> ${q.resposta}`); continue; }
      const todas = [q.resposta, ...erradas];
      if (new Set(todas.map(normalizar)).size !== 4) repetidas.push(`${c.id}: ${q.pergunta} -> ${todas.join(' | ')}`);
      const valem = [q.resposta, ...(q.aceita || [])];
      if (erradas.some((e) => valem.some((v) => parecidas(e, v)))) {
        certaNaErrada.push(`${c.id}: ${q.pergunta} -> ${todas.join(' | ')}`);
      }
      if (q.imagem && !q.erradas && !tipoMusical({ ...q, categoria: c.id })) {
        const casa = familias.get(c.id + '|' + neutro(q.pergunta));
        if (erradas.some((e) => !casa.has(normalizar(e)))) deFora.push(`${c.id}: ${q.pergunta} -> ${todas.join(' | ')}`);
      }
    }
  }
  conferir(`todas as ${total} perguntas montam tres erradas`, semOpcoes, []);
  conferir('  quatro opcoes diferentes', repetidas, []);
  conferir('  e nenhuma errada vale como certa', certaNaErrada, []);
  conferir('imagem: as erradas sao da mesma familia', deFora, []);
  conferir('  enunciado de familias.js existe no banco', Object.keys(EXTRAS).filter((p) => !temImagem.has(p)), []);
}

/* ---------------- 2. As erradas parecem com a certa ---------------- */
{
  const deMulher = new Set(MULHERES);
  const cantora = QUESTOES.musica.find((q) => q.imagem && q.pergunta === 'Quem e este musico?' && q.resposta === 'Shakira');
  conferir('"Quem e este musico?" com foto de mulher: so mulheres',
    erradasDe('musica', cantora).every((e) => deMulher.has(e)), true);
  const carro = QUESTOES.marcas.find((q) => q.sub === 'carros' && q.resposta === 'Honda');
  const carros = new Set(QUESTOES.marcas.filter((q) => q.sub === 'carros').map((q) => q.resposta));
  conferir('logo de carro: as erradas sao carros', erradasDe('marcas', carro).every((e) => carros.has(e)), true);

  const bandeira = QUESTOES.bandeiras.find((q) => q.resposta === 'Japao');
  const paises = new Set(QUESTOES.bandeiras.map((q) => q.resposta));
  conferir('bandeira: as erradas sao outros paises',
    erradasDe('bandeiras', bandeira).every((e) => paises.has(e)), true);

  // Sem as erradas escritas a mao (erradas/), que poem cidades grandes que nao
  // sao capitais: o que se confere aqui e o sorteio.
  const { erradas: _escritas, ...capital } = QUESTOES.geografia.find((q) => /^Qual e a capital/.test(q.pergunta));
  const capitais = new Set(QUESTOES.geografia.filter((q) => /^Qual e a capital/.test(q.pergunta)).map((q) => q.resposta));
  const deCapital = erradasDe('geografia', capital).filter((e) => capitais.has(e)).length;
  conferir('capital: as erradas sao capitais (pelo menos duas)', deCapital >= 2, true);

  const ano = QUESTOES.historia.find((q) => /^Em que ano/.test(q.pergunta) && /^\d{4}$/.test(q.resposta));
  const anos = erradasDe('historia', ano).map(Number);
  conferir('ano: as erradas sao anos perto do certo, sem futuro',
    anos.every((a) => Math.abs(a - Number(ano.resposta)) <= 10 && a <= new Date().getFullYear()), true);

  conferir('numero pequeno anda de 1 em 1', numerosVizinhos('7', 'Quantos lados tem um heptagono?')
    .every((n) => Math.abs(Number(n) - 7) <= 4 && Number(n) > 0), true);
  conferir('numero com milhar continua com milhar', numerosVizinhos('300.000', 'Qual e a velocidade?')
    .every((n) => /^\d{3}\.\d{3}$/.test(n)), true);

  // "Que filme e este?" -> 300 nao vira 200 e 600: vira outros filmes.
  const filme300 = QUESTOES.cinema.find((q) => q.resposta === '300' && q.imagem);
  if (filme300) {
    const filmes = new Set(QUESTOES.cinema.map((q) => q.resposta));
    conferir('filme de nome numerico: as erradas sao filmes',
      erradasDe('cinema', filme300).every((e) => filmes.has(e)), true);
  }
}

/* ---------------- 3. O banco de Conhecimentos gerais ---------------- */
{
  conferir('Conhecimentos gerais existe como categoria', CATEGORIAS.some((c) => c.id === 'gerais'), true);
  conferir('  com as perguntas do banco', QUESTOES.gerais.length, QUESTOES_MILHAO.length);
  const tortas = QUESTOES_MILHAO.filter((q) => !Array.isArray(q.erradas) || q.erradas.length !== 3
    || new Set([q.resposta, ...q.erradas].map(normalizar)).size !== 4);
  conferir('  cada uma com tres erradas proprias e diferentes', tortas.map((q) => q.pergunta), []);
  const acentuadas = QUESTOES_MILHAO.filter((q) => /[À-ɏ]/.test([q.pergunta, q.resposta, ...q.erradas].join(' ')));
  conferir('  sem acento, como o resto do jogo', acentuadas.map((q) => q.pergunta), []);
  const q = QUESTOES_MILHAO[0];
  const montada = montarAlternativas('gerais', q);
  conferir('  e o modo usa as erradas da propria pergunta',
    montada.opcoes.filter((o) => o !== q.resposta).sort(), q.erradas.slice().sort());
}

/* ---------------- 4. Modo Tempo respondido por alternativas ---------------- */

function montar(config = {}, jogadores = ['Ana', 'Bia', 'Caio']) {
  const eventos = [];
  const sala = new Sala('ALT1', Object.assign({
    modo: 'tempo', resposta: 'alternativas', categorias: ['geografia', 'gerais'], metaPontos: 999 * QUAL_ESCALA_META, segundosPorPergunta: 20
  }, config), (evento, dados) => eventos.push({ evento, dados }));
  sala.agendado = null;
  sala.agendar = (fn, ms) => { sala.agendado = { fn, ms }; };
  sala.limparTemporizador = () => { sala.agendado = null; };
  jogadores.forEach((nome, i) => sala.entrar(String.fromCharCode(97 + i), nome));
  sala.iniciar();
  return { sala, eventos, ultimo: (nome) => [...eventos].reverse().find((e) => e.evento === nome) };
}

function abrir(sala) {
  for (const id of sala.jogadores.keys()) sala.imagemCarregada(id, sala.rodada);
  if (sala.estado === 'categoria') sala.agendado.fn();
}

{
  conferir('Alternativas e configuracao, nao modo', MODOS.some((m) => m.id === 'alternativas'), false);
  conferir('  as duas formas de responder', FORMAS_RESPOSTA.map((f) => f.id), ['escrever', 'alternativas']);
  conferir('  e escrever e o padrao', FORMA_RESPOSTA_PADRAO, 'escrever');

  const { sala, ultimo } = montar();
  abrir(sala);
  const pergunta = ultimo('rodada:pergunta').dados;
  conferir('Alternativas: quatro opcoes na tela', pergunta.opcoes.length, 4);
  conferir('  a certa esta entre elas', pergunta.opcoes.includes(sala.perguntaAtual.resposta), true);
  conferir('  sem mascara (o tamanho apontaria a certa)', pergunta.mascara, null);
  conferir('  e qual e a certa nao vai junto', 'opcaoCerta' in pergunta, false);
  conferir('  a rodada dura o tempo por pergunta da sala', pergunta.duracaoMs, 20000);

  const certa = sala.perguntaAtual.opcaoCerta;
  const errada = (certa + 1) % 4;
  sala.inicioPergunta = Date.now() - 2000;
  conferir('clicar na certa vale', sala.escolherOpcao('a', certa).ok, true);
  conferir('  aos 2s de 20s: 1000 menos 10% do caminho ate 100', sala.jogadores.get('a').pontos, 910);
  conferir('  e nao da para trocar', Boolean(sala.escolherOpcao('a', errada).erro), true);
  sala.escolherOpcao('b', errada);
  conferir('errar vale zero', sala.jogadores.get('b').pontos, 0);

  sala.jogadores.get('c').ultimaMensagem = 0;
  conferir('o chat segura quem escreve uma opcao', sala.palpitar('c', pergunta.opcoes[errada]).veredito, 'bloqueado');
  sala.jogadores.get('c').ultimaMensagem = 0;
  conferir('  e o resto e conversa', sala.palpitar('c', 'essa eu sei').veredito, 'chat');

  sala.escolherOpcao('c', certa);
  conferir('  o segundo a acertar no mesmo instante leva o mesmo',
    sala.jogadores.get('c').pontos, sala.jogadores.get('a').pontos);
  conferir('todo mundo clicou: a rodada fecha', sala.agendado && sala.agendado.ms, 0);
  sala.agendado.fn();
  const resultado = ultimo('rodada:resultado').dados;
  conferir('o resultado mostra a certa', resultado.opcoes.certa, certa);
  conferir('  e em que cada um clicou', resultado.detalhes.find((d) => d.nickname === 'Bia').escolha, pergunta.opcoes[errada]);
  const { id } = sala.perguntaAtual;
  conferir('estatistica: 2 de 3 acertaram nas alternativas', acertosAlternativas.acertosDe(id), { respostas: 3, acertos: 2 });
  conferir('  e a dificuldade e o acerto de quem escreve nao mudam', dificuldade.estatisticaDe(id), null);
  acertosAlternativas.registrar(id, { respostas: 2, acertos: 0 });
  conferir('  a rodada seguinte soma', acertosAlternativas.acertosDe(id), { respostas: 5, acertos: 2 });

  conferir('pontos: 1000 no primeiro instante', pontosQualMusica(0, 20000), 1000);
  conferir('  100 no fim do tempo', pontosQualMusica(20000, 20000), 100);
}

/* ---------------- 4b. Primeiro a pergunta, depois as alternativas ---------------- */
{
  const { sala, ultimo } = montar({ segundosAlternativas: 5 });
  abrir(sala);
  const pergunta = ultimo('rodada:pergunta').dados;
  conferir('com atraso a pergunta sai sem as opcoes', pergunta.opcoes, null);
  conferir('  avisa quando elas vem', pergunta.alternativasEmMs, 5000);
  conferir('  e o relogio da resposta ainda nao corre', pergunta.duracaoMs, null);
  conferir('  o que esta agendado e abrir as opcoes, em 5s', sala.agendado.ms, 5000);
  const certa = sala.perguntaAtual.opcaoCerta;
  conferir('antes delas ninguem clica', /Espere/.test(sala.escolherOpcao('a', certa).erro || ''), true);

  sala.agendado.fn();
  const abertas = ultimo('rodada:alternativas').dados;
  conferir('as opcoes aparecem', abertas.opcoes, sala.perguntaAtual.opcoes);
  conferir('  com o tempo inteiro da pergunta', abertas.duracaoMs, 20000);
  conferir('  e o fim da rodada fica para depois dele', sala.agendado.ms, 20000);
  conferir('o clique na hora em que abre vale 1000', (sala.escolherOpcao('a', certa), sala.jogadores.get('a').pontos), 1000);

  // Sem atraso, tudo junto, como sempre foi.
  const { sala: junto, ultimo: ultimoJunto } = montar({ segundosAlternativas: 0 });
  abrir(junto);
  conferir('sem atraso as opcoes vem com a pergunta', ultimoJunto('rodada:pergunta').dados.opcoes.length, 4);

  // Quem escreve a resposta nao tem alternativas para esperar.
  const { sala: escrita, ultimo: ultimoEscrita } = montar({ resposta: 'escrever', segundosAlternativas: 5, metaPontos: 999 });
  abrir(escrita);
  conferir('escrevendo, o atraso nao vale', ultimoEscrita('rodada:pergunta').dados.alternativasEmMs, null);
}

/* ---------------- 5. "Qual destes..." so quando se responde por alternativas ---------------- */
{
  const soAlt = QUESTOES.gerais.filter((q) => q.soAlternativas).map((q) => q.pergunta);
  conferir('ha perguntas que so funcionam com as opcoes', soAlt.length > 0, true);

  const { sala: tempo } = montar({ resposta: 'escrever', categorias: ['gerais'], metaPontos: 999 });
  const noTempo = tempo.perguntasDaCategoria('gerais').filter((q) => q.soAlternativas).length;
  conferir('  escrevendo, elas ficam de fora', noTempo, 0);
  abrir(tempo);
  conferir('  e a pergunta vem sem opcoes', tempo.perguntaAtual.opcoes, null);

  const { sala: semCampo } = montar({ resposta: undefined, categorias: ['gerais'], metaPontos: 999 });
  abrir(semCampo);
  conferir('  sala sem a configuracao continua escrevendo', semCampo.ehAlternativas(), false);

  const { sala: alt } = montar({ categorias: ['gerais'] });
  const naAlt = alt.perguntasDaCategoria('gerais').filter((q) => q.soAlternativas).length;
  conferir('  por alternativas elas entram', naAlt, soAlt.length);
}

/* ---------------- 6. Partida pela meta, na escala x100 ---------------- */
{
  const { sala, eventos } = montar({ categorias: ['gerais'], metaPontos: 25 * QUAL_ESCALA_META }, ['Ana', 'Bia']);
  let rodadas = 0;
  while (sala.estado !== 'fim' && rodadas < 20) {
    abrir(sala);
    sala.inicioPergunta = Date.now();
    sala.escolherOpcao('a', sala.perguntaAtual.opcaoCerta);
    sala.escolherOpcao('b', (sala.perguntaAtual.opcaoCerta + 1) % 4);
    sala.agendado.fn();
    sala.agendado.fn();
    rodadas++;
  }
  conferir('pela meta: 2500 pts acabam em 3 perguntas de 1000', rodadas, 3);
  conferir('  com quem clicou certo na frente', eventos.find((e) => e.evento === 'jogo:fim').dados.placar[0].nickname, 'Ana');
}

/* ---------------- 7. Na Bagunca, as rodadas de Modo Tempo ---------------- */
{
  const { sala } = montar({ modo: 'bagunca', resposta: 'alternativas', categorias: ['geografia'], subs: [], fora: [],
    metaPontos: 999, modosBagunca: ['escalada'], perguntasAteSorteio: 3 });
  conferir('Bagunca: a partida abre no Modo Tempo', sala.modo, 'tempo');
  abrir(sala);
  conferir('  com quatro opcoes', (sala.perguntaAtual.opcoes || []).length, 4);
  sala.inicioPergunta = Date.now() - 3000;
  sala.escolherOpcao('a', sala.perguntaAtual.opcaoCerta);
  conferir('  e vale os 10 do Modo Tempo, nao os 1000', sala.jogadores.get('a').pontos, 10);

  for (let i = 0; i < 30 && !(sala.modo === 'escalada' && sala.estado !== 'sorteio'); i++) {
    if (sala.estado === 'pergunta') sala.pularRodada();
    if (sala.agendado) sala.agendado.fn();
  }
  conferir('  o sorteio caiu na Escalada', sala.modo, 'escalada');
  conferir('  e la se escreve: nada de alternativas', sala.ehAlternativas(), false);
}

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO CERTO');
process.exit(falhas ? 1 : 0);
