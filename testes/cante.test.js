'use strict';
require('./provisorio');

/*
 * Cante o refrao: a musica toca ate o refrao e para. Quem aperta primeiro o
 * microfone canta a primeira frase do refrao; o navegador transcreve e o
 * servidor compara com server/refroes.js. Certo leva 10; errado ou sem
 * resposta no tempo, a vez abre para os outros, uma tentativa por pessoa.
 */

const { Sala, MODOS } = require('../server/sala.js');
const cante = require('../server/cante.js');
const { REFROES } = require('../server/refroes.js');
const { MUSICAS } = require('../server/musicas.js');
const { acharRefrao } = require('./refroes.js');

let falhas = 0;
const conferir = (nome, obtido, esperado) => {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log((ok ? 'ok   ' : 'FALHA'), nome.padEnd(60), JSON.stringify(obtido),
    ok ? '' : '<-- esperava ' + JSON.stringify(esperado));
};

function novaSala(quantos = 3) {
  const eventos = [];
  const sala = new Sala('CAN1', {
    categorias: ['ouvir'], modo: 'cante', metaPontos: 9999, segundosPorPergunta: 20
  }, (evento, dados) => eventos.push({ evento, dados }));
  const nomes = ['Ana', 'Bia', 'Caio', 'Duda'];
  for (let i = 0; i < quantos; i++) sala.entrar(nomes[i].toLowerCase(), nomes[i]);
  sala.iniciar();
  sala.limparTemporizador();
  sala.mostrarPergunta();
  return { sala, eventos };
}

const ultimo = (eventos, nome) => [...eventos].reverse().find((e) => e.evento === nome);
const todos = (eventos, nome) => eventos.filter((e) => e.evento === nome);

/** Faz acontecer na hora o que estava agendado no relogio da rodada. */
function adiantar(sala) {
  const fn = sala.agendado && sala.agendado.fn;
  sala.limparTemporizador();
  if (fn) fn();
}

/* ---------------- O banco ---------------- */
{
  const modo = MODOS.find((m) => m.id === 'cante');
  conferir('o modo existe, e musical e fica fora da Bagunca',
    Boolean(modo && modo.disponivel && modo.musical && modo.foraDaBagunca), true);
  const nomes = Object.keys(REFROES);
  conferir('tem musica com refrao', nomes.length > 0, true);
  conferir('toda musica do refrao tem arquivo', nomes.filter((n) => !MUSICAS[n]), []);
  conferir('o refrao cai dentro da musica',
    nomes.filter((n) => !(REFROES[n].inicio > 1 && REFROES[n].inicio < MUSICAS[n].duracao)), []);
  conferir('frase curta: so uma linha, nao a letra',
    nomes.filter((n) => REFROES[n].frase.split(/\s+/).length > 12), []);
  conferir('lingua conhecida', nomes.filter((n) => !['pt', 'en', 'es'].includes(REFROES[n].lingua)), []);
  conferir('sem acentos', nomes.filter((n) => /[^\x00-\x7f]/.test(REFROES[n].frase)), []);
  const jogaveis = cante.musicasComRefrao();
  conferir('as marcadas fora nao entram na rodada',
    nomes.filter((n) => REFROES[n].fora && jogaveis.includes(n)), []);
  conferir('  e as outras entram', nomes.filter((n) => !REFROES[n].fora && !jogaveis.includes(n)), []);
  conferir('  fora so depois de conferida', nomes.filter((n) => REFROES[n].fora && !REFROES[n].conferido), []);
}

/* ---------------- Comparar o que foi cantado ---------------- */
{
  const f = 'So hard and got so far, but in the end';
  const certo = (t) => cante.compararFrase(t, f).certo;
  conferir('a frase igual vale', certo('so hard and got so far but in the end'), true);
  conferir('cantar a mais nao atrapalha', certo('i tried so hard and got so far but in the end it doesnt even matter'), true);
  conferir('maiuscula, pontuacao e acento nao contam',
    cante.compararFrase('E NESSA LOUCURA, DE DIZER QUE NÃO TE QUERO!', 'E nessa loucura de dizer que nao te quero').certo, true);
  conferir('um erro de letra do reconhecimento passa', certo('so hard and got so far but in the and'), true);
  conferir('pela metade nao vale', certo('so hard and got'), false);
  conferir('outra parte da musica nao vale', certo('in the end it doesnt even matter'), false);
  conferir('fora de ordem nao vale', certo('the end in but far so got and hard so'), false);
  conferir('vazio nao vale', certo(''), false);
  conferir('despejar varias letras nao vale', certo(Object.values(REFROES).map((r) => r.frase).join(' ')), false);
  conferir('frase curta precisa de duas palavras', cante.compararFrase('guy', "So you're a tough guy").certo, false);
}

