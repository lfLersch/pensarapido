'use strict';
require('./provisorio');

/*
 * Carrossel alfabetizado: a roda do carrossel, mas cada resposta usa uma
 * letra, e a letra que saiu ninguem mais usa. Errar, usar letra que ja saiu
 * ou deixar o tempo passar tira da rodada. Gira ate sobrar um, ou ate as
 * letras com resposta acabarem — ai quem sobrou empata.
 */

const { Sala, MODOS, MODOS_SORTEAVEIS } = require('../server/sala.js');
const {
  LISTAS, LISTAS_ALFABETO, ALFABETO, MAX_LETRAS_SEM_RESPOSTA, letrasDaLista, letrasDoItem, itemDe
} = require('../server/escalada.js');
const { avaliar } = require('../server/comparar.js');

let falhas = 0;
const conferir = (nome, obtido, esperado) => {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log((ok ? 'ok   ' : 'FALHA'), nome.padEnd(58), JSON.stringify(obtido),
    ok ? '' : '<-- esperava ' + JSON.stringify(esperado));
};

/**
 * Uma sala na primeira vez da rodada. Com `respostas`, a lista da rodada e
 * trocada por esta, para o teste saber o que vale.
 */
function novaSala(quantos = 3, respostas = null) {
  const eventos = [];
  const sala = new Sala('ALFA', {
    categorias: ['geografia'], modo: 'carrossel-alfa', metaPontos: 9999, segundosPorPergunta: 20
  }, (evento, dados) => eventos.push({ evento, dados }));

  const nomes = ['Ana', 'Bia', 'Caio', 'Duda'];
  for (let i = 0; i < quantos; i++) sala.entrar(nomes[i].toLowerCase(), nomes[i]);
  sala.iniciar();
  sala.limparTemporizador();
  if (respostas) {
    const p = sala.perguntaAtual;
    p.itens = respostas.map(itemDe);
    p.letrasDosItens = respostas.map(letrasDoItem);
    p.letrasComResposta = new Set(p.letrasDosItens.flatMap((l) => [...l]));
  }
  sala.mostrarPergunta();
  sala.limparTemporizador();
  return { sala, eventos };
}

const daVez = (sala) => sala.ordem[sala.vez];

/** O jogador da vez escreve `texto`. */
function falar(sala, texto) {
  const quem = daVez(sala);
  sala.jogadores.get(quem).ultimaMensagem = 0;
  const r = sala.palpitar(quem, texto);
  sala.limparTemporizador();
  return { quem, ...r };
}

const letra = (sala, l) => sala.quadroDasLetras().find((x) => x.letra === l);

/* ---------------- O modo ---------------- */
{
  const modo = MODOS.find((m) => m.id === 'carrossel-alfa');
  conferir('o modo existe e esta disponivel', Boolean(modo && modo.disponivel), true);
  conferir('entra na roleta da Bagunca', MODOS_SORTEAVEIS.includes('carrossel-alfa'), true);
}

/* ---------------- As listas ---------------- */
{
  const ruins = LISTAS_ALFABETO.filter((l) => ALFABETO.length - letrasDaLista(l).size > MAX_LETRAS_SEM_RESPOSTA);
  conferir('toda lista do modo tem resposta em 21 letras ou mais', ruins.map((l) => l.pergunta), []);
  conferir('tem lista bastante para variar', LISTAS_ALFABETO.length >= 60, true);
  conferir('nenhuma lista fechada nem recorte por letra',
    LISTAS_ALFABETO.filter((l) => l.fixo || /letra/.test(l.pergunta)).length, 0);
  // Amplas demais: o jogador nao tem como saber o que a lista tem.
  conferir('sem cidades, Disney, desenhos, objetos de casa nem aplicativos',
    LISTAS_ALFABETO.filter((l) => /cidade|Disney|desenhos|objetos de uma casa|aplicativos|programas/i.test(l.pergunta))
      .map((l) => l.pergunta), []);
  conferir('  mas as capitais ficam (conjunto fechado)',
    LISTAS_ALFABETO.some((l) => l.pergunta === 'Cite {n} capitais mundiais'), true);
  conferir('o grupo "Cidades do mundo" nao existe', LISTAS.some((l) => /cidades do mundo/.test(l.pergunta)), false);

  // A ideia que puxou os grupos: herois e viloes da DC numa lista so.
  const dc = LISTAS.find((l) => l.pergunta === 'Cite {n} personagens da DC');
  const aceitaNaDc = (t) => dc.respostas.map(itemDe).some((i) => avaliar(t, i.oficial, i.variantes).veredito === 'certo');
  conferir('Personagens da DC aceita heroi e vilao', [aceitaNaDc('Batman'), aceitaNaDc('Coringa')], [true, true]);
  conferir('  e entra no modo', LISTAS_ALFABETO.includes(dc), true);
  for (const nome of ['paises do mundo', 'animais', 'personagens de anime', 'comidas']) {
    conferir(`  ${nome} tambem`, LISTAS_ALFABETO.some((l) => l.pergunta === `Cite {n} ${nome}`), true);
  }
}

/* ---------------- A rodada de verdade ---------------- */
{
  const { sala, eventos } = novaSala(3);
  const abriu = eventos.find((e) => e.evento === 'rodada:pergunta');
  conferir('a pergunta abre com o quadro das 26 letras', abriu.dados.carrossel.letras.length, 26);
  conferir('  com no maximo 5 riscadas',
    abriu.dados.carrossel.letras.filter((l) => l.estado === 'sem').length <= MAX_LETRAS_SEM_RESPOSTA, true);
  conferir('o enunciado nao tem numero', /^Cite \d/.test(sala.perguntaAtual.pergunta), false);
  const vez = eventos.find((e) => e.evento === 'carrossel:vez');
  conferir('cada vez manda o quadro junto', vez && vez.dados.letras.length, 26);
  sala.destruir();
}