/* ---------------- A rodada ---------------- */
{
  const { sala, eventos } = novaSala(3);
  const p = ultimo(eventos, 'rodada:pergunta').dados;
  const r = REFROES[sala.perguntaAtual.cante && Object.keys(REFROES).find((n) => sala.perguntaAtual.audio.endsWith(`musica-${n}.mp3`))];
  conferir('toca uma musica com refrao', Boolean(r), true);
  conferir('  e para um pouco antes de o refrao comecar',
    Math.round((p.audioInicio + p.audioLimiteMs / 1000) * 10) / 10,
    Math.round((r.inicio - cante.MS_FOLGA_REFRAO / 1000) * 10) / 10);
  conferir('  tocando no maximo 15s antes', p.audioLimiteMs <= cante.MS_ANTES_REFRAO, true);
  conferir('a frase nao vai para o navegador', JSON.stringify(p).includes(r.frase), false);
  conferir('  nem mascara', p.mascara, null);
  conferir('  so a frase em *', p.cante.mascara, cante.mascaraDaFrase(r.frase));
  conferir('  e a mascara nao tem letra nenhuma', /[\p{L}\p{N}]/u.test(p.cante.mascara), false);
  conferir('vai a lingua do reconhecimento de voz', /^(pt-BR|en-US|es-ES)$/.test(p.cante.lingua), true);

  // A musica acaba: abre a janela para apertar.
  adiantar(sala);
  conferir('a musica parou: abre a janela', Boolean(ultimo(eventos, 'cante:janela')), true);

  const [ana, bia, caio] = [...sala.jogadores.keys()];
  const vez = sala.pedirVezCante(ana);
  conferir('quem aperta primeiro leva a vez', [vez.ok, sala.cante.vez === ana], [true, true]);
  conferir('  e o navegador sabe em que lingua ouvir', vez.lingua, p.cante.lingua);
  conferir('a mesa fica sabendo de quem e a vez', ultimo(eventos, 'cante:vez').dados.jogadorId, ana);
  conferir('o segundo a apertar nao leva', sala.pedirVezCante(bia).erro, 'Ana apertou antes.');
  conferir('so quem esta na vez responde', Boolean(sala.respostaCante(bia, 'qualquer coisa').erro), true);

  // Ana erra: a vez abre de novo e ela nao tenta outra vez.
  const errou = sala.respostaCante(ana, 'nada a ver com a musica');
  conferir('cantou errado', errou.veredito, 'errou');
  conferir('  o que ela cantou vai para a mesa', ultimo(eventos, 'cante:cantou').dados.texto, 'nada a ver com a musica');
  adiantar(sala);
  conferir('  a janela abre de novo', todos(eventos, 'cante:janela').length, 2);
  conferir('  e ela nao tenta de novo', sala.pedirVezCante(ana).erro, 'Voce ja tentou nesta musica.');

  // Bia canta certo.
  sala.pedirVezCante(bia);
  const certo = sala.respostaCante(bia, `${sala.perguntaAtual.cante.frase} e mais um pouco`);
  conferir('cantou certo: 10 pontos', [certo.veredito, certo.pontos], ['certo', cante.PONTOS_CANTE]);
  conferir('  e o placar tem os pontos', sala.jogadores.get(bia).pontos, cante.PONTOS_CANTE);
  conferir('  ninguem mais pede a vez', Boolean(sala.pedirVezCante(caio).erro), true);

  adiantar(sala);
  const res = ultimo(eventos, 'rodada:resultado').dados;
  conferir('o resultado mostra a frase', res.cante.frase, sala.perguntaAtual.cante.frase);
  conferir('  e o que cada um cantou', res.cante.cantaram.map((c) => [c.nickname, c.certo]), [['Ana', false], ['Bia', true]]);
  conferir('  e a resposta tem a musica', res.resposta.includes(sala.perguntaAtual.cante.titulo), true);
}

/* ---------------- Tempo e chat ---------------- */
{
  const { sala, eventos } = novaSala(2);
  const [ana, bia] = [...sala.jogadores.keys()];
  // Da para apertar antes de a musica parar.
  conferir('aperta com a musica tocando', sala.pedirVezCante(ana).ok, true);

  // O chat de quem nao esta na vez e conversa, mesmo que seja a frase.
  sala.jogadores.get(bia).ultimaMensagem = 0;
  const chat = sala.palpitar(bia, sala.perguntaAtual.cante.frase);
  conferir('a frase no chat de quem nao esta na vez nao vale', chat.veredito, 'chat');
  conferir('  e ninguem pontua', sala.jogadores.get(bia).pontos, 0);

  // Ana deixa o tempo passar.
  adiantar(sala);
  conferir('o tempo passou: a vez abre de novo', [sala.cante.vez, sala.cante.tentaram.has(ana)], [null, true]);
  adiantar(sala);

  // Sem microfone, quem esta na vez pode escrever a frase.
  sala.pedirVezCante(bia);
  sala.jogadores.get(bia).ultimaMensagem = 0;
  const escrita = sala.palpitar(bia, sala.perguntaAtual.cante.frase);
  conferir('na vez, escrever vale (navegador sem voz)', escrita.veredito, 'certo');
  conferir('  e fica marcado como escrita', ultimo(eventos, 'cante:cantou').dados.como, 'escrita');
}

{
  const { sala, eventos } = novaSala(2);
  const [ana, bia] = [...sala.jogadores.keys()];
  adiantar(sala);
  sala.pedirVezCante(ana);
  sala.respostaCante(ana, 'errado');
  adiantar(sala);
  sala.pedirVezCante(bia);
  sala.respostaCante(bia, 'errado tambem');
  conferir('todo mundo tentou: nao abre outra janela', sala.cante.fase, 'acabou');
  adiantar(sala);
  conferir('  e a rodada acaba sem pontos', [Boolean(ultimo(eventos, 'rodada:resultado')),
    sala.jogadores.get(ana).pontos + sala.jogadores.get(bia).pontos], [true, 0]);
}

{
  const { sala, eventos } = novaSala(2);
  adiantar(sala); // a musica para
  adiantar(sala); // ninguem aperta na janela
  conferir('ninguem apertou: a rodada acaba', Boolean(ultimo(eventos, 'rodada:resultado')), true);
}

/* ---------------- Achar o refrao nas transcricoes ---------------- */
{
  // Verso, refrao, verso, refrao: o bloco que volta inteiro e o refrao, mesmo
  // com o bordao do verso ("oh baby") repetindo mais vezes.
  const texto = [
    'oh baby', 'a primeira parte fala de uma coisa qualquer', 'oh baby',
    'esse e o refrao que todo mundo canta junto agora',
    'oh baby', 'a segunda parte fala de outra coisa diferente', 'oh baby',
    'esse e o refrao que todo mundo canta junto agora'
  ].join(' ').split(' ');
  let t = 0;
  const palavras = texto.map((p) => {
    const w = { inicio: t, fim: t + 0.4, palavra: p };
    t += 0.5;
    return w;
  });
  // A musica comeca em 10s, para o refrao ter tempo de tocar antes.
  for (const p of palavras) { p.inicio += 10; p.fim += 10; }
  const r = acharRefrao(palavras);
  conferir('acha o bloco que repete inteiro', r && r.frase.split(' ').slice(0, 4).join(' '), 'esse e o refrao');
  conferir('  na primeira vez que ele aparece', r && r.inicio < 20, true);
}