const DC = [
  ['Batman', 'Bruce Wayne'], 'Bane', ['Coringa', 'Joker'], ['Superman', 'Clark Kent'],
  'Arlequina', ['Lex Luthor', 'Luthor'], 'Flash', 'Robin'
];

/* ---------------- Uma letra por resposta ---------------- */
{
  const { sala, eventos } = novaSala(4, DC);
  conferir('letra sem resposta ja nasce riscada', letra(sala, 'Z').estado, 'sem');
  conferir('letra com resposta comeca livre', letra(sala, 'B').estado, 'livre');

  const a = falar(sala, 'Batman');
  conferir('acertou: o item vale e diz a letra', [a.veredito, a.letra], ['item', 'B']);
  conferir('  a letra fica marcada com o que foi dito e quem disse',
    letra(sala, 'B'), { letra: 'B', estado: 'usada', forma: 'Batman', nickname: sala.jogadores.get(a.quem).nickname });
  conferir('  e a vez passa', daVez(sala) !== a.quem, true);

  const b = falar(sala, 'Bane');
  conferir('resposta certa em letra que ja saiu elimina', [b.veredito, b.motivo, b.letra], ['eliminado', 'letra', 'B']);
  conferir('  e o aviso diz por que',
    eventos.some((e) => e.evento === 'chat:mensagem' && /usou uma letra que ja tinha saido/.test(e.dados.texto || '')), true);

  const c = falar(sala, 'Joker');
  conferir('vale a letra do que foi DITO: Joker usa o J, nao o C', [c.veredito, c.letra], ['item', 'J']);
  conferir('  o C continua livre', letra(sala, 'C').estado, 'livre');
  conferir('  e o quadro mostra "Joker" no J', letra(sala, 'J').forma, 'Joker');

  const d = falar(sala, 'Arlequin');
  conferir('"quase" so avisa e a vez continua', [d.veredito, daVez(sala) === d.quem], ['quase', true]);

  const e = falar(sala, 'Coringa');
  conferir('item que ja saiu, mesmo na letra livre, elimina', [e.veredito, e.motivo], ['eliminado', 'repetiu']);

  const f = falar(sala, 'Pikachu');
  conferir('fora da lista elimina', [f.veredito, f.motivo], ['eliminado', 'errou']);
  sala.destruir();
}

/* ---------------- As letras acabam: empate ---------------- */
{
  // "Lionel Messi" cobre L e M, mas e um item so: dito no M, o L morre junto.
  const { sala, eventos } = novaSala(3, ['Ana', ['Lionel Messi', 'Messi']]);
  const primeiro = falar(sala, 'Ana');
  conferir('ainda sobra letra com resposta', sala.estado, 'pergunta');
  falar(sala, 'Messi');
  conferir('o L parece livre no quadro (riscar entregaria a lista)', letra(sala, 'L').estado, 'livre');
  conferir('mas nenhuma letra livre tem resposta: a rodada fecha', sala.letrasQueAindaValem().size, 0);
  conferir('  com o aviso do empate',
    eventos.some((ev) => ev.evento === 'chat:mensagem' && /Acabaram as letras/.test(ev.dados.texto || '')), true);
  conferir('  e ninguem saiu', sala.vivos.size, 3);

  sala.encerrarRodada();
  sala.limparTemporizador();
  const pontos = [...sala.jogadores.values()].map((j) => j.pontos);
  conferir('quem sobrou empata em 1o: 10 para cada', pontos, [10, 10, 10]);
  conferir('  (o primeiro a responder nao leva mais por isso)', sala.jogadores.get(primeiro.quem).pontos, 10);
  sala.destruir();
}

/* ---------------- Sobra um: a colocacao paga ---------------- */
{
  const { sala } = novaSala(3, DC);
  const primeiro = falar(sala, 'zzxqk vvwpl').quem;
  const segundo = falar(sala, 'Batman').quem;
  const terceiro = falar(sala, 'kkwqz plvvx').quem;
  conferir('dois sairam, sobrou um', sala.vivos.size, 1);
  sala.encerrarRodada();
  sala.limparTemporizador();
  const pontos = (id) => sala.jogadores.get(id).pontos;
  conferir('quem sobra leva 10, o ultimo a sair 9, o primeiro 8',
    [pontos(segundo), pontos(terceiro), pontos(primeiro)], [10, 9, 8]);
  sala.destruir();
}

/* ---------------- O resultado mostra o que ainda dava ---------------- */
{
  const { sala } = novaSala(2, DC);
  falar(sala, 'Batman');
  const exemplos = sala.exemplosDasLetrasLivres();
  conferir('um exemplo por letra livre, em ordem', exemplos[0], 'A: Arlequina');
  // No C servem dois (Coringa e Clark Kent); o exemplo e sorteado.
  conferir('  sorteado entre os que servem', ['C: Coringa', 'C: Clark Kent'].includes(exemplos[1]), true);
  conferir('  e nenhum da letra que ja saiu', exemplos.some((x) => x.startsWith('B:')), false);
  sala.destruir();
}

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTudo certo.');
process.exit(falhas ? 1 : 0);