/* ---------------- A letra do trecho ---------------- */
{
  conferir('mascara troca letra e numero, deixa o resto', cante.mascaraDaFrase("I'm a 1, ok?"), "*'* * *, **?");
  // Uma letra de mentira, palavra a palavra: um verso a cada ~0,3 s de pausa.
  const cantar = (texto, comeco = 10, passo = 0.3) => texto.split(' ').map((palavra, i) => ({
    inicio: comeco + i * passo, fim: comeco + i * passo + 0.25, palavra: ` ${palavra}`
  }));
  const versos = (palavras, inicio = 0, corte = 99) =>
    (cante.linhasDoTrecho(palavras, inicio, corte) || []).map((l) => l.map((w) => w.p).join(' '));
  const pausa = [
    { inicio: 9, fim: 9.4, palavra: 'antes' },
    { inicio: 10, fim: 10.3, palavra: ' Era' },
    { inicio: 10.3, fim: 10.6, palavra: 'uma' },
    { inicio: 10.6, fim: 11, palavra: 'vez' },
    { inicio: 12.6, fim: 12.9, palavra: 'depois' },
    { inicio: 13, fim: 13.4, palavra: 'da' },
    { inicio: 20, fim: 20.5, palavra: 'refrao' }
  ];
  conferir('o trecho fica entre o comeco e o corte; pausa longa fecha o verso',
    versos(pausa, 10, 19.4), ['Era uma vez', 'depois da']);
  conferir('  com o tempo de cada palavra desde o comeco do trecho',
    cante.linhasDoTrecho(pausa, 10, 19.4)[1].map((w) => w.t), [2600, 3000]);
  conferir('o verso comeca na maiuscula, mesmo cantado sem pausa',
    versos(cantar('nao me deixa feliz E sim a forca do samba O MC que e partideiro')),
    ['nao me deixa feliz', 'E sim a forca do samba', 'O MC que e partideiro']);
  conferir('  nome proprio no meio do verso nao quebra',
    versos(cantar('Iate em Botafogo apartamento em Ipanema')), ['Iate em Botafogo apartamento em Ipanema']);
  conferir('  nem o "I" do ingles cantado direto',
    versos(cantar('Roses on both my knees I do what I want')), ['Roses on both my knees I do what I want']);
  conferir('  nem palavra toda em maiuscula', versos(cantar('ACEITA AS PESSOAS COMO ELAS SAO')),
    ['ACEITA AS PESSOAS COMO ELAS SAO']);
  conferir('  ponto final fecha o verso', versos(cantar('foi assim. e depois voltou')), ['foi assim.', 'e depois voltou']);
  const comprido = versos(cantar('um dois tres quatro cinco seis, sete oito nove dez onze doze treze catorze'));
  conferir('verso comprido demais parte na virgula', comprido,
    ['um dois tres quatro cinco seis,', 'sete oito nove dez onze doze treze catorze']);
  const faltou = cante.acrescentar(cantar('a forca do O MC'), [{ depois: 10.6, palavra: 'rap' }]);
  conferir('palavra que faltou entra no lugar', faltou.map((w) => w.palavra.trim()).join(' '), 'a forca do rap O MC');
  conferir('  na folga ate a proxima, sem passar dela', [faltou[3].inicio >= faltou[2].fim, faltou[3].fim <= faltou[4].inicio], [true, true]);
  const colada = cante.acrescentar([{ inicio: 1, fim: 1.4, palavra: 'do' }, { inicio: 1.4, fim: 1.6, palavra: 'O' }],
    [{ depois: 1, palavra: 'rap' }]);
  conferir('  sem folga, divide o tempo da de antes', colada.map((w) => [w.palavra, w.inicio, w.fim]),
    [['do', 1, 1.22], ['rap', 1.22, 1.4], ['O', 1.4, 1.6]]);
  conferir('  depois de uma palavra que nao existe, nada muda', cante.acrescentar(cantar('a b'), [{ depois: 50, palavra: 'x' }]).length, 2);
  const limpa = (texto) => cante.semInventadas(cantar(texto)).map((w) => w.palavra.trim()).join(' ');
  conferir('o que o Whisper inventou sai do trecho', limpa('no meu Legendas pela comunidade Amara .org Cê é'), 'no meu Cê é');
  conferir('  convite para o canal tambem', limpa('pro céu Se inscreva no canal e ative as notificações. Não precisa'), 'pro céu Não precisa');
  conferir('  e credito em russo', limpa('Редактор субтитров Oh sweet'), 'Oh sweet');
  conferir('  "Música" solto sai, no verso fica', [limpa('Música Tô numa boa'), limpa('Uma Música pra dançar')], ['Tô numa boa', 'Uma Música pra dançar']);
  conferir('  letra de verdade fica', limpa("I'll be watching you"), "I'll be watching you");
  conferir('  sem transcricao, sem trecho', cante.trechoCantado('nao-existe-esta-musica', 0, 10), null);
}

if (falhas) {
  console.log(`\n${falhas} falha(s)`);
  process.exit(1);
}
console.log('\nCante o refrao: tudo certo');
// As salas dos testes seguem para a proxima musica com relogios de verdade.
process.exit(0);
