'use strict';

const { CATEGORIAS, QUESTOES } = require('./questions');
const { avaliar, normalizar, mascaraDeAcerto, mesmaCoisa } = require('./comparar');
const { paraRodada, itemDe, paraAlfabeto, letraDe, letrasDoItem, ALFABETO } = require('./escalada');
const { PALAVRAS } = require('./dicas');
const { RANKINGS } = require('./rankings');
const dificuldade = require('./dificuldade');
const usos = require('./usos');
const perfis = require('./perfis');
const insignias = require('./insignias');
const acertosAlternativas = require('./acertos-alternativas');
const registro = require('./registro');
const { musicaDe, categoriaDoEstilo, ehEstilo } = require('./musicas');
const { trechoDe } = require('./trechos');
const { COISAS } = require('./coisas');
const { SECRETAS } = require('./secretas');
const { TOPS } = require('./tops');
const senso = require('./senso');
const { CARTAS, PALAVRAS_CARTA, tirarCartas } = require('./cartas');
const { montarAlternativas } = require('./alternativas');
const cante = require('./cante');

/* ---------------------------- Regras do jogo ---------------------------- */

const PONTOS_MAX = 10;        // base de quem responde na primeira faixa
const MS_POR_FAIXA = 5000;    // a cada 5s de rodada, a base cai 1 ponto
const PONTOS_MIN = 1;         // acertar sempre vale pelo menos 1
// Filme de saga ("Harry Potter e o Prisioneiro de Azkaban"): acertar so a
// saga vale metade dos pontos do relogio; acertar o filme vale essa metade
// e mais este bonus, tenha ou nao acertado a saga antes.
const BONUS_FILME_DA_SAGA = 5;
// Sala de Qual e a musica: de 1000 a 100 em linha reta, so pelo relogio. A
// meta de pontos da sala vai multiplicada pela escala (120 vira 12000).
const QUAL_PONTOS_MAX = 1000;
const QUAL_PONTOS_MIN = 100;
const QUAL_ESCALA_META = 100;

// Modo Tempo e Escalada: cada um erra no maximo isto por pergunta. Sem teto,
// quem nao sabia metralhava palpites ate um colar. O "quase" tambem gasta.
const CHANCES_POR_PERGUNTA = 5;

// Nenhuma rodada paga mais que 10 a uma pessoa, em modo nenhum. Os modos sem
// relogio (Escalada, Carrossel, O mais perto) pagam pela colocacao na
// rodada: o 1o leva 10, o 2o leva 9 e assim por diante; quem empata divide a
// posicao (dois em 1o levam 10 cada, e o seguinte e 3o, com 8).
const PONTOS_MAX_RODADA = 10;
// Leiloes: quem entrega o que prometeu leva 10; se nao entregar, cada um dos
// outros leva 5.
const PONTOS_LEILAO = 10;
const CONSOLO_LEILAO = 5;
// Partida 1 contra 1 da Copa: em todo modo em que um ganha do outro quem
// ganha a rodada leva 5 e o outro, nada. Sem isso o carrossel (e tudo que paga
// pela colocacao) dava 10 a um e 9 ao outro: perder quase nao custava. Ficam
// de fora so os do relogio, o Modo Tempo e o Qual e a musica (alternativas).
const PONTOS_DUELO = 5;
const MODOS_FORA_DO_DUELO = ['tempo', 'qual-musica', 'corrida'];
// Escalada sorteada na Bagunca: 30s, sem limite de respostas — quem lembra
// mais fica na frente. A lista precisa ser grande para nao acabar no meio.
const MS_ESCALADA_LIVRE = 30000;
const MIN_ITENS_ESCALADA_LIVRE = 12;

const MS_REVELACAO = 2800;   // tela "categoria" antes da pergunta
// Pergunta com imagem: a imagem baixa durante a tela da categoria, e o relogio
// so comeca quando ela ja esta na tela de todo mundo. Quem estiver com a
// internet arrastada segura a sala no maximo isto, alem da tela da categoria.
const MS_ESPERA_IMAGEM = 4000;
const MS_RESULTADO = 5000;       // tela de resultado quando o tempo acaba
const MS_RESULTADO_TODOS = 3000; // ... e quando todo mundo acertou antes
const MS_APOS_ULTIMO = 0;        // acertou geral, fecha na hora: a contagem é na tela

// Na Escalada a rodada cresce junto com o número de respostas pedidas.
const MS_POR_RESPOSTA_EXTRA = 3000;
const MS_TETO_RODADA = 90000;

// Pergunta simples (Modo Tempo e a rodada 1 dos outros): numa janela de 80%
// das categorias escolhidas nenhuma se repete. Com 10 categorias, quaisquer 8
// perguntas seguidas sao de 8 categorias diferentes.
const VARIACAO_CATEGORIAS = 0.8;

// Dificuldade crescente: a partida começa pelas perguntas mais fáceis da
// categoria e termina pelas mais difíceis. Mas não repetir vem antes: a
// escolha só acontece entre as que saíram MENOS vezes (o piso do rodízio),
// 16 delas sorteadas, e entre essas sai uma das 3 mais perto do alvo.
//
// Uma pergunta só volta depois que a categoria inteira passou. Perto do fim
// de uma volta sobram poucas no piso e a curva fica mais solta — é o preço,
// e vale: quem joga costuma ser a mesma turma.
//
// (Antes a janela era um quarto da fila, sem olhar o piso, e saía sempre a
// mais perto: a partida abria quase sempre com as mesmas ~4 mais fáceis.)
const JANELA_DIFICULDADE = 16;
const SORTEIO_DIFICULDADE = 3;

// Carrossel: a vez passa de jogador em jogador e quem não souber sai da
// rodada. Cada pessoa tem 9s, e as voltas não têm fim: a rodada só acaba
// quando sobra uma pessoa (ou quando a lista acaba). A colocação é a ordem
// de saída ao contrário — quem sobra é o 1o.
const MS_POR_VEZ = 9000;
// A primeira vez da rodada ganha 3s a mais: essa pessoa ainda esta lendo a
// pergunta, enquanto as seguintes ja leram durante as vezes dos outros.
const MS_EXTRA_PRIMEIRA_VEZ = 3000;
// Lista grande para a roda girar bastante antes de acabar as respostas.
const MIN_ITENS_CARROSSEL = 20;
const MS_ENTRE_VEZES = 900;  // respiro para a tela mostrar quem saiu

// Pergunta secreta: o enunciado comeca todo escondido e abre uma palavra por
// vez, em ordem sorteada, uma a cada vez de jogador. Quem acerta na
// sua vez leva o numero de palavras que ainda estavam escondidas — por isso a
// pergunta tem no minimo 13 palavras. A ultima palavra nao chega a abrir: com
// a pergunta inteira na tela a resposta valeria zero.
const MS_VEZ_SECRETA = 8000;
const MIN_PALAVRAS_SECRETA = 13;
const CATEGORIA_SECRETA = { id: 'pergunta-secreta', nome: 'Pergunta secreta', icone: '🤫', cor: '#8b5cf6' };

/** Temas das listas que nao sao categorias: de que insignia eles sao. */
const TEMAS_PARA_CATEGORIA = {
  lugares: 'geografia', filmes: 'cinema', natureza: 'ciencia',
  objetos: 'gerais', escola: 'gerais', educacao: 'gerais', economia: 'gerais'
};

/** A categoria (de insignia) do tema de uma lista, ou null. */
function categoriaDoTema(tema) {
  const id = TEMAS_PARA_CATEGORIA[tema] || tema;
  return CATEGORIAS.some((c) => c.id === id) ? id : null;
}

// Presente Grego: joga-se em equipes. Um integrante ve a pergunta e leiloa
// quantas respostas o PARCEIRO consegue dizer — e o parceiro so descobre a
// pergunta quando o leilao acaba. Dai o nome: o lance e um presente
// embrulhado que a outra metade da equipe tem que desembrulhar.
const MS_POR_LANCE = 10000;      // tempo de cada equipe para cobrir, duvidar ou passar
// Quem abre o leilao decide no vazio: nao ha lance na mesa para se apoiar, e
// e ele que ainda esta lendo a pergunta. Ganha um respiro a mais.
const MS_EXTRA_PRIMEIRO_LANCE = 3000;
const MS_ENTRE_LANCES = 700;     // respiro entre um lance e o proximo
const MS_APOS_LEILAO = 3200;     // tela do "duvido" antes da pergunta aparecer
// A lista precisa de repertorio: com lista curta o lance esbarra no tamanho
// dela e a rodada vira conta de padaria em vez de conhecimento.
const MIN_ITENS_PRESENTE = 15;
const MAX_APOSTA = 60;           // teto so para barrar lance de brincadeira
// Aqui uma pessoa so digita a lista inteira, entao cada resposta pedida pesa
// mais que na Escalada, onde todo mundo responde em paralelo.
const MS_BASE_LEILAO = 2000;       // relogio da entrega: 2s
const MS_POR_ITEM_PRESENTE = 4000; //  + 4s por resposta prometida
const MS_TETO_PRESENTE = 120000;

// Uma cara para cada equipe: seis cores, entao no maximo seis equipes.
const EQUIPES_VISUAL = [
  { icone: '🟣', cor: '#a78bfa' },
  { icone: '🟠', cor: '#fb923c' },
  { icone: '🟢', cor: '#34d399' },
  { icone: '🔵', cor: '#60a5fa' },
  { icone: '🔴', cor: '#f87171' },
  { icone: '🟡', cor: '#fbbf24' }
];

/**
 * O formato dos times: QUANTAS equipes e de que TAMANHO.
 *
 * A sala nasce no menor formato que da jogo — duas equipes de dois — e
 * cresce dali, sozinha enquanto a galera chega e na mao quando o lider mexe
 * nos botoes do saguao. Duas equipes de tres, tres de dois, tres de tres,
 * quatro de tres: o que couber em MAX_EQUIPES por MAX_TAMANHO_EQUIPE.
 *
 * Os limites: seis cores, entao seis equipes; e como uma equipe sozinha nao
 * disputa nada, o tamanho para onde duas equipes ja usam a sala inteira.
 */
/** As equipes da sala. Existem desde o comeco: quem entra ja cai numa. */
function criarEquipes(quantas) {
  return Array.from({ length: quantas }, (_, i) => ({
    id: `e${i + 1}`,
    nome: `Equipe ${i + 1}`,
    ...EQUIPES_VISUAL[i],
    // De quem comeca leiloando; dai em diante o papel gira a cada rodada.
    giro: 0,
    jogadores: []
  }));
}

// Dando dicas: leilao AO CONTRARIO, jogado em duplas. As duas metades de cada
// dupla tem papeis opostos — uma ve a palavra secreta e leiloa em quantas
// dicas faz a outra acertar. O lance DESCE: quem se compromete com menos
// palavras leva o leilao, e o resto passa. A rodada vale sempre o mesmo,
// tenha custado uma dica ou dez: o que se disputa e a rodada, nao a dica.
const MAX_DICAS = 10;              // teto do lance de abertura
const MS_BASE_DICAS = 15000;       // relogio da entrega: 15s
const MS_POR_DICA = 9000;          //  + 9s por dica prometida
const MS_TETO_DICAS = 105000;
// Dica que carrega a resposta esta fora. Tres letras ja bastam para entregar
// (`sol` dentro de `solar`), e recusar uma dica boa custa menos do que deixar
// a palavra escapar.
const MIN_LETRAS_ENTREGA = 3;

/* O mais perto: uma lista em ordem e uma posicao de referencia (o 7o, Mexico).
   Cada um diz um item, e quem cair mais perto da referencia leva mais. A
   referencia sai entre o 2o e o penultimo, para sempre haver vizinho dos dois
   lados. Uma lista por rodada: o resultado mostra a vizinhanca dela. */
const VIZINHOS_NO_RESULTADO = 5;  // quantos de cada lado o resultado mostra

/* 1 eh bom 2 ok 3 eh demais: uma palavra e tres dicas, da mais vaga para a mais obvia. */
const PONTOS_VENI = [10, 6, 3];  // quanto vale acertar em cada dica
const DICAS_POR_RODADA = 3;
const MS_FASE_VENI = 15000;      // cada dica abre uma janela de 15s para palpitar
const MS_REVELA_VENI = 5000;     // quanto tempo os palpites ficam na tela

/* Eu te conheço: um rankeia 5 coisas e os outros tentam rankear igual. Cada
   coisa no lugar certo vale 2 — acertar as 5 da os 10 de sempre. */
const ITENS_EU = 5;
const PONTOS_POR_LUGAR_EU = 2;
const MS_RANKING_EU = 60000;     // todo mundo rankeia ao mesmo tempo, em 60s
const MS_RESULTADO_EU = 12000;   // da para comparar os rankings com calma
const CATEGORIA_EU = { id: 'eu-te-conheco', nome: 'Eu te conheço', icone: '🫶', cor: '#ec4899' };

/* Maria vai com as outras: uma pergunta de top 5 e cada um escreve o seu.
   Ponto e para quem pensa igual: cada coisa que outra pessoa tambem pos vale
   1, e no mesmo lugar vale 2. A conta e feita com cada pessoa da mesa e soma
   — por isso e o unico modo, com a Pergunta secreta, que paga mais de 10. */
const ITENS_MARIA = 5;
const PONTOS_IGUAL_MARIA = 1;
const PONTOS_LUGAR_MARIA = 2;
const MS_MARIA = 60000;           // um minuto para pensar e escrever
const MS_RESULTADO_MARIA = 12000; // da tempo de ler o top de todo mundo
const MAX_ITEM_MARIA = 40;        // caracteres de cada linha do top
const CATEGORIA_MARIA = { id: 'maria', nome: 'Maria vai com as outras', icone: '🐑', cor: '#f59e0b' };

/* Senso Comum: o quadro sai do top 3 que a mesa deu no Maria vai com as
   outras (pesos 4, 3 e 2, somando 100%). Todos da vez chutam juntos, com o
   chute escondido ate o tempo fechar. Quem acertou a resposta mais alta
   continua; quem errou, ou acertou uma mais baixa, sai. Cada acerto vale a
   porcentagem dividida por 10, arredondada (pelo menos 1). */
const MS_PRIMEIRO_CHUTE_SENSO = 13000;
const MS_CHUTE_SENSO = 10000;
const MS_REVELA_SENSO = 4000;     // os chutes ficam na tela antes da proxima vez
const MS_RESULTADO_SENSO = 9000;
const QUADRO_SENSO = 8;           // linhas do quadro; o resto vira "outras"
const CATEGORIA_SENSO = { id: 'senso-comum', nome: 'Senso Comum', icone: '📊', cor: '#14b8a6' };

/* Carta na manga: um jogador escolhe uma palavra e uma carta, os outros poem
   na mesa a carta que mais combina com a palavra, e a mesa tenta achar qual e
   a dele. Achar vale 2; cada voto na sua carta vale 1. */
const MIN_JOGADORES_CARTA = 3;   // com dois, so sobraria uma carta para votar
const PALAVRAS_POR_VEZ = 3;
const MAO_DA_VEZ = 10;
const MAO_DA_MESA = 3;
const PONTOS_ACHAR_CARTA = 2;
const PONTOS_VOTO_CARTA = 1;
const MS_VEZ_CARTA = 60000;
const MS_MESA_CARTA = 30000;
const MS_VOTO_CARTA = 30000;
const MS_RESULTADO_CARTA = 12000; // da tempo de ver de quem era cada carta
const CATEGORIA_CARTA = { id: 'carta-na-manga', nome: 'Carta na manga', icone: '🃏', cor: '#a855f7' };

/* Musica: o arquivo e a musica inteira, e a sala sorteia de que ponto ela
   toca. O sorteio fica longe do comeco (silencio, plateia do ao vivo) e do
   fim (o fade-out), e a musica para no limite que a sala escolheu. */
const LIMITE_MUSICA_PADRAO = 30;   // segundos
const MS_MARGEM_INICIO = 15000;
const MS_MARGEM_FIM = 10000;
const MS_SEM_NOME = 5000;          // o trecho nao abre com o nome da musica
const OPCOES_QUAL_MUSICA = 4;      // Qual e a musica: a certa e tres erradas
const TOTAL_MUSICAS_PADRAO = 15;   // partida que acaba pelo numero de musicas

/* Bagunca: todos os modos numa partida so. Entre um sorteio e outro a sala
   joga perguntas do Modo Tempo — quantas, o lider escolhe —, e o sorteio diz
   de que modo e a rodada seguinte. */
const PERGUNTAS_ATE_SORTEIO = [0, 1, 2, 3, 4, 5, 6];  // 0: toda rodada e sorteada
const PERGUNTAS_ATE_SORTEIO_PADRAO = 3;
// A roleta gira uns dois segundos, para, e a regra do modo sorteado fica na
// tela pelo resto do tempo. Quem ainda nao conhece os modos pede mais.
const SEGUNDOS_SORTEIO = [6, 10, 15, 20, 30];
const SEGUNDOS_SORTEIO_PADRAO = 6;
// Quanto a roleta da tela gira ate parar no sorteado (public/js/app.js).
const MS_ROLETA = 2500;
// Duas equipes de dois: abaixo disso os modos em equipe nem entram na roleta.
const MIN_JOGADORES_EQUIPES = 4;

/* Quanto das perguntas e de imagem e quanto e de texto (pergunta com audio
   conta como texto). [imagens, textos] por ciclo: 5:1 sao cinco de imagem
   para cada uma de texto. 'livre' e o sorteio de sempre, sem olhar o tipo. */
const PROPORCOES_IMAGEM = [
  { id: 'livre', nome: 'Normal', partes: null },
  { id: 'so-imagem', nome: 'So imagens', partes: [1, 0] },
  { id: '5-1', nome: '5:1', partes: [5, 1] },
  { id: '2-1', nome: '2:1', partes: [2, 1] },
  { id: '1-1', nome: '1:1', partes: [1, 1] },
  { id: '1-2', nome: '1:2', partes: [1, 2] },
  { id: '1-5', nome: '1:5', partes: [1, 5] },
  { id: 'so-texto', nome: 'So texto', partes: [0, 1] }
];
const PROPORCAO_IMAGEM_PADRAO = 'livre';
const proporcaoDe = (id) => PROPORCOES_IMAGEM.find((p) => p.id === id) || PROPORCOES_IMAGEM[0];
const temImagem = (q) => Boolean(q && q.imagem);

/* Modo Tempo (e as rodadas dele na Bagunca): quanto das perguntas e de musica.
   [musicas, outras] por ciclo: 1:5 e uma musica para cada cinco das outras.
   'livre' e o sorteio de sempre: so cai musica com Ouvir musicas marcada, na
   vez dela. Com proporcao a musica cai mesmo sem a categoria marcada. A
   proporcao de imagem vale para o que nao e musica. */
const PROPORCOES_MUSICA = [
  { id: 'livre', nome: 'Normal', partes: null },
  { id: 'so-musica', nome: 'So musicas', partes: [1, 0] },
  { id: '2-1', nome: '2:1', partes: [2, 1] },
  { id: '1-1', nome: '1:1', partes: [1, 1] },
  { id: '1-2', nome: '1:2', partes: [1, 2] },
  { id: '1-5', nome: '1:5', partes: [1, 5] },
  { id: '1-10', nome: '1:10', partes: [1, 10] },
  { id: 'sem-musica', nome: 'Sem musica', partes: [0, 1] }
];
const PROPORCAO_MUSICA_PADRAO = 'livre';
const partesDeMusica = (id) => (PROPORCOES_MUSICA.find((p) => p.id === id) || PROPORCOES_MUSICA[0]).partes;

/* Modo Tempo: de que faixa de dificuldade saem as perguntas. A escala e a da
   dificuldade crescente — 0 a 100 DENTRO da categoria, 0 a mais facil de la e
   100 a mais dificil. Na escala da propria pergunta (o `dif`) quase nada passa
   de 67: Cinema nao tem nenhuma la em cima, e "so dificeis" ficaria vazio. */
const FAIXA_PADRAO = { min: 0, max: 100 };
// Mais estreita que isto, categoria pequena fica sem pergunta. Com 10 pontos,
// toda categoria de 10 perguntas ou mais tem pelo menos uma na faixa.
const FAIXA_MIN_LARGURA = 10;
// Os tres niveis da faixa, com a cor de cada um na barra.
const NIVEIS_FAIXA = [
  { id: 'facil', nome: 'Facil', de: 0, ate: 33, cor: '#22c55e' },
  { id: 'medio', nome: 'Medio', de: 34, ate: 66, cor: '#fbbf24' },
  { id: 'dificil', nome: 'Dificil', de: 67, ate: 100, cor: '#f43f5e' }
];
// O titulo da sala: o nivel onde a faixa comeca e o nivel onde ela termina.
// A ilustracao de cada um mora em public/img/titulos/<id>.svg.
const TITULOS_FAIXA = [
  { id: 'primata', de: 'facil', ate: 'facil', nome: 'Primata',
    dica: 'So as mais faceis de cada categoria.' },
  { id: 'analfabeto', de: 'facil', ate: 'medio', nome: 'Analfabeto',
    dica: 'Do facil ao medio: nada muito puxado.' },
  { id: 'normal', de: 'facil', ate: 'dificil', nome: 'Normal',
    dica: 'De tudo um pouco, do facil ao dificil.' },
  { id: 'esquisito', de: 'medio', ate: 'medio', nome: 'Esquisito',
    dica: 'So o meio: nem facil, nem dificil.' },
  { id: 'palestrinha', de: 'medio', ate: 'dificil', nome: 'Palestrinha',
    dica: 'Do medio ao dificil: para quem adora explicar.' },
  { id: 'pseudo-intelectual', de: 'dificil', ate: 'dificil', nome: 'Pseudo intelectual',
    dica: 'So as mais dificeis de cada categoria.' }
];

// Sala congelada que volta a ter gente: um respiro antes da proxima rodada.
const MS_VOLTA_DA_SALA = 2500;
// Todo mundo travou antes do tempo: um respiro curto para a mesa ler "todo
// mundo ja palpitou" antes de as respostas abrirem de uma vez.
const MS_TODOS_TRAVARAM = 700;

const MAX_JOGADORES = 20;

const MIN_EQUIPES = 2;
const MAX_EQUIPES = EQUIPES_VISUAL.length;
const MIN_TAMANHO_EQUIPE = 2;   // uma pessoa leiloa, a outra responde
const MAX_TAMANHO_EQUIPE = Math.floor(MAX_JOGADORES / MIN_EQUIPES);
const MAX_TEXTO = 120;       // tamanho máximo de uma mensagem
const INTERVALO_MENSAGENS = 350; // anti-spam, em ms

const ALFABETO_CODIGO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem O/0 e I/1
// Mais avatares que o teto de jogadores, para sempre sobrar escolha na troca.
const AVATARES = [
  '🦊', '🐼', '🐸', '🦁', '🐧', '🐙', '🦄', '🐨',
  '🦉', '🐝', '🐬', '🦖', '🐯', '🐷', '🐵', '🐺',
  '🦈', '🦋', '🐢', '🦩', '🦚', '🐳', '🦌', '🐿',
  '🦥', '🦓', '🐮', '🐔', '🦜', '🐦', '🐤', '🦭',
  // Os de cima saem primeiro para quem entra; estes ficam para escolher.
  '🐶', '🐱', '🐭', '🐹', '🐰', '🐻', '🐗', '🐴',
  '🦒', '🐘', '🦏', '🦛', '🐪', '🦘', '🦬', '🐊',
  '🦎', '🐍', '🦕', '🐡', '🐠', '🦀', '🦞', '🦑',
  '🐌', '🐞', '🦔', '🦦', '🦨', '🦡', '🦫', '🦢',
  '🦅', '🦆', '🐲', '🦃', '🎅', '🤶', '⛄', '🧝',
  '👻', '👽', '🤖', '🎃', '🧙', '🦸', '🥷', '🧛'
];

/**
 * Como se responde no Modo Tempo (e nas rodadas de Modo Tempo da Bagunca):
 * escrevendo no chat ou clicando numa de quatro alternativas.
 */
const FORMAS_RESPOSTA = [
  { id: 'escrever', nome: 'Escrever', icone: '⌨️',
    descricao: 'A resposta e escrita no chat, com 5 chances por pergunta.' },
  { id: 'alternativas', nome: 'Alternativas', icone: '🔠',
    descricao: 'Cada pergunta vem com 4 alternativas e a resposta e o clique. Vale 1000 pontos no primeiro instante e cai em linha reta ate 100 no fim do tempo; um clique por pergunta, sem troca.' }
];
const FORMA_RESPOSTA_PADRAO = 'escrever';

const MODOS = [
  {
    id: 'tempo',
    nome: 'Modo Tempo',
    icone: '⏱',
    descricao: 'Escreva a resposta no chat. A cada 5s de rodada a base cai 1 ponto (10, 9, 8, 7) e cai mais 1 para cada pessoa que acertou antes de voce. Sao 5 chances por pergunta: cada palpite errado gasta uma.',
    disponivel: true
  },
  {
    id: 'escalada',
    nome: 'Escalada',
    icone: '🧗',
    descricao: 'Cada rodada pede uma resposta a mais: 1 na primeira, 2 na segunda, 3 na terceira… Na Bagunca nao tem numero: 30s para citar o maximo que der. Quem lembrou mais leva 10, o segundo 9 e assim por diante — empate divide a posicao. Sao 5 chances de errar por rodada.',
    disponivel: true
  },
  {
    id: 'carrossel',
    nome: 'Carrossel visivel',
    icone: '🎠',
    descricao: 'A vez passa de um em um, 9s para cada. Quem nao souber sai da rodada, e a roda gira ate sobrar um. O que ja foi respondido fica na tela. Quem sobra leva 10, o ultimo a sair 9, e assim por diante.',
    disponivel: true
  },
  {
    id: 'carrossel-cego',
    nome: 'Carrossel as cegas',
    icone: '🙈',
    descricao: 'O mesmo carrossel, mas sem a lista do que ja foi dito. Errar nao elimina: da para tentar de novo dentro dos 9s. Quem repetir uma resposta que ja saiu esta fora. Gira ate sobrar um: quem sobra leva 10, o ultimo a sair 9, e assim por diante.',
    disponivel: true
  },
  {
    id: 'carrossel-alfa',
    nome: 'Carrossel alfabetizado',
    icone: '🔤',
    descricao: 'Sai um tema e o alfabeto inteiro na tela. A vez passa de um em um, 9s para cada: diga uma resposta do tema que comece com uma letra ainda livre, e a letra fica marcada para todo mundo. Errou, usou uma letra que ja saiu ou deixou o tempo passar, sai da rodada. Gira ate sobrar um; se as letras com resposta acabarem antes, quem sobrou empata em 1o. Quem sobra leva 10, o ultimo a sair 9, e assim por diante.',
    disponivel: true
  },
  {
    id: 'pergunta-secreta',
    nome: 'Pergunta secreta',
    icone: '🤫',
    descricao: 'A pergunta comeca toda escondida e a vez passa de um em um, 8s para cada. A cada vez abre mais uma palavra, sorteada em qualquer ponto da frase. Na sua vez, um palpite: acertou, leva um ponto para cada palavra que ainda estava escondida; errou ou deixou o tempo passar, a vez vai para o proximo e abre mais uma palavra.',
    disponivel: true
  },
  {
    id: 'presente-grego',
    nome: 'Presente Grego',
    icone: '🎁',
    descricao: 'Em equipes. Um de cada equipe ve a pergunta e leiloa quantas respostas os PARCEIROS conseguem dizer — e eles so descobrem a pergunta no fim. Em equipe de tres, os dois respondem juntos e somam. O lance sobe ate alguem duvidar. Entregou o que prometeu: 10 para cada um da equipe. Nao entregou: 5 para cada um das outras equipes.',
    disponivel: true,
    equipes: true
  },
  {
    id: 'ranking',
    nome: 'O mais perto',
    icone: '📈',
    descricao: 'Uma lista em ordem — os 100 paises mais populosos, as 100 maiores cidades do Brasil — e uma posicao de referencia: "o 7o e Mexico". Cada um diz um item da lista, e quem cair mais perto do 7o leva 10, o seguinte 9, e assim por diante: o 6o e o 8o empatam. A propria referencia nao vale, e o que outro ja disse tambem nao. Fora da lista, zero. Cada um responde uma vez por rodada.',
    disponivel: true
  },
  {
    id: 'veni',
    nome: '1 eh bom 2 ok 3 eh demais',
    icone: '🥇',
    descricao: 'Uma palavra e tres dicas. Cada dica da 15 segundos para escrever um palpite, que fica escondido ate o tempo fechar — ai todos aparecem juntos. Quem acertou leva 10 pontos na primeira dica, 6 na segunda e 3 na terceira, igual para todos.',
    disponivel: true
  },
  {
    id: 'leilao-geral',
    nome: 'Leilao Geral',
    icone: '🔨',
    descricao: 'Cada um por si. Todo mundo ve a pergunta e aposta quantas respostas consegue dizer sozinho; quem nao cobrir o lance esta fora da rodada. Quem leva o leilao e entrega o que prometeu ganha 10 — se nao chegar la, cada um dos outros leva 5.',
    disponivel: true
  },
  {
    id: 'dando-dicas',
    nome: 'Dando dicas',
    icone: '💡',
    descricao: 'Leilao ao contrario, em duplas. Uma metade de cada dupla ve a mesma palavra secreta e leiloa em quantas dicas faz a outra metade acertar — e cada dica e UMA palavra. O lance desce ate todos passarem; quem ficou tem que entregar. A rodada vale 10 pontos, custe 1 dica ou 10: se a palavra nao sair, cada um das outras duplas leva 5.',
    disponivel: true,
    equipes: true,
    duplas: true
  },
  {
    id: 'corrida',
    nome: 'Corrida musical',
    icone: '🏁',
    descricao: 'Toca um pedaco sorteado de uma musica e todo mundo responde no chat, como no Modo Tempo: a cada 5s a base cai 1 ponto (10, 9, 8...) e cai mais 1 para cada pessoa que acertou antes de voce. A musica continua tocando depois do primeiro acerto, ate todos acertarem ou o tempo acabar. Pode cair o nome da musica ou quem canta. Sao 5 chances por musica.',
    disponivel: true,
    musical: true
  },
  {
    id: 'qual-musica',
    nome: 'Qual e a musica',
    icone: '🎵',
    descricao: 'Toca um pedaco sorteado de uma musica e aparecem 4 opcoes. Clique na certa: vale 1000 pontos no primeiro instante e cai em linha reta ate 100 no fim do tempo. So o relogio conta — acertar depois de alguem nao tira nada. Um clique por musica, e errou e zero. Pode cair o nome da musica ou quem canta.',
    disponivel: true,
    musical: true
  },
  {
    id: 'cante',
    nome: 'Cante o refrao',
    icone: '🎤',
    descricao: 'A musica toca ate o refrao e para. Quem apertar primeiro o microfone canta a primeira frase do refrao — o celular ouve e confere. Cantou certo, leva 10 pontos. Errou ou deixou o tempo passar, a vez abre para os outros, e cada um tenta uma vez por musica. Da para apertar antes de a musica parar. Precisa de microfone.',
    disponivel: true,
    musical: true,
    // Precisa do microfone de todo mundo, e so tem as musicas com refrao em
    // refroes.js: fica fora da roleta por enquanto.
    foraDaBagunca: true
  },
  {
    id: 'eu-te-conheco',
    nome: 'Eu te conheço',
    icone: '🫶',
    descricao: 'Um de cada vez recebe 5 coisas — comidas, lugares, programas, manias — e arrasta para rankear do 1o (o que mais gosta) ao 5o, enquanto os outros esperam. Depois e a vez dos outros: rankear igual a ele. Cada coisa no lugar certo vale 2 pontos (ate 10), e quem rankeou leva a media do que a mesa fez. A vez gira ate todo mundo ter rankeado.',
    disponivel: true,
    // Nao usa as perguntas do banco: as coisas vem de coisas.js. Na Bagunca
    // entra na roleta com 2 ou mais na sala.
    semCategorias: true
  },
  {
    id: 'maria',
    nome: 'Maria vai com as outras',
    icone: '🐑',
    descricao: 'Sai uma pergunta de top 5 — bandas, animais mais fofos, paises para viajar — e cada um tem 1 minuto para escrever o seu, do 1o ao 5o. Ponto e para quem pensa igual a mesa: cada coisa que outra pessoa tambem escreveu vale 1, e se estiver no mesmo lugar vale 2. A conta e feita com cada pessoa da sala e soma. A escrita nao precisa ser perfeita: 80% de precisao ja vale. Na Bagunca, a rodada paga no maximo 10.',
    disponivel: true,
    // As perguntas vem de tops.js, nao do banco. Na Bagunca entra na roleta
    // com 2 ou mais na sala, e a rodada paga no maximo 10, como as outras.
    semCategorias: true
  },
  {
    id: 'carta-na-manga',
    nome: 'Carta na manga',
    icone: '🃏',
    descricao: 'Um jogador sorteado recebe 3 palavras e 10 cartas com fotos de famosos, atletas e personagens, e tem 1 minuto para escolher uma palavra e uma carta. Depois cada um dos outros recebe 3 cartas e poe na mesa a que mais combina com a palavra. No fim, todos menos ele votam na carta que acham que e a dele: acertou, 2 pontos. E cada voto na sua carta vale 1 ponto para voce, inclusive para quem escolheu a palavra. Precisa de 3 ou mais jogadores.',
    disponivel: true,
    // As cartas vem de cartas.js. Na Bagunca entra na roleta com 3 ou mais.
    semCategorias: true,
    minJogadores: MIN_JOGADORES_CARTA,
    // A rodada e longa e paga pouco (2, mais os votos): a meta e menor.
    metas: [20, 30, 40, 60]
  },
  {
    id: 'senso-comum',
    nome: 'Senso Comum',
    icone: '📊',
    descricao: 'O quadro sai do que todo mundo respondeu no Maria vai com as outras: o top 3 de cada um, com peso 4 para o 1o lugar, 3 para o 2o e 2 para o 3o, somando 100%. Todos chutam juntos (13s no primeiro chute, 10s nos outros), escondido ate o tempo fechar. Cada acerto vale a porcentagem dividida por 10. Quem acertou a resposta mais alta continua chutando; quem errou sai.',
    // "Em breve" ate o Maria juntar 10 perguntas com 7 pessoas ou mais. E
    // lido a cada vez (o /api/config manda o valor da hora), entao o modo
    // aparece sozinho quando o dado chegar.
    get disponivel() { return senso.liberado(); },
    // As perguntas e o quadro vem de senso.js, nao do banco.
    semCategorias: true,
    // Precisa de dado acumulado: numa roleta, podia sair sem quadro nenhum.
    foraDaBagunca: true
  },
  {
    id: 'bagunca',
    nome: 'Bagunca',
    icone: '🎲',
    descricao: 'Todos os modos numa partida so. Depois de algumas perguntas do Modo Tempo (3, se ninguem mexer), um sorteio escolhe o modo da rodada seguinte — e volta o Modo Tempo. Com 0 perguntas ate o sorteio, toda rodada e sorteada e o Modo Tempo entra na roleta. Os modos em equipe so entram no sorteio com 4 ou mais na sala. Quantas perguntas ate o sorteio, quais modos entram nele e quanto tempo a regra do modo sorteado fica na tela, voce escolhe.',
    disponivel: true,
    bagunca: true
  },
  {
    id: 'equipes',
    nome: 'Equipes',
    icone: '🤝',
    descricao: 'Dois times disputam a pontuacao. Em breve.',
    disponivel: false
  }
];

/**
 * O que a roleta da Bagunca pode sortear: todo modo que existe, menos ela
 * mesma e o Modo Tempo, que ja e o recheio entre um sorteio e outro.
 */
const MODOS_SORTEAVEIS = MODOS
  .filter((m) => m.disponivel && !m.bagunca && !m.foraDaBagunca && m.id !== 'tempo')
  .map((m) => m.id);

/**
 * A parte da configuracao que e so da Bagunca, conferida: quantas perguntas
 * do Modo Tempo entre um sorteio e outro, e quais modos entram na roleta.
 * Devolve `{ erro }` quando nao sobra modo nenhum para sortear.
 */
function configDaBagunca(bruta) {
  const ate = Number(bruta && bruta.perguntasAteSorteio);
  const perguntasAteSorteio = PERGUNTAS_ATE_SORTEIO.includes(ate) ? ate : PERGUNTAS_ATE_SORTEIO_PADRAO;
  const pedidos = bruta && Array.isArray(bruta.modosBagunca) ? bruta.modosBagunca : MODOS_SORTEAVEIS;
  // Na ordem da tela, sem repetir e sem o que nao existe.
  const modosBagunca = MODOS_SORTEAVEIS.filter((id) => pedidos.includes(id));
  if (!modosBagunca.length) return { erro: 'Deixe pelo menos um modo no sorteio da Bagunca.' };
  const seg = Number(bruta && bruta.segundosSorteio);
  const segundosSorteio = SEGUNDOS_SORTEIO.includes(seg) ? seg : SEGUNDOS_SORTEIO_PADRAO;
  // Pausar quando sai um modo que ainda nao tinha aparecido na partida.
  const pausarModoNovo = Boolean(bruta && bruta.pausarModoNovo === true);
  return { perguntasAteSorteio, modosBagunca, segundosSorteio, pausarModoNovo };
}

/**
 * Maria vai com as outras: a conta da rodada.
 *
 * Cada par de pessoas e comparado uma vez, e os pontos do par vao para os
 * dois: a mesma coisa no mesmo lugar vale PONTOS_LUGAR_MARIA, em outro lugar
 * vale PONTOS_IGUAL_MARIA. Cada coisa de um casa com no maximo uma do outro,
 * e o mesmo lugar tem preferencia. Somando todos os pares, quem pensa como
 * a mesa inteira leva mais.
 *
 * Tambem sai o top 5 da mesa: as coisas que mais gente escreveu, desempatadas
 * pela posicao (1o lugar pesa 5, 5o pesa 1).
 *
 * @param {Map<string, string[]>} listas o top de cada um (linha vazia: nada)
 */
function pontuarMaria(listas) {
  const por = new Map();
  for (const [id, bruta] of listas) {
    // A mesma coisa duas vezes na lista so conta a primeira.
    const lista = bruta.map((t, k) => (t && !bruta.slice(0, k).some((o) => o && mesmaCoisa(o, t)) ? t : ''));
    por.set(id, { lista, pontos: 0, iguais: lista.map(() => 0), noLugar: lista.map(() => 0) });
  }

  const ids = [...por.keys()];
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = por.get(ids[i]);
      const b = por.get(ids[j]);
      const pares = new Map();   // lugar em a -> lugar em b
      const usados = new Set();  // lugares de b ja casados
      a.lista.forEach((t, k) => {
        if (t && b.lista[k] && mesmaCoisa(t, b.lista[k])) { pares.set(k, k); usados.add(k); }
      });
      a.lista.forEach((t, k) => {
        if (!t || pares.has(k)) return;
        const outro = b.lista.findIndex((o, m) => o && !usados.has(m) && mesmaCoisa(t, o));
        if (outro >= 0) { pares.set(k, outro); usados.add(outro); }
      });
      for (const [k, m] of pares) {
        const vale = k === m ? PONTOS_LUGAR_MARIA : PONTOS_IGUAL_MARIA;
        a.pontos += vale;
        b.pontos += vale;
        a.iguais[k] += 1;
        b.iguais[m] += 1;
        if (k === m) { a.noLugar[k] += 1; b.noLugar[m] += 1; }
      }
    }
  }

  // O top da mesa: cada grupo e uma coisa, com todas as grafias dela. A
  // chave e a primeira grafia (comparar com a que muda faria o grupo andar);
  // na tela vai a mais escrita, e no empate a mais completa.
  const grupos = [];
  for (const [id, { lista }] of por) {
    lista.forEach((t, k) => {
      if (!t) return;
      let grupo = grupos.find((g) => mesmaCoisa(g.chave, t));
      if (!grupo) grupos.push(grupo = { chave: t, quem: new Set(), peso: 0, formas: new Map() });
      grupo.quem.add(id);
      grupo.peso += lista.length - k;
      const forma = normalizar(t);
      const ja = grupo.formas.get(forma);
      grupo.formas.set(forma, { texto: ja ? ja.texto : t, vezes: (ja ? ja.vezes : 0) + 1 });
    });
  }
  grupos.sort((x, y) => y.quem.size - x.quem.size || y.peso - x.peso);
  const daMesa = grupos.slice(0, ITENS_MARIA).map((g) => {
    const [forma] = [...g.formas.values()].sort((x, y) => y.vezes - x.vezes || y.texto.length - x.texto.length);
    return { texto: forma.texto, votos: g.quem.size };
  });

  return { porJogador: por, daMesa };
}

/**
 * Maria vai com as outras, para a tela do resultado: as coisas que mais de
 * uma pessoa escreveu, com quantas pessoas e em que lugares, e, para cada
 * pessoa, qual dessas coisas esta em cada linha do top dela.
 *
 * `grupoDe(id)` devolve, linha a linha, o indice em `repetidas` (ou null se
 * so aquela pessoa escreveu a coisa). E por esse indice que a tela pinta a
 * mesma coisa da mesma cor em todos os tops.
 *
 * @param {Map<string, {lista: string[]}>} porJogador  o que pontuarMaria devolve
 */
function agruparMaria(porJogador) {
  const grupos = [];
  const linhas = new Map();
  for (const [id, { lista }] of porJogador) {
    linhas.set(id, lista.map((t, k) => {
      if (!t) return null;
      let g = grupos.findIndex((x) => mesmaCoisa(x.chave, t));
      if (g < 0) {
        grupos.push({ chave: t, quem: new Set(), lugares: lista.map(() => 0), formas: new Map() });
        g = grupos.length - 1;
      }
      grupos[g].quem.add(id);
      grupos[g].lugares[k] += 1;
      const forma = normalizar(t);
      const ja = grupos[g].formas.get(forma);
      grupos[g].formas.set(forma, { texto: ja ? ja.texto : t, vezes: (ja ? ja.vezes : 0) + 1 });
      return g;
    }));
  }

  // So interessa o que mais de uma pessoa escreveu: de quem mais escreveu
  // para quem menos, e no empate o que caiu mais vezes no mesmo lugar.
  const maisNoMesmo = (g) => Math.max(...g.lugares);
  const repetidos = grupos
    .map((g, i) => ({ g, i }))
    .filter(({ g }) => g.quem.size > 1)
    .sort((a, b) => b.g.quem.size - a.g.quem.size || maisNoMesmo(b.g) - maisNoMesmo(a.g));
  const novo = new Map(repetidos.map(({ i }, n) => [i, n]));

  return {
    repetidas: repetidos.map(({ g }) => {
      const [forma] = [...g.formas.values()].sort((x, y) => y.vezes - x.vezes || y.texto.length - x.texto.length);
      return {
        texto: forma.texto,
        pessoas: g.quem.size,
        // Os lugares em que 2 ou mais puseram a coisa: [{ lugar: 1, pessoas: 3 }]
        mesmoLugar: g.lugares
          .map((n, k) => ({ lugar: k + 1, pessoas: n }))
          .filter((l) => l.pessoas > 1)
      };
    }),
    grupoDe: (id) => (linhas.get(id) || []).map((g) => (g !== null && novo.has(g) ? novo.get(g) : null))
  };
}

/** Modo Tempo: a faixa de dificuldade conferida. Torta ou estreita demais vira 0 a 100. */
function faixaDe(bruta) {
  const min = Number(bruta && bruta.min);
  const max = Number(bruta && bruta.max);
  const ok = Number.isInteger(min) && Number.isInteger(max)
    && min >= 0 && max <= 100 && max - min >= FAIXA_MIN_LARGURA;
  return ok ? { min, max } : { ...FAIXA_PADRAO };
}

/** O nivel (facil, medio, dificil) de um ponto da faixa. */
function nivelDaFaixa(valor) {
  return NIVEIS_FAIXA.find((n) => valor <= n.ate) || NIVEIS_FAIXA[NIVEIS_FAIXA.length - 1];
}

/** "Primata", "Palestrinha"...: o titulo de uma faixa. */
function tituloDaFaixa(faixa) {
  const de = nivelDaFaixa(faixa.min).id;
  const ate = nivelDaFaixa(faixa.max).id;
  return TITULOS_FAIXA.find((t) => t.de === de && t.ate === ate);
}

/* ------------------------------ Utilidades ------------------------------ */

/**
 * O id de uma lista (Escalada, Carrossel, Presente Grego) no rodizio de usos.
 * As fatias "... com a letra X" de uma mesma fonte dividem o mesmo id.
 */
function idDeLista(lista) {
  return 'lista:' + lista.pergunta.replace(/\s*(cujo nome )?(que )?comeca[m]? com a letra \w+$/i, '');
}

function embaralhar(lista) {
  const copia = lista.slice();
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

function gerarCodigo() {
  let codigo = '';
  for (let i = 0; i < 4; i++) {
    codigo += ALFABETO_CODIGO[Math.floor(Math.random() * ALFABETO_CODIGO.length)];
  }
  return codigo;
}

/**
 * Pontuação do Modo Tempo.
 *
 * Dois descontos se somam:
 *
 *   1. o relógio — a rodada é fatiada em faixas de 5s e a base cai 1 por faixa;
 *      numa rodada de 20s isso dá 10, 9, 8 e 7;
 *   2. a fila — cai mais 1 ponto para cada pessoa que acertou antes.
 *
 * Exemplo: terceiro a acertar, aos 16s -> faixa de 15-20s vale 7, menos 2 de
 * quem chegou na frente = 5 pontos.
 *
 * @param {number} msNaRodada  tempo desde que a pergunta apareceu
 * @param {number} posicao     1 para o primeiro a acertar, 2 para o segundo...
 */
function calcularPontos(msNaRodada, posicao) {
  const faixa = Math.floor(Math.max(0, msNaRodada) / MS_POR_FAIXA);
  const base = PONTOS_MAX - faixa;
  return Math.max(PONTOS_MIN, base - (posicao - 1));
}

/**
 * Filme de saga: a metade do Modo Tempo, para cima (1 continua valendo 1).
 * O filme certo soma `BONUS_FILME_DA_SAGA` a isso.
 */
function pontosDaSaga(msNaRodada, posicao) {
  return Math.ceil(calcularPontos(msNaRodada, posicao) / 2);
}

/**
 * Pontuação da sala de Qual é a música (o modo sozinho, não sorteado na
 * Bagunça): só o relógio conta. 1000 no primeiro instante, caindo em linha
 * reta até 100 quando a música chega ao limite; quem acertou antes não tira
 * nada de ninguém.
 *
 * @param {number} msNaRodada  tempo desde que a música começou
 * @param {number} limiteMs    até quando a música toca
 */
function pontosQualMusica(msNaRodada, limiteMs) {
  const fracao = Math.min(1, Math.max(0, msNaRodada) / limiteMs);
  return Math.round(QUAL_PONTOS_MAX - (QUAL_PONTOS_MAX - QUAL_PONTOS_MIN) * fracao);
}

/**
 * Id de uma pergunta comum, para a estatistica de dificuldade.
 *
 * "Quem canta esta musica?" -> Justin Bieber vale para tres trechos, e "Que
 * filme e este?" -> Batman para tres imagens: o audio ou a imagem entra no id
 * para cada uma ter a sua estatistica. (No Render o disco zera a cada deploy,
 * entao trocar o id nao perde nada que ja estivesse aprendido la.)
 *
 * A musica era um trecho de 40s (`/audio/trecho-x.mp3`) e virou a musica
 * inteira (`/audio/musica-x.mp3`). O id continua saindo do nome antigo: com o
 * banco de dados ligado, a dificuldade e o rodizio das perguntas de musica
 * sobrevivem a troca do arquivo.
 */
function idDaPergunta(categoria, q) {
  const midia = q.audio ? q.audio.replace('/audio/musica-', '/audio/trecho-') : q.imagem;
  const resposta = midia ? `${q.resposta}|${midia}` : q.resposta;
  // Pergunta que mudou de categoria (as series sairam de Cinema & TV) segue
  // com o id de antes: a dificuldade aprendida e o rodizio nao zeram.
  return dificuldade.idDe(q.idCategoria || categoria, q.pergunta, resposta);
}

/**
 * De que segundo da musica a rodada toca.
 *
 * Longe do comeco (silencio, a plateia do ao vivo) e com folga no fim para o
 * limite caber antes do fade-out. Musica curta demais para a folga toca do
 * meio do que sobra.
 *
 * Os primeiros 5s do trecho nao caem onde o nome e cantado (o campo `nome`
 * de musicas.js): "Yellow" que abre com "it was all yellow" nao e pergunta.
 * Se o nome toma a musica inteira, o sorteio volta a ser o de sempre.
 */
function sortearInicio(audio, limiteMs) {
  const musica = musicaDe(audio);
  if (!musica) return 0;
  const minimo = MS_MARGEM_INICIO;
  const maximo = musica.duracao * 1000 - limiteMs - MS_MARGEM_FIM;
  if (maximo <= minimo) return Math.round(Math.max(0, (musica.duracao * 1000 - limiteMs) / 2) / 100) / 10;

  // O que sobra de [minimo, maximo] tirando, de cada nome cantado [a, b],
  // os inicios que poriam o nome nos primeiros 5s: de a - 5s ate b.
  let livres = [[minimo, maximo]];
  for (const [a, b] of musica.nome || []) {
    const de = a * 1000 - MS_SEM_NOME;
    const ate = b * 1000;
    livres = livres.flatMap(([x, y]) => [[x, Math.min(y, de)], [Math.max(x, ate), y]]).filter(([x, y]) => y > x);
  }
  if (!livres.length) livres = [[minimo, maximo]];

  let sorte = Math.random() * livres.reduce((soma, [x, y]) => soma + y - x, 0);
  for (const [x, y] of livres) {
    if (sorte <= y - x) return Math.floor((x + sorte) / 100) / 10;
    sorte -= y - x;
  }
  const [x] = livres[livres.length - 1];
  return Math.floor(x / 100) / 10;
}

/** O que a pergunta de musica pede: o nome dela ou quem canta. Outras (anime, serie) nao entram. */
function tipoMusical(q) {
  if (!q || !q.audio) return null;
  // "Como se chama" so na musica "Qual e?", que o enunciado de sempre entregaria.
  if (/nome desta musica|como se chama esta musica/i.test(q.pergunta)) return 'nome';
  if (/canta esta musica/i.test(q.pergunta)) return 'artista';
  return null;
}

/**
 * Qual e a musica: a resposta certa e tres erradas, embaralhadas.
 *
 * As erradas sao do mesmo tipo (nome com nome, artista com artista) e, de
 * preferencia, do mesmo estilo: "Negro Drama" ao lado de "Shape of You" se
 * acertaria sem ouvir nada. Fica de fora o que tambem valeria como resposta
 * — o parceiro de dueto, o "Perfect" de outra banda.
 *
 * Quando pede o nome, uma das tres e uma frase da propria letra (trechos.js):
 * ouvir o titulo ser cantado deixa de bastar.
 */
function montarOpcoes(q) {
  const tipo = tipoMusical(q);
  const valem = new Set([q.resposta, ...(q.aceita || [])].map(normalizar));
  const estilo = (musicaDe(q.audio) || {}).estilo;

  const trecho = tipo === 'nome' ? trechoDe(q.audio) : null;
  const daLetra = trecho && !valem.has(normalizar(trecho)) ? [trecho] : [];

  const vistas = new Set([...valem, ...daLetra.map(normalizar)]);
  const mesmoEstilo = [];
  const outras = [];
  for (const outra of embaralhar(QUESTOES.ouvir || [])) {
    if (outra.audio === q.audio || tipoMusical(outra) !== tipo) continue;
    const chave = normalizar(outra.resposta);
    if (vistas.has(chave)) continue;
    vistas.add(chave);
    ((musicaDe(outra.audio) || {}).estilo === estilo ? mesmoEstilo : outras).push(outra.resposta);
  }

  const erradas = daLetra.concat(mesmoEstilo, outras).slice(0, OPCOES_QUAL_MUSICA - 1);
  const opcoes = embaralhar([q.resposta, ...erradas]);
  return { opcoes, certa: opcoes.indexOf(q.resposta) };
}

/**
 * A resposta serve de palavra secreta do Dando dicas?
 *
 * O alvo tem que ser explicavel em palavras soltas. `1969` e `42` nao sao: a
 * dica viraria charada de aritmetica. Frase comprida tambem nao — ninguem
 * arranca "Guerra dos Cem Anos entre Inglaterra e Franca" do parceiro.
 */
function serveDeAlvo(resposta) {
  const texto = String(resposta || '').trim();
  if (!texto) return false;
  if (!/[a-zA-ZÀ-ɏ]/.test(texto)) return false;   // numero puro, data, placar
  return texto.split(/\s+/).length <= 3 && normalizar(texto).length >= 3;
}

/** Índice de todas as perguntas, para o painel de dificuldades e a aba Estatisticas. */
function indicePerguntas() {
  const mapa = new Map();
  for (const categoria of CATEGORIAS) {
    for (const q of QUESTOES[categoria.id] || []) {
      mapa.set(idDaPergunta(categoria.id, q), {
        categoria: categoria.id,
        sub: q.sub || null,
        pergunta: q.pergunta,
        resposta: q.resposta,
        imagem: q.imagem || null,
        audio: q.audio || null,
        base: q.dif ?? 40
      });
    }
  }
  return mapa;
}

/* -------------------------------- Sala ---------------------------------- */

// Quem acabou de cair ainda e esperado por este tempo: um wi-fi que pisca nao
// pode fechar a pergunta na cara de quem ja esta voltando.
const MS_RESPIRO_QUEDA = 15000;

// O que nao faz sentido repetir para quem volta: avisos do momento e o que ja
// vai no estado da sala.
const FORA_DA_FITA = new Set(['sala:pausa', 'conquista:nova', 'insignia:troca']);

class Sala {
  /** Toda troca de estado guarda quando foi: o registro da partida diz quanto tempo depois algo aconteceu. */
  get estado() { return this._estado; }

  set estado(valor) {
    if (valor !== this._estado) this.estadoDesde = Date.now();
    this._estado = valor;
  }

  /**
   * @param {string} codigo
   * @param {{categorias:string[], modo:string, metaPontos:number, segundosPorPergunta:number}} config
   * @param {(evento:string, dados:any)=>void} emitir  publica um evento na sala
   * @param {(socketId:string, evento:string, dados:any)=>void} [emitirPara]
   *        fala com uma pessoa so. No Presente Grego a pergunta vai por aqui:
   *        quem esta no leilao ve, quem vai responder nao.
   */
  constructor(codigo, config, emitir, emitirPara) {
    this.codigo = codigo;
    // Os modos musicais so tocam musica, venha o que vier na configuracao.
    const modo = MODOS.find((m) => m.id === config.modo);
    this.config = modo && modo.musical
      ? { ...config, categorias: ['ouvir'], subs: [], fora: [] }
      : config;
    // Tudo que a rodada mostra passa por aqui e fica gravado: quem volta (ou
    // chega) no meio recebe a fita e cai direto na pergunta (ver `reprise`).
    this.fita = [];
    this.emitir = (evento, dados) => {
      this.gravar(evento, dados);
      emitir(evento, dados);
    };
    this.emitirPara = (id, evento, dados) => {
      this.gravar(evento, dados, id);
      if (emitirPara) emitirPara(id, evento, dados);
    };

    // Bagunca: o modo da rodada que esta no ar, e a conta do sorteio. Fora da
    // Bagunca o modo e sempre o da sala e isto fica parado.
    this.modoAtual = null;
    this.bagunca = null;

    this.jogadores = new Map(); // socketId -> jogador
    // Quem saiu, guardado pelo id: a pessoa volta com o que era dela, achada
    // pela carteirinha ou pelo nickname. A chave nao e o nickname porque ele
    // pode mudar na volta, e dois que sairam podem ter usado o mesmo.
    this.desligados = new Map(); // id do jogador -> { pontos, acertos, ... }
    // Presencial: o aparelho que e a tela (a TV). Comeca no lider, e ele pode
    // passar para outro aparelho da sala. A tela nao joga.
    this.telaId = null;
    // Se um socket ainda esta de pe. Quem sabe disso e o `index.js`, que tem o
    // io; aqui vale tudo online, que e o que os testes querem.
    //
    // Cuidado: isto NAO e confiavel logo apos uma queda. Em long-polling (que
    // e o que sobra atras de proxy) o servidor so percebe a conexao morta
    // depois do ping timeout, e ate la o socket velho parece vivo. Por isso a
    // carteirinha do navegador existe.
    this.estaOnline = () => true;
    // Sala sem ninguem no meio da partida: os relogios param e ela espera.
    // `gelo` guarda quanto faltava em cada um, como a pausa.
    this.congelada = false;
    this.gelo = null;
    // O placar da partida que acabou, com quem saiu no meio. Fica na tela do
    // fim como estava, saia quem sair depois.
    this.placarFinal = null;
    this.estado = 'lobby';      // lobby | categoria | leilao | pergunta | resultado | fim
    this.criadaEm = Date.now();
    // Desde quando a sala esta sem ninguem. Quem recolhe as abandonadas e a
    // varredura do `index.js`; ate la, ela espera quem caiu voltar.
    this.vaziaDesde = null;

    this.rodada = 0;
    this.perguntaAtual = null;
    this.inicioPergunta = null;
    this.primeiroAcertoEm = null;
    this.acertos = new Map();   // socketId -> { ms, pontos, posicao }
    this.sagas = new Map();     // filme de saga: quem ja acertou so a saga -> { ms, pontos, posicao }
    this.progresso = new Map(); // Escalada: socketId -> Set(índices já ditos)
    this.itensUsados = new Set(); // Carrossel: itens ja ditos por QUALQUER um
    this.pontosRodada = new Map(); // socketId -> pontos feitos nesta rodada
    this.pulos = new Set();        // quem votou para pular a rodada atual
    this.errouRanking = new Set(); // O mais perto: quem ja gastou a vez errando
    // Modo Tempo e Escalada: palpites errados de cada um nesta rodada. A chave
    // e o id do jogador, que sobrevive a cair, sair e voltar: pelo nickname,
    // trocar de nome devolveria as chances.
    this.chancesGastas = new Map();
    this.ultimoTema = null;     // tema da rodada anterior, para não repetir
    this.jogadoresNaRodada = 0;
    this.naRodada = new Set();
    // Pergunta com imagem: de quem a sala espera o "imagem pronta", quem ja
    // mandou, e se a tela da categoria ja acabou e so falta a imagem.
    this.esperaImagemDe = new Set();
    this.imagemPronta = new Set();
    this.esperandoImagem = false;

    this.filas = new Map();     // categoria -> perguntas embaralhadas ainda não usadas
    this.ultimasCategorias = []; // de onde vieram as últimas perguntas, para variar
    this.tiposSaidos = { imagens: 0, textos: 0 }; // para a proporcao imagem/texto
    this.musicasSaidas = { musicas: 0, outras: 0 }; // para a proporcao de musica
    // Respostas e listas que já caíram nesta partida. Duas cenas diferentes de
    // Star Wars são duas perguntas no banco, mas para quem joga são a mesma:
    // na segunda todo mundo digita na hora. "Star Wars" é resposta de 5
    // perguntas do banco, "Legiao Urbana" de 5.
    this.respostasUsadas = new Set();
    this.listasUsadas = new Set();
    // Bagunca: a rodada musical tira daqui, longe das filas das categorias.
    this.filasMusica = new Map();
    this.filaProporcao = new Map(); // as musicas que a proporcao da sala pede
    // A mesma musica tem duas perguntas (o nome e quem canta), com respostas
    // diferentes: sem isto ela tocava duas vezes na partida.
    this.audiosUsados = new Set();
    // Qual e a musica: a opcao que cada um clicou nesta rodada, e quando.
    this.opcoesEscolhidas = new Map(); // socketId -> { indice, ms }
    // Cante o refrao: de quem e a vez de cantar, quem ja tentou e o que cada
    // um cantou. Montado de novo a cada musica, em abrirCante.
    this.cante = null;

    // Carrossel: de quem é a vez e quem já saiu desta rodada.
    this.ordem = [];            // socketIds na ordem em que o carrossel gira
    this.vez = 0;               // índice em `ordem`
    this.vivos = new Set();     // ainda na rodada
    this.voltasAlvo = null;      // sem limite: o carrossel gira ate sobrar um
    this.eliminados = [];
    this.voltasFeitas = 0;
    this.inicioVez = 0;
    // Carrossel alfabetizado: letra -> { forma, jogadorId, nickname } de quem a usou.
    this.letrasUsadas = new Map();

    // Presente Grego e Dando dicas: as equipes são montadas na sala e duram a
    // partida inteira; o leilão dura uma rodada. O formato (quantas e de que
    // tamanho) começa no mínimo e cresce com a sala.
    this.equipes = criarEquipes(MIN_EQUIPES);
    this.tamanhoEquipe = MIN_TAMANHO_EQUIPE;
    // O líder mexeu nos botões: a sala para de se arrumar sozinha.
    this.formatoAMao = false;
    // "Dupla 1" ou "Equipe 1" depende do modo e do tamanho, então o nome sai
    // daqui e não do `criarEquipes`.
    this.renomearEquipes();
    this.leilao = null;

    // 1 eh bom 2 ok 3 eh demais: qual das tres dicas está na tela agora, e o palpite
    // fechado de cada um nesta janela — ninguem ve ate o tempo acabar.
    this.dicaAtual = 0;
    this.palpitesVeni = new Map();

    // Eu te conheço: a rodada no ar (quem rankeia, as coisas, os rankings) e,
    // na partida, quem ja teve a vez e quais coisas ja sairam.
    this.eu = null;
    this.jaRankearam = new Set();   // ids de jogador
    this.ultimaBaseEu = null;       // quem foi a base da rodada anterior
    this.coisasUsadas = new Set();

    // Pergunta secreta: a roda da rodada (quem joga, de quem e a vez, quantas
    // palavras ja abriram) e as perguntas que ja sairam na partida.
    this.secreta = null;
    this.secretasUsadas = new Set();

    // Maria vai com as outras: o top 5 de cada um nesta rodada e as
    // perguntas que ja sairam na partida.
    this.maria = null;
    this.topsUsados = new Set();

    // Senso Comum: o quadro da rodada, quem ainda chuta, e as perguntas que
    // ja sairam na partida.
    this.senso = null;
    this.sensosUsados = new Set();

    // Carta na manga: a rodada no ar e, na partida, quem ja teve a vez e as
    // cartas e palavras que ja sairam.
    this.carta = null;
    this.jaNarraram = new Set();    // ids de jogador
    this.ultimoNarrador = null;
    this.cartasUsadas = new Set();
    this.palavrasUsadas = new Set();

    this.temporizador = null;
    this.temporizadorVez = null; // o relógio dos 9s corre à parte do da rodada
    // O que cada relogio vai fazer e quando: a pausa precisa saber quanto faltava.
    this.agendado = null;
    this.agendadoVez = null;
    // Jogo pausado pelo lider: { desde, por, rodada, vez } com o que faltava
    // em cada relogio. Enquanto existe, nada corre e ninguem responde.
    this.pausa = null;
  }

  /* --------------------------- Jogadores ---------------------------- */

  /**
   * Entrar na sala — a qualquer momento, inclusive no meio da partida.
   *
   * Quem volta recupera os pontos, os acertos, o icone e a equipe que eram
   * dele. A carteirinha do navegador reconhece a pessoa mesmo com outro
   * nickname, e ai vale o nome novo; sem ela, quem reconhece e o nickname.
   *
   * Quem so perdeu a conexao nem chegou a sair: a cadeira continua dele, com o
   * mesmo id, e `religar` senta a pessoa de volta no meio da pergunta.
   *
   * O `id` do jogador nao e o do socket: nasce igual, mas sobrevive a ele. O
   * socket de agora fica em `conexao`.
   */
  entrar(socketId, nickname, cliente, { avatar: preferido = null } = {}) {
    const cadeira = this.cadeiraDe(nickname, cliente);
    if (cadeira) return this.religar(cadeira, socketId, cliente, nickname);

    if (this.jogadores.size >= MAX_JOGADORES) {
      return { erro: 'Esta sala ja esta cheia.' };
    }

    const chave = normalizar(nickname);
    // Primeiro a carteirinha: a aba e a mesma, e os pontos sao dela, com
    // qualquer nome. So depois o nickname — antes dela, quem voltasse com o
    // nome de outra pessoa que saiu levaria os pontos da outra.
    const sairam = [...this.desligados.values()].reverse();
    const guardado = (cliente && sairam.find((d) => d.cliente === cliente))
      || sairam.find((d) => normalizar(d.nickname) === chave);
    const nomeFinal = this.nomeLivre(nickname);

    const avataresUsados = new Set([...this.jogadores.values()].map((j) => j.avatar));
    // O de quem voltou, senao o que a pessoa ja usa fora daqui (o do
    // campeonato), senao o primeiro livre.
    const avatar = [guardado && guardado.avatar, preferido].find((a) => a && AVATARES.includes(a) && !avataresUsados.has(a))
      || AVATARES.find((a) => !avataresUsados.has(a)) || AVATARES[0];

    // Quem volta volta com o mesmo id: e por ele que a rodada no ar sabe o que
    // a pessoa ja fez nela.
    let id = guardado ? guardado.id : socketId;
    while (this.jogadores.has(id)) id = `${socketId}:${Math.random().toString(36).slice(2, 8)}`;

    const jogador = {
      id,
      conexao: socketId,
      online: true,
      caiuEm: null,
      nickname: nomeFinal,
      avatar,
      // A carteirinha do navegador: e ela que reconhece a MESMA aba voltando,
      // mesmo quando o socket velho ainda parece vivo.
      cliente: cliente || (guardado && guardado.cliente) || null,
      pontos: guardado ? guardado.pontos : 0,
      acertos: guardado ? guardado.acertos : 0,
      // Sala de partida do campeonato nao tem lider: ninguem pausa, muda
      // regra ou expulsa — quem manda e o campeonato.
      lider: false,
      ultimaMensagem: 0
    };

    this.jogadores.set(id, jogador);
    this.assumirSeNaoTemLider(jogador);
    if (guardado) this.desligados.delete(guardado.id);
    // Ja tinha acertado esta pergunta antes de sair: continua acertada, senao
    // sair e voltar deixaria pontuar duas vezes nela.
    if (guardado && guardado.acerto && guardado.acerto.rodada === this.rodada && this.rodadaNoAr()) {
      this.acertos.set(id, guardado.acerto.dados);
    }

    // Presencial: quem cria a sala comeca como a tela; a tela que caiu volta a ser.
    if (this.config.presencial && !this.telaId && (jogador.lider || (guardado && guardado.tela))) {
      this.telaId = id;
    }

    // Fora de partida da para arrumar as equipes na hora. Com a rodada no ar
    // nao: mexer em quem esta numa equipe troca os papeis dela no meio do
    // leilao. Entao quem chega agora entra na proxima rodada.
    if (!this.rodadaNoAr()) {
      const antiga = guardado && this.equipePorId(guardado.equipe);
      if (antiga && antiga.jogadores.length < this.tamanhoEquipe) antiga.jogadores.push(id);
      else this.encaixarNaEquipe(id);
    }

    // A sala estava parada esperando alguem voltar.
    if (this.congelada) this.descongelar();

    return { jogador, voltou: Boolean(guardado) };
  }

  /**
   * A cadeira que ja e de quem esta entrando, se houver.
   *
   * Duas coisas justificam retomar a cadeira. A carteirinha batendo e prova de
   * que e a MESMA aba — vale mesmo que o socket velho ainda pareca vivo, que e
   * o normal logo depois de uma queda em long-polling. Sem carteirinha, resta
   * o nickname, e ai so quando o socket velho ja morreu de fato.
   *
   * Quem tem o mesmo nome, outra carteirinha e esta online nao e tocado: esse
   * e outra pessoa, e continua virando "Ana (2)".
   */
  cadeiraDe(nickname, cliente) {
    const todos = [...this.jogadores.values()];
    const alvo = normalizar(nickname);
    return (cliente && todos.find((j) => j.cliente === cliente))
      || todos.find((j) => normalizar(j.nickname) === alvo && !(j.online && this.estaOnline(j.conexao)))
      || null;
  }

  /** O nickname pedido, ou "Ana (2)" se alguem da sala (fora `menos`) ja usa. */
  nomeLivre(nickname, menos = null) {
    const emUso = new Set([...this.jogadores.values()].filter((j) => j !== menos).map((j) => normalizar(j.nickname)));
    let nome = nickname;
    for (let sufixo = 2; emUso.has(normalizar(nome)); sufixo++) nome = `${nickname} (${sufixo})`;
    return nome;
  }

  /** Senta a pessoa de volta na cadeira que ela nunca perdeu: o socket e novo, e o nickname pode ser. */
  religar(jogador, socketId, cliente, nickname) {
    jogador.nickname = this.nomeLivre(nickname, jogador);
    const conexaoAntiga = jogador.conexao;
    jogador.conexao = socketId;
    jogador.online = true;
    jogador.caiuEm = null;
    if (cliente) jogador.cliente = cliente;
    this.assumirSeNaoTemLider(jogador);
    if (this.congelada) this.descongelar();
    return { jogador, voltou: true, conexaoAntiga };
  }

  /** Sem lider na sala (ou com ele fora do ar), quem chega assume. No campeonato nao ha lider. */
  assumirSeNaoTemLider(jogador) {
    if (this.config.competitivo || jogador.lider) return;
    const atual = [...this.jogadores.values()].find((j) => j.lider);
    if (atual && atual.online) return;
    if (atual) atual.lider = false;
    jogador.lider = true;
  }

  /**
   * A conexao de alguem caiu (ou a aba fechou, ou o celular dormiu).
   *
   * Ninguem sai da sala por isso: a cadeira, os pontos, a equipe e a vez
   * continuam dele. A rodada so deixa de esperar por quem esta fora (ver
   * `esperaPor`), e o relogio de cada modo cuida do resto.
   *
   * `conexao` e o socket que caiu: se a pessoa ja voltou por outro, o aviso
   * atrasado do velho nao vale nada.
   */
  desconectar(id, conexao = null) {
    const jogador = this.jogadores.get(id);
    if (!jogador || !jogador.online || (conexao && jogador.conexao !== conexao)) return null;
    jogador.online = false;
    jogador.caiuEm = Date.now();

    // Alguem precisa poder comecar, pausar e continuar.
    if (jogador.lider) {
      const proximo = [...this.jogadores.values()].find((j) => j.online);
      if (proximo) {
        jogador.lider = false;
        proximo.lider = true;
      }
    }

    if (this.vazia) this.congelar();
    else {
      this.reverPulos(id);
      this.reverImagem();
    }
    return jogador;
  }

  /**
   * A rodada ainda espera a resposta desta pessoa para fechar antes do tempo?
   * Quem acabou de cair ganha um respiro para voltar; depois dele, a mesa nao
   * fica olhando o relogio por causa de quem nao esta.
   */
  esperaPor(id) {
    const j = this.jogam.get(id);
    return Boolean(j) && (j.online || Date.now() - j.caiuEm < MS_RESPIRO_QUEDA);
  }

  /** Quem joga e a rodada ainda espera. */
  esperados() {
    return [...this.jogam.keys()].filter((id) => this.esperaPor(id));
  }

  /**
   * A sala ficou sem ninguem no meio da partida.
   *
   * Em vez de deixar as rodadas correndo para uma plateia vazia, os relogios
   * param e a sala espera. Quem voltar reacende dela a partir da proxima
   * rodada, com o placar intacto.
   */
  congelar() {
    // Vale em qualquer fase da partida, nao so com a rodada no ar: sair
    // durante a tela de resultado deixava o temporizador da proxima rodada
    // correndo, e a sala seguia jogando para uma plateia vazia.
    if (this.congelada || !this.emPartida()) return;
    // Pausada, os relogios ja estao guardados na pausa.
    if (!this.pausa) this.gelo = this.guardarRelogios();
    this.congelada = true;
  }

  /** Voltou alguem: a rodada segue de onde parou. */
  descongelar() {
    if (!this.congelada) return;
    this.congelada = false;
    const gelo = this.gelo;
    this.gelo = null;
    // Esvaziou pausada: continua pausada, e quem voltou (agora lider) continua.
    if (this.pausa) return;
    if (gelo && (gelo.rodada || gelo.vez)) return this.soltarRelogios(gelo);
    this.avisar('A sala voltou. Proxima rodada ja vem.', true);
    this.agendar(() => this.proximaRodada(), MS_VOLTA_DA_SALA);
  }

  /** Para os dois relogios e devolve quanto faltava em cada um. */
  guardarRelogios() {
    const agora = Date.now();
    const resto = (a) => (a ? { fn: a.fn, restante: Math.max(0, a.fim - agora) } : null);
    const guardado = { desde: agora, rodada: resto(this.agendado), vez: resto(this.agendadoVez) };
    this.limparTemporizador();
    return guardado;
  }

  /**
   * Cada relogio volta com o que faltava, e os horarios de inicio andam o
   * tempo que ficou parado: a pontuacao por tempo nao conta a parada.
   */
  soltarRelogios({ desde, rodada, vez }) {
    const parado = Date.now() - desde;
    if (this.inicioPergunta) this.inicioPergunta += parado;
    if (this.inicioVez) this.inicioVez += parado;
    if (this.primeiroAcertoEm) this.primeiroAcertoEm += parado;
    for (const item of this.fita) item.em += parado;

    // A rodada antes da vez: agendar a rodada derruba o relogio da vez.
    if (rodada) this.agendar(rodada.fn, rodada.restante);
    if (vez) this.agendarVez(vez.fn, vez.restante);
  }

  /* ---------------------- Voltar no meio da rodada --------------------- */

  /**
   * Grava o que a sala mostrou desde que a rodada abriu. `para` e o dono de
   * um evento particular (a mao de cartas, a palavra de quem da as dicas): so
   * ele recebe de volta.
   */
  gravar(evento, dados, para = null) {
    if (FORA_DA_FITA.has(evento)) return;
    if (evento === 'rodada:categoria' || evento === 'bagunca:sorteio') this.fita = [];
    if (evento === 'jogo:fim') { this.fita = []; return; }
    if (!this.emPartida()) return;
    // So o ultimo "3 de 5 carregaram" interessa.
    if (evento === 'rodada:aguardando') this.fita = this.fita.filter((e) => e.evento !== evento);
    // Copia: a sala mexe nesses objetos (a ordem, os vivos) depois de mandar.
    this.fita.push({ evento, dados: JSON.parse(JSON.stringify(dados ?? null)), para, em: Date.now() });
  }

  /**
   * A rodada no ar, para quem volta ou chega no meio: os eventos dela na
   * ordem, com ha quanto tempo cada um saiu, e o que esta pessoa ja fez. A
   * tela refaz tudo de uma vez e fica igual a dos outros, com o relogio no
   * ponto certo. `id` null: so assiste, sem nada particular.
   */
  reprise(id = null) {
    if (!this.emPartida() || !this.fita.length) return null;
    const agora = this.pausa ? this.pausa.desde : Date.now();
    const abriu = this.fita.some((e) => e.evento === 'rodada:pergunta');
    const eventos = this.fita
      .filter((e) => e.para === null || e.para === id)
      .map(({ evento, dados, em }) => ({
        evento,
        // Com a pergunta aberta nao ha mais o que pre-carregar.
        dados: abriu && evento === 'rodada:categoria' ? { ...dados, imagem: null, audio: null } : dados,
        haMs: Math.max(0, agora - em)
      }));
    return { eventos, minha: this.oQueJaFiz(id) };
  }

  /** O que esta pessoa ja respondeu na pergunta aberta: so ela sabe, e a aba nova nao. */
  oQueJaFiz(id) {
    const jogador = id && this.jogadores.get(id);
    if (!jogador || this.estado !== 'pergunta' || !this.perguntaAtual) return null;
    const minha = {};
    // Nos modos de clicar ninguem sabe se acertou ate o resultado: recarregar a
    // pagina nao pode contar.
    if (this.acertos.has(id) && !this.ehOpcoes()) minha.acertou = true;
    if (this.sagas.has(id)) minha.saga = true;
    if (this.usaChances()) {
      const restam = this.chancesRestantes(jogador);
      if (restam < CHANCES_POR_PERGUNTA) minha.chances = restam;
    }
    const itens = this.progresso.get(id);
    if (itens && itens.size) minha.itens = [...itens].map((i) => this.perguntaAtual.itens[i].oficial);
    if (this.opcoesEscolhidas.has(id)) minha.opcao = this.opcoesEscolhidas.get(id).indice;
    if (this.ehVeni() && this.palpitesVeni.has(id)) minha.palpite = this.palpitesVeni.get(id);
    if (this.ehSenso() && this.senso && this.senso.chutes && this.senso.chutes.has(id)) minha.palpite = this.senso.chutes.get(id);
    if (this.ehEuTeConheco() && this.eu) {
      minha.eu = {
        fora: !this.eu.participam.has(id),
        ordem: this.eu.rascunhos.get(id) || null,
        travado: this.eu.travados.has(id)
      };
    }
    if (this.ehMaria() && this.maria) {
      minha.maria = { lista: this.maria.rascunhos.get(id) || null, travado: this.maria.travados.has(id) };
    }
    if (this.ehCarta() && this.carta) {
      const c = this.carta;
      const escolha = c.escolhas.get(id) || {};
      minha.carta = {
        carta: (c.fase === 'voto' ? c.votos.get(id) : escolha.carta) ?? null,
        palavra: (c.fase === 'vez' ? escolha.palavra : null) ?? null,
        travado: c.travados.has(id)
      };
    }
    return minha;
  }

  /** Alguem saiu ou caiu: com uma pessoa a menos, os votos de pular podem ja bastar. */
  reverPulos(id) {
    if (!this.pulos.delete(id) && this.pulos.size === 0) return;
    if (!this.rodadaNoAr() || this.vazia) return;
    if (this.pulos.size >= this.votosParaPular()) return this.pularRodada();
    this.emitir('rodada:pular', {
      votos: this.pulos.size,
      necessarios: this.votosParaPular(),
      quem: [...this.pulos]
    });
  }

  /** So faltava a imagem de quem saiu ou caiu: a pergunta abre para quem ficou. */
  reverImagem() {
    if (this.estado === 'categoria' && this.esperandoImagem && !this.pausa && !this.vazia && this.todosComImagem()) {
      this.liberarPerguntaComImagem();
    }
  }

  /** Sair de proposito (o botao) ou ser expulso. Queda de conexao e `desconectar`. */
  sair(socketId) {
    const jogador = this.jogadores.get(socketId);
    if (!jogador) return null;

    // Guarda o que era dele antes de apagar, para a volta.
    this.desligados.set(jogador.id, {
      id: jogador.id,
      nickname: jogador.nickname,
      // Saiu com a partida rolando: continua no placar final dela.
      naPartida: this.emPartida(),
      acerto: this.acertos.has(socketId) ? { rodada: this.rodada, dados: this.acertos.get(socketId) } : null,
      avatar: jogador.avatar,
      cliente: jogador.cliente || null,
      pontos: jogador.pontos,
      acertos: jogador.acertos,
      equipe: (this.equipeDoJogador(socketId) || {}).id || null,
      // A tela que caiu volta a ser a tela.
      tela: this.telaId === socketId
    });

    const eraTela = this.telaId === socketId;
    if (eraTela) this.telaId = null;
    this.jogadores.delete(socketId);
    this.acertos.delete(socketId);

    // Se o líder saiu, promove quem estiver na fila.
    if (jogador.lider) {
      const proximo = [...this.jogadores.values()].find((j) => j.online) || this.jogadores.values().next().value;
      if (proximo) proximo.lider = true;
      // No presencial, se o lider era a tela, quem vira lider vira a tela.
      if (proximo && this.config.presencial && eraTela) {
        this.telaId = proximo.id;
        this.virarTela(proximo.id);
      }
    }

    // Carrossel: quem fecha a aba no meio da própria vez trava o carrossel,
    // porque o relógio dos 9s espera uma resposta que não vem mais.
    if (this.ehCarrossel() && this.vivos.has(socketId)) {
      const eraAVez = this.ordem[this.vez] === socketId;
      this.vivos.delete(socketId);
      if (this.estado === 'pergunta' && eraAVez) this.avancarVez();
    }

    // Pergunta secreta: quem sai na propria vez nao segura a roda.
    if (this.ehSecreta() && this.secreta && this.secreta.daVez === socketId) {
      this.passarVezSecreta(socketId, 'saiu');
    }

    if (this.ehLeilao() && this.estado !== 'lobby') this.desfazerEquipe(socketId);
    this.tirarDasEquipes(socketId);

    this.reverPulos(socketId);
    this.reverImagem();

    // Só faltava quem saiu para fechar a rodada.
    if (this.estado === 'pergunta' && this.ninguemMaisPontua()) {
      this.agendar(() => this.encerrarRodada(), MS_APOS_ULTIMO);
    }

    // Quem saiu levou junto o palpite dele; com uma pessoa a menos, os que
    // ficaram podem ja ser a mesa inteira.
    if (this.palpitesVeni.delete(socketId) || this.palpitesVeni.size > 0) {
      this.travarSeTodosResponderam();
    }

    // Eu te conheço: a base que sai sem confirmar leva junto o ranking com que
    // todos seriam comparados; e quem saiu nao segura mais a rodada.
    if (this.ehEuTeConheco() && this.eu && this.estado === 'pergunta' && !this.vazia
        && this.eu.participam.has(socketId)) {
      const eu = this.eu;
      const outros = this.participantesEu().filter((id) => id !== eu.escolhe);
      if (socketId === eu.escolhe && !eu.travados.has(socketId)) {
        this.cancelarRodada(`${jogador.nickname} saiu antes de confirmar o ranking`);
      } else if (outros.length === 0) {
        this.cancelarRodada('nao sobrou ninguem para adivinhar');
      } else {
        this.fecharSeTodosTravaramEu();
      }
    }

    // Maria vai com as outras: quem saiu nao segura mais a rodada, e os que
    // ficaram podem ja ter confirmado todos.
    if (this.ehMaria() && this.maria && this.estado === 'pergunta' && !this.vazia) {
      this.fecharSeTodosTravaramMaria();
    }

    // Senso Comum: quem saiu deixa de ser esperado na vez.
    if (this.ehSenso() && this.senso && this.estado === 'pergunta' && !this.vazia) {
      this.senso.chutes.delete(socketId);
      if (this.senso.vez.delete(socketId)) this.fecharSeTodosChutaram();
    }

    // Carta na manga: quem saiu nao segura mais a fase.
    if (this.ehCarta() && this.carta && this.estado === 'pergunta' && !this.vazia) {
      this.saiuDaCarta(socketId, jogador);
    }

    // Saiu o ultimo: a sala para de rodar e fica esperando alguem voltar.
    if (this.vazia) this.congelar();

    return jogador;
  }

  /**
   * Presencial: o lider saiu e o novo lider passa a ser a tela. Ele sai das
   * equipes e da roda do carrossel; os pontos que ja fez ficam guardados.
   */
  virarTela(socketId) {
    if (!this.rodadaNoAr()) this.tirarDasEquipes(socketId);
    if (this.ehCarrossel() && this.vivos.has(socketId)) {
      const eraAVez = this.ordem[this.vez] === socketId;
      this.vivos.delete(socketId);
      if (this.estado === 'pergunta' && eraAVez) this.avancarVez();
    }
    if (this.ehSecreta() && this.secreta && this.secreta.daVez === socketId) {
      this.passarVezSecreta(socketId, 'saiu');
    }
    this.palpitesVeni.delete(socketId);
  }

  /** O lider tira alguem da sala. Devolve o jogador removido. */
  expulsar(socketIdLider, socketIdAlvo) {
    if (!this.ehLider(socketIdLider)) return { erro: 'So o lider pode expulsar.' };
    if (socketIdLider === socketIdAlvo) return { erro: 'Voce nao pode se expulsar.' };

    const alvo = this.jogadores.get(socketIdAlvo);
    if (!alvo) return { erro: 'Esse jogador nao esta na sala.' };

    const removido = this.sair(socketIdAlvo);
    // Expulsar e de proposito: nao da para voltar com os
    // pontos de antes, senao o botao do lider nao serviria para nada.
    this.desligados.delete(alvo.id);
    return { ok: true, jogador: removido };
  }

  /** Troca o proprio avatar, se ninguem mais estiver usando. */
  trocarAvatar(socketId, avatar) {
    const jogador = this.jogadores.get(socketId);
    if (!jogador) return { erro: 'Voce nao esta nesta sala.' };
    if (!AVATARES.includes(avatar)) return { erro: 'Esse icone nao existe.' };
    if (jogador.avatar === avatar) return { ok: true, avatar };

    const emUso = [...this.jogadores.values()].some((j) => j.avatar === avatar);
    if (emUso) return { erro: 'Esse icone ja e de outra pessoa.' };

    jogador.avatar = avatar;
    return { ok: true, avatar };
  }

  /** Quais icones ainda estao livres, para a pessoa escolher. */
  avataresLivres() {
    const usados = new Set([...this.jogadores.values()].map((j) => j.avatar));
    return AVATARES.filter((a) => !usados.has(a));
  }

  /**
   * A posicao que pesa nos pontos do relogio. No campeonato Tradicional, com
   * a sala cheia, so o tempo conta: acertar depois de alguem nao tira nada.
   */
  posicaoQueConta(posicao) {
    return this.config.porTempo ? 1 : posicao;
  }

  /**
   * Rodada de duelo da Copa: quem ganha leva 5 e o outro nada. Vale para a
   * partida 1 contra 1 (o Tradicional junta todo mundo e paga pelo tempo) e
   * para todo modo menos o Modo Tempo e o Qual e a musica, que pagam pelo relogio.
   */
  ehDuelo() {
    return Boolean(this.config.competitivo && !this.config.porTempo) && !MODOS_FORA_DO_DUELO.includes(this.modo);
  }

  /** Quanto vale acertar o 1 eh bom 2 ok 3 eh demais nesta dica. */
  valeVeni(indice) {
    return this.ehDuelo() ? PONTOS_DUELO : PONTOS_VENI[indice];
  }

  /** Quanto o Leilao Geral paga a quem leva o leilao e entrega. */
  premioDoLeilaoGeral() {
    return this.ehDuelo() ? PONTOS_DUELO : PONTOS_LEILAO;
  }

  ehLider(socketId) {
    const jogador = this.jogadores.get(socketId);
    return Boolean(jogador && jogador.lider);
  }

  /** Ninguem conectado agora: ou sairam todos, ou caiu a conexao de quem ficou. */
  get vazia() {
    return ![...this.jogadores.values()].some((j) => j.online);
  }

  /**
   * Jogo presencial: um aparelho e a tela (a TV, o computador da sala) e nao
   * joga — so mostra a pergunta, a imagem e a musica. Os outros respondem
   * pelo celular, que fica so com o teclado e as opcoes. A tela comeca no
   * lider, e ele pode passar para outro aparelho (definirTela) e jogar.
   */
  ehTela(socketId) {
    return Boolean(this.config.presencial) && Boolean(socketId) && socketId === this.telaId;
  }

  /**
   * O lider escolhe qual aparelho da sala e a tela. So com a partida parada:
   * trocar no meio mudaria quem esta jogando.
   */
  definirTela(socketIdLider, alvoId) {
    if (!this.ehLider(socketIdLider)) return { erro: 'So o lider escolhe a tela.' };
    if (!this.config.presencial) return { erro: 'A tela so existe no jogo presencial.' };
    if (this.estado !== 'lobby' && this.estado !== 'fim') return { erro: 'Troque a tela com a partida parada.' };
    if (!this.jogadores.has(alvoId)) return { erro: 'Esse aparelho nao esta na sala.' };
    if (this.telaId === alvoId) return { ok: true };
    const antiga = this.telaId;
    this.telaId = alvoId;
    this.virarTela(alvoId);
    // A tela antiga volta a jogar: ganha um lugar nas equipes, se houver.
    if (antiga && this.jogadores.has(antiga)) this.encaixarNaEquipe(antiga);
    this.renomearEquipes();
    return { ok: true };
  }

  /**
   * Quem joga a partida: todo mundo, menos a tela do jogo presencial. E por
   * aqui que se conta quem falta responder, quem pontua e quem entra no placar.
   */
  get jogam() {
    if (!this.config.presencial) return this.jogadores;
    return new Map([...this.jogadores].filter(([id]) => id !== this.telaId));
  }

  /* ----------------------------- Partida ---------------------------- */

  iniciar() {
    if (this.estado !== 'lobby' && this.estado !== 'fim') {
      return { erro: 'A partida ja esta em andamento.' };
    }
    // As travas abaixo sao do modo da sala: o que a Bagunca sorteou na
    // partida passada nao vale mais.
    this.modoAtual = null;
    if (this.jogadores.size < 1) {
      return { erro: 'E preciso pelo menos um jogador.' };
    }
    if (this.jogam.size < 1) {
      return { erro: 'No jogo presencial a tela so mostra o jogo: falta alguem entrar pelo celular para jogar.' };
    }
    if (this.temEquipes()) {
      const falta = this.oQueFaltaNasEquipes();
      if (falta) return { erro: falta };
    }
    if (this.ehLeilaoGeral() && this.jogam.size < 2) {
      return { erro: 'O Leilao Geral precisa de pelo menos dois jogadores: alguem tem que cobrir o lance.' };
    }
    if (this.ehEuTeConheco() && this.jogam.size < 2) {
      return { erro: 'O Eu te conheço precisa de pelo menos dois jogadores: um rankeia e o outro adivinha.' };
    }
    if (this.ehMaria() && this.jogam.size < 2) {
      return { erro: 'O Maria vai com as outras precisa de pelo menos dois jogadores: o ponto e pensar igual a alguem.' };
    }
    if (this.ehCarta() && this.jogam.size < MIN_JOGADORES_CARTA) {
      return { erro: `O Carta na manga precisa de pelo menos ${MIN_JOGADORES_CARTA} jogadores: com menos, nao ha entre o que votar.` };
    }
    if (this.ehSenso() && !senso.liberado()) {
      const perto = senso.prontas().length ? null : senso.maisPerto();
      return {
        erro: `Ainda falta dado para o Senso Comum: ele usa as respostas do Maria vai com as outras, e precisa de ${
          senso.minimoDePerguntas()} perguntas com ${senso.MIN_PESSOAS_SENSO} pessoas ou mais. Ja tem ${
          senso.prontas().length}. ${perto
          ? `A mais perto e "${perto.pergunta}", com ${perto.pessoas}.`
          : ''}`.trim()
      };
    }

    for (const jogador of this.jogadores.values()) {
      jogador.pontos = 0;
      jogador.acertos = 0;
      jogador.acertosAnotados = 0;
      jogador.sequencia = 0;
      jogador.errosPartida = 0;
      jogador.rodadasMedidas = 0;
    }
    this.zerarQuemSaiu();
    this.ultimosNaMetade = null;

    this.rodada = 0;
    this.filas = new Map();
    this.ultimasCategorias = [];
    this.tiposSaidos = { imagens: 0, textos: 0 };
    this.musicasSaidas = { musicas: 0, outras: 0 };
    this.respostasUsadas.clear();
    this.listasUsadas.clear();
    this.audiosUsados.clear();
    this.filasMusica = new Map();
    this.filaProporcao = new Map(); // as musicas que a proporcao da sala pede
    this.eu = null;
    this.jaRankearam.clear();
    this.ultimaBaseEu = null;
    this.coisasUsadas.clear();
    this.secreta = null;
    this.secretasUsadas.clear();
    this.maria = null;
    this.topsUsados.clear();
    this.senso = null;
    this.sensosUsados.clear();
    this.carta = null;
    this.jaNarraram.clear();
    this.ultimoNarrador = null;
    this.cartasUsadas.clear();
    this.palavrasUsadas.clear();
    // desdeSorteio: perguntas do Modo Tempo desde o ultimo sorteio. vezes:
    // quantas vezes cada modo ja saiu (a Escalada e o Carrossel crescem com
    // isso). ultimo: o modo do sorteio anterior, que espera a vez.
    this.bagunca = this.ehBagunca() ? { desdeSorteio: 0, vezes: {}, ultimo: null } : null;
    if (this.ehLeilao()) this.formarEquipes();
    this.montarFila();
    this.registro = registro.novo(this);
    this.proximaRodada();
    return { ok: true };
  }

  /* ------------------------- Equipes (Presente Grego) ------------------------ */

  /**
   * O modo da rodada. Fora da Bagunca e sempre o da sala; nela e o que o
   * sorteio escolheu, ou o Modo Tempo entre um sorteio e outro. Todo `ehX`
   * abaixo pergunta por este, e nao pelo da sala: e assim que a mesma sala
   * joga um leilao numa rodada e um carrossel na outra.
   */
  get modo() {
    return this.modoAtual || this.config.modo;
  }

  /** Todos os modos numa partida so, com um sorteio de tempos em tempos. */
  ehBagunca() {
    return this.config.modo === 'bagunca';
  }

  ehPresenteGrego() {
    return this.modo === 'presente-grego';
  }

  ehVeni() {
    return this.modo === 'veni';
  }

  /** Eu te conheço: um rankeia 5 coisas, os outros tentam rankear igual. */
  ehEuTeConheco() {
    return this.modo === 'eu-te-conheco';
  }

  /** Maria vai com as outras: cada um escreve o seu top 5 e ganha por pensar igual. */
  ehMaria() {
    return this.modo === 'maria';
  }

  /** Senso Comum: adivinhar o que a mesa respondeu no Maria. */
  ehSenso() {
    return this.modo === 'senso-comum';
  }

  /** Carta na manga: achar a carta que combina com a palavra de quem esta na vez. */
  ehCarta() {
    return this.modo === 'carta-na-manga';
  }

  /** Corrida musical: todo mundo responde ate o fim, pontuando como no Modo Tempo. */
  ehCorrida() {
    return this.modo === 'corrida';
  }

  /** Cante o refrao: quem aperta primeiro canta a primeira frase do refrao. */
  ehCante() {
    return this.modo === 'cante';
  }

  /** Qual e a musica: quatro opcoes, um clique por pessoa. */
  ehQualMusica() {
    return this.modo === 'qual-musica';
  }

  /**
   * Rodada de Modo Tempo numa sala que responde por alternativas: qualquer
   * pergunta do banco com quatro opcoes, um clique por pessoa.
   */
  ehAlternativas() {
    return this.modo === 'tempo' && this.config.resposta === 'alternativas';
  }

  /** Os modos em que a resposta e o clique numa das quatro opcoes. */
  ehOpcoes() {
    return this.ehQualMusica() || this.ehAlternativas();
  }

  /** Os dois modos que so tocam musica. */
  ehMusical() {
    return this.ehCorrida() || this.ehQualMusica();
  }

  /**
   * Partida que acaba pelo numero de musicas, e nao pela meta de pontos.
   * E regra da sala, nao da rodada: a musica sorteada na Bagunca nao muda
   * como a partida acaba.
   */
  fimPorMusicas() {
    const daSala = MODOS.find((m) => m.id === this.config.modo);
    return Boolean(daSala && daSala.musical) && this.config.fimPor === 'musicas';
  }

  /** Por quanto tempo a musica toca, no maximo. */
  limiteMusicaMs() {
    return (this.config.limiteMusica || LIMITE_MUSICA_PADRAO) * 1000;
  }

  /**
   * A partida chegou ao fim? Pela meta de pontos, ou — nos modos musicais
   * que a sala configurou assim — pelo numero de musicas.
   */
  acabouAPartida() {
    if (this.fimPorMusicas()) return this.rodada >= (this.config.totalMusicas || TOTAL_MUSICAS_PADRAO);
    return [...this.jogam.values()].some((j) => j.pontos >= this.config.metaPontos);
  }

  ehRanking() {
    return this.modo === 'ranking';
  }

  ehLeilaoGeral() {
    return this.modo === 'leilao-geral';
  }

  ehDandoDicas() {
    return this.modo === 'dando-dicas';
  }

  /** O leilao do Dando dicas anda para tras: ganha quem pedir MENOS. */
  ehLeilaoReverso() {
    return this.ehDandoDicas();
  }

  /** Os modos de leilao: em equipes, em duplas ou cada um por si. */
  ehLeilao() {
    return this.ehPresenteGrego() || this.ehLeilaoGeral() || this.ehDandoDicas();
  }

  /** Os modos em que a sala se divide em times antes de a partida comecar. */
  temEquipes() {
    return this.ehPresenteGrego() || this.ehDandoDicas();
  }

  /** Quantas pessoas uma equipe precisa ter para entrar no leilao. */
  minimoDaEquipe() {
    return this.ehLeilaoGeral() ? 1 : 2;
  }

  /** Quantas pessoas cabem numa equipe. O saguao ajusta no + de baixo. */
  tetoEquipe() {
    return this.tamanhoEquipe;
  }

  /**
   * "Dupla" so enquanto a equipe for de dois.
   *
   * O nome aparece no chat e na tela de resultado ("a Dupla 1 leva 10 pts"),
   * entao ele acompanha o formato: aumentou o tamanho, viraram equipes.
   */
  renomearEquipes() {
    const dupla = this.ehDandoDicas() && this.tamanhoEquipe === 2;
    this.equipes.forEach((equipe, i) => {
      equipe.nome = `${dupla ? 'Dupla' : 'Equipe'} ${i + 1}`;
    });
  }

  /** Como a sala chama um time agora, para a tela nao ter que adivinhar. */
  rotuloEquipe() {
    return this.ehDandoDicas() && this.tamanhoEquipe === 2 ? 'dupla' : 'equipe';
  }

  /** Abre mais uma equipe, se ainda houver cor para ela. */
  acrescentarEquipe() {
    if (this.equipes.length >= MAX_EQUIPES) return null;
    const i = this.equipes.length;
    const nova = { id: `e${i + 1}`, nome: '', ...EQUIPES_VISUAL[i], giro: 0, jogadores: [] };
    this.equipes.push(nova);
    this.renomearEquipes();
    return nova;
  }

  /**
   * Nao coube mais ninguem: a sala se arruma sozinha.
   *
   * Cada modo cresce por onde fica melhor. O Dando dicas abre uma equipe nova
   * — mais gente no leilao e mais lance na mesa. O Presente Grego engorda as
   * que ja existem, que e como ele sempre funcionou: duas equipes, metade da
   * sala em cada. Depois que o lider mexe nos botoes, ninguem mexe mais.
   */
  crescerSozinha() {
    const porEquipes = this.ehDandoDicas();
    if (porEquipes && this.acrescentarEquipe()) return;
    if (this.tamanhoEquipe < MAX_TAMANHO_EQUIPE) {
      this.tamanhoEquipe += 1;
      this.renomearEquipes();
      return;
    }
    this.acrescentarEquipe();
  }

  /**
   * O + e o − do saguao: quantas equipes (a direita) e de que tamanho (embaixo).
   *
   * Devolve a frase do erro em vez de corrigir sozinho — fechar uma equipe com
   * gente dentro ou encolher abaixo de quem ja esta la sao coisas que o lider
   * precisa resolver antes, e nao o servidor por ele.
   */
  mudarFormato(socketId, campo, delta) {
    if (!this.ehLider(socketId)) return { erro: 'So o lider muda o formato das equipes.' };
    if (!this.temEquipes()) return { erro: 'Este modo nao joga em equipes.' };
    if (this.estado !== 'lobby' && this.estado !== 'fim') {
      return { erro: 'So da para mudar as equipes antes de a partida comecar.' };
    }

    const sobe = Number(delta) > 0;

    if (campo === 'equipes') {
      if (sobe) {
        if (!this.acrescentarEquipe()) return { erro: `O maximo e ${MAX_EQUIPES} equipes.` };
      } else {
        if (this.equipes.length <= MIN_EQUIPES) {
          return { erro: `Sao ${MIN_EQUIPES} equipes no minimo: sem duas nao ha disputa.` };
        }
        const ultima = this.equipes[this.equipes.length - 1];
        if (ultima.jogadores.length) {
          return { erro: `Tire a galera da ${ultima.nome} antes de fechar ela.` };
        }
        this.equipes.pop();
        this.renomearEquipes();
      }
    } else if (campo === 'tamanho') {
      if (sobe) {
        if (this.tamanhoEquipe >= MAX_TAMANHO_EQUIPE) {
          return { erro: `O maximo e ${MAX_TAMANHO_EQUIPE} por equipe.` };
        }
        this.tamanhoEquipe += 1;
      } else {
        if (this.tamanhoEquipe <= MIN_TAMANHO_EQUIPE) {
          return { erro: 'Uma equipe precisa de dois: um leiloa e o outro responde.' };
        }
        const maior = Math.max(0, ...this.equipes.map((e) => e.jogadores.length));
        if (maior >= this.tamanhoEquipe) {
          return { erro: `Tem equipe com ${maior}: tire alguem antes de diminuir.` };
        }
        this.tamanhoEquipe -= 1;
      }
      this.renomearEquipes();
    } else {
      return { erro: 'So da para mudar quantas equipes ou o tamanho delas.' };
    }

    this.formatoAMao = true;
    return { ok: true, equipes: this.equipes.length, tamanho: this.tamanhoEquipe };
  }

  /** Quem esta na sala mas nao coube em equipe nenhuma. */
  semEquipe() {
    return [...this.jogam.keys()].filter((id) => !this.equipeDoJogador(id));
  }

  /**
   * O que ainda falta para as equipes poderem jogar, em uma frase — ou null
   * quando esta tudo certo. A mesma conta serve para travar o `iniciar` e para
   * a dica embaixo da lista, entao a regra mora em um lugar so.
   */
  oQueFaltaNasEquipes() {
    const sobrando = this.semEquipe().length;
    if (sobrando) {
      return `${sobrando === 1 ? 'Uma pessoa esta' : `${sobrando} pessoas estao`} sem equipe:`
        + ' aumente o tamanho ou abra outra equipe.';
    }

    const comGente = this.equipes.filter((e) => e.jogadores.length > 0);
    if (comGente.length < MIN_EQUIPES) {
      return `Faltam equipes com gente: sao ${MIN_EQUIPES} no minimo, senao nao ha disputa.`;
    }

    const capenga = comGente.find((e) => e.jogadores.length < MIN_TAMANHO_EQUIPE);
    if (capenga) {
      return `A ${capenga.nome} esta sozinha: toda equipe precisa de ${MIN_TAMANHO_EQUIPE}`
        + ' — uma pessoa leiloa e a outra responde.';
    }
    return null;
  }

  equipeDoJogador(socketId) {
    return this.equipes.find((e) => e.jogadores.includes(socketId)) || null;
  }

  /** Quem chega cai na equipe menor que ainda tenha vaga. */
  encaixarNaEquipe(socketId) {
    // Fora dos modos em equipe a sala nao tem times para escolher.
    if (!this.temEquipes()) return;
    // A tela do jogo presencial nao joga, entao nao entra em equipe.
    if (this.ehTela(socketId)) return;
    if (this.equipeDoJogador(socketId)) return;

    const comVaga = () => this.equipes.filter((e) => e.jogadores.length < this.tamanhoEquipe);

    let vagas = comVaga();
    // Lotou: a sala cresce sozinha — a nao ser que o lider ja tenha arrumado
    // o formato na mao, e ai a sala e dele.
    if (!vagas.length && !this.formatoAMao) {
      this.crescerSozinha();
      vagas = comVaga();
    }
    // Ainda sem vaga: a pessoa entra sem equipe, e o saguao cobra o lider.
    if (!vagas.length) return;

    const menor = vagas.reduce((a, b) => (b.jogadores.length < a.jogadores.length ? b : a));
    menor.jogadores.push(socketId);
  }

  tirarDasEquipes(socketId) {
    for (const equipe of this.equipes) {
      equipe.jogadores = equipe.jogadores.filter((id) => id !== socketId);
    }
  }

  /** Trocar de equipe só vale antes de a partida começar. */
  trocarEquipe(socketId, idEquipe) {
    if (!this.jogadores.has(socketId)) return { erro: 'Voce nao esta nesta sala.' };
    if (this.ehTela(socketId)) return { erro: 'Este aparelho e a tela do jogo presencial: ele nao joga.' };
    if (this.estado !== 'lobby' && this.estado !== 'fim') {
      return { erro: 'So da para trocar de equipe antes de a partida comecar.' };
    }
    const destino = this.equipes.find((e) => e.id === idEquipe);
    if (!destino) return { erro: 'Essa equipe nao existe.' };
    if (destino.jogadores.includes(socketId)) return { ok: true, equipe: destino.id };
    if (destino.jogadores.length >= this.tamanhoEquipe) {
      return { erro: `A ${destino.nome} esta cheia: cabem ${this.tamanhoEquipe} por equipe.` };
    }

    this.tirarDasEquipes(socketId);
    destino.jogadores.push(socketId);
    return { ok: true, equipe: destino.id };
  }

  /** Prepara para a partida as equipes que a sala montou. */
  formarEquipes() {
    // Leilao Geral: cada pessoa e o proprio time — leiloa e responde sozinha.
    if (this.ehLeilaoGeral()) {
      this.equipes = [...this.jogam.values()].map((jogador, i) => ({
        id: `j${i + 1}`,
        nome: jogador.nickname,
        ...EQUIPES_VISUAL[i % EQUIPES_VISUAL.length],
        giro: 0,
        jogadores: [jogador.id]
      }));
      return;
    }

    for (const equipe of this.equipes) {
      equipe.jogadores = embaralhar(this.presentesDe(equipe));
      // Quem abre leiloando sai deste sorteio; daí em diante o papel gira a
      // cada rodada, para ninguém passar a partida inteira sem responder.
      equipe.giro = Math.floor(Math.random() * Math.max(1, equipe.jogadores.length));
    }
  }

  /**
   * Bagunca: as equipes saem do sorteio, embaralhadas, cada vez que cai um
   * modo de leilao.
   *
   * Nao ha saguao de equipes — o modo so aparece de vez em quando, e quem
   * esta na sala muda no caminho. O Presente Grego divide a sala em duas
   * equipes, que e como ele joga; o Dando dicas abre duplas, e com gente
   * impar uma delas vira trio. No Leilao Geral cada um e o proprio time.
   */
  sortearEquipes() {
    if (this.ehLeilaoGeral()) return this.formarEquipes();

    const ids = embaralhar([...this.jogam.keys()]);
    const quantas = this.ehDandoDicas()
      ? Math.min(MAX_EQUIPES, Math.max(MIN_EQUIPES, Math.floor(ids.length / MIN_TAMANHO_EQUIPE)))
      : MIN_EQUIPES;
    this.equipes = criarEquipes(quantas);
    this.tamanhoEquipe = Math.min(MAX_TAMANHO_EQUIPE,
      Math.max(MIN_TAMANHO_EQUIPE, Math.ceil(ids.length / quantas)));
    this.formatoAMao = false;
    // Um para cada lado, em roda: as equipes nunca diferem em mais de um.
    ids.forEach((id, i) => this.equipes[i % quantas].jogadores.push(id));
    for (const equipe of this.equipes) {
      equipe.giro = Math.floor(Math.random() * Math.max(1, equipe.jogadores.length));
    }
    this.renomearEquipes();
  }

  /** Os integrantes que ainda estão na sala. */
  presentesDe(equipe) {
    return equipe ? equipe.jogadores.filter((id) => this.jogadores.has(id)) : [];
  }

  equipePorId(id) {
    return this.equipes.find((d) => d.id === id) || null;
  }

  equipeDe(socketId) {
    return this.equipes.find((d) => d.jogadores.includes(socketId)) || null;
  }

  /**
   * Quem entra no leilao. No Presente Grego e equipe com dois ou mais (senao
   * nao ha a quem apostar); no Leilao Geral basta a pessoa estar na sala.
   */
  equipesAtivas() {
    return this.equipes.filter((e) => this.presentesDe(e).length >= this.minimoDaEquipe());
  }

  /** Quem leiloa nesta rodada por esta equipe. O papel gira a cada rodada. */
  leiloeiroDe(equipe) {
    const gente = this.presentesDe(equipe);
    if (gente.length < this.minimoDaEquipe()) return null;
    return gente[(this.rodada - 1 + equipe.giro) % gente.length];
  }

  /**
   * Quem responde: o seguinte na roda do Presente Grego, que recebe o presente
   * sem saber o que tem dentro — ou a propria pessoa, no Leilao Geral.
   */
  respondedorDe(equipe) {
    const gente = this.presentesDe(equipe);
    if (gente.length < this.minimoDaEquipe()) return null;
    return gente[(this.rodada + equipe.giro) % gente.length];
  }

  /**
   * Todos que respondem pela equipe. No Presente Grego e a equipe inteira
   * menos quem leiloou: numa equipe de tres, quem leiloa aposta por DOIS, e os
   * dois escrevem ao mesmo tempo — o que cada um acerta soma na mesma conta.
   * Nos outros leiloes e uma pessoa so.
   */
  respondedoresDe(equipe) {
    const primeiro = this.respondedorDe(equipe);
    if (!primeiro) return [];
    if (!this.ehPresenteGrego()) return [primeiro];
    const leiloeiro = this.leiloeiroDe(equipe);
    const gente = this.presentesDe(equipe);
    // Comeca pelo da vez, para a ordem dos nomes acompanhar o giro.
    const desde = gente.indexOf(primeiro);
    return gente.slice(desde).concat(gente.slice(0, desde)).filter((id) => id !== leiloeiro);
  }

  /** Esta pessoa responde na entrega desta rodada? */
  respondeNaEntrega(socketId) {
    return Boolean(this.leilao && (this.leilao.respondedores || []).includes(socketId));
  }

  /** "Ana", "Ana e Bia", "Ana, Bia e Caio": quem responde, para as mensagens. */
  nomesQueRespondem(ids, padrao) {
    const nomes = ids.map((id) => this.jogadores.get(id)).filter(Boolean).map((j) => j.nickname);
    if (!nomes.length) return padrao;
    return nomes.length === 1 ? nomes[0] : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
  }

  /**
   * Alguém saiu no meio da partida: a equipe dele fica capenga e sai do leilão.
   * Se a rodada dependia dessa pessoa, ela não tem como terminar.
   */
  desfazerEquipe(socketId) {
    const equipe = this.equipeDe(socketId);
    if (!equipe) return;

    const eraDaVez = this.estado === 'leilao'
      && this.leilao
      && this.leilao.equipes[this.leilao.vez] === equipe.id;
    const tinhaOMaiorLance = this.leilao && this.leilao.equipeAposta === equipe.id;

    equipe.jogadores = equipe.jogadores.filter((id) => id !== socketId);

    // Quem ia entregar o presente sumiu: se era o unico, a rodada não tem
    // como terminar. Numa equipe de tres o outro segue sozinho.
    if (this.respondeNaEntrega(socketId)) {
      this.leilao.respondedores = this.leilao.respondedores.filter((id) => id !== socketId);
      if (!this.leilao.respondedores.length) {
        return this.cancelarRodada('quem tinha sido desafiado saiu da sala');
      }
      this.leilao.respondedor = this.leilao.respondedores[0];
    }
    // Dando dicas: sem quem da as dicas a outra metade fica olhando para o teto.
    if (this.ehDandoDicas() && this.leilao && this.leilao.fechado
        && this.leilao.quemApostou === socketId) {
      return this.cancelarRodada('quem ia dar as dicas saiu da sala');
    }
    if (!this.leilaoAberto()) return;
    // A equipe do maior lance só perde a rodada se ficar sem dois: com três
    // integrantes ainda sobra gente para entregar o presente.
    if (tinhaOMaiorLance && this.presentesDe(equipe).length < 2) {
      return this.cancelarRodada('a equipe do maior lance ficou sem dois jogadores');
    }
    if (eraDaVez) this.avancarLance();
  }

  /**
   * As perguntas das categorias escolhidas, numa fila embaralhada POR
   * categoria.
   *
   * O sorteio escolhe primeiro a categoria e só depois a pergunta. Sorteando
   * a pergunta direto de um monte só, a categoria mais recheada dominava:
   * Cinema tem 543 perguntas e Rap 27, então uma rodada em cada quatro era de
   * cinema e rap quase nunca aparecia.
   */
  montarFila() {
    this.filas = new Map();
    // Com proporcao de musica escolhida, quem poe musica na partida e ela.
    const soPelaProporcao = Boolean(partesDeMusica(this.config.proporcaoMusica));
    for (const idCategoria of categoriasEmJogo(this.config)) {
      if (soPelaProporcao && idCategoria === 'ouvir') continue;
      const fila = this.novaFila(idCategoria);
      if (fila.length) this.filas.set(idCategoria, fila);
    }
  }

  /** As perguntas de uma categoria, respeitando as partes marcadas. */
  perguntasDaCategoria(idCategoria) {
    // Bagunca: a rodada musical toca musica mesmo sem a categoria marcada —
    // quem pediu musica foi o sorteio. So entram as perguntas que os dois
    // modos musicais sabem jogar: o nome da musica ou quem canta.
    if (this.ehBagunca() && this.ehMusical() && idCategoria === 'ouvir') {
      return (QUESTOES.ouvir || []).map((p) => ({ ...p, categoria: 'ouvir' })).filter(tipoMusical);
    }
    // A proporcao de musica traz a categoria mesmo desmarcada.
    const escolhidas = idCategoria === 'ouvir' && partesDeMusica(this.config.proporcaoMusica)
      ? perguntasEscolhidas({ categorias: ['ouvir'] }, 'ouvir')
      : perguntasEscolhidas(this.config, idCategoria);
    // "Qual destes...", "Nova Caledonia faz parte da:" so fazem sentido com as
    // opcoes na tela: ficam para a sala que responde por alternativas.
    const cabem = this.config.resposta === 'alternativas' ? escolhidas : escolhidas.filter((q) => !q.soAlternativas);
    const perguntas = naFaixa(idCategoria, cabem, this.config.faixa);
    // Qual e a musica so faz pergunta que tem opcao: o nome ou quem canta.
    // "De qual anime e esta musica?" nao tem tres erradas para oferecer.
    return this.ehQualMusica() ? perguntas.filter((q) => tipoMusical(q)) : perguntas;
  }

  /**
   * Tira a próxima pergunta, variando a categoria.
   *
   * Numa janela de 80% das categorias escolhidas nenhuma se repete: com 10
   * categorias, quaisquer 8 perguntas seguidas são de 8 categorias
   * diferentes. Dentro da janela o sorteio é livre, então a ordem não vira
   * um rodízio previsível.
   */
  sacarDaFila() {
    if (!this.filas || this.filas.size === 0) this.montarFila();
    // Sem fila nenhuma so sobrou musica marcada: ai toda pergunta e dela.
    if (this.vezDaMusica() || this.filas.size === 0) {
      this.musicasSaidas.musicas += 1;
      return this.sacarDaCategoria('ouvir', this.filaProporcao);
    }
    this.musicasSaidas.outras += 1;
    // Imagem ou texto: a proporcao da sala diz qual tipo esta devendo. So
    // entram no sorteio as categorias que tem desse tipo; se nenhuma tem
    // (so Matematica marcada e "so imagens"), vale qualquer uma.
    const tipo = this.tipoDaVez();
    const temDoTipo = (c) => tipo === null || this.perguntasDaCategoria(c).some((q) => temImagem(q) === tipo);
    const todas = [...this.filas.keys()];
    const doTipo = todas.filter(temDoTipo);
    const categorias = doTipo.length ? doTipo : todas;
    const filtro = doTipo.length ? tipo : null;

    const janela = Math.max(1, Math.ceil(categorias.length * VARIACAO_CATEGORIAS));
    // Quem apareceu nas últimas (janela - 1) perguntas espera a vez.
    const bloqueadas = new Set(janela > 1 ? this.ultimasCategorias.slice(-(janela - 1)) : []);
    const livres = categorias.filter((c) => !bloqueadas.has(c));
    const opcoes = livres.length ? livres : categorias;
    const categoria = opcoes[Math.floor(Math.random() * opcoes.length)];

    this.ultimasCategorias.push(categoria);
    if (this.ultimasCategorias.length > todas.length) this.ultimasCategorias.shift();

    const pergunta = this.sacarDaCategoria(categoria, this.filas, filtro);
    if (temImagem(pergunta)) this.tiposSaidos.imagens += 1;
    else this.tiposSaidos.textos += 1;
    return pergunta;
  }

  /** A proxima pergunta e de musica, pela proporcao da sala? Espalhado, como em tipoDaVez. */
  vezDaMusica() {
    const partes = partesDeMusica(this.config.proporcaoMusica);
    if (!partes) return false;
    const [mus, resto] = partes;
    if (!resto) return true;
    if (!mus) return false;
    const { musicas, outras } = this.musicasSaidas;
    return (musicas + 1) / mus <= (outras + 1) / resto;
  }

  /**
   * Imagem (true), texto (false) ou tanto faz (null) para a proxima pergunta.
   * Sai o tipo que esta mais atras da proporcao: com 2:1 a sequencia fica
   * imagem, imagem, texto, imagem, imagem, texto — espalhado, sem bloco.
   */
  tipoDaVez() {
    const partes = proporcaoDe(this.config.proporcaoImagem).partes;
    if (!partes) return null;
    const [img, txt] = partes;
    if (!txt) return true;
    if (!img) return false;
    const { imagens, textos } = this.tiposSaidos;
    // Quem, saindo agora, fica menos adiantado em relacao a sua parte.
    return (imagens + 1) / img <= (textos + 1) / txt;
  }

  /**
   * Tira uma pergunta da categoria pulando as que repetem uma resposta já
   * dada nesta partida.
   *
   * Resposta puramente numérica escapa da regra: "quanto e 6x5" e "quanto e
   * 27+3" dão 30, e ninguém sente isso como repetição — são contas diferentes.
   */
  sacarDaCategoria(categoria, filas = this.filas, tipo = null) {
    const doTipo = (q) => tipo === null || temImagem(q) === tipo;
    let fila = filas.get(categoria);
    // A fila acabou, ou nao sobrou nela pergunta do tipo pedido: recomeca.
    if (!fila || fila.length === 0 || !fila.some(doTipo)) {
      fila = this.novaFila(categoria);
      filas.set(categoria, fila);
    }

    const livre = (bruta) => {
      if (!doTipo(bruta)) return false;
      if (bruta.audio && this.audiosUsados.has(bruta.audio)) return false;
      const chave = normalizar(bruta.resposta || '');
      return /^[0-9]+$/.test(chave) || !this.respostasUsadas.has(chave);
    };
    const usar = (bruta) => {
      this.respostasUsadas.add(normalizar(bruta.resposta || ''));
      if (bruta.audio) this.audiosUsados.add(bruta.audio);
      return this.marcarUso(categoria, bruta);
    };

    // As candidatas: as que não repetem resposta e estão no piso do rodízio.
    // O contador é lido agora, não quando a fila nasceu: outra sala pode ter
    // usado uma pergunta desta fila no meio da partida.
    const vezes = (i) => usos.usosDe(idDaPergunta(categoria, fila[i]));
    const livres = [];
    for (let i = 0; i < fila.length; i++) if (livre(fila[i])) livres.push(i);
    const piso = Math.min(...livres.map(vezes));
    // 16 sorteadas de novo a cada pergunta. Se fossem sempre as 16 da frente,
    // as que não saem ficariam lá, e alvos seguidos parecidos esgotariam as
    // fáceis (ou as difíceis) da janela.
    const candidatas = embaralhar(livres.filter((i) => vezes(i) === piso)).slice(0, JANELA_DIFICULDADE);

    if (candidatas.length > 0) {
      const indice = this.maisPertoDoAlvo(categoria, fila, candidatas);
      const [bruta] = fila.splice(indice, 1);
      return usar(bruta);
    }

    // Só sobrou repetição nesta categoria — a partida é mais longa que o
    // baralho dela. Recomeça a categoria em vez de ficar sem pergunta.
    const nova = this.novaFila(categoria);
    const i = Math.max(0, nova.findIndex(doTipo));
    const [bruta] = nova.splice(i, 1);
    filas.set(categoria, nova);
    return usar(bruta);
  }

  /**
   * Bagunca: a musica da rodada musical sai de uma fila so dela.
   *
   * Na fila das categorias ela vazaria: o `sacarDaFila` sorteia entre as
   * filas que existem, e Ouvir musicas passaria a cair no Modo Tempo de uma
   * sala que nem marcou a categoria.
   */
  sacarMusica() {
    return this.sacarDaCategoria('ouvir', this.filasMusica);
  }

  /**
   * Quanto a partida já andou, de 0 a 1: os pontos do líder sobre a meta.
   *
   * É a meta que decide quando acaba, então é ela que diz se estamos no
   * começo (perguntas fáceis) ou na reta final (perguntas difíceis).
   */
  andamento() {
    // Partida pelo numero de musicas: quem diz onde estamos e a contagem delas.
    if (this.fimPorMusicas()) {
      const total = this.config.totalMusicas || TOTAL_MUSICAS_PADRAO;
      return Math.min(1, Math.max(0, (this.rodada - 1) / Math.max(1, total - 1)));
    }
    const meta = this.config.metaPontos;
    if (!meta) return 0;
    let lider = 0;
    for (const jogador of this.jogam.values()) lider = Math.max(lider, jogador.pontos);
    return Math.min(1, Math.max(0, lider / meta));
  }

  /**
   * Entre as candidatas, uma das que têm a dificuldade mais perto do
   * andamento: sorteada entre as `SORTEIO_DIFICULDADE` mais perto. Pegar
   * sempre a mais perto fazia a partida abrir sempre com as mesmas.
   *
   * A dificuldade é medida DENTRO da categoria (em que ponto ela fica entre
   * as mais fáceis e as mais difíceis de lá), senão categoria difícil nunca
   * apareceria no começo e categoria fácil nunca apareceria no fim.
   */
  maisPertoDoAlvo(categoria, fila, candidatas) {
    if (candidatas.length === 1) return candidatas[0];

    const difDe = (q) => dificuldade.dificuldadeDe(idDaPergunta(categoria, q), q.dif ?? 40);
    const todas = this.perguntasDaCategoria(categoria).map(difDe).sort((a, b) => a - b);
    const posicao = (valor) => {
      // Fração das perguntas da categoria abaixo deste valor (empates no meio).
      let abaixo = 0;
      let iguais = 0;
      for (const d of todas) {
        if (d < valor) abaixo++;
        else if (d === valor) iguais++;
        else break;
      }
      return todas.length ? (abaixo + iguais / 2) / todas.length : 0.5;
    };

    const alvo = this.andamento();
    // As candidatas chegam embaralhadas: entre distâncias iguais, a ordem
    // delas já é um sorteio.
    const maisPerto = candidatas
      .map((i, ordem) => ({ i, ordem, distancia: Math.abs(posicao(difDe(fila[i])) - alvo) }))
      .sort((a, b) => a.distancia - b.distancia || a.ordem - b.ordem)
      .slice(0, SORTEIO_DIFICULDADE);
    return maisPerto[Math.floor(Math.random() * maisPerto.length)].i;
  }

  /**
   * A fila de uma categoria, com a frente para quem saiu menos vezes.
   *
   * Dentro de uma partida as perguntas já não se repetiam; o que se repetia
   * era de uma partida para a outra, porque a fila nova nascia de um
   * embaralhamento do zero. O contador de usos mora em `usos.js` e atravessa
   * as partidas — é ele que faz o rodízio.
   */
  novaFila(categoria) {
    return usos.embaralharPorUso(
      this.perguntasDaCategoria(categoria),
      (q) => idDaPergunta(categoria, q)
    );
  }

  /** A pergunta entrou em jogo: anota isso para o sorteio das proximas. */
  marcarUso(categoria, bruta) {
    usos.registrar(idDaPergunta(categoria, bruta));
    return bruta;
  }

  /**
   * O mais perto: uma lista em ordem e uma posicao de referencia.
   *
   * A lista inteira vira o repertorio da rodada; a pergunta diz a posicao e o
   * item dela ("o 7o e Mexico") e pede UM item, o mais perto possivel. A
   * referencia ja entra como dita: repeti-la nao vale.
   */
  perguntaRanking() {
    const livres = RANKINGS.filter((r) => !this.listasUsadas.has(r.id));
    const bolo = livres.length ? livres : RANKINGS;
    // Rodizio entre partidas: sai uma das que sairam menos vezes.
    const lista = usos.sortear(bolo, (r) => 'ranking:' + r.id);
    this.listasUsadas.add(lista.id);

    const id = dificuldade.idDe('ranking', lista.pergunta, lista.id);
    const difBase = lista.dif ?? 35;
    const n = lista.itens.length;
    const alvo = 1 + Math.floor(Math.random() * (n - 2));
    const nomeAlvo = lista.itens[alvo].oficial;
    // "Cite um dos 100 paises mais populosos do mundo" -> "100 paises mais populosos do mundo"
    const tema = lista.pergunta.replace(/^Cite (um|uma) d(os|as) /i, '');

    return {
      id,
      pergunta: `${tema.charAt(0).toUpperCase()}${tema.slice(1)}: o ${alvo + 1}o e ${nomeAlvo}. Cite o mais perto dele`,
      alvo,
      imagem: null,
      audio: null,
      letra: null,
      resposta: null,
      aceita: [],
      itens: lista.itens.map((i) => ({ oficial: i.oficial, variantes: i.variantes || [] })),
      necessarias: 1,
      fixo: true,
      ranking: true,
      fonte: lista.fonte,
      categoria: { id: 'ranking', nome: 'O mais perto', icone: '📈', cor: '#22c55e' },
      categoriaInsignia: lista.categoria || null,
      difBase,
      dificuldade: dificuldade.dificuldadeDe(id, difBase)
    };
  }

  /**
   * 1 eh bom 2 ok 3 eh demais: uma palavra do banco de dicas.
   *
   * A pergunta é sempre a mesma ("que palavra e esta?"); quem muda são as três
   * dicas, que entram uma por terço da rodada.
   */
  perguntaVeni() {
    const livres = PALAVRAS.filter((p) => !this.respostasUsadas.has(normalizar(p.resposta)));
    const bolo = livres.length ? livres : PALAVRAS;
    // Rodizio entre partidas: sai uma das que sairam menos vezes.
    const palavra = usos.sortear(bolo, (p) => 'veni:' + normalizar(p.resposta));
    this.respostasUsadas.add(normalizar(palavra.resposta));

    const id = dificuldade.idDe('veni', palavra.dicas[0], palavra.resposta);
    const difBase = palavra.dif ?? 30;

    return {
      id,
      pergunta: 'Que palavra e esta?',
      imagem: null,
      audio: null,
      letra: null,
      resposta: palavra.resposta,
      aceita: palavra.aceita || [],
      itens: [{ oficial: palavra.resposta, variantes: palavra.aceita || [] }],
      necessarias: 1,
      fixo: true,
      dicas: palavra.dicas,
      categoria: { id: 'veni', nome: '1 eh bom 2 ok 3 eh demais', icone: '🥇', cor: '#f59e0b' },
      difBase,
      dificuldade: dificuldade.dificuldadeDe(id, difBase)
    };
  }

  /**
   * Abre a janela de uma dica: 15s para cada um escrever um palpite.
   *
   * O palpite fica guardado no servidor e ninguem ve — nem quem escreveu do
   * lado. Se o chat julgasse na hora, o primeiro acerto entregaria a palavra
   * para a mesa inteira, e as duas dicas seguintes nao valeriam nada.
   */
  abrirFaseVeni(indice) {
    if (this.estado !== 'pergunta' || !this.perguntaAtual) return;

    this.dicaAtual = indice;
    this.palpitesVeni = new Map();
    this.inicioPergunta = Date.now();

    if (indice > 0) {
      this.emitir('veni:dica', {
        indice,
        dica: this.perguntaAtual.dicas[indice],
        vale: this.valeVeni(indice),
        duracaoMs: MS_FASE_VENI + this.folgaPresencial()
      });
    }

    this.agendar(() => this.fecharFaseVeni(), MS_FASE_VENI + this.folgaPresencial());
  }

  /**
   * A mesa inteira ja travou a resposta? Entao a janela fecha sem esperar.
   *
   * Quem quisesse trocar de ideia perde a chance — mas a alternativa era a
   * sala inteira olhando um relogio que nao muda mais nada.
   */
  travarSeTodosResponderam() {
    if (!this.ehVeni() || this.estado !== 'pergunta') return false;
    const esperados = this.esperados();
    if (!esperados.length || esperados.some((id) => !this.palpitesVeni.has(id))) return false;

    this.agendar(() => this.fecharFaseVeni(), MS_TODOS_TRAVARAM);
    return true;
  }

  /**
   * Fecha a janela: todos os palpites viram publicos de uma vez.
   *
   * Quem acertou leva o que a dica valia — igual para todos, porque ninguem
   * viu o palpite do outro. Se alguem acertou, a rodada acaba (a palavra ja
   * esta na tela); se ninguem acertou, entra a proxima dica, valendo menos.
   */
  fecharFaseVeni() {
    if (this.estado !== 'pergunta' || !this.perguntaAtual) return;

    const fase = this.dicaAtual;
    const vale = this.valeVeni(fase);
    const agora = Date.now();
    const palpites = [];

    for (const [id, texto] of this.palpitesVeni) {
      const jogador = this.jogadores.get(id);
      if (!jogador) continue;

      const certo = this.perguntaAtual.itens.some(
        (item) => avaliar(texto, item.oficial, item.variantes).veredito === 'certo'
      );
      palpites.push({
        jogadorId: id,
        nickname: jogador.nickname,
        avatar: jogador.avatar,
        texto,
        certo
      });

      if (!certo || this.acertos.has(id)) continue;
      jogador.pontos += vale;
      jogador.acertos += 1;
      this.pontosRodada.set(id, vale);
      this.acertos.set(id, {
        ms: agora - this.inicioPergunta, pontos: vale, posicao: this.acertos.size + 1, bonus: 0
      });
      if (this.primeiroAcertoEm === null) this.primeiroAcertoEm = agora;
    }

    this.palpitesVeni = new Map();

    const acertou = palpites.some((p) => p.certo);
    const fim = acertou || fase >= DICAS_POR_RODADA - 1;

    this.emitir('veni:revelacao', {
      indice: fase,
      vale,
      palpites,
      acertou,
      fim,
      duracaoMs: MS_REVELA_VENI,
      placar: this.placar()
    });

    if (fim) this.agendar(() => this.encerrarRodada(), MS_REVELA_VENI);
    else this.agendar(() => this.abrirFaseVeni(fase + 1), MS_REVELA_VENI);
  }

  /* --------------------------- Eu te conheço --------------------------- */

  /**
   * Quem e a base agora: sorteado entre quem ainda nao foi nesta volta. So
   * quando todo mundo ja foi uma vez a volta recomeca — assim ninguem e base
   * duas vezes antes de todos terem sido uma. Na virada da volta, quem acabou
   * de ser base fica de fora do primeiro sorteio, para nao repetir seguido.
   * Quem chega no meio entra na volta que esta rolando.
   *
   * Antes ia pela ordem de chegada, e a primeira base era sempre o lider.
   * Vai pelo id do jogador, que sobrevive a cair, voltar e trocar de nome.
   */
  proximoARankear() {
    const quem = this.sortearDaVez(this.jaRankearam, this.ultimaBaseEu);
    this.ultimaBaseEu = quem.id;
    return quem;
  }

  /** O sorteio acima, com a volta (`jaForam`) e o ultimo de cada modo. */
  sortearDaVez(jaForam, ultimo) {
    // Quem esta fora do ar nao puxa a rodada: a mesa ficaria esperando.
    const presentes = [...this.jogam.values()].filter((j) => j.online);
    const todos = presentes.length ? presentes : [...this.jogam.values()];
    let falta = todos.filter((j) => !jaForam.has(j.id));
    if (!falta.length) {
      jaForam.clear();
      const semRepetir = todos.filter((j) => j.id !== ultimo);
      falta = semRepetir.length ? semRepetir : todos;
    }
    const quem = falta[Math.floor(Math.random() * falta.length)];
    jaForam.add(quem.id);
    return quem;
  }

  /** Cinco coisas que ainda nao sairam na partida (acabou a lista, ela recomeca). */
  sortearCoisas() {
    let livres = COISAS.filter((c) => !this.coisasUsadas.has(c));
    if (livres.length < ITENS_EU) {
      this.coisasUsadas.clear();
      livres = COISAS;
    }
    // Rodizio entre partidas: a coisa que ja saiu mais vezes perde peso.
    const itens = usos.embaralharPorUso(livres, (c) => 'coisa:' + c).slice(0, ITENS_EU);
    for (const c of itens) {
      this.coisasUsadas.add(c);
      usos.registrar('coisa:' + c);
    }
    return itens;
  }

  /**
   * A rodada do Eu te conheço. O ranking e sempre uma lista de indices de
   * `itens`: `[2, 0, 4, 1, 3]` quer dizer que o item 2 esta em 1o lugar.
   *
   * Todo mundo rankeia ao mesmo tempo: quem e a base da rodada rankeia do
   * jeito dele, e os outros tentam rankear igual. No fim, o de cada um e
   * comparado com o da base.
   */
  perguntaEu() {
    const quem = this.proximoARankear();
    const itens = this.sortearCoisas();
    this.eu = {
      escolhe: quem.id,
      nickname: quem.nickname,
      avatar: quem.avatar,
      itens,
      // Quem estava na sala quando as cartas abriram: so essas pessoas jogam
      // a rodada (e so por elas a sala espera).
      participam: new Set(),
      // Como cada um deixou as cartas ate agora: se o tempo acabar sem
      // confirmar, vale o que estava na tela.
      rascunhos: new Map(),
      travados: new Map()
    };
    return {
      id: `eu-te-conheco:${itens.join('|')}`,
      pergunta: `Como ${quem.nickname} rankeia estas coisas?`,
      imagem: null,
      audio: null,
      letra: null,
      resposta: null,
      aceita: [],
      itens: itens.map((oficial) => ({ oficial, variantes: [] })),
      necessarias: ITENS_EU,
      fixo: true,
      categoria: CATEGORIA_EU,
      difBase: 0,
      dificuldade: 0
    };
  }

  /** As cartas abriram: quem esta na sala agora joga, e o relogio comeca. */
  abrirEu() {
    this.eu.participam = new Set(this.jogam.keys());
    this.naRodada = new Set(this.eu.participam);
    this.agendar(() => this.encerrarRodada(), MS_RANKING_EU);
  }

  /** O que a mesa sabe da rodada: quem e a base e as coisas. Ninguem ve o ranking de ninguem. */
  publicoEu() {
    const eu = this.eu;
    return {
      escolhe: eu.escolhe,
      nickname: eu.nickname,
      avatar: eu.avatar,
      itens: eu.itens,
      pontosPorLugar: PONTOS_POR_LUGAR_EU,
      duracaoMs: MS_RANKING_EU
    };
  }

  /** "1o Praia · 2o Pizza · ..." */
  textoRankingEu(ordem) {
    return ordem.map((item, k) => `${k + 1}º ${this.eu.itens[item]}`).join(' · ');
  }

  /** Quem joga esta rodada e continua na sala. */
  participantesEu() {
    if (!this.eu) return [];
    return [...this.eu.participam].filter((id) => this.jogam.has(id));
  }

  /** O ranking da base: o confirmado, ou o rascunho se o tempo acabou antes. */
  rankingDaBaseEu() {
    const eu = this.eu;
    if (!eu) return null;
    return eu.travados.get(eu.escolhe) || eu.rascunhos.get(eu.escolhe) || null;
  }

  /**
   * Alguem mexeu nas cartas. `final` e o "confirmar": trava o ranking.
   * Sem `final` e so o rascunho, que vale se o tempo acabar antes.
   */
  ordenarEu(socketId, bruta, final) {
    const jogador = this.jogadores.get(socketId);
    if (!jogador) return { erro: 'Voce nao esta nesta sala.' };
    if (!this.ehEuTeConheco()) return { erro: 'Esta sala nao joga o Eu te conheço.' };
    if (this.ehTela(socketId)) return { erro: 'Este aparelho e a tela do jogo presencial: ele nao joga.' };
    if (this.pausa) return { erro: 'O jogo esta pausado.' };
    if (this.estado !== 'pergunta' || !this.eu) return { erro: 'Nao ha ranking aberto agora.' };

    const ordem = Array.isArray(bruta) ? bruta.map(Number) : null;
    const valida = ordem && ordem.length === ITENS_EU
      && [...ordem].sort((a, b) => a - b).every((v, i) => v === i);
    if (!valida) return { erro: 'Esse ranking nao fecha: cada coisa num lugar.' };

    const eu = this.eu;
    if (!eu.participam.has(socketId)) return { erro: 'Voce entra na proxima rodada.' };
    if (eu.travados.has(socketId)) return { erro: 'Voce ja confirmou o seu ranking.' };

    eu.rascunhos.set(socketId, ordem);
    if (final) {
      eu.travados.set(socketId, ordem);
      this.emitir('eu:travou', {
        jogadorId: socketId,
        quantos: eu.travados.size,
        total: this.participantesEu().length
      });
      this.fecharSeTodosTravaramEu();
    }
    return { ok: true, travou: Boolean(final) };
  }

  /** Todo mundo confirmou: nao ha por que esperar o relogio. */
  fecharSeTodosTravaramEu() {
    const eu = this.eu;
    if (!eu || this.estado !== 'pergunta') return false;
    // A base e sempre esperada, mesmo fora do ar: sem o ranking dela ninguem pontua.
    const faltam = this.participantesEu()
      .filter((id) => !eu.travados.has(id) && (id === eu.escolhe || this.esperaPor(id)));
    if (faltam.length) return false;
    this.agendar(() => this.encerrarRodada(), MS_TODOS_TRAVARAM);
    return true;
  }

  /**
   * Fim da rodada: o ranking de cada um e comparado com o da base, e cada
   * coisa no mesmo lugar vale 2. Quem nao confirmou leva o rascunho que
   * deixou na tela; quem nem mexeu, zero. A base leva a media do que a mesa
   * fez — ser facil de adivinhar tambem e merito. Se a base nem mexeu nas
   * cartas, nao ha com o que comparar: ninguem pontua.
   */
  encerrarEu() {
    this.limparTemporizador();
    const eu = this.eu;
    const certa = this.rankingDaBaseEu();

    const palpites = [];
    for (const id of this.participantesEu()) {
      if (id === eu.escolhe) continue;
      const jogador = this.jogadores.get(id);
      const ordem = eu.travados.get(id) || eu.rascunhos.get(id) || null;
      const lugares = ordem && certa ? ordem.filter((item, k) => item === certa[k]).length : 0;
      const pontos = lugares * PONTOS_POR_LUGAR_EU;
      if (pontos) {
        jogador.pontos += pontos;
        jogador.acertos += 1;
        this.pontosRodada.set(id, pontos);
      }
      palpites.push({ jogadorId: id, ordem, lugares, pontos, confirmou: eu.travados.has(id) });
    }

    const jogaram = palpites.filter((p) => p.ordem);
    const media = jogaram.length && certa
      ? Math.round(jogaram.reduce((soma, p) => soma + p.pontos, 0) / jogaram.length)
      : 0;
    const dono = this.jogadores.get(eu.escolhe);
    if (dono && media) {
      dono.pontos += media;
      dono.acertos += 1;
      this.pontosRodada.set(eu.escolhe, media);
    }
    // A rodada nao entra no perfil (nao e pergunta de categoria nenhuma),
    // mas a conta de acertos anotados segue em dia.
    for (const j of this.jogam.values()) j.acertosAnotados = j.acertos;

    this.estado = 'resultado';
    const porId = new Map(palpites.map((p) => [p.jogadorId, p]));
    const detalhes = [...this.jogam.values()].map((jogador) => {
      const palpite = porId.get(jogador.id) || null;
      const rankeou = jogador.id === eu.escolhe;
      const ganhou = this.pontosRodada.get(jogador.id) || 0;
      return {
        jogadorId: jogador.id,
        nickname: jogador.nickname,
        avatar: jogador.avatar,
        acertou: ganhou > 0,
        posicao: null,
        colocacao: false,
        ganhou,
        bonus: 0,
        ms: null,
        total: jogador.pontos,
        itens: [],
        necessarias: 1,
        eliminado: false,
        equipe: null,
        papel: null,
        eu: {
          // parado: jogava, mas nem mexeu nas cartas. fora: entrou depois.
          papel: rankeou ? 'rankeou' : !palpite ? 'fora' : palpite.ordem ? 'adivinhou' : 'parado',
          ordem: rankeou ? certa : (palpite ? palpite.ordem : null),
          lugares: palpite ? palpite.lugares : null,
          confirmou: palpite ? palpite.confirmou : null
        }
      };
    });
    // A base primeiro, depois quem acertou mais.
    const peso = (d) => ({ rankeou: -100, parado: 50, fora: 99 }[d.eu.papel] ?? -d.ganhou);
    detalhes.sort((a, b) => peso(a) - peso(b) || a.nickname.localeCompare(b.nickname));

    const texto = certa ? this.textoRankingEu(certa) : `${eu.nickname} nao rankeou a tempo — ninguem pontua`;
    this.avisar(certa ? `O ranking de ${eu.nickname}: ${texto}` : texto, true);

    this.emitir('rodada:resultado', {
      rodada: this.rodada,
      titulo: `O ranking de ${eu.nickname}`,
      resposta: texto,
      eu: {
        escolhe: eu.escolhe,
        nickname: eu.nickname,
        avatar: eu.avatar,
        itens: eu.itens,
        ordem: certa,
        media,
        pontosPorLugar: PONTOS_POR_LUGAR_EU
      },
      listaCompleta: [],
      listaParcial: false,
      necessarias: 1,
      aceita: [],
      dificuldade: { valor: 0, nivel: 'sem conta', cor: '#6f6791' },
      detalhes,
      placar: this.placar(),
      duracaoMs: MS_RESULTADO_EU,
      acabou: this.acabouAPartida()
    });

    this.seguirOuTerminar(MS_RESULTADO_EU);
  }

  /* ---------------------- Maria vai com as outras ---------------------- */

  /** Uma pergunta de top 5 que ainda nao saiu na partida (acabou, recomeca). */
  perguntaMaria() {
    let livres = TOPS.filter((t) => !this.topsUsados.has(t));
    if (!livres.length) {
      this.topsUsados.clear();
      livres = TOPS;
    }
    // Rodizio entre partidas: sai uma das que sairam menos vezes.
    const pergunta = usos.sortear(livres, (t) => 'top:' + t);
    this.topsUsados.add(pergunta);
    this.maria = {
      pergunta,
      // Quem esta na sala quando a pergunta abre e quem escreve.
      escrevem: new Set(),
      // O que cada um ja escreveu: se o tempo acabar sem confirmar, vale.
      rascunhos: new Map(),
      travados: new Map()
    };
    return {
      id: `maria:${pergunta}`,
      pergunta,
      imagem: null,
      audio: null,
      letra: null,
      resposta: null,
      aceita: [],
      itens: [],
      necessarias: ITENS_MARIA,
      fixo: true,
      categoria: CATEGORIA_MARIA,
      difBase: 0,
      dificuldade: 0
    };
  }

  publicoMaria() {
    return {
      itens: ITENS_MARIA,
      pontosIgual: PONTOS_IGUAL_MARIA,
      pontosLugar: PONTOS_LUGAR_MARIA,
      maxLetras: MAX_ITEM_MARIA,
      duracaoMs: MS_MARIA + this.folgaPresencial(ITENS_MARIA),
      // Quem esta na sala quando a pergunta abre e quem escreve.
      escrevem: this.jogam.size,
      quem: [...this.jogam.keys()]
    };
  }

  /** A pergunta abriu: quem esta na sala agora escreve, e o relogio corre. */
  abrirMaria(duracaoMs) {
    this.maria.escrevem = new Set(this.jogam.keys());
    this.agendar(() => this.encerrarRodada(), duracaoMs);
  }

  /** Quem ainda escreve nesta rodada (e continua na sala, jogando). */
  escrevemMaria() {
    if (!this.maria) return [];
    return [...this.maria.escrevem].filter((id) => this.jogam.has(id));
  }

  /**
   * Alguem escreveu no seu top 5. `final` e o "confirmar": trava a lista.
   * Sem `final` e so o rascunho, que vale se o tempo acabar antes.
   */
  escreverMaria(socketId, bruta, final) {
    const jogador = this.jogadores.get(socketId);
    if (!jogador) return { erro: 'Voce nao esta nesta sala.' };
    if (!this.ehMaria()) return { erro: 'Esta sala nao joga o Maria vai com as outras.' };
    if (this.ehTela(socketId)) return { erro: 'Este aparelho e a tela do jogo presencial: ele nao joga.' };
    if (this.pausa) return { erro: 'O jogo esta pausado.' };
    if (this.estado !== 'pergunta' || !this.maria) return { erro: 'Nao ha top 5 aberto agora.' };

    const maria = this.maria;
    if (!maria.escrevem.has(socketId)) return { erro: 'Voce entra na proxima rodada.' };
    if (maria.travados.has(socketId)) return { erro: 'Voce ja confirmou o seu top 5.' };
    if (!Array.isArray(bruta) || bruta.length !== ITENS_MARIA) {
      return { erro: `O top tem ${ITENS_MARIA} lugares.` };
    }
    const lista = bruta.map((t) => (typeof t === 'string' ? t : '')
      .replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_ITEM_MARIA));

    maria.rascunhos.set(socketId, lista);
    if (!final) return { ok: true, travou: false };

    if (!lista.some(Boolean)) return { erro: 'Escreva pelo menos uma coisa antes de confirmar.' };
    const repetida = lista.findIndex((t, k) => t && lista.slice(0, k).some((o) => o && mesmaCoisa(o, t)));
    if (repetida >= 0) return { erro: `"${lista[repetida]}" ja esta no seu top.` };

    maria.travados.set(socketId, lista);
    this.emitir('maria:travou', {
      jogadorId: socketId,
      quantos: maria.travados.size,
      total: this.escrevemMaria().length
    });
    this.fecharSeTodosTravaramMaria();
    return { ok: true, travou: true };
  }

  /** Todo mundo ja confirmou: nao ha por que esperar o relogio. */
  fecharSeTodosTravaramMaria() {
    const maria = this.maria;
    if (!maria || this.estado !== 'pergunta') return false;
    const escrevem = this.escrevemMaria().filter((id) => this.esperaPor(id));
    if (!escrevem.length || escrevem.some((id) => !maria.travados.has(id))) return false;
    this.agendar(() => this.encerrarRodada(), MS_TODOS_TRAVARAM);
    return true;
  }

  /**
   * Fim da rodada: cada um e comparado com cada outro da mesa. Quem nao
   * confirmou vale o que deixou escrito; quem nao escreveu nada, zero.
   */
  encerrarMaria() {
    this.limparTemporizador();
    const maria = this.maria;
    const escrevem = this.escrevemMaria();
    const listas = new Map();
    for (const id of escrevem) {
      const lista = maria.travados.get(id) || maria.rascunhos.get(id);
      if (lista && lista.some(Boolean)) listas.set(id, lista);
    }

    const conta = pontuarMaria(listas);
    const juntas = agruparMaria(conta.porJogador);
    // O top 3 de cada um vira dado do Senso Comum (a lista ja sem repetidas).
    senso.registrar(maria.pergunta, [...conta.porJogador.values()].map((d) => d.lista.slice(0, 3)));
    for (const [id, dele] of conta.porJogador) {
      // Na Bagunca a rodada solta segue o teto de 10 dos outros modos: sem
      // ele, uma rodada do Maria numa sala cheia decidiria a partida sozinha.
      const pontos = this.ehBagunca() ? Math.min(dele.pontos, PONTOS_MAX_RODADA) : dele.pontos;
      if (!pontos) continue;
      const jogador = this.jogadores.get(id);
      jogador.pontos += pontos;
      jogador.acertos += 1;
      this.pontosRodada.set(id, pontos);
    }
    // A rodada nao entra no perfil (nao e pergunta de categoria nenhuma),
    // mas a conta de acertos anotados segue em dia.
    for (const j of this.jogam.values()) j.acertosAnotados = j.acertos;

    this.estado = 'resultado';
    const detalhes = [...this.jogam.values()].map((jogador) => {
      const dele = conta.porJogador.get(jogador.id) || null;
      const ganhou = this.pontosRodada.get(jogador.id) || 0;
      return {
        jogadorId: jogador.id,
        nickname: jogador.nickname,
        avatar: jogador.avatar,
        acertou: ganhou > 0,
        posicao: null,
        colocacao: false,
        ganhou,
        bonus: 0,
        ms: null,
        total: jogador.pontos,
        itens: [],
        necessarias: 1,
        eliminado: false,
        equipe: null,
        papel: null,
        maria: {
          // fora: entrou depois; parado: escrevia, mas nao escreveu nada.
          papel: !escrevem.includes(jogador.id) ? 'fora' : dele ? 'escreveu' : 'parado',
          lista: dele ? dele.lista : null,
          iguais: dele ? dele.iguais : null,
          noLugar: dele ? dele.noLugar : null,
          // Linha a linha, qual das `repetidas` esta ali (null: so ele escreveu).
          grupo: dele ? juntas.grupoDe(jogador.id) : null,
          confirmou: maria.travados.has(jogador.id)
        }
      };
    });
    const peso = (d) => ({ parado: 50, fora: 99 }[d.maria.papel] ?? -d.ganhou);
    detalhes.sort((a, b) => peso(a) - peso(b));

    const texto = conta.daMesa.length
      ? conta.daMesa.map((c, k) => `${k + 1}º ${c.texto}`).join(' · ')
      : 'ninguem escreveu nada';
    this.avisar(`O top 5 da mesa: ${texto}`, true);

    this.emitir('rodada:resultado', {
      rodada: this.rodada,
      titulo: 'O top 5 da mesa',
      resposta: texto,
      maria: {
        pergunta: maria.pergunta,
        daMesa: conta.daMesa,
        // O que mais de uma pessoa escreveu, e em que lugar coincidiu.
        repetidas: juntas.repetidas,
        pontosIgual: PONTOS_IGUAL_MARIA,
        pontosLugar: PONTOS_LUGAR_MARIA
      },
      listaCompleta: [],
      listaParcial: false,
      necessarias: 1,
      aceita: [],
      dificuldade: { valor: 0, nivel: 'sem conta', cor: '#6f6791' },
      detalhes,
      placar: this.placar(),
      duracaoMs: MS_RESULTADO_MARIA,
      acabou: this.acabouAPartida()
    });

    this.seguirOuTerminar(MS_RESULTADO_MARIA);
  }

  /* ---------------------------- Carta na manga ---------------------------- */

  /**
   * A rodada tem tres fases, todas dentro do estado 'pergunta':
   *
   *   vez   quem foi sorteado escolhe uma palavra e uma carta (60s)
   *   mesa  os outros recebem 3 cartas e escolhem a que combina (30s)
   *   voto  as cartas vao para a mesa embaralhadas e todos menos ele votam (30s)
   *
   * A mao de cada um vai so para ele, e de quem e cada carta da mesa so sai
   * no resultado.
   */
  perguntaCarta() {
    const quem = this.sortearDaVez(this.jaNarraram, this.ultimoNarrador);
    this.ultimoNarrador = quem.id;

    // Baralho no fim: volta tudo antes de dar as cartas, nunca no meio da rodada.
    if (CARTAS.length - this.cartasUsadas.size < MAO_DA_VEZ + MAO_DA_MESA * MAX_JOGADORES) this.cartasUsadas.clear();
    if (PALAVRAS_CARTA.length - this.palavrasUsadas.size < PALAVRAS_POR_VEZ) this.palavrasUsadas.clear();
    const livres = PALAVRAS_CARTA.filter((p) => !this.palavrasUsadas.has(p));
    const palavras = usos.embaralharPorUso(livres, (p) => 'palavra-carta:' + p).slice(0, PALAVRAS_POR_VEZ);
    for (const p of palavras) {
      this.palavrasUsadas.add(p);
      usos.registrar('palavra-carta:' + p);
    }

    this.carta = {
      fase: 'vez',
      narrador: quem.id,
      nickname: quem.nickname,
      avatar: quem.avatar,
      palavras,
      palavra: null,
      // Quem poe carta na mesa e vota: os outros que estavam na sala.
      mesa: new Set(),
      maos: new Map([[quem.id, tirarCartas(MAO_DA_VEZ, this.cartasUsadas)]]),
      // A escolha de cada um na fase: { carta, palavra }. Sem confirmar ela
      // ja vale, se o tempo acabar antes.
      escolhas: new Map(),
      travados: new Set(),
      // Na mesa, ja embaralhadas: { dono, carta }.
      cartas: [],
      votos: new Map()
    };
    return {
      id: `carta-na-manga:${this.rodada}`,
      pergunta: `${quem.nickname} esta escolhendo uma palavra e uma carta`,
      imagem: null,
      audio: null,
      letra: null,
      resposta: null,
      aceita: [],
      itens: [],
      necessarias: 1,
      fixo: true,
      categoria: CATEGORIA_CARTA,
      difBase: 0,
      dificuldade: 0
    };
  }

  /** O que a mesa toda sabe: quem esta na vez, a fase e a palavra, se ja saiu. */
  publicoCarta() {
    const c = this.carta;
    return {
      fase: c.fase,
      narrador: c.narrador,
      nickname: c.nickname,
      avatar: c.avatar,
      palavra: c.palavra,
      pontosAchar: PONTOS_ACHAR_CARTA,
      pontosVoto: PONTOS_VOTO_CARTA
    };
  }

  /** Quem a fase espera, entre os que continuam na sala. */
  esperadosCarta() {
    const c = this.carta;
    return (c.fase === 'vez' ? [c.narrador] : [...c.mesa]).filter((id) => this.jogam.has(id));
  }

  abrirCarta() {
    const c = this.carta;
    if (!this.jogam.has(c.narrador)) return this.cancelarRodada(`${c.nickname} saiu na vez de escolher`);
    c.mesa = new Set([...this.jogam.keys()].filter((id) => id !== c.narrador));
    if (c.mesa.size < MIN_JOGADORES_CARTA - 1) return this.cancelarRodada('faltou gente para votar');
    this.emitirPara(c.narrador, 'carta:mao', { fase: 'vez', palavras: c.palavras, cartas: c.maos.get(c.narrador) });
    this.agendar(() => this.abrirMesaCarta(), MS_VEZ_CARTA);
  }

  /** A palavra saiu: cada um dos outros recebe a mao dele. */
  abrirMesaCarta() {
    const c = this.carta;
    if (this.estado !== 'pergunta' || c.fase !== 'vez') return;
    // O tempo acabou sem escolha (ou com ela pela metade): a sorte completa,
    // para a rodada nao morrer por causa de um.
    const escolha = c.escolhas.get(c.narrador) || {};
    c.palavra = c.palavras[escolha.palavra ?? Math.floor(Math.random() * c.palavras.length)];
    c.fase = 'mesa';
    c.travados.clear();
    const mesa = this.esperadosCarta();
    this.emitir('carta:fase', { ...this.publicoCarta(), quem: mesa, total: mesa.length, duracaoMs: MS_MESA_CARTA });
    for (const id of mesa) {
      const mao = tirarCartas(MAO_DA_MESA, this.cartasUsadas);
      c.maos.set(id, mao);
      this.emitirPara(id, 'carta:mao', { fase: 'mesa', cartas: mao });
    }
    this.agendar(() => this.abrirVotoCarta(), MS_MESA_CARTA);
  }

  /** Todas as cartas na mesa, embaralhadas e sem dono. */
  abrirVotoCarta() {
    const c = this.carta;
    if (this.estado !== 'pergunta' || c.fase !== 'mesa') return;
    const votam = this.esperadosCarta();
    c.cartas = embaralhar([c.narrador, ...votam].map((dono) => {
      const mao = c.maos.get(dono);
      const escolha = c.escolhas.get(dono) || {};
      return { dono, carta: mao[escolha.carta ?? Math.floor(Math.random() * mao.length)] };
    }));
    c.fase = 'voto';
    c.travados.clear();
    this.emitir('carta:fase', {
      ...this.publicoCarta(),
      quem: votam,
      total: votam.length,
      cartas: c.cartas.map(({ carta }) => ({ imagem: carta.imagem, nome: carta.nome })),
      duracaoMs: MS_VOTO_CARTA
    });
    // Cada um sabe qual e a propria: nela nao da para votar.
    c.cartas.forEach(({ dono }, indice) => this.emitirPara(dono, 'carta:minha', { indice }));
    this.agendar(() => this.encerrarRodada(), MS_VOTO_CARTA);
  }

  /**
   * O clique de qualquer uma das fases. `final` confirma; sem ele e so a
   * marcacao, que vale se o tempo acabar antes. A fase vem junto: um clique
   * que chega atrasado nao pode virar voto na fase seguinte.
   */
  escolherCarta(socketId, { fase, carta, palavra, final } = {}) {
    if (!this.jogadores.has(socketId)) return { erro: 'Voce nao esta nesta sala.' };
    if (!this.ehCarta()) return { erro: 'Esta sala nao joga o Carta na manga.' };
    if (this.ehTela(socketId)) return { erro: 'Este aparelho e a tela do jogo presencial: ele nao joga.' };
    if (this.pausa) return { erro: 'O jogo esta pausado.' };
    const c = this.carta;
    if (this.estado !== 'pergunta' || !c) return { erro: 'Nao ha carta para escolher agora.' };
    if (fase !== c.fase) return { erro: 'Essa escolha ja fechou.' };
    if (!this.esperadosCarta().includes(socketId)) {
      return { erro: c.narrador === socketId ? 'Agora e com os outros.' : 'Espere a sua vez de escolher.' };
    }
    if (c.travados.has(socketId)) return { erro: 'Voce ja confirmou.' };

    const vale = (n, tamanho) => Number.isInteger(n) && n >= 0 && n < tamanho;
    const opcoes = c.fase === 'voto' ? c.cartas : c.maos.get(socketId);
    const temCarta = vale(carta, opcoes.length);
    const temPalavra = c.fase === 'vez' && vale(palavra, c.palavras.length);
    if (c.fase === 'voto' && temCarta && c.cartas[carta].dono === socketId) {
      return { erro: 'Essa carta e sua: vote em outra.' };
    }
    if (final && !temCarta) return { erro: 'Escolha uma carta.' };
    if (final && c.fase === 'vez' && !temPalavra) return { erro: 'Escolha uma palavra.' };

    if (c.fase === 'voto') {
      if (temCarta) c.votos.set(socketId, carta);
    } else {
      const antes = c.escolhas.get(socketId) || {};
      c.escolhas.set(socketId, {
        carta: temCarta ? carta : antes.carta,
        palavra: temPalavra ? palavra : antes.palavra
      });
    }
    if (!final) return { ok: true, travou: false };

    c.travados.add(socketId);
    const esperados = this.esperadosCarta();
    this.emitir('carta:escolheu', {
      fase: c.fase,
      jogadorId: socketId,
      quantos: esperados.filter((id) => c.travados.has(id)).length,
      total: esperados.length
    });
    this.fecharFaseCarta();
    return { ok: true, travou: true };
  }

  /** Todo mundo que a fase esperava ja confirmou: ela fecha sem o relogio. */
  fecharFaseCarta() {
    const c = this.carta;
    // Na vez de escolher so ha uma pessoa: fora do ar ou nao, a fase e dela.
    const faltam = this.esperadosCarta()
      .filter((id) => !c.travados.has(id) && (c.fase === 'vez' || this.esperaPor(id)));
    if (faltam.length) return;
    const seguir = {
      vez: () => this.abrirMesaCarta(),
      mesa: () => this.abrirVotoCarta(),
      voto: () => this.encerrarRodada()
    }[c.fase];
    this.agendar(seguir, MS_TODOS_TRAVARAM);
  }

  /** Alguem saiu com a rodada no ar. */
  saiuDaCarta(socketId, jogador) {
    const c = this.carta;
    if (socketId === c.narrador) {
      // Depois de confirmar, a palavra e a carta dele continuam valendo.
      if (c.fase === 'vez' && !c.travados.has(socketId)) {
        this.cancelarRodada(`${jogador.nickname} saiu antes de escolher`);
      }
      return;
    }
    if (!c.mesa.has(socketId)) return;
    const sobram = [...c.mesa].filter((id) => this.jogam.has(id)).length;
    // Com as cartas na mesa, um votante so ja basta: ha entre o que escolher.
    if (sobram < (c.fase === 'voto' ? 1 : MIN_JOGADORES_CARTA - 1)) {
      this.cancelarRodada('nao sobrou gente para votar');
    } else if (c.fase !== 'vez') {
      this.fecharFaseCarta();
    }
  }

  /**
   * Fim da rodada: quem achou a carta de quem estava na vez leva 2, e o dono
   * de cada carta leva 1 por voto nela. Quem nao votou so nao acha.
   */
  encerrarCarta() {
    this.limparTemporizador();
    const c = this.carta;
    // Encerrada antes do voto: nao ha o que contar.
    if (c.fase !== 'voto') return this.cancelarRodada('a rodada acabou antes da votacao');

    const conta = new Map([...this.jogam.keys()].map((id) => [id, { achou: false, votos: 0 }]));
    const quemVotou = c.cartas.map(() => []);
    for (const [id, indice] of c.votos) {
      if (!this.jogam.has(id)) continue;   // o voto de quem saiu vai junto
      quemVotou[indice].push(id);
      const dono = c.cartas[indice].dono;
      if (dono === c.narrador) conta.get(id).achou = true;
      if (conta.has(dono)) conta.get(dono).votos += 1;
    }
    for (const [id, { achou, votos }] of conta) {
      const soma = (achou ? PONTOS_ACHAR_CARTA : 0) + votos * PONTOS_VOTO_CARTA;
      // Na Bagunca a rodada segue o teto de 10 dos outros modos.
      const pontos = this.ehBagunca() ? Math.min(soma, PONTOS_MAX_RODADA) : soma;
      if (!pontos) continue;
      const jogador = this.jogadores.get(id);
      jogador.pontos += pontos;
      jogador.acertos += 1;
      this.pontosRodada.set(id, pontos);
    }
    // A rodada nao entra no perfil (nao e pergunta de categoria nenhuma),
    // mas a conta de acertos anotados segue em dia.
    for (const j of this.jogam.values()) j.acertosAnotados = j.acertos;

    this.estado = 'resultado';
    const detalhes = [...this.jogam.values()].map((jogador) => {
      const dele = conta.get(jogador.id);
      const ganhou = this.pontosRodada.get(jogador.id) || 0;
      return {
        jogadorId: jogador.id,
        nickname: jogador.nickname,
        avatar: jogador.avatar,
        acertou: ganhou > 0,
        posicao: null,
        colocacao: false,
        ganhou,
        bonus: 0,
        ms: null,
        total: jogador.pontos,
        itens: [],
        necessarias: 1,
        eliminado: false,
        equipe: null,
        papel: null,
        carta: {
          papel: jogador.id === c.narrador ? 'vez' : c.mesa.has(jogador.id) ? 'mesa' : 'fora',
          achou: dele.achou,
          votos: dele.votos,
          votou: c.votos.has(jogador.id)
        }
      };
    });
    detalhes.sort((a, b) => b.ganhou - a.ganhou);

    const pessoa = (id) => {
      const j = this.jogadores.get(id);
      return j ? { id, nickname: j.nickname, avatar: j.avatar } : null;
    };
    const certa = c.cartas.findIndex((x) => x.dono === c.narrador);
    const texto = `${c.palavra}: ${c.cartas[certa].carta.nome}`;
    this.avisar(`A carta de ${c.nickname} era ${c.cartas[certa].carta.nome} (${c.palavra}).`, true);

    this.emitir('rodada:resultado', {
      rodada: this.rodada,
      titulo: `A carta de ${c.nickname}`,
      resposta: texto,
      carta: {
        ...this.publicoCarta(),
        certa,
        cartas: c.cartas.map(({ dono, carta }, k) => ({
          imagem: carta.imagem,
          nome: carta.nome,
          dono: pessoa(dono) || (dono === c.narrador ? { id: dono, nickname: c.nickname, avatar: c.avatar } : null),
          votos: quemVotou[k].map(pessoa)
        }))
      },
      listaCompleta: [],
      listaParcial: false,
      necessarias: 1,
      aceita: [],
      dificuldade: { valor: 0, nivel: 'sem conta', cor: '#6f6791' },
      detalhes,
      placar: this.placar(),
      duracaoMs: MS_RESULTADO_CARTA,
      acabou: this.acabouAPartida()
    });

    this.seguirOuTerminar(MS_RESULTADO_CARTA);
  }

  /* ----------------------------- Senso Comum ----------------------------- */

  /** Uma pergunta com gente bastante que ainda nao saiu na partida. */
  perguntaSenso() {
    const prontas = senso.prontas();
    let livres = prontas.filter((p) => !this.sensosUsados.has(p));
    if (!livres.length) {
      this.sensosUsados.clear();
      livres = prontas;
    }
    // Rodizio entre partidas: sai uma das que sairam menos vezes. O id e o
    // mesmo do Maria vai com as outras: a pergunta vista la tambem conta.
    const pergunta = usos.sortear(livres, (t) => 'top:' + t);
    this.sensosUsados.add(pergunta);
    this.senso = {
      pergunta,
      quadro: senso.quadroDaPergunta(pergunta),
      pessoas: senso.pessoasDe(pergunta),
      reveladas: new Map(),   // indice no quadro -> quem acertou primeiro
      vez: new Set(),         // quem chuta agora
      chutes: new Map(),      // o chute de cada um nesta vez
      acertosPor: new Map(),  // quantas respostas cada um acertou na rodada
      aberta: false,
      numero: 0
    };
    return {
      id: `senso:${pergunta}`,
      pergunta,
      imagem: null,
      audio: null,
      letra: null,
      resposta: null,
      aceita: [],
      itens: [],
      necessarias: 1,
      fixo: true,
      categoria: CATEGORIA_SENSO,
      difBase: 0,
      dificuldade: 0
    };
  }

  publicoSenso() {
    const { quadro, pessoas } = this.senso;
    return {
      linhas: Math.min(QUADRO_SENSO, quadro.length),
      outras: Math.max(0, quadro.length - QUADRO_SENSO),
      pessoas,
      reveladas: this.reveladasSenso()
    };
  }

  /** O que ja abriu no quadro: { indice, texto, porcento, pontos }. */
  reveladasSenso(todas = false) {
    const { quadro, reveladas } = this.senso;
    return quadro
      .map((r, indice) => ({ indice, texto: r.texto, porcento: r.porcento, pontos: r.pontos,
        acertou: reveladas.get(indice) || null }))
      .filter((r) => todas || reveladas.has(r.indice));
  }

  /** Abre uma vez de chutar para quem ainda esta na rodada. */
  abrirVezSenso(quem) {
    const s = this.senso;
    if (this.estado !== 'pergunta' || !s) return;
    s.numero += 1;
    s.vez = new Set([...quem].filter((id) => this.jogam.has(id)));
    s.chutes = new Map();
    s.aberta = true;
    const duracaoMs = (s.numero === 1 ? MS_PRIMEIRO_CHUTE_SENSO : MS_CHUTE_SENSO) + this.folgaPresencial();
    this.inicioPergunta = Date.now();
    this.duracaoPerguntaMs = duracaoMs;
    this.emitir('senso:vez', { numero: s.numero, vez: [...s.vez], duracaoMs });
    this.agendar(() => this.fecharVezSenso(), duracaoMs);
  }

  /** Um chute: fica escondido, e da para trocar enquanto a vez estiver aberta. */
  chutarSenso(socketId, limpo) {
    const s = this.senso;
    if (!s || this.estado !== 'pergunta') return { erro: 'Nao ha quadro aberto agora.' };
    if (!s.vez.has(socketId)) {
      return { erro: s.numero > 1 ? 'Voce saiu desta rodada. O chat volta no resultado.' : 'Voce entra na proxima rodada.' };
    }
    if (!s.aberta) return { erro: 'Espere a proxima vez de chutar.' };
    const trocou = s.chutes.has(socketId);
    s.chutes.set(socketId, limpo);
    this.emitir('senso:chutou', { jogadorId: socketId, quantos: s.chutes.size, total: s.vez.size });
    this.fecharSeTodosChutaram();
    return { veredito: 'palpite', texto: limpo, trocou };
  }

  /** Todo mundo da vez ja chutou (ou saiu): nao ha por que esperar o relogio. */
  fecharSeTodosChutaram() {
    const s = this.senso;
    if (!s || !s.aberta || this.estado !== 'pergunta') return false;
    const faltam = [...s.vez].filter((id) => !s.chutes.has(id));
    // So sobrou gente fora do ar na vez: o relogio da a ela o tempo de voltar.
    if (faltam.some((id) => this.esperaPor(id)) || (faltam.length && faltam.length === s.vez.size)) return false;
    this.agendar(() => this.fecharVezSenso(), MS_TODOS_TRAVARAM);
    return true;
  }

  /**
   * Fecha a vez: os chutes abrem todos juntos. Cada acerto leva os pontos da
   * resposta — duas pessoas no mesmo chute levam os dois. Resposta que ja
   * tinha aberto numa vez anterior conta como erro. Quem acertou a resposta
   * mais alta desta vez continua; o resto sai.
   */
  fecharVezSenso() {
    const s = this.senso;
    if (!s || !s.aberta || this.estado !== 'pergunta') return;
    s.aberta = false;
    const jaAbertas = new Set(s.reveladas.keys());

    const chutes = [];
    for (const id of s.vez) {
      const jogador = this.jogadores.get(id);
      if (!jogador) continue;
      const texto = s.chutes.get(id) || '';
      const indice = senso.respostaDoChute(s.quadro, texto);
      const repetida = indice >= 0 && jaAbertas.has(indice);
      const acertou = indice >= 0 && !repetida;
      const pontos = acertou ? s.quadro[indice].pontos : 0;
      if (acertou) {
        jogador.pontos += pontos;
        if (!this.pontosRodada.has(id)) jogador.acertos += 1;
        this.pontosRodada.set(id, (this.pontosRodada.get(id) || 0) + pontos);
        if (!s.reveladas.has(indice)) s.reveladas.set(indice, jogador.nickname);
        s.acertosPor.set(id, (s.acertosPor.get(id) || 0) + 1);
      }
      chutes.push({
        jogadorId: id, nickname: jogador.nickname, avatar: jogador.avatar,
        texto, indice: acertou ? indice : null, acertou, pontos,
        motivo: acertou ? null : !texto ? 'nao chutou' : repetida ? 'ja tinha saido' : 'nao esta no quadro'
      });
    }

    // Continua quem acertou a mais alta (o indice mais baixo do quadro).
    const acertos = chutes.filter((c) => c.acertou);
    const melhor = acertos.length ? Math.min(...acertos.map((c) => c.indice)) : null;
    const continuam = acertos.filter((c) => c.indice === melhor).map((c) => c.jogadorId);
    const fechou = s.reveladas.size >= s.quadro.length;
    const fim = !continuam.length || fechou;

    this.emitir('senso:revelacao', {
      numero: s.numero,
      chutes,
      reveladas: this.reveladasSenso(),
      continuam,
      fim,
      duracaoMs: MS_REVELA_SENSO,
      placar: this.placar()
    });

    if (fim) this.agendar(() => this.encerrarRodada(), MS_REVELA_SENSO);
    else this.agendar(() => this.abrirVezSenso(continuam), MS_REVELA_SENSO);
  }

  /** Fim da rodada: o quadro abre inteiro. */
  encerrarSenso() {
    this.limparTemporizador();
    const s = this.senso;
    this.estado = 'resultado';
    for (const j of this.jogam.values()) j.acertosAnotados = j.acertos;

    const detalhes = [...this.jogam.values()].map((jogador) => {
      const ganhou = this.pontosRodada.get(jogador.id) || 0;
      return {
        jogadorId: jogador.id,
        nickname: jogador.nickname,
        avatar: jogador.avatar,
        acertou: ganhou > 0,
        posicao: null,
        colocacao: false,
        ganhou,
        bonus: 0,
        ms: null,
        total: jogador.pontos,
        itens: [],
        necessarias: 1,
        eliminado: false,
        equipe: null,
        papel: null,
        senso: { acertos: s.acertosPor.get(jogador.id) || 0 }
      };
    });
    detalhes.sort((a, b) => b.ganhou - a.ganhou);

    const quadro = this.reveladasSenso(true);
    const texto = quadro.slice(0, ITENS_MARIA).map((r) => `${r.texto} ${r.porcento}%`).join(' · ');
    this.avisar(`O senso comum: ${texto}`, true);

    this.emitir('rodada:resultado', {
      rodada: this.rodada,
      titulo: `O senso comum (${s.pessoas} pessoas)`,
      resposta: texto,
      senso: { pergunta: s.pergunta, pessoas: s.pessoas, quadro, linhas: QUADRO_SENSO },
      listaCompleta: [],
      listaParcial: false,
      necessarias: 1,
      aceita: [],
      dificuldade: { valor: 0, nivel: 'sem conta', cor: '#6f6791' },
      detalhes,
      placar: this.placar(),
      duracaoMs: MS_RESULTADO_SENSO,
      acabou: this.acabouAPartida()
    });

    this.seguirOuTerminar(MS_RESULTADO_SENSO);
  }

  /** Uma pergunta comum: uma resposta só. */
  perguntaSimples() {
    let bruta = this.ehBagunca() && this.ehMusical() ? this.sacarMusica() : this.sacarDaFila();
    let opcoes = this.opcoesDe(bruta);
    // Alternativas: pergunta sem tres erradas possiveis da a vez para a
    // seguinte (no banco de hoje nao acontece; testes/alternativas.test.js).
    // E na Bagunca, a pergunta que so serve com alternativas nao cai numa
    // rodada de outro modo (Dando dicas, Leilao...).
    const naoServe = () => (this.ehAlternativas() ? !opcoes : Boolean(bruta.soAlternativas));
    for (let tentativa = 0; naoServe() && tentativa < 8; tentativa++) {
      bruta = this.sacarDaFila();
      opcoes = this.opcoesDe(bruta);
    }
    const id = idDaPergunta(bruta.categoria, bruta);
    const difBase = bruta.dif ?? 40;

    return {
      id,
      pergunta: bruta.pergunta,
      imagem: bruta.imagem || null,
      audio: bruta.audio || null,
      // O ponto da musica e da sala, nao de cada navegador: todo mundo ouve o
      // mesmo pedaco, e na corrida isso e o minimo de justica.
      audioInicio: bruta.audio ? sortearInicio(bruta.audio, this.limiteMusicaMs()) : null,
      opcoes: opcoes ? opcoes.opcoes : null,
      opcaoCerta: opcoes ? opcoes.certa : null,
      // Aceita string ou lista; para a tela vai sempre lista de linhas.
      letra: bruta.letra
        ? (Array.isArray(bruta.letra) ? bruta.letra : [bruta.letra])
        : null,
      resposta: bruta.resposta,
      aceita: bruta.aceita || [],
      itens: [{ oficial: bruta.resposta, variantes: bruta.aceita || [] }],
      // Filme de saga: os nomes da saga, que valem metade (ver BONUS_FILME_DA_SAGA).
      saga: bruta.saga ? [].concat(bruta.saga) : null,
      necessarias: 1,
      fixo: true,
      // Musica mostra o estilo dela (Sertanejo, Funk...) no lugar de "Ouvir musicas".
      categoria: (bruta.categoria === 'ouvir' && categoriaDoEstilo(bruta.audio))
        || CATEGORIAS.find((c) => c.id === bruta.categoria),
      difBase,
      dificuldade: dificuldade.dificuldadeDe(id, difBase)
    };
  }

  /**
   * As quatro opcoes da pergunta, ou null nos modos de digitar. A musica que
   * pede o nome ou quem canta leva erradas do mesmo estilo (montarOpcoes); o
   * resto sai de alternativas.js.
   */
  opcoesDe(bruta) {
    if (this.ehQualMusica()) return montarOpcoes(bruta);
    if (!this.ehAlternativas()) return null;
    return tipoMusical(bruta) ? montarOpcoes(bruta) : montarAlternativas(bruta.categoria, bruta);
  }

  /**
   * Modo Escalada: a rodada N pede N respostas.
   * A rodada 1 é uma pergunta comum; da 2 em diante vem uma lista.
   */
  perguntaEscalada(necessarias) {
    if (necessarias <= 1) return this.perguntaSimples();

    const candidatas = paraRodada(necessarias, this.ultimoTema);
    // Sem lista do tamanho certo (rodadas muito altas), a escalada trava no
    // maior tamanho disponível em vez de quebrar a partida.
    if (candidatas.length === 0) {
      for (let n = necessarias - 1; n >= 2; n--) {
        const menores = paraRodada(n, this.ultimoTema);
        if (menores.length) return this.montarListaEscalada(menores, n);
      }
      return this.perguntaSimples();
    }

    return this.montarListaEscalada(candidatas, necessarias);
  }

  /**
   * Escalada da Bagunca: uma lista grande, sem numero de respostas. Pede a
   * lista inteira — ninguem fecha, e a rodada acaba no relogio de 30s.
   */
  perguntaEscaladaLivre() {
    const semFixas = (lista) => !lista.fixo;
    let candidatas = paraRodada(MIN_ITENS_ESCALADA_LIVRE, this.ultimoTema).filter(semFixas);
    if (candidatas.length === 0) candidatas = paraRodada(MIN_ITENS_ESCALADA_LIVRE).filter(semFixas);
    if (candidatas.length === 0) return this.perguntaEscalada(2);

    const pergunta = this.montarListaEscalada(candidatas, MIN_ITENS_ESCALADA_LIVRE);
    pergunta.pergunta = pergunta.pergunta.replace(/^Cite \d+ /, 'Cite o maximo de ');
    pergunta.necessarias = pergunta.itens.length;
    pergunta.livre = true;
    pergunta.categoria = { id: 'escalada', nome: 'Sem limite · 30s', icone: '🧗', cor: '#f59e0b' };
    return pergunta;
  }

  montarListaEscalada(candidatas, necessarias) {
    // Tira do bolo as listas que já caíram nesta partida. Se não sobrar nada,
    // repetir é melhor do que travar a rodada.
    const novas = candidatas.filter((l) => !this.listasUsadas.has(l.pergunta));
    const bolo = novas.length ? novas : candidatas;

    // Rodizio entre partidas: a lista que ja saiu mais vezes perde peso. As
    // fatias "com a letra X" de uma mesma fonte contam juntas, para "paises
    // com B" nao vir logo depois de "paises com C" em outra partida.
    const lista = usos.embaralharPorUso(bolo, idDeLista)[0];
    this.listasUsadas.add(lista.pergunta);
    usos.registrar(idDeLista(lista));
    const enunciado = lista.pergunta.replace('{n}', String(necessarias));
    this.ultimoTema = lista.tema || null;
    const id = dificuldade.idDe('escalada', enunciado, String(necessarias));
    const difBase = lista.dif ?? 45;

    return {
      id,
      pergunta: enunciado,
      imagem: null,
      letra: null,
      audio: null,
      resposta: null,
      aceita: [],
      itens: lista.respostas.map(itemDe),
      necessarias,
      fixo: Boolean(lista.fixo),
      categoria: { id: 'escalada', nome: `${necessarias} respostas`, icone: '🧗', cor: '#f59e0b' },
      // O assunto da lista, para a insignia do Carrossel.
      categoriaInsignia: categoriaDoTema(lista.tema),
      difBase,
      dificuldade: dificuldade.dificuldadeDe(id, difBase)
    };
  }

  /**
   * Carrossel: as voltas nao tem fim, entao a lista precisa ser grande — a
   * rodada so acaba antes de sobrar um se as respostas acabarem.
   */
  perguntaCarrossel() {
    if (this.ehAlfa()) return this.perguntaAlfa();
    const precisa = Math.max(MIN_ITENS_CARROSSEL, this.jogam.size * 4);

    let candidatas = paraRodada(precisa, this.ultimoTema);
    let tamanho = precisa;
    // Sem lista tão grande, encolhe o pedido em vez de quebrar a rodada.
    for (let n = precisa - 1; candidatas.length === 0 && n >= 2; n--) {
      candidatas = paraRodada(n, this.ultimoTema);
      tamanho = n;
    }
    if (candidatas.length === 0) return this.perguntaSimples();

    const pergunta = this.montarListaEscalada(candidatas, tamanho);

    // O número no enunciado é o total da rodada inteira, não o que cabe a
    // cada um. "Cite 14 frutas" fazia parecer que a pessoa tinha que lembrar
    // catorze na sua vez, quando o que ela deve é uma.
    pergunta.pergunta = pergunta.pergunta.replace(/^Cite \d+ /, 'Cite ');

    // No carrossel ninguém precisa completar a lista sozinho: o que vale é
    // ter uma resposta na sua vez.
    pergunta.categoria = { id: 'carrossel', nome: 'Ate sobrar um', icone: '🎠', cor: '#f59e0b' };
    return pergunta;
  }

  /**
   * Carrossel alfabetizado: uma lista que tem resposta em quase toda letra
   * (ver LISTAS_ALFABETO). Cada item guarda as letras que cobre — a de cada
   * forma que ele aceita —, e a rodada guarda as letras que tem resposta:
   * as outras ja nascem riscadas no quadro.
   */
  perguntaAlfa() {
    const pergunta = this.montarListaEscalada(paraAlfabeto(this.ultimoTema), MIN_ITENS_CARROSSEL);
    pergunta.pergunta = pergunta.pergunta.replace(/^Cite \d+ /, 'Cite ');
    pergunta.letrasDosItens = pergunta.itens.map((item) => letrasDoItem([item.oficial, ...item.variantes]));
    pergunta.letrasComResposta = new Set(pergunta.letrasDosItens.flatMap((letras) => [...letras]));
    pergunta.categoria = { id: 'carrossel-alfa', nome: 'Uma letra cada', icone: '🔤', cor: '#f59e0b' };
    return pergunta;
  }

  /**
   * Presente Grego: uma lista grande e sem número no enunciado.
   *
   * Quantas respostas a rodada pede é justamente o que o leilão decide, então
   * "Cite 15 paises da Africa" vira "Cite paises da Africa".
   */
  perguntaPresente() {
    const semFixas = (lista) => !lista.fixo;
    let candidatas = paraRodada(MIN_ITENS_PRESENTE, this.ultimoTema).filter(semFixas);
    if (candidatas.length === 0) candidatas = paraRodada(MIN_ITENS_PRESENTE).filter(semFixas);
    if (candidatas.length === 0) return this.perguntaSimples();

    const pergunta = this.montarListaEscalada(candidatas, MIN_ITENS_PRESENTE);
    pergunta.pergunta = pergunta.pergunta.replace(/^Cite \d+ /, 'Cite ');
    pergunta.categoria = { id: 'presente-grego', nome: 'Leilao', icone: '🎁', cor: '#f59e0b' };
    return pergunta;
  }

  /**
   * Dando dicas: a palavra secreta da rodada.
   *
   * Sai do mesmo banco das outras rodadas, mas o que interessa e a RESPOSTA e
   * nao o enunciado: "Quem ganhou a Copa de 2002?" vira a palavra `Brasil`, e
   * o enunciado e jogado fora. Nem toda resposta serve de alvo — numero puro e
   * frase comprida nao se explicam em palavras soltas —, entao o sorteio
   * insiste algumas vezes antes de cair no banco do Veni, que e feito so de
   * palavras adivinhaveis.
   */
  perguntaDica() {
    let escolhida = this.perguntaSimples();
    for (let tentativa = 1; tentativa < 8 && !serveDeAlvo(escolhida.resposta); tentativa++) {
      escolhida = this.perguntaSimples();
    }
    if (!serveDeAlvo(escolhida.resposta)) escolhida = this.perguntaVeni();

    return {
      ...escolhida,
      // O enunciado publico nao diz nada: quem adivinha so tem as dicas.
      pergunta: 'Adivinhe a palavra pelas dicas do seu parceiro.',
      // A palavra em si sai daqui para quem leiloa, um a um, e nunca para a sala.
      segredo: escolhida.resposta,
      imagem: null,
      audio: null,
      letra: null,
      dicas: null,
      necessarias: 1,
      fixo: true,
      // A categoria de verdade tambem fica escondida: sabendo que e Geografia,
      // metade do trabalho da dica ja estaria feito.
      categoria: { id: 'dando-dicas', nome: 'Dando dicas', icone: '💡', cor: '#38bdf8' }
    };
  }

  /** Monta a fila de vezes do carrossel para a rodada que vai começar. */
  prepararCarrossel() {
    const ids = [...this.jogam.keys()];
    // A cada rodada o começo anda um lugar, senão o primeiro joga sempre com
    // a lista inteira livre e o último sempre com as sobras.
    const giro = (this.rodada - 1) % Math.max(1, ids.length);
    this.ordem = ids.slice(giro).concat(ids.slice(0, giro));
    this.vivos = new Set(this.ordem);
    this.vez = 0;
    this.primeiraVez = true;
    // Sem numero de voltas: gira ate sobrar um.
    this.voltasAlvo = null;
    this.voltasFeitas = 0;
    // Quem saiu, na ordem: a colocacao da rodada e esta lista ao contrario.
    this.eliminados = [];
    // Alfabetizado: o quadro comeca com todas as letras livres.
    this.letrasUsadas.clear();
  }

  /**
   * A rodada "do modo", para os modos que crescem a cada rodada. Fora da
   * Bagunca e a rodada da partida; nela, quantas vezes o modo ja saiu no
   * sorteio — o Carrossel continua de onde parou, em vez de pular para a
   * altura da partida.
   */
  rodadaDoModo() {
    return this.ehBagunca() ? (this.bagunca.vezes[this.modo] || 1) : this.rodada;
  }

  /* ------------------------------ Bagunca ------------------------------ */

  /** Quantas perguntas do Modo Tempo entre um sorteio e outro. */
  perguntasAteSorteio() {
    const n = this.config.perguntasAteSorteio;
    return PERGUNTAS_ATE_SORTEIO.includes(n) ? n : PERGUNTAS_ATE_SORTEIO_PADRAO;
  }

  /** Quanto tempo a tela do sorteio fica no ar: a roleta e a regra do modo. */
  msSorteio() {
    const s = this.config.segundosSorteio;
    return (SEGUNDOS_SORTEIO.includes(s) ? s : SEGUNDOS_SORTEIO_PADRAO) * 1000;
  }

  /**
   * Os modos marcados que cabem na sala agora. Modo de equipe precisa de
   * duas equipes de dois; o Leilao Geral, de alguem para cobrir o lance.
   */
  modosQueCabem() {
    const gente = this.jogam.size;
    const marcados = this.config.modosBagunca || MODOS_SORTEAVEIS;
    // Sem Modo Tempo no meio (0 perguntas ate o sorteio), ele entra na roleta
    // como mais um modo — senao sumiria da partida.
    // No competitivo o Modo Tempo pode ter sido banido: ai ele nao entra.
    const roleta = this.perguntasAteSorteio() === 0 && !this.config.semTempo ? [...marcados, 'tempo'] : marcados;
    return roleta.filter((id) => {
      const modo = MODOS.find((m) => m.id === id);
      if (!modo) return false;
      if (modo.equipes) return gente >= MIN_JOGADORES_EQUIPES;
      // Sozinho nao tem leilao, nem quem adivinhe o ranking de ninguem, nem
      // com quem pensar igual.
      if (id === 'leilao-geral' || id === 'eu-te-conheco' || id === 'maria') return gente >= 2;
      if (modo.minJogadores) return gente >= modo.minJogadores;
      return true;
    });
  }

  /**
   * Bagunca: de que modo e a proxima rodada.
   *
   * Entre um sorteio e outro a sala joga o Modo Tempo, quantas perguntas o
   * lider escolheu. Fechou a conta, a roleta gira e a rodada seguinte e do
   * modo sorteado — depois volta o Modo Tempo e a conta recomeca.
   */
  rodadaDaBagunca() {
    if (this.bagunca.desdeSorteio < this.perguntasAteSorteio()) {
      this.bagunca.desdeSorteio += 1;
      this.modoAtual = 'tempo';
      return this.comecarRodada();
    }
    this.bagunca.desdeSorteio = 0;
    this.sortearModo();
  }

  /**
   * A roleta: um modo entre os marcados que cabem na sala agora.
   *
   * O ultimo sorteado espera a vez, para a Bagunca nao repetir o modo duas
   * vezes seguidas. Caiu modo de leilao, as equipes saem junto, e a tela do
   * sorteio ja mostra quem joga com quem.
   */
  sortearModo() {
    const cabem = this.modosQueCabem();
    if (!cabem.length) {
      this.avisar(`Nenhum modo do sorteio cabe numa sala de ${this.jogam.size}. Segue o Modo Tempo.`, true);
      this.modoAtual = 'tempo';
      return this.comecarRodada();
    }

    const outros = cabem.filter((id) => id !== this.bagunca.ultimo);
    const bolo = outros.length ? outros : cabem;
    const id = bolo[Math.floor(Math.random() * bolo.length)];

    this.modoAtual = id;
    this.bagunca.ultimo = id;
    this.bagunca.vezes[id] = (this.bagunca.vezes[id] || 0) + 1;
    if (this.ehLeilao()) this.sortearEquipes();

    const cara = (m) => ({ id: m.id, nome: m.nome, icone: m.icone });
    const modo = MODOS.find((m) => m.id === id);

    // Qual e a musica nao tem regra para ler: ouviu, clicou. Entra direto na
    // tela da categoria, como o Modo Tempo, com o estilo da musica.
    if (this.ehQualMusica()) {
      this.avisar(`Sorteio da Bagunca: ${modo.icone} ${modo.nome}!`, true);
      return this.comecarRodada();
    }

    this.estado = 'sorteio';
    this.emitir('bagunca:sorteio', {
      rodada: this.rodada + 1,
      modo: { ...cara(modo), descricao: modo.descricao },
      // O que a roleta mostra girando: so o que podia ter saido.
      roleta: cabem.map((m) => cara(MODOS.find((x) => x.id === m))),
      equipes: this.temEquipes()
        ? this.equipes.filter((e) => e.jogadores.length).map((e) => ({
            nome: e.nome,
            icone: e.icone,
            cor: e.cor,
            jogadores: e.jogadores.map((j) => (this.jogadores.get(j) || {}).nickname).filter(Boolean)
          }))
        : null,
      duracaoMs: this.msSorteio(),
      placar: this.placar()
    });
    this.avisar(`Sorteio da Bagunca: ${modo.icone} ${modo.nome}!`, true);

    // Modo que ainda nao tinha saido na partida: com a opcao ligada, a sala
    // para assim que a roleta para, e so segue quando o lider continuar.
    const ms = this.msSorteio();
    if (this.config.pausarModoNovo && this.bagunca.vezes[id] === 1) {
      this.agendar(() => {
        this.agendar(() => this.comecarRodada(), Math.max(0, ms - MS_ROLETA));
        this.pausarRelogios('Bagunca', { ...cara(modo), descricao: modo.descricao });
        this.avisar(`Modo novo na partida: ${modo.icone} ${modo.nome}. O jogo segue quando o lider continuar.`, true);
      }, Math.min(MS_ROLETA, ms));
      return;
    }
    this.agendar(() => this.comecarRodada(), ms);
  }

  /** Na Bagunca, o que a tela da categoria conta: o modo, ou quanto falta para o sorteio. */
  progressoDaBagunca() {
    if (!this.ehBagunca()) return null;
    // Recheio e o Modo Tempo que conta para o sorteio; o que entrou porque
    // nenhum modo cabia na sala nao conta.
    const recheio = this.modo === 'tempo' && this.bagunca.desdeSorteio > 0;
    return { pergunta: recheio ? this.bagunca.desdeSorteio : null, de: this.perguntasAteSorteio() };
  }

  proximaRodada() {
    // Bagunca: antes da rodada, o modo dela — o Modo Tempo ou um sorteio.
    if (this.ehBagunca()) return this.rodadaDaBagunca();
    this.comecarRodada();
  }

  comecarRodada() {
    // Leilao sem dois lados não tem como acontecer.
    if (this.ehLeilao() && this.equipesAtivas().length < 2) {
      // Na Bagunca a sala encolheu entre o sorteio e a rodada: o modo
      // sorteado fica para outra vez, e a partida segue.
      if (this.ehBagunca()) {
        this.avisar('A sala encolheu e o modo sorteado nao cabe mais. Segue o Modo Tempo.', true);
        this.modoAtual = 'tempo';
      } else {
        this.avisar(this.ehLeilaoGeral()
          ? 'Nao sobraram dois jogadores para o leilao. Fim de jogo.'
          : 'Nao sobraram duas equipes completas. Fim de jogo.', true);
        return this.terminar();
      }
    }

    // Eu te conheço sem ninguem para adivinhar nao tem rodada.
    if (this.ehEuTeConheco() && this.jogam.size < 2) {
      // Na Bagunca a sala encolheu entre o sorteio e a rodada: segue o Modo Tempo.
      if (this.ehBagunca()) {
        this.avisar('A sala encolheu e o Eu te conheço nao cabe mais. Segue o Modo Tempo.', true);
        this.modoAtual = 'tempo';
      } else {
        this.avisar('Nao sobraram dois jogadores: alguem rankeia e alguem adivinha. Fim de jogo.', true);
        return this.terminar();
      }
    }
    // Maria vai com as outras sozinho nao tem com quem pensar igual.
    if (this.ehMaria() && this.jogam.size < 2) {
      // Na Bagunca a sala encolheu entre o sorteio e a rodada: segue o Modo Tempo.
      if (this.ehBagunca()) {
        this.avisar('A sala encolheu e o Maria vai com as outras nao cabe mais. Segue o Modo Tempo.', true);
        this.modoAtual = 'tempo';
      } else {
        this.avisar('Nao sobraram dois jogadores: o ponto e pensar igual a alguem. Fim de jogo.', true);
        return this.terminar();
      }
    }

    // Carta na manga: com dois so sobraria uma carta para votar.
    if (this.ehCarta() && this.jogam.size < MIN_JOGADORES_CARTA) {
      if (this.ehBagunca()) {
        this.avisar('A sala encolheu e o Carta na manga nao cabe mais. Segue o Modo Tempo.', true);
        this.modoAtual = 'tempo';
      } else {
        this.avisar(`Nao sobraram ${MIN_JOGADORES_CARTA} jogadores para o Carta na manga. Fim de jogo.`, true);
        return this.terminar();
      }
    }

    // Quem chegou com a rodada no ar ficou de fora dela; entre uma rodada e
    // outra da para encaixar sem trocar papel de ninguem no meio do caminho.
    for (const id of this.semEquipe()) this.encaixarNaEquipe(id);

    this.rodada += 1;

    if (this.ehEuTeConheco()) {
      this.perguntaAtual = this.perguntaEu();
    } else if (this.ehMaria()) {
      this.perguntaAtual = this.perguntaMaria();
    } else if (this.ehSenso()) {
      this.perguntaAtual = this.perguntaSenso();
    } else if (this.ehCarta()) {
      this.perguntaAtual = this.perguntaCarta();
    } else if (this.ehLeilao()) {
      this.perguntaAtual = this.ehDandoDicas() ? this.perguntaDica() : this.perguntaPresente();
      this.prepararLeilao();
    } else if (this.ehRanking()) {
      this.perguntaAtual = this.perguntaRanking();
    } else if (this.ehVeni()) {
      this.perguntaAtual = this.perguntaVeni();
    } else if (this.ehCarrossel()) {
      this.perguntaAtual = this.perguntaCarrossel();
      this.prepararCarrossel();
    } else if (this.ehSecreta()) {
      this.perguntaAtual = this.perguntaSecreta();
      this.prepararSecreta();
    } else if (this.ehCante()) {
      this.perguntaAtual = this.perguntaCante();
    } else if (this.modo === 'escalada') {
      // Na Bagunca a Escalada nao tem numero: 30s para lembrar o maximo que
      // der, e quem lembrou mais fica na frente.
      this.perguntaAtual = this.ehBagunca() ? this.perguntaEscaladaLivre() : this.perguntaEscalada(this.rodada);
    } else {
      const reserva = registro.iscaDaRodada(this, PONTOS_MAX_RODADA);
      this.perguntaAtual = reserva
        ? registro.montarPergunta(reserva, CATEGORIAS.find((c) => c.id === reserva.categoria)
          || CATEGORIAS.find((c) => c.id === 'gerais'))
        : this.perguntaSimples();
    }

    const categoria = this.perguntaAtual.categoria;

    this.acertos = new Map();
    this.sagas = new Map();
    this.progresso = new Map();
    this.itensUsados = new Set();
    // O mais perto: a referencia ja esta dita, ninguem leva com ela.
    if (this.ehRanking()) this.itensUsados = new Set([this.perguntaAtual.alvo]);
    this.pontosRodada = new Map();
    this.pulos = new Set();
    this.errouRanking = new Set();
    this.chancesGastas = new Map();
    this.dicaAtual = 0;
    this.palpitesVeni = new Map();
    this.opcoesEscolhidas = new Map();
    this.primeiroAcertoEm = null;
    this.estado = 'categoria';
    // No presencial so a tela mostra a imagem e toca a musica: e so ela que a sala espera.
    this.esperaImagemDe = new Set([...this.jogadores.keys()]
      .filter((id) => !this.config.presencial || this.ehTela(id)));
    this.imagemPronta = new Set();
    this.esperandoImagem = false;

    this.emitir('rodada:categoria', {
      rodada: this.rodada,
      categoria,
      duracaoMs: MS_REVELACAO,
      // A imagem da pergunta ja vai aqui, para baixar enquanto a categoria
      // esta na tela. O navegador nao mostra: so carrega e avisa.
      imagem: this.imagemParaCarregar(),
      // A musica tambem: o navegador baixa e ja pula para o ponto sorteado.
      // Sem isso, quem tem a internet lenta ouvia segundos depois dos outros.
      audio: this.audioParaCarregar(),
      // O modo desta rodada: na Bagunca ele muda, e a tela se monta por ele.
      modo: this.modo,
      bagunca: this.progressoDaBagunca(),
      placar: this.placar()
    });

    this.agendar(() => this.abrirPergunta(), MS_REVELACAO);
  }

  /** A imagem que a rodada vai mostrar, se a sala precisa esperar por ela. */
  imagemParaCarregar() {
    // Nos leiloes a pergunta so abre depois do leilao, e o leilao da tempo de sobra.
    if (this.ehLeilao() || !this.perguntaAtual) return null;
    return this.perguntaAtual.imagem || null;
  }

  /** A musica da rodada e o ponto de onde ela toca, se a sala precisa esperar por ela. */
  audioParaCarregar() {
    if (this.ehLeilao() || !this.perguntaAtual || !this.perguntaAtual.audio) return null;
    return { url: this.perguntaAtual.audio, inicio: this.perguntaAtual.audioInicio };
  }

  /** A rodada tem midia (imagem ou musica) que precisa chegar antes do relogio? */
  temMidiaParaCarregar() {
    return Boolean(this.imagemParaCarregar() || this.audioParaCarregar());
  }

  /** Todos que viram a categoria abrir (e continuam na sala) ja carregaram a imagem? */
  todosComImagem() {
    return [...this.esperaImagemDe]
      .filter((id) => (this.jogadores.get(id) || {}).online)
      .every((id) => this.imagemPronta.has(id));
  }

  /**
   * Fim da tela da categoria. Sem imagem, ou com ela ja carregada em todo
   * mundo, a pergunta abre na hora. Senao a sala espera os avisos de "imagem
   * pronta" — no maximo MS_ESPERA_IMAGEM — para o relogio nao comecar a
   * correr com alguem olhando um quadro vazio.
   *
   * A musica passa pelo mesmo portao: o aviso vem quando ela ja baixou e ja
   * esta parada no ponto sorteado, pronta para tocar junto com os outros.
   */
  abrirPergunta() {
    if (this.estado !== 'categoria') return;
    if (!this.temMidiaParaCarregar() || this.todosComImagem()) return this.mostrarPergunta();

    this.esperandoImagem = true;
    this.avisarEsperaDaImagem();
    this.agendar(() => {
      this.esperandoImagem = false;
      this.mostrarPergunta();
    }, MS_ESPERA_IMAGEM);
  }

  avisarEsperaDaImagem() {
    const quem = [...this.esperaImagemDe].filter((id) => (this.jogadores.get(id) || {}).online);
    this.emitir('rodada:aguardando', {
      rodada: this.rodada,
      prontos: quem.filter((id) => this.imagemPronta.has(id)).length,
      total: quem.length,
      duracaoMs: MS_ESPERA_IMAGEM
    });
  }

  /** O navegador avisou que a imagem desta rodada ja esta carregada. */
  imagemCarregada(socketId, rodada) {
    if (rodada !== this.rodada || this.estado !== 'categoria' || !this.jogadores.has(socketId)) return;
    this.imagemPronta.add(socketId);
    // Pausado, so anota: a pergunta abre quando o jogo continuar.
    if (!this.esperandoImagem || this.pausa) return;
    if (this.todosComImagem()) return this.liberarPerguntaComImagem();
    this.avisarEsperaDaImagem();
  }

  /** Chegou o ultimo aviso (ou saiu quem faltava): a pergunta abre sem esperar o teto. */
  liberarPerguntaComImagem() {
    this.esperandoImagem = false;
    this.limparTemporizador();
    this.mostrarPergunta();
  }

  /** Quanto tempo a rodada atual fica no ar. */
  /**
   * Presencial: quem joga olha a pergunta na TV e escreve no celular, e isso
   * custa tempo. Cada relogio de escrever ganha 2s, e mais 1s por resposta a
   * mais que o modo pede. Nos modos de clicar nao muda nada.
   */
  folgaPresencial(itens = 1) {
    if (!this.config.presencial) return 0;
    return 2000 + 1000 * Math.max(0, itens - 1);
  }

  /** O relogio da rodada, com a folga do presencial quando ha o que escrever. */
  duracaoDaRodada() {
    return this.duracaoSemFolga() + this.folgaDaRodada();
  }

  /** Quanto o presencial acrescenta no relogio da rodada que esta no ar. */
  folgaDaRodada() {
    if (!this.config.presencial || !this.perguntaAtual) return 0;
    // Clicar numa opcao ou arrastar cartas nao e escrever.
    if (this.ehOpcoes() || this.ehEuTeConheco() || this.ehCarta()) return 0;
    if (this.ehDandoDicas()) return this.folgaPresencial((this.leilao && this.leilao.aposta) || 1);
    if (this.ehMaria()) return this.folgaPresencial(ITENS_MARIA);
    // Veni, Senso e Pergunta secreta: a folga vai em cada janela (abaixo).
    if (this.ehVeni() || this.ehSenso() || this.ehSecreta()) return this.folgaPresencial(1);
    if (this.perguntaAtual.livre) return this.folgaPresencial(1);
    return this.folgaPresencial(this.perguntaAtual.necessarias || 1);
  }

  duracaoSemFolga() {
    const base = this.config.segundosPorPergunta * 1000;
    const extras = Math.max(0, (this.perguntaAtual.necessarias || 1) - 1);

    // Dando dicas: o relogio cresce com o numero de dicas prometidas, porque
    // cada dica e uma ida e volta — a palavra sai, o parceiro chuta, erra,
    // pensa de novo. Quem prometeu 3 tem 42s; quem prometeu 8, 87s.
    if (this.ehDandoDicas()) {
      const dicas = (this.leilao && this.leilao.aposta) || 1;
      return Math.min(MS_BASE_DICAS + dicas * MS_POR_DICA, MS_TETO_DICAS);
    }
    // Nos outros leilões o relógio não é o da sala: é uma pessoa só digitando,
    // e o tamanho da entrega é que diz quanto tempo ela precisa.
    if (this.ehLeilao()) {
      const pedidas = this.perguntaAtual.necessarias || 1;
      return Math.min(MS_BASE_LEILAO + pedidas * MS_POR_ITEM_PRESENTE, MS_TETO_PRESENTE);
    }
    // 1 eh bom 2 ok 3 eh demais: o relogio que aparece e o da janela de palpite, nao o
    // da rodada inteira — sao tres janelas iguais, uma por dica.
    if (this.ehVeni()) return MS_FASE_VENI;
    // Eu te conheço: todo mundo rankeia ao mesmo tempo.
    if (this.ehEuTeConheco()) return MS_RANKING_EU;
    // Maria vai com as outras: um minuto para pensar no top 5.
    if (this.ehMaria()) return MS_MARIA;
    // Carta na manga: a primeira fase; as outras mandam o relogio delas.
    if (this.ehCarta()) return MS_VEZ_CARTA;
    // Senso Comum: o relogio e o de cada vez de chutar, nao o da rodada.
    if (this.ehSenso()) return MS_PRIMEIRO_CHUTE_SENSO;
    // Pergunta secreta: nao ha relogio de rodada, so o de cada vez.
    if (this.ehSecreta()) return MS_VEZ_SECRETA;
    // Escalada da Bagunca: o relogio e fixo, a lista e que nao tem fim.
    if (this.perguntaAtual.livre) return MS_ESCALADA_LIVRE;
    // Nos modos musicais a rodada dura o que a musica toca. Nos outros modos
    // a pergunta de musica continua no tempo por pergunta da sala.
    if (this.ehMusical()) return this.limiteMusicaMs();

    return Math.min(base + extras * MS_POR_RESPOSTA_EXTRA, MS_TETO_RODADA);
  }

  mostrarPergunta() {
    // Nos leilões a pergunta não abre a rodada: primeiro vem o leilão.
    if (this.ehLeilao() && this.estado === 'categoria') return this.iniciarLeilao();

    this.estado = 'pergunta';
    this.inicioPergunta = Date.now();
    this.jogadoresNaRodada = this.jogam.size;
    // Quem viu a pergunta abrir: so essas pessoas contam no desempenho da categoria.
    this.naRodada = new Set(this.jogam.keys());

    const duracaoMs = this.duracaoDaRodada();
    this.duracaoPerguntaMs = duracaoMs;
    // Alternativas com atraso: primeiro so a pergunta; as opcoes, o relogio
    // e os pontos comecam quando elas aparecem.
    const atrasoMs = this.atrasoDasAlternativas();
    this.alternativasAbertas = !atrasoMs;

    this.emitir('rodada:pergunta', {
      rodada: this.rodada,
      categoria: this.perguntaAtual.categoria,
      // Pergunta secreta: o enunciado nao vai — as palavras saem uma por vez,
      // em 'secreta:vez'.
      pergunta: this.ehSecreta() ? '' : this.perguntaAtual.pergunta,
      imagem: this.perguntaAtual.imagem,
      audio: this.perguntaAtual.audio,
      // De que segundo a musica toca e por quanto tempo, no maximo.
      audioInicio: this.perguntaAtual.audioInicio ?? null,
      // Cante o refrao: o pedaco acaba onde o refrao comeca.
      audioLimiteMs: this.perguntaAtual.audio ? (this.perguntaAtual.audioLimiteMs || this.limiteMusicaMs()) : null,
      // Qual e a musica e Alternativas: as quatro opcoes. Qual e a certa so sai no resultado.
      // Com atraso, as opcoes ficam para 'rodada:alternativas'.
      opcoes: atrasoMs ? null : (this.perguntaAtual.opcoes || null),
      alternativasEmMs: atrasoMs || null,
      letra: this.perguntaAtual.letra,
      necessarias: this.perguntaAtual.necessarias,
      livre: Boolean(this.perguntaAtual.livre),
      // A resposta NUNCA vai junto — o servidor é quem confere.
      // Vai só o formato dela: "Johnny Depp" vira "•••••• ••••".
      // Em lista com várias respostas não há máscara: entregaria demais.
      // No 1 eh bom 2 ok 3 eh demais a máscara entregaria o tamanho da palavra, e o
      // jogo ali é adivinhar pelas dicas.
      // No Dando dicas a mascara entregaria o tamanho da palavra que o
      // parceiro esta tentando arrancar a duras penas.
      // No Qual e a musica ela apontaria a opcao certa pelo tamanho.
      mascara: !this.ehVeni() && !this.ehDandoDicas() && !this.ehOpcoes() && !this.ehSecreta() && !this.ehCante()
        && this.perguntaAtual.necessarias === 1 && this.perguntaAtual.resposta
        ? this.perguntaAtual.resposta.replace(/[\p{L}\p{N}]/gu, '•')
        : null,
      duracaoMs: this.ehCarrossel() || this.ehSecreta() || this.ehCante() || atrasoMs ? null : duracaoMs,
      // Cante o refrao: a lingua do reconhecimento de voz e os relogios. A
      // frase NAO vai: e a resposta. Vai so a mascara dela (•) e o trecho
      // cantado antes da pausa, para a tela ir revelando no tempo da musica.
      cante: this.ehCante()
        ? {
            mascara: this.perguntaAtual.cante.mascara,
            trecho: this.perguntaAtual.cante.trecho,
            lingua: this.perguntaAtual.cante.lingua,
            trechoMs: this.perguntaAtual.audioLimiteMs,
            janelaMs: cante.MS_JANELA_CANTE,
            msPorVez: cante.MS_VEZ_CANTE + this.folgaPresencial()
          }
        : null,
      // Modo Tempo e Escalada: quantos palpites errados cada um pode dar.
      chances: this.usaChances() ? CHANCES_POR_PERGUNTA : null,
      // O mais perto: a referencia e o tamanho da lista.
      ranking: this.ehRanking()
        ? {
            total: this.perguntaAtual.itens.length,
            fonte: this.perguntaAtual.fonte,
            posicao: this.perguntaAtual.alvo + 1,
            referencia: this.perguntaAtual.itens[this.perguntaAtual.alvo].oficial
          }
        : null,
      // 1 eh bom 2 ok 3 eh demais: so a primeira dica; as outras chegam no meio da rodada.
      veni: this.ehVeni()
        ? {
            dica: this.perguntaAtual.dicas[0],
            indice: 0,
            total: DICAS_POR_RODADA,
            vale: this.valeVeni(0),
            valores: PONTOS_VENI.map((_, i) => this.valeVeni(i)),
            duracaoMs: MS_FASE_VENI + this.folgaPresencial()
          }
        : null,
      carrossel: this.ehCarrossel()
        ? {
            voltas: this.voltasAlvo, msPorVez: MS_POR_VEZ + this.folgaPresencial(), ordem: this.ordem, visivel: this.mostraDitos(),
            // Alfabetizado: o quadro ja abre com as letras sem resposta riscadas.
            letras: this.ehAlfa() ? this.quadroDasLetras() : null
          }
        : null,
      // Pergunta secreta: quantas palavras tem e a ordem da roda. Nenhuma
      // palavra vai aqui: a primeira abre junto com a primeira vez.
      secreta: this.ehSecreta() && this.secreta
        ? { total: this.perguntaAtual.palavras.length, ordem: this.secreta.ordem, msPorVez: MS_VEZ_SECRETA + this.folgaPresencial() }
        : null,
      // Eu te conheço: quem rankeia e as coisas. O ranking dele so sai no resultado.
      eu: this.ehEuTeConheco() && this.eu ? this.publicoEu() : null,
      // Maria vai com as outras: quantas linhas e quanto vale cada coisa.
      maria: this.ehMaria() && this.maria ? this.publicoMaria() : null,
      // Senso Comum: so o tamanho do quadro — as respostas abrem com os acertos.
      senso: this.ehSenso() && this.senso ? this.publicoSenso() : null,
      // Carta na manga: quem esta na vez. As maos vao so para o dono, em 'carta:mao'.
      carta: this.ehCarta() && this.carta ? this.publicoCarta() : null,
      // Presente Grego: agora a pergunta é pública, mas só uma pessoa responde
      // — e a mesa inteira sabe quanto ela prometeu entregar.
      presente: this.ehLeilao() && this.leilao
        ? {
            aposta: this.leilao.aposta,
            respondedor: this.leilao.respondedor,
            respondedores: this.leilao.respondedores,
            equipeAposta: this.leilao.equipeAposta,
            equipeDuvidou: this.leilao.equipeDuvidou,
            // Dando dicas: aqui a dupla inteira escreve — uma metade manda as
            // palavras e a outra chuta —, entao a tela precisa dos dois nomes.
            dicador: this.ehDandoDicas() ? this.leilao.quemApostou : null
          }
        : null
    });

    // No carrossel não há relógio único de rodada: o tempo é de cada vez.
    // No Veni quem manda no relógio é a janela de palpite: ela é que decide
    // se entra outra dica ou se a rodada acabou.
    if (this.ehCarrossel()) this.iniciarVez();
    else if (this.ehSecreta()) this.iniciarVezSecreta();
    else if (this.ehCante()) this.abrirCante();
    else if (this.ehVeni()) this.abrirFaseVeni(0);
    else if (this.ehEuTeConheco()) this.abrirEu();
    else if (this.ehMaria()) this.abrirMaria(duracaoMs);
    else if (this.ehSenso()) this.abrirVezSenso(new Set(this.jogam.keys()));
    else if (this.ehCarta()) this.abrirCarta();
    else if (atrasoMs) this.agendar(() => this.abrirAlternativas(duracaoMs), atrasoMs);
    else this.agendar(() => this.encerrarRodada(), duracaoMs);
  }

  /** Quanto a pergunta fica sozinha antes das alternativas. Zero: tudo junto. */
  atrasoDasAlternativas() {
    if (!this.ehAlternativas() || !this.perguntaAtual || !this.perguntaAtual.opcoes) return 0;
    return (Number(this.config.segundosAlternativas) || 0) * 1000;
  }

  /** O atraso acabou: as opcoes aparecem e o relogio da pergunta comeca dali. */
  abrirAlternativas(duracaoMs) {
    if (this.estado !== 'pergunta' || !this.perguntaAtual) return;
    this.alternativasAbertas = true;
    this.inicioPergunta = Date.now();
    this.emitir('rodada:alternativas', { opcoes: this.perguntaAtual.opcoes, duracaoMs });
    this.agendar(() => this.encerrarRodada(), duracaoMs);
  }

  /* ---------------------- Leilão (Presente Grego) ---------------------- */

  /** Zera o leilão da rodada e decide qual equipe abre. */
  prepararLeilao() {
    const ativas = this.equipesAtivas();
    // Abrir o leilão é desvantagem — o primeiro lance é o mais barato de
    // cobrir —, então a vez de começar gira a cada rodada.
    const giro = (this.rodada - 1) % Math.max(1, ativas.length);
    const ordem = ativas.slice(giro).concat(ativas.slice(0, giro));

    this.leilao = {
      equipes: ordem.map((d) => d.id),
      vez: 0,
      aposta: 0,            // maior lance na mesa
      equipeAposta: null,    // de quem é esse lance
      quemApostou: null,
      equipeDuvidou: null,   // quem chamou o blefe
      quemDuvidou: null,
      respondedor: null,    // quem vai ter que entregar (o primeiro, se forem varios)
      respondedores: [],    // Presente Grego: a equipe toda menos quem leiloou
      entregues: new Set(), // o que a equipe ja entregou, somando todo mundo
      // O "duvido" fecha o leilão na hora, mas a pergunta só abre alguns
      // segundos depois. Sem esta trava, um lance atrasado entrava nessa
      // brecha e trocava quem tinha sido desafiado.
      fechado: false,
      fora: [],          // Leilao Geral e Dando dicas: quem ja saiu do leilao
      historico: [],
      conseguiu: false,
      ditas: 0,
      premio: 0,
      // Dando dicas: as palavras ja gastas e em qual delas o parceiro acertou.
      dicasUsadas: [],
      acertouEm: null
    };
  }

  /** Abre o leilão: a pergunta vai só para quem vai leiloar. */
  iniciarLeilao() {
    this.estado = 'leilao';

    this.emitir('leilao:comeco', {
      rodada: this.rodada,
      msPorLance: this.tempoDoLance(),
      maxAposta: this.ehDandoDicas() ? MAX_DICAS : MAX_APOSTA,
      // O que a rodada paga: 10 a quem entrega, 5 a cada um dos outros se nao.
      premio: { entregou: this.ehLeilaoGeral() ? this.premioDoLeilaoGeral() : PONTOS_LEILAO, naoEntregou: CONSOLO_LEILAO },
      // Leilao ao contrario: a tela precisa saber que o lance desce.
      reverso: this.ehLeilaoReverso(),
      equipes: this.leilao.equipes.map((id) => this.equipePublica(this.equipePorId(id)))
    });

    // O enunciado sai daqui um por um, e não pelo evento da sala: se fosse
    // junto, quem vai responder leria a pergunta antes de o leilão acabar.
    for (const id of this.leilao.equipes) {
      const leiloeiro = this.leiloeiroDe(this.equipePorId(id));
      if (leiloeiro) {
        this.emitirPara(leiloeiro, 'leilao:pergunta', {
          pergunta: this.perguntaAtual.pergunta,
          // No Dando dicas quem leiloa nao le um enunciado: le a palavra que
          // vai ter que arrancar do parceiro.
          segredo: this.ehDandoDicas() ? this.perguntaAtual.segredo : null
        });
      }
    }

    this.avisar(this.ehDandoDicas()
      ? 'Leilao aberto! O lance DESCE: leva quem topar fazer o parceiro acertar com menos dicas.'
      : this.ehLeilaoGeral()
        ? 'Leilao aberto! Cada um aposta quantas consegue dizer sozinho.'
        : 'Leilao aberto! Quem esta leiloando ja viu a pergunta.');
    this.abrirLance();
  }

  /** Retrato de uma equipe para a tela, com os papéis desta rodada. */
  equipePublica(equipe) {
    if (!equipe) return null;
    const cracha = (id) => {
      const j = this.jogadores.get(id);
      return j ? { id: j.id, nickname: j.nickname, avatar: j.avatar } : null;
    };
    return {
      id: equipe.id,
      nome: equipe.nome,
      icone: equipe.icone,
      cor: equipe.cor,
      leiloeiro: cracha(this.leiloeiroDe(equipe)),
      respondedor: cracha(this.respondedorDe(equipe)),
      respondedores: this.respondedoresDe(equipe).map(cracha).filter(Boolean)
    };
  }

  /**
   * O leilão ainda aceita lance?
   *
   * Entre o "duvido" e a pergunta aparecer passam alguns segundos de tela, e
   * nessa janela a sala continua no estado `leilao` — mas o leilão acabou.
   */
  leilaoAberto() {
    return this.estado === 'leilao' && Boolean(this.leilao) && !this.leilao.fechado;
  }

  /**
   * Quanto tempo a vez de agora tem para decidir.
   *
   * Com a mesa vazia e a primeira vez da rodada: alem de nao haver lance para
   * se apoiar, essa pessoa acabou de receber a pergunta e ainda esta lendo.
   */
  tempoDoLance() {
    const abrindo = this.leilao && this.leilao.aposta === 0;
    return MS_POR_LANCE + (abrindo ? MS_EXTRA_PRIMEIRO_LANCE : 0);
  }

  /** Passa a palavra para a equipe da vez e liga o relógio do lance. */
  abrirLance() {
    if (!this.leilaoAberto()) return;

    const equipe = this.equipePorId(this.leilao.equipes[this.leilao.vez]);
    const quem = this.leiloeiroDe(equipe);
    if (!equipe || !quem) return this.cancelarRodada('uma equipe se desfez no meio do leilao');

    const reverso = this.ehLeilaoReverso();
    const naMesa = this.leilao.aposta;
    // Leilao normal o lance sobe a partir do que esta na mesa; no reverso ele
    // desce, e o chao e uma dica so — abaixo disso nao ha o que prometer.
    const minimo = reverso ? 1 : naMesa + 1;
    const maximo = reverso ? (naMesa > 0 ? naMesa - 1 : MAX_DICAS) : MAX_APOSTA;
    // Cobrir um lance de 1 no reverso e impossivel: so resta passar.
    const daParaCobrir = maximo >= minimo;

    this.emitir('leilao:vez', {
      equipeId: equipe.id,
      jogadorId: quem,
      aposta: naMesa,
      minimo,
      maximo,
      podeApostar: daParaCobrir,
      // Ninguém duvida do nada, nem do próprio lance. No Leilao Geral e no
      // Dando dicas nao ha duvido: quem nao quer cobrir passa, e sai da rodada.
      podeDuvidar: !this.ehLeilaoGeral() && !reverso
        && naMesa > 0 && this.leilao.equipeAposta !== equipe.id,
      podePassar: (this.ehLeilaoGeral() || reverso)
        && naMesa > 0 && this.leilao.equipeAposta !== equipe.id,
      msPorLance: this.tempoDoLance()
    });

    this.agendarVez(() => this.lanceNoTempo(equipe.id), this.tempoDoLance());
  }

  /** O relógio do lance zerou sem ninguém dizer nada. */
  lanceNoTempo(equipeId) {
    if (!this.leilaoAberto()) return;
    const equipe = this.equipePorId(equipeId);
    const quem = this.leiloeiroDe(equipe);
    if (!quem) return this.cancelarRodada('uma equipe se desfez no meio do leilao');

    if (this.leilao.aposta > 0 && this.leilao.equipeAposta !== equipeId) {
      if (this.ehLeilaoGeral() || this.ehLeilaoReverso()) {
        this.avisar('Tempo! Quem nao cobre sai do leilao.');
        return this.registrarPasso(equipeId, quem);
      }
      this.avisar('Tempo! Ninguem cobriu o lance.');
      return this.fecharLeilao(quem, equipeId);
    }

    // Quem abre é obrigado a apostar: sem lance na mesa não há o que duvidar.
    // No reverso, abrir calado sai pelo lance mais seguro — o teto de dicas.
    if (this.ehLeilaoReverso()) {
      this.avisar('Tempo! O leilao abriu no teto de dicas.');
      return this.registrarLance(quem, equipeId, MAX_DICAS);
    }
    this.avisar('Tempo! O leilao abriu no lance minimo.');
    this.registrarLance(quem, equipeId, this.leilao.aposta + 1);
  }

  /**
   * Um lance novo: a aposta é de quantas respostas o PARCEIRO consegue dizer.
   * Vale qualquer número, desde que maior que o lance que estava na mesa.
   */
  apostar(socketId, valor) {
    if (this.pausa) return { erro: 'O jogo esta pausado.' };
    if (!this.leilaoAberto()) return { erro: 'O leilao nao esta aberto.' };

    const equipe = this.equipePorId(this.leilao.equipes[this.leilao.vez]);
    if (!equipe || this.leiloeiroDe(equipe) !== socketId) return { erro: 'Nao e a sua vez no leilao.' };

    const aposta = Number(valor);
    if (!Number.isInteger(aposta)) return { erro: 'A aposta e um numero inteiro.' };

    if (this.ehLeilaoReverso()) {
      // Ao contrario: cobrir e prometer MENOS dicas que o lance na mesa.
      if (aposta < 1) return { erro: 'O minimo e uma dica.' };
      if (aposta > MAX_DICAS) return { erro: `O teto e ${MAX_DICAS} dicas.` };
      if (this.leilao.aposta > 0 && aposta >= this.leilao.aposta) {
        return { erro: `O lance precisa ser menor que ${this.leilao.aposta}.` };
      }
    } else {
      if (aposta <= this.leilao.aposta) {
        return { erro: `A aposta precisa ser maior que ${this.leilao.aposta}.` };
      }
      if (aposta > MAX_APOSTA) return { erro: `O teto do leilao e ${MAX_APOSTA}.` };
    }

    this.registrarLance(socketId, equipe.id, aposta);
    return { ok: true, aposta };
  }

  registrarLance(socketId, equipeId, aposta) {
    this.pararVez();

    this.leilao.aposta = aposta;
    this.leilao.equipeAposta = equipeId;
    this.leilao.quemApostou = socketId;
    this.leilao.historico.push({ equipeId, jogadorId: socketId, aposta });

    const jogador = this.jogadores.get(socketId);
    const equipe = this.equipePorId(equipeId);
    const parceiro = this.jogadores.get(this.respondedorDe(equipe));
    const parceiros = this.nomesQueRespondem(this.respondedoresDe(equipe), 'a equipe');

    this.emitir('leilao:lance', {
      equipeId,
      jogadorId: socketId,
      nickname: jogador ? jogador.nickname : '',
      aposta,
      historico: this.leilao.historico
    });
    const nome = jogador ? jogador.nickname : 'Alguem';
    const outro = parceiro ? parceiro.nickname : 'o parceiro';
    this.avisar(this.ehDandoDicas()
      ? `${nome} faz ${outro} acertar em ${aposta} ${aposta === 1 ? 'dica' : 'dicas'}.`
      : this.ehLeilaoGeral()
        ? `${nome} apostou que diz ${aposta} sozinho.`
        : `${nome} apostou que ${parceiros} ${this.respondedoresDe(equipe).length > 1 ? 'dizem' : 'diz'} ${aposta}.`);

    this.avancarLance();
  }

  /** "Duvido": encerra o leilão e cobra o último lance. */
  duvidar(socketId) {
    if (this.pausa) return { erro: 'O jogo esta pausado.' };
    if (this.ehLeilaoGeral() || this.ehLeilaoReverso()) {
      return { erro: 'Neste modo nao ha duvido: ou cobre, ou passa.' };
    }
    if (!this.leilaoAberto()) return { erro: 'O leilao nao esta aberto.' };

    const equipe = this.equipePorId(this.leilao.equipes[this.leilao.vez]);
    if (!equipe || this.leiloeiroDe(equipe) !== socketId) return { erro: 'Nao e a sua vez no leilao.' };
    if (this.leilao.aposta <= 0) return { erro: 'Ainda nao ha lance para duvidar. Abra o leilao.' };
    if (this.leilao.equipeAposta === equipe.id) return { erro: 'Voce nao duvida do proprio lance.' };

    this.fecharLeilao(socketId, equipe.id);
    return { ok: true };
  }

  /**
   * "Passo": sai do leilao desta rodada. So existe no Leilao Geral, onde nao
   * ha parceiro para desafiar — quem nao cobre simplesmente desiste.
   */
  passar(socketId) {
    if (this.pausa) return { erro: 'O jogo esta pausado.' };
    if (!this.ehLeilaoGeral() && !this.ehLeilaoReverso()) {
      return { erro: 'Neste modo nao da para passar: ou cobre, ou duvida.' };
    }
    if (!this.leilaoAberto()) return { erro: 'O leilao nao esta aberto.' };

    const posto = this.equipePorId(this.leilao.equipes[this.leilao.vez]);
    if (!posto || this.leiloeiroDe(posto) !== socketId) return { erro: 'Nao e a sua vez no leilao.' };
    if (this.leilao.aposta <= 0) return { erro: 'Ainda nao ha lance: quem abre o leilao tem que apostar.' };
    if (this.leilao.equipeAposta === posto.id) return { erro: 'Voce esta com o maior lance: nao da para passar.' };

    this.registrarPasso(posto.id, socketId);
    return { ok: true };
  }

  /** Tira do leilao quem passou; sobrando um, o leilao fecha nele. */
  registrarPasso(postoId, socketId) {
    this.pararVez();
    if (!this.leilao.fora.includes(postoId)) this.leilao.fora.push(postoId);

    const jogador = this.jogadores.get(socketId);
    this.emitir('leilao:passou', {
      equipeId: postoId,
      jogadorId: socketId,
      nickname: jogador ? jogador.nickname : '',
      fora: [...this.leilao.fora]
    });
    this.avisar(`${jogador ? jogador.nickname : 'Alguem'} passou e saiu do leilao.`);

    const sobraram = this.leilao.equipes.filter((id) => !this.leilao.fora.includes(id)
      && this.leiloeiroDe(this.equipePorId(id)));
    if (sobraram.length <= 1) return this.fecharLeilao(socketId, postoId);
    this.avancarLance();
  }

  /** Passa a palavra para a próxima equipe que ainda esteja no leilão. */
  avancarLance() {
    this.pararVez();
    if (!this.leilaoAberto()) return;

    for (let passo = 0; passo < this.leilao.equipes.length; passo++) {
      this.leilao.vez = (this.leilao.vez + 1) % this.leilao.equipes.length;
      const id = this.leilao.equipes[this.leilao.vez];
      if (this.leilao.fora.includes(id)) continue;   // ja saiu do leilao
      if (this.leiloeiroDe(this.equipePorId(id))) {
        this.agendar(() => this.abrirLance(), MS_ENTRE_LANCES);
        return;
      }
    }

    this.cancelarRodada('as equipes se desfizeram no meio do leilao');
  }

  /**
   * Fecha o leilão. Quem fez o último lance entrega o presente: o parceiro
   * dele é quem vai ter que dizer as respostas prometidas.
   */
  fecharLeilao(quemDuvidou, equipeDuvidou) {
    this.limparTemporizador();
    this.leilao.fechado = true;

    const desafiada = this.equipePorId(this.leilao.equipeAposta);
    const respondedor = this.respondedorDe(desafiada);
    if (!respondedor) return this.cancelarRodada('a equipe do maior lance se desfez');

    this.leilao.quemDuvidou = quemDuvidou;
    this.leilao.equipeDuvidou = equipeDuvidou;
    this.leilao.respondedor = respondedor;
    this.leilao.respondedores = this.respondedoresDe(desafiada);
    // A rodada passa a pedir exatamente o que foi prometido. No Dando dicas
    // nao: la a rodada pede UMA palavra, e o lance e o teto de dicas que quem
    // ganhou tem para arrancar essa palavra do parceiro.
    if (!this.ehDandoDicas()) this.perguntaAtual.necessarias = this.leilao.aposta;

    const duvidoso = this.jogadores.get(quemDuvidou);
    const vitima = this.jogadores.get(respondedor);
    const dicador = this.jogadores.get(this.leilao.quemApostou);
    const quantas = `${this.leilao.aposta} ${this.leilao.aposta === 1 ? 'dica' : 'dicas'}`;

    this.emitir('leilao:fim', {
      aposta: this.leilao.aposta,
      equipeAposta: this.leilao.equipeAposta,
      equipeDuvidou,
      quemDuvidou,
      nicknameDuvidou: duvidoso ? duvidoso.nickname : '',
      respondedor,
      respondedores: this.leilao.respondedores,
      nicknameRespondedor: this.nomesQueRespondem(this.leilao.respondedores, vitima ? vitima.nickname : ''),
      // Dando dicas: a mesa acompanha os dois lados da dupla que levou.
      dicador: this.ehDandoDicas() ? this.leilao.quemApostou : null,
      nicknameDicador: dicador ? dicador.nickname : '',
      duracaoMs: MS_APOS_LEILAO
    });
    this.avisar(this.ehDandoDicas()
      ? `Ninguem foi mais baixo! ${dicador ? dicador.nickname : 'Quem levou o leilao'} tem ${
        quantas} para fazer ${vitima ? vitima.nickname : 'o parceiro'} acertar.`
      : this.ehLeilaoGeral()
        ? `Ninguem cobriu! ${vitima ? vitima.nickname : 'Quem levou o leilao'} tem que dizer ${this.leilao.aposta}.`
        : `${duvidoso ? duvidoso.nickname : 'Alguem'} duvidou! ${
          this.nomesQueRespondem(this.leilao.respondedores, 'O parceiro')} ${
          this.leilao.respondedores.length > 1 ? 'tem que dizer, juntos,' : 'tem que dizer'} ${this.leilao.aposta}.`, true);

    // Agora a pergunta pode ser pública: a mesa inteira assiste à entrega.
    // O desvio do `mostrarPergunta` só vale saindo da tela de categoria, então
    // aqui ele segue o caminho normal.
    this.agendar(() => this.mostrarPergunta(), MS_APOS_LEILAO);
  }

  ehCarrossel() {
    return this.modo === 'carrossel' || this.modo === 'carrossel-cego' || this.modo === 'carrossel-alfa';
  }

  /** Carrossel alfabetizado: a roda do carrossel, uma letra por resposta. */
  ehAlfa() {
    return this.modo === 'carrossel-alfa';
  }

  /**
   * O visivel manda a lista do que ja foi respondido. O alfabetizado tambem:
   * o quadro mostra a resposta de cada letra usada.
   */
  mostraDitos() {
    return this.modo === 'carrossel' || this.modo === 'carrossel-alfa';
  }

  /**
   * O quadro do alfabetizado, letra por letra: 'livre', 'usada' (com o que
   * foi dito e quem disse) ou 'sem' — letra que a lista nao tem como
   * responder. A letra que ficou sem resposta no meio da rodada (o unico
   * item dela ja saiu por outra letra) continua 'livre': riscar entregaria
   * o que ainda sobra na lista.
   */
  quadroDasLetras() {
    const comResposta = this.perguntaAtual?.letrasComResposta || new Set();
    return ALFABETO.map((letra) => {
      const usada = this.letrasUsadas.get(letra);
      if (usada) return { letra, estado: 'usada', forma: usada.forma, nickname: usada.nickname };
      return { letra, estado: comResposta.has(letra) ? 'livre' : 'sem' };
    });
  }

  /**
   * O que ainda dava para dizer, uma resposta por letra livre ("K: Kakashi"),
   * para o resultado da rodada. Sorteada, para nao mostrar sempre a mesma.
   */
  exemplosDasLetrasLivres() {
    const pergunta = this.perguntaAtual;
    const porLetra = new Map();
    embaralhar(pergunta.itens.map((item, i) => [item, i])).forEach(([item, i]) => {
      if (this.itensUsados.has(i)) return;
      for (const forma of [item.oficial, ...item.variantes]) {
        const letra = letraDe(forma);
        if (letra && !this.letrasUsadas.has(letra) && !porLetra.has(letra)) porLetra.set(letra, forma);
      }
    });
    return [...porLetra].sort(([a], [b]) => a.localeCompare(b)).slice(0, 12)
      .map(([letra, forma]) => `${letra}: ${forma}`);
  }

  /** As letras livres que ainda tem alguma resposta que nao saiu. */
  letrasQueAindaValem() {
    const pergunta = this.perguntaAtual;
    const livres = new Set();
    pergunta.letrasDosItens.forEach((letras, i) => {
      if (this.itensUsados.has(i)) return;
      for (const l of letras) if (!this.letrasUsadas.has(l)) livres.add(l);
    });
    return livres;
  }

  /** Abre a vez de quem está na posição atual e liga o relógio dos 9s. */
  iniciarVez() {
    if (this.estado !== 'pergunta') return;

    const jogadorId = this.ordem[this.vez];
    this.inicioVez = Date.now();
    const msVez = MS_POR_VEZ + this.folgaPresencial() + (this.primeiraVez ? MS_EXTRA_PRIMEIRA_VEZ : 0);
    this.primeiraVez = false;

    this.emitir('carrossel:vez', {
      jogadorId,
      volta: this.voltasFeitas + 1,
      voltas: this.voltasAlvo,
      msPorVez: msVez,
      vivos: [...this.vivos],
      ordem: this.ordem,
      // O que já foi dito vai junto: sem essa lista à vista ninguém sabe o
      // que ainda vale, e repetir elimina.
      ditos: this.mostraDitos()
        ? [...this.itensUsados].map((i) => this.perguntaAtual.itens[i].oficial)
        : null,
      // Alfabetizado: o quadro inteiro, a cada vez.
      letras: this.ehAlfa() ? this.quadroDasLetras() : null
    });

    this.agendarVez(() => {
      // O tempo dessa pessoa acabou sem resposta.
      this.eliminar(jogadorId, 'tempo');
    }, msVez);
  }

  /**
   * Tira alguém da rodada e segue o carrossel.
   * `motivo`: 'tempo' (não respondeu a tempo) ou 'errou'.
   */
  eliminar(jogadorId, motivo) {
    if (this.estado !== 'pergunta' || !this.vivos.has(jogadorId)) return;
    this.pararVez();

    this.vivos.delete(jogadorId);
    this.eliminados.push(jogadorId);
    const jogador = this.jogadores.get(jogadorId);

    this.emitir('carrossel:eliminado', {
      jogadorId,
      nickname: jogador ? jogador.nickname : '',
      motivo,
      vivos: [...this.vivos]
    });
    const porque = {
      tempo: 'nao respondeu a tempo',
      repetiu: 'repetiu uma resposta que ja tinha saido',
      letra: 'usou uma letra que ja tinha saido',
      errou: 'errou'
    }[motivo] || 'errou';
    this.avisar(`${jogador ? jogador.nickname : 'Alguem'} ${porque} e saiu da rodada.`);

    this.avancarVez();
  }

  /**
   * Passa a vez para o próximo que ainda está na rodada. Fecha a rodada
   * quando sobra no máximo uma pessoa ou quando a lista acaba.
   */
  avancarVez() {
    this.pararVez();
    if (this.estado !== 'pergunta') return;

    // No alfabetizado a lista "acaba" antes: quando nenhuma letra livre tem
    // mais resposta. Ai ninguem mais consegue jogar, e quem sobrou empata.
    const acabouALista = this.ehAlfa()
      ? this.letrasQueAindaValem().size === 0
      : this.itensUsados.size >= this.perguntaAtual.itens.length;
    if (acabouALista && this.ehAlfa() && this.vivos.size > 1) {
      this.avisar('Acabaram as letras com resposta: quem sobrou empata.');
    }
    if (this.vivos.size <= 1 || acabouALista) {
      this.agendar(() => this.encerrarRodada(), MS_ENTRE_VEZES);
      return;
    }

    // Anda até achar alguém vivo, contando uma volta a cada retorno ao topo.
    for (let passo = 0; passo < this.ordem.length + 1; passo++) {
      this.vez += 1;
      if (this.vez >= this.ordem.length) {
        this.vez = 0;
        this.voltasFeitas += 1;
      }
      if (this.vivos.has(this.ordem[this.vez])) {
        this.agendar(() => this.iniciarVez(), MS_ENTRE_VEZES);
        return;
      }
    }

    this.agendar(() => this.encerrarRodada(), MS_ENTRE_VEZES);
  }

  /* -------------------------- Pergunta secreta -------------------------- */

  /** Pergunta secreta: a pergunta abre uma palavra por vez, um jogador por vez. */
  ehSecreta() {
    return this.modo === 'pergunta-secreta';
  }

  /**
   * Uma pergunta do banco das secretas (secretas.js), das categorias que a
   * sala marcou. Nao repete na partida enquanto houver outra; se nenhuma das
   * categorias marcadas tem pergunta secreta, vale o banco inteiro.
   */
  perguntaSecreta() {
    const marcadas = new Set(categoriasEmJogo(this.config));
    let banco = SECRETAS.filter((q) => marcadas.has(q.categoria));
    if (!banco.length) banco = SECRETAS;
    let livres = banco.filter((q) => !this.secretasUsadas.has(q.pergunta));
    if (!livres.length) {
      for (const q of banco) this.secretasUsadas.delete(q.pergunta);
      livres = banco;
    }
    // Rodizio entre partidas: a que ja saiu mais vezes perde peso no sorteio.
    const q = usos.embaralharPorUso(livres, (s) => 'secreta:' + s.pergunta)[0];
    this.secretasUsadas.add(q.pergunta);
    usos.registrar('secreta:' + q.pergunta);

    const id = dificuldade.idDe('pergunta-secreta', q.pergunta, q.resposta);
    const difBase = 50;
    return {
      id,
      pergunta: q.pergunta,
      palavras: q.pergunta.split(/\s+/).filter(Boolean),
      imagem: null,
      audio: null,
      letra: null,
      resposta: q.resposta,
      aceita: q.aceita || [],
      itens: [{ oficial: q.resposta, variantes: q.aceita || [] }],
      necessarias: 1,
      fixo: true,
      // A categoria de verdade nao aparece: "Futebol" na tela entregaria o
      // assunto antes da primeira palavra.
      categoria: CATEGORIA_SECRETA,
      // ...mas a insignia e a dela.
      categoriaInsignia: q.categoria || null,
      difBase,
      dificuldade: dificuldade.dificuldadeDe(id, difBase)
    };
  }

  /**
   * Monta a roda da rodada. A cada rodada o comeco anda um lugar: quem abre
   * joga com uma palavra so, e esse azar precisa girar.
   */
  prepararSecreta() {
    const ids = [...this.jogam.keys()];
    const giro = (this.rodada - 1) % Math.max(1, ids.length);
    this.secreta = {
      ordem: ids.slice(giro).concat(ids.slice(0, giro)),
      vez: -1,          // indice em `ordem` de quem joga agora
      // Em que ordem as palavras abrem: sorteada, e nao da esquerda para a
      // direita — ninguem sabe se a proxima e a pista ou um "de".
      sorteio: embaralhar(this.perguntaAtual.palavras.map((_, i) => i)),
      erraram: new Set(), // quem ja teve a vez e errou ou deixou o tempo passar (para a insignia)
      reveladas: 0,     // quantas palavras ja abriram (as primeiras do sorteio)
      daVez: null       // socketId de quem pode responder agora (null entre uma vez e outra)
    };
  }

  /**
   * O que a mesa ve de uma vez: a pergunta com `null` no lugar de cada
   * palavra fechada, qual acabou de abrir, quem joga e quanto vale.
   */
  publicoSecreta() {
    const s = this.secreta;
    const palavras = this.perguntaAtual.palavras;
    const abertas = new Set(s.sorteio.slice(0, s.reveladas));
    return {
      jogadorId: s.daVez,
      ordem: s.ordem,
      total: palavras.length,
      palavras: palavras.map((p, i) => (abertas.has(i) ? p : null)),
      nova: s.reveladas ? s.sorteio[s.reveladas - 1] : null,
      valendo: palavras.length - s.reveladas,
      msPorVez: MS_VEZ_SECRETA + this.folgaPresencial()
    };
  }

  /**
   * Abre mais uma palavra e da a vez ao proximo da roda que ainda esta na
   * sala. A ultima palavra nao abre: com a pergunta inteira na tela a
   * resposta valeria zero, entao a rodada acaba ali.
   */
  iniciarVezSecreta() {
    if (this.estado !== 'pergunta' || !this.secreta) return;
    const s = this.secreta;
    if (s.reveladas >= this.perguntaAtual.palavras.length - 1) return this.encerrarRodada();

    let daVez = null;
    for (let passo = 0; passo < s.ordem.length; passo++) {
      s.vez = (s.vez + 1) % s.ordem.length;
      // Quem esta fora do ar so perde esta vez: na proxima volta, se voltou, joga.
      const dela = this.jogam.get(s.ordem[s.vez]);
      if (dela && dela.online) {
        daVez = s.ordem[s.vez];
        break;
      }
    }
    if (!daVez) return this.encerrarRodada();

    s.reveladas += 1;
    s.daVez = daVez;
    this.inicioVez = Date.now();
    this.emitir('secreta:vez', this.publicoSecreta());
    this.agendarVez(() => this.passarVezSecreta(daVez, 'tempo'), MS_VEZ_SECRETA + this.folgaPresencial());
  }

  /**
   * A vez acabou sem acerto: errou, o tempo passou ou a pessoa saiu. Depois
   * de um respiro abre a proxima palavra para o proximo da roda.
   */
  passarVezSecreta(jogadorId, motivo) {
    const s = this.secreta;
    if (this.estado !== 'pergunta' || !s || s.daVez !== jogadorId) return;
    this.pararVez();
    s.daVez = null;
    if (motivo === 'errou' || motivo === 'tempo') s.erraram.add(jogadorId);

    const jogador = this.jogadores.get(jogadorId);
    if (motivo === 'tempo' && jogador) this.avisar(`${jogador.nickname} deixou o tempo passar.`);
    this.emitir('secreta:passou', { jogadorId, motivo });
    this.agendar(() => this.iniciarVezSecreta(), MS_ENTRE_VEZES);
  }

  /**
   * O palpite de quem esta na vez. Um palpite por vez: errou, a vez passa.
   * "Quase" e so um aviso, como no Carrossel — sobra relogio para corrigir.
   * O palpite errado vai para o chat: saber o que nao e tambem e pista.
   */
  palpiteSecreto(socketId, jogador, limpo) {
    const s = this.secreta;
    if (!s || s.daVez !== socketId) {
      return { erro: s && s.ordem.includes(socketId) ? 'Espere a sua vez.' : 'Voce entra na proxima rodada.' };
    }

    const r = avaliar(limpo, this.perguntaAtual.resposta, this.perguntaAtual.aceita);
    if (r.veredito === 'certo') return this.acertoSecreto(socketId, jogador);
    if (r.veredito === 'quase') return { veredito: 'quase', dica: mascaraDeAcerto(limpo, r.alvo) };

    this.publicarChat(jogador, limpo);
    this.passarVezSecreta(socketId, 'errou');
    return { veredito: 'passou' };
  }

  /** Acertou na vez: leva um ponto por palavra que ainda estava escondida. */
  acertoSecreto(socketId, jogador) {
    const s = this.secreta;
    this.pararVez();
    s.daVez = null;

    const agora = Date.now();
    const ms = agora - this.inicioPergunta;
    // Na Copa e duelo: quem acerta ganha a rodada, e leva 5.
    const pontos = this.ehDuelo() ? PONTOS_DUELO : this.perguntaAtual.palavras.length - s.reveladas;

    jogador.pontos += pontos;
    jogador.acertos += 1;
    this.pontosRodada.set(socketId, pontos);
    this.primeiroAcertoEm = agora;
    this.acertos.set(socketId, { ms, pontos, posicao: 1, bonus: 0 });

    this.emitir('chat:mensagem', {
      tipo: 'acerto',
      jogadorId: socketId,
      nickname: jogador.nickname,
      avatar: jogador.avatar,
      pontos,
      posicao: 1,
      ms,
      necessarias: 1
    });
    this.emitir('rodada:acertou', {
      jogadorId: socketId,
      totalAcertos: this.acertos.size,
      totalJogadores: this.jogam.size,
      placar: this.placar()
    });

    this.agendar(() => this.encerrarRodada(), MS_ENTRE_VEZES);
    return { veredito: 'certo', pontos, posicao: 1, necessarias: 1 };
  }

  /* ----------------------------- Cante o refrao ----------------------------- */

  /**
   * A musica da rodada: uma das que tem refrao em refroes.js, sem repetir na
   * partida enquanto houver outra. A frase e a resposta e fica so aqui.
   */
  perguntaCante() {
    const todas = cante.musicasComRefrao();
    if (!todas.length) throw new Error('Nenhuma musica com refrao em server/refroes.js.');
    let livres = todas.filter((n) => !this.audiosUsados.has(`/audio/musica-${n}.mp3`));
    if (!livres.length) {
      for (const n of todas) this.audiosUsados.delete(`/audio/musica-${n}.mp3`);
      livres = todas;
    }
    const r = cante.rodadaDe(livres[Math.floor(Math.random() * livres.length)]);
    this.audiosUsados.add(r.audio);
    const id = `cante:${r.nome}`;
    return {
      id,
      pergunta: 'Cante a primeira frase do refrao!',
      imagem: null,
      audio: r.audio,
      audioInicio: r.audioInicio,
      audioLimiteMs: r.audioLimiteMs,
      opcoes: null,
      opcaoCerta: null,
      letra: null,
      resposta: r.frase,
      aceita: [],
      itens: [{ oficial: r.frase, variantes: [] }],
      saga: null,
      necessarias: 1,
      fixo: true,
      categoria: cante.CATEGORIA_CANTE,
      difBase: 40,
      dificuldade: dificuldade.dificuldadeDe(id, 40),
      cante: {
        frase: r.frase, mascara: r.mascara, trecho: r.trecho,
        lingua: r.lingua, titulo: r.titulo, artista: r.artista
      }
    };
  }

  /** A musica comecou a tocar. Ja da para apertar; quando ela para, abre a janela. */
  abrirCante() {
    this.cante = { vez: null, tentaram: new Set(), cantaram: [], fase: 'tocando' };
    this.agendar(() => this.abrirJanelaCante(), this.perguntaAtual.audioLimiteMs);
  }

  /**
   * Ninguem esta cantando: a mesa tem um tempo para apertar. Sem ninguem,
   * a rodada acaba.
   */
  abrirJanelaCante() {
    if (this.estado !== 'pergunta' || !this.cante || this.cante.vez) return;
    this.cante.fase = 'janela';
    this.inicioVez = Date.now();
    this.emitir('cante:janela', { duracaoMs: cante.MS_JANELA_CANTE, tentaram: [...this.cante.tentaram] });
    this.agendar(() => this.encerrarRodada(), cante.MS_JANELA_CANTE);
  }

  /**
   * Apertou o microfone. O primeiro leva a vez: a musica para para todo mundo
   * e ele tem MS_VEZ_CANTE para cantar. Cada um tenta uma vez por musica.
   */
  pedirVezCante(socketId) {
    const jogador = this.jogadores.get(socketId);
    if (!jogador) return { erro: 'Voce nao esta nesta sala.' };
    if (!this.ehCante()) return { erro: 'Esta rodada nao e de cantar.' };
    if (this.ehTela(socketId)) return { erro: 'Este aparelho e a tela do jogo presencial: ele nao canta.' };
    if (this.pausa) return { erro: 'O jogo esta pausado.' };
    if (this.estado !== 'pergunta' || !this.cante) return { erro: 'Nao ha musica tocando agora.' };
    if (!this.jogam.has(socketId)) return { erro: 'Voce entra na proxima musica.' };
    const c = this.cante;
    // Alguem ja acertou, ou todo mundo ja tentou: a rodada esta fechando.
    if (c.fase === 'acabou') return { erro: 'Esta musica ja acabou.' };
    if (c.vez) {
      const quem = this.jogadores.get(c.vez);
      return { erro: c.vez === socketId ? 'Ja e a sua vez: cante!' : `${quem ? quem.nickname : 'Alguem'} apertou antes.` };
    }
    if (c.tentaram.has(socketId)) return { erro: 'Voce ja tentou nesta musica.' };

    c.vez = socketId;
    c.fase = 'cantando';
    this.inicioVez = Date.now();
    const duracaoMs = cante.MS_VEZ_CANTE + this.folgaPresencial();
    // O relogio da rodada vira o da vez: se o texto nao chegar, a vez passa.
    // `duracaoMs` e o tempo de cantar; depois dele o texto ainda tem
    // MS_ESPERA_TEXTO_CANTE para chegar (o navegador transcreve devagar).
    this.agendar(() => this.fimVezCante(socketId, null, 'tempo'), duracaoMs + cante.MS_ESPERA_TEXTO_CANTE);
    this.emitir('cante:vez', {
      jogadorId: socketId,
      nickname: jogador.nickname,
      avatar: jogador.avatar,
      duracaoMs
    });
    return { ok: true, lingua: this.perguntaAtual.cante.lingua, duracaoMs };
  }

  /**
   * O que quem esta na vez cantou, ja transcrito pelo navegador (ou escrito,
   * em navegador sem reconhecimento de voz). Uma resposta por vez.
   */
  respostaCante(socketId, texto, como = 'voz') {
    const jogador = this.jogadores.get(socketId);
    if (!jogador) return { erro: 'Voce nao esta nesta sala.' };
    if (this.estado !== 'pergunta' || !this.cante || this.cante.vez !== socketId) {
      return { erro: 'Nao e a sua vez de cantar.' };
    }
    const ouvido = String(texto || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXTO);
    const r = cante.compararFrase(ouvido, this.perguntaAtual.cante.frase);
    this.cante.cantaram.push({
      jogadorId: socketId, nickname: jogador.nickname, avatar: jogador.avatar,
      texto: ouvido, certo: r.certo, fracao: Math.round(r.fracao * 100) / 100, como
    });
    this.emitir('cante:cantou', {
      jogadorId: socketId, nickname: jogador.nickname, texto: ouvido, certo: r.certo, como
    });
    if (!r.certo) {
      this.fimVezCante(socketId, ouvido, 'errou');
      return { veredito: 'errou', fracao: r.fracao };
    }

    this.cante.vez = null;
    this.cante.fase = 'acabou';
    const agora = Date.now();
    const ms = agora - this.inicioPergunta;
    const pontos = cante.PONTOS_CANTE;
    jogador.pontos += pontos;
    jogador.acertos += 1;
    this.pontosRodada.set(socketId, pontos);
    this.primeiroAcertoEm = agora;
    this.acertos.set(socketId, { ms, pontos, posicao: 1, bonus: 0 });
    this.emitir('chat:mensagem', {
      tipo: 'acerto',
      jogadorId: socketId,
      nickname: jogador.nickname,
      avatar: jogador.avatar,
      pontos,
      posicao: 1,
      ms,
      necessarias: 1
    });
    this.emitir('rodada:acertou', {
      jogadorId: socketId,
      totalAcertos: this.acertos.size,
      totalJogadores: this.jogam.size,
      placar: this.placar()
    });
    this.agendar(() => this.encerrarRodada(), MS_ENTRE_VEZES);
    return { veredito: 'certo', pontos, posicao: 1, necessarias: 1 };
  }

  /**
   * A vez acabou sem acerto: cantou errado ou o tempo passou. Se ainda tem
   * quem nao tentou, a janela abre de novo; senao, a rodada acaba.
   */
  fimVezCante(socketId, texto, motivo) {
    const c = this.cante;
    if (this.estado !== 'pergunta' || !c || c.vez !== socketId) return;
    c.vez = null;
    c.tentaram.add(socketId);
    const jogador = this.jogadores.get(socketId);
    if (motivo === 'tempo') {
      if (jogador) this.avisar(`${jogador.nickname} deixou o tempo passar.`);
      c.cantaram.push({
        jogadorId: socketId, nickname: jogador ? jogador.nickname : '?', avatar: jogador ? jogador.avatar : '',
        texto: '', certo: false, fracao: 0, como: 'tempo'
      });
    }
    this.emitir('cante:passou', { jogadorId: socketId, motivo });
    const faltam = this.esperados().some((id) => !c.tentaram.has(id));
    if (!faltam) {
      c.fase = 'acabou';
      this.agendar(() => this.encerrarRodada(), MS_ENTRE_VEZES);
      return;
    }
    this.agendar(() => this.abrirJanelaCante(), MS_ENTRE_VEZES);
  }

  /**
   * Toda mensagem digitada passa por aqui: pode ser um acerto, um "quase" ou
   * uma mensagem de chat comum.
   */
  palpitar(socketId, texto) {
    const jogador = this.jogadores.get(socketId);
    if (!jogador) return { erro: 'Voce nao esta nesta sala.' };
    if (this.pausa) return { erro: 'O jogo esta pausado. O chat volta quando ele continuar.' };

    const limpo = String(texto || '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXTO);
    if (!limpo) return { erro: 'Escreva alguma coisa.' };

    const agora = Date.now();
    if (agora - jogador.ultimaMensagem < INTERVALO_MENSAGENS) {
      return { erro: 'Devagar! Espere um instante.' };
    }
    jogador.ultimaMensagem = agora;

    // Presente Grego: durante o leilão o chat fica fechado para todo mundo.
    // Quem está leiloando já leu a pergunta, e uma frase solta entregaria o
    // assunto para quem vai ter que responder.
    if (this.estado === 'leilao') {
      return { erro: 'O leilao esta rolando. O chat volta quando ele acabar.' };
    }

    // Fora de rodada (saguão, resultado, fim) é chat puro.
    const rodadaViva = this.perguntaAtual && (this.estado === 'pergunta' || this.estado === 'categoria');
    // A tela do presencial nao joga: o que ela escreve e so conversa.
    // Eu te conheço: a resposta e o arrasto das cartas, o chat e so conversa.
    if (!rodadaViva || this.ehTela(socketId) || this.ehEuTeConheco()) {
      this.publicarChat(jogador, limpo);
      return { veredito: 'chat' };
    }

    // Cante o refrao: a resposta e cantada, o chat e conversa. So quem esta
    // na vez e escreve vale como resposta: e o caminho de quem esta num
    // navegador sem reconhecimento de voz.
    if (this.ehCante() && this.estado === 'pergunta') {
      if (this.cante && this.cante.vez === socketId) return this.respostaCante(socketId, limpo, 'escrita');
      this.publicarChat(jogador, limpo);
      return { veredito: 'chat' };
    }

    // Senso Comum: o chat e o chute, escondido ate a vez fechar. Quem saiu da
    // rodada nao escreve: soprar a resposta para quem ainda chuta seria facil.
    if (this.ehSenso()) {
      if (this.estado === 'categoria') {
        this.publicarChat(jogador, limpo);
        return { veredito: 'chat' };
      }
      return this.chutarSenso(socketId, limpo);
    }

    // Maria vai com as outras: enquanto a mesa escreve, o chat fecha — senao
    // o top de um vira cola para todo mundo.
    if (this.ehMaria()) {
      if (this.estado === 'categoria') {
        this.publicarChat(jogador, limpo);
        return { veredito: 'chat' };
      }
      return { erro: 'Agora e escrever o seu top 5. O chat volta no resultado.' };
    }

    // Carta na manga: o chat fecha ate o resultado — uma frase entregaria de
    // quem e a carta.
    if (this.ehCarta() && this.estado === 'pergunta') {
      return { erro: 'Agora e escolher as cartas. O chat volta no resultado.' };
    }
    if (this.ehCarta()) {
      this.publicarChat(jogador, limpo);
      return { veredito: 'chat' };
    }

    // Dando dicas tem duas bocas na rodada, e elas dizem coisas diferentes:
    // uma manda palavras soltas, a outra chuta a palavra secreta. Resolve tudo
    // ali, antes da conta de itens que os outros modos fazem.
    if (this.ehDandoDicas() && this.estado === 'pergunta') {
      return this.falarNaEntrega(socketId, jogador, limpo);
    }

    // Nos leilões quem responde é só quem levou o leilão. Se os outros
    // pudessem escrever, soprariam a lista inteira.
    if (this.ehLeilao() && this.estado === 'pergunta') {
      if (!this.respondeNaEntrega(socketId)) {
        return { erro: 'So quem foi desafiado responde esta rodada.' };
      }
    }

    // Carrossel: enquanto a pergunta está no ar, só quem está na vez escreve.
    // O chat fica trancado para os outros — uma mensagem de quem não é da vez
    // entregaria a resposta de graça.
    if (this.ehCarrossel() && this.estado === 'pergunta') {
      if (!this.vivos.has(socketId)) {
        return { erro: 'Voce ja saiu desta rodada.' };
      }
      if (this.ordem[this.vez] !== socketId) {
        return { erro: 'Espere a sua vez.' };
      }
      // Alfabetizado: alem do item, conta a letra. Resolve tudo ali.
      if (this.ehAlfa()) return this.palpiteAlfa(socketId, jogador, limpo);
    }

    // Pergunta secreta: so quem esta na vez escreve, e o palpite dele se
    // resolve inteiro aqui.
    if (this.ehSecreta() && this.estado === 'pergunta') {
      return this.palpiteSecreto(socketId, jogador, limpo);
    }

    // 1 eh bom 2 ok 3 eh demais: o palpite e secreto ate a janela fechar. Da para
    // trocar de ideia quantas vezes quiser; vale o ultimo que ficou escrito.
    if (this.ehVeni() && this.estado === 'pergunta') {
      const trocou = this.palpitesVeni.has(socketId);
      this.palpitesVeni.set(socketId, limpo);
      this.emitir('veni:palpitou', {
        jogadorId: socketId,
        quantos: this.palpitesVeni.size,
        total: this.jogam.size
      });
      // Travar a resposta e simplesmente responder. Com a mesa inteira
      // travada nao ha o que esperar do relogio: as respostas abrem na hora.
      this.travarSeTodosResponderam();
      return { veredito: 'palpite', texto: limpo, trocou };
    }

    // Qual e a musica: a resposta e o clique numa opcao, entao o chat e so
    // conversa. Mas quem ja clicou podia escrever a opcao dele e entregar a
    // musica: o que parece com qualquer uma das quatro fica segurado.
    if (this.ehOpcoes() && this.estado === 'pergunta') {
      const entrega = (this.perguntaAtual.opcoes || [])
        .some((opcao) => avaliar(limpo, opcao, []).veredito !== 'chat');
      if (entrega) return { veredito: 'bloqueado' };
      this.publicarChat(jogador, limpo);
      return { veredito: 'chat' };
    }

    // Mede o palpite contra cada item que a pergunta aceita. No Modo Tempo há
    // um item só; na Escalada há vários e cada um conta uma vez.
    // No Carrossel a lista do que já foi dito é de todos: o que um respondeu
    // não serve para o próximo.
    // Nos leiloes a conta e da equipe: o que um parceiro ja disse nao vale de novo.
    const jaTenho = this.ehCarrossel()
      ? this.itensUsados
      : this.ehLeilao() && this.estado === 'pergunta' && this.leilao
        ? this.leilao.entregues
        : (this.progresso.get(socketId) || new Set());
    let novoItem = -1;
    let repetido = -1;
    let perto = false;
    // Do "quase" mais perto sai a dica: a grafia que a pessoa quase acertou.
    let quaseAlvo = null;
    let quaseErro = Infinity;

    // Varre a lista toda de propósito, sem parar no primeiro item livre: se o
    // palpite também bate num item que a pessoa já tem, vale como repetido.
    // Parando cedo, "Charlie Brown Jr" e "Charlie Brown Junior" marcavam dois
    // itens diferentes e a mesma resposta pontuava duas vezes.
    for (let i = 0; i < this.perguntaAtual.itens.length; i++) {
      const item = this.perguntaAtual.itens[i];
      const r = avaliar(limpo, item.oficial, item.variantes);

      if (r.veredito === 'certo') {
        if (jaTenho.has(i)) repetido = i;
        else if (novoItem < 0) novoItem = i;
      } else if (r.veredito === 'quase') {
        // No Carrossel, "quase" de um item que JA saiu nao vale como dica: a
        // mascara entregaria o que foi dito, e no as cegas lembrar e o jogo.
        if (this.ehCarrossel() && jaTenho.has(i)) continue;
        perto = true;
        if (r.erro < quaseErro) {
          quaseErro = r.erro;
          quaseAlvo = r.alvo;
        }
      }
    }
    if (repetido >= 0) novoItem = -1;

    // Carrossel: a vez se resolve aqui. Acertou, passa adiante. "Quase" é só
    // um aviso, e sobra tempo dos 9s para tentar de novo.
    if (this.ehCarrossel() && this.estado === 'pergunta') {
      if (novoItem >= 0) return this.acertoNoCarrossel(socketId, jogador, novoItem);
      if (perto) return { veredito: 'quase', dica: mascaraDeAcerto(limpo, quaseAlvo) };

      // Às cegas: errar não tira ninguém — só queima o relógio. O que elimina
      // é repetir o que já saiu, que é justamente o que o modo pede para
      // lembrar. E o palpite repetido não vai para o chat: lá ele diria a
      // todo mundo o que já foi dito.
      if (!this.mostraDitos()) {
        if (repetido < 0) return { veredito: 'errado' };
        this.eliminar(socketId, 'repetiu');
        return { veredito: 'eliminado', motivo: 'repetiu' };
      }

      // Visível: errar ou repetir o que está na tela, sai da rodada.
      const item = repetido >= 0 ? this.perguntaAtual.itens[repetido].oficial : null;
      this.publicarChat(jogador, limpo);
      this.eliminar(socketId, 'errou');
      return { veredito: 'eliminado', motivo: 'errou', repetido: item };
    }

    // Nos leilões errar não elimina — só queima o relógio, que já é o castigo.
    // Cada acerto é público, porque a mesa inteira está torcendo.
    if (this.ehLeilao() && this.estado === 'pergunta') {
      if (novoItem >= 0) return this.acertoNoPresente(socketId, jogador, novoItem);
      // O que bateu certinho num item ja entregue e repetido, mesmo que
      // lembre de leve outro item da lista.
      if (repetido >= 0) {
        return { veredito: 'repetido', item: this.perguntaAtual.itens[repetido].oficial };
      }
      if (perto) return { veredito: 'quase', dica: mascaraDeAcerto(limpo, quaseAlvo) };
      this.publicarChat(jogador, limpo);
      return { veredito: 'chat' };
    }

    // O mais perto: vale a distancia ate a referencia, e cada item conta uma
    // vez so na mesa — copiar do chat nao rende nada.
    if (this.ehRanking() && this.estado === 'pergunta') {
      if (this.acertos.has(socketId) || this.errouRanking.has(socketId)) {
        return { veredito: 'bloqueado' };
      }
      if (novoItem >= 0 && this.itensUsados.has(novoItem)) {
        repetido = novoItem;
        novoItem = -1;
      }
      if (novoItem >= 0) return this.acertoNoRanking(socketId, jogador, novoItem, agora);

      // Repetir nao gasta a vez: duas pessoas podem digitar o mesmo nome no
      // mesmo segundo, e quem chegou depois nao tem culpa disso.
      if (repetido >= 0) {
        return {
          veredito: 'repetido',
          item: this.perguntaAtual.itens[repetido].oficial,
          motivo: repetido === this.perguntaAtual.alvo ? 'referencia' : 'dito'
        };
      }
      if (perto) return { veredito: 'quase', dica: mascaraDeAcerto(limpo, quaseAlvo) };

      // Fora da lista: e uma vez so por rodada, entao a vez dele acabou aqui.
      this.errouRanking.add(socketId);
      this.publicarChat(jogador, limpo);
      if (this.todosAcertaram()) this.agendar(() => this.encerrarRodada(), MS_APOS_ULTIMO);
      return { veredito: 'errado', gastou: true };
    }

    // Quem ainda disputa a pergunta: ela esta no ar e a pessoa nao fechou.
    // Quem gastou as chances vira plateia, igual a quem ja acertou.
    const disputando = this.estado === 'pergunta' && !this.acertos.has(socketId);
    const semChances = disputando && this.chancesRestantes(jogador) === 0;

    // Filme de saga: "Harry Potter" nao e o filme, mas vale metade. Quem
    // acertou a saga continua tentando o filme. A saga nunca vai para o chat:
    // entregaria meia resposta a mesa.
    const saga = this.perguntaAtual && this.perguntaAtual.saga;
    if (saga && novoItem < 0 && repetido < 0) {
      const r = avaliar(limpo, saga[0], saga.slice(1));
      if (r.veredito !== 'chat') {
        if (!disputando) return { veredito: 'bloqueado' };
        if (semChances) return { veredito: 'bloqueado', motivo: 'chances' };
        if (this.sagas.has(socketId)) return { veredito: 'saga', repetida: true, bonus: BONUS_FILME_DA_SAGA };
        if (r.veredito === 'certo') return this.acertoDaSaga(socketId, jogador, agora);
        if (r.erro < quaseErro) {
          perto = true;
          quaseErro = r.erro;
          quaseAlvo = r.alvo;
        }
      }
    }

    // Longe de tudo: vai para todo mundo. Para quem ainda disputa, e tambem um
    // palpite errado — nao ha como separar conversa de chute.
    if (novoItem < 0 && repetido < 0 && !perto) {
      this.publicarChat(jogador, limpo);
      if (!disputando || semChances) return { veredito: 'chat' };
      return { veredito: 'chat', chances: this.gastarChance(jogador) };
    }

    // Perto de alguma resposta, mas essa pessoa não pode mais pontuar (já
    // completou, gastou as chances, ou a pergunta ainda nem apareceu): a
    // mensagem morre aqui.
    if (!disputando) return { veredito: 'bloqueado' };
    if (semChances) return { veredito: 'bloqueado', motivo: 'chances' };

    // Repetir o que ja disse nao gasta chance: nao e um palpite novo.
    if (novoItem < 0 && repetido >= 0) {
      return { veredito: 'repetido', item: this.perguntaAtual.itens[repetido].oficial };
    }

    // De 10% a 20% de erro: em vez de um "quase" seco, devolve o que ja bateu
    // — "c_ra" para quem escreveu "cera" com "cara" na frente. A mensagem
    // continua sendo so de quem escreveu, e gasta uma chance como qualquer erro.
    if (novoItem < 0) {
      return {
        veredito: 'quase',
        dica: mascaraDeAcerto(limpo, quaseAlvo),
        chances: this.gastarChance(jogador)
      };
    }

    /* --- acertou um item --- */
    jaTenho.add(novoItem);
    this.progresso.set(socketId, jaTenho);

    const nomeItem = this.perguntaAtual.itens[novoItem].oficial;
    const necessarias = this.perguntaAtual.necessarias;

    // Ainda falta responder mais: confirma só para quem escreveu, para não
    // entregar o item aos outros. Na Escalada o item não paga na hora: no
    // fim da rodada, quem lembrou mais fica na frente.
    if (jaTenho.size < necessarias) {
      return {
        veredito: 'item', item: nomeItem, pontos: 0,
        quantos: jaTenho.size, necessarias, livre: Boolean(this.perguntaAtual.livre)
      };
    }

    /* --- completou a rodada --- */
    const ms = agora - this.inicioPergunta;
    const posicao = this.acertos.size + 1;

    let pontos;
    let bonus = 0;
    // O que entra no placar agora (no filme de saga, quem ja tinha a saga so
    // recebe o bonus: a metade ja foi paga).
    let ganhoAgora;

    if (necessarias > 1) {
      // Escalada: fechou a lista, mas o ponto vem no fim, pela colocação.
      pontos = 0;
    } else if (this.perguntaAtual.saga) {
      // Filme de saga: a metade do relogio (paga agora, ou ja paga quando
      // acertou a saga) e mais o bonus do filme.
      const antes = this.sagas.get(socketId);
      const metade = antes ? antes.pontos : pontosDaSaga(ms, this.posicaoQueConta(this.quantosJaAcertaram() + 1));
      bonus = BONUS_FILME_DA_SAGA;
      pontos = metade + bonus;
      ganhoAgora = antes ? bonus : pontos;
      jogador.pontos += ganhoAgora;
      this.pontosRodada.set(socketId, pontos);
    } else if (this.ehDuelo()) {
      // Duelo da Copa (Corrida musical, pergunta de uma resposta da Escalada):
      // quem acerta primeiro ganha a rodada; quem acerta depois nao leva nada.
      pontos = posicao === 1 ? PONTOS_DUELO : 0;
      jogador.pontos += pontos;
      this.pontosRodada.set(socketId, pontos);
    } else {
      // Modo Tempo: faixa de 5s menos quem acertou antes.
      pontos = calcularPontos(ms, this.posicaoQueConta(posicao));
      jogador.pontos += pontos;
      this.pontosRodada.set(socketId, pontos);
    }

    if (this.primeiroAcertoEm === null) this.primeiroAcertoEm = agora;

    this.acertos.set(socketId, { ms, pontos, posicao, bonus });
    jogador.acertos += 1;

    this.emitir('chat:mensagem', {
      tipo: 'acerto',
      jogadorId: socketId,
      nickname: jogador.nickname,
      avatar: jogador.avatar,
      pontos: ganhoAgora ?? pontos,
      bonus,
      posicao,
      ms,
      necessarias
    });

    this.emitir('rodada:acertou', {
      jogadorId: socketId,
      totalAcertos: this.acertos.size,
      totalJogadores: this.jogam.size,
      placar: this.placar()
    });

    if (this.ninguemMaisPontua()) {
      this.agendar(() => this.encerrarRodada(), MS_APOS_ULTIMO);
    }

    return { veredito: 'certo', pontos, bonus, posicao, item: nomeItem, quantos: jaTenho.size, necessarias };
  }

  /** Quantos ja acertaram alguma coisa nesta rodada: o filme ou so a saga. */
  quantosJaAcertaram() {
    return new Set([...this.acertos.keys(), ...this.sagas.keys()]).size;
  }

  /**
   * Filme de saga: a pessoa acertou a saga, nao o filme. Leva a metade dos
   * pontos do relogio agora e segue na pergunta, com as chances que tinha,
   * para tentar o filme e o bonus. A mesa ve que ela acertou a saga, nao qual.
   */
  acertoDaSaga(socketId, jogador, agora) {
    const ms = agora - this.inicioPergunta;
    const posicao = this.quantosJaAcertaram() + 1;
    const pontos = pontosDaSaga(ms, this.posicaoQueConta(posicao));
    jogador.pontos += pontos;
    this.pontosRodada.set(socketId, pontos);
    this.sagas.set(socketId, { ms, pontos, posicao });

    this.emitir('chat:mensagem', {
      tipo: 'acerto',
      saga: true,
      jogadorId: socketId,
      nickname: jogador.nickname,
      avatar: jogador.avatar,
      pontos,
      ms
    });
    this.emitir('rodada:acertou', {
      jogadorId: socketId,
      totalAcertos: this.acertos.size,
      totalJogadores: this.jogam.size,
      placar: this.placar()
    });
    return { veredito: 'saga', pontos, bonus: BONUS_FILME_DA_SAGA };
  }

  /**
   * Carrossel: alguém respondeu certo na sua vez. O item sai de circulação
   * para todo mundo, valem 2 pontos e a vez passa adiante.
   */
  acertoNoCarrossel(socketId, jogador, indice, nome = null) {
    this.itensUsados.add(indice);

    const meus = this.progresso.get(socketId) || new Set();
    meus.add(indice);
    this.progresso.set(socketId, meus);
    // O ponto vem no fim, pela colocacao: aqui so a vez anda.

    // O alfabetizado mostra a forma que a pessoa disse ("Messi" no M), nao o
    // nome oficial ("Lionel Messi" no M parece erro).
    const nomeItem = nome || this.perguntaAtual.itens[indice].oficial;

    // No visível o acerto é público de propósito: os outros precisam saber o
    // que já saiu para não repetir na vez deles. No às cegas o nome NÃO vai —
    // é o que cada um tem que lembrar sozinho, e mandar no chat era entregar
    // a lista inteira.
    this.emitir('chat:mensagem', {
      tipo: 'acerto',
      jogadorId: socketId,
      nickname: jogador.nickname,
      avatar: jogador.avatar,
      pontos: 0,
      texto: this.mostraDitos() ? nomeItem : null,
      item: true
    });
    this.emitir('rodada:acertou', {
      jogadorId: socketId,
      totalAcertos: this.itensUsados.size,
      totalJogadores: this.jogam.size,
      placar: this.placar()
    });

    this.avancarVez();
    return { veredito: 'item', item: nomeItem, pontos: 0 };
  }

  /**
   * Carrossel alfabetizado: o palpite de quem esta na vez.
   *
   * A letra e a da forma que casou com o que a pessoa escreveu: "Messi"
   * vale o M, "Lionel Messi" vale o L. Um palpite pode casar com mais de um
   * item; vale o primeiro numa letra livre. Sem nenhum, a resposta certa
   * numa letra ja usada (ou um item que ja saiu) elimina, como o erro.
   * "Quase" so avisa: sobra relogio para corrigir.
   */
  palpiteAlfa(socketId, jogador, texto) {
    const itens = this.perguntaAtual.itens;
    let livre = null;
    let ocupada = null;
    let quaseAlvo = null;
    let quaseErro = Infinity;

    for (let i = 0; i < itens.length; i++) {
      const r = avaliar(texto, itens[i].oficial, itens[i].variantes);
      if (r.veredito === 'certo') {
        const letra = letraDe(r.alvo);
        const usado = this.itensUsados.has(i);
        if (!usado && letra && !this.letrasUsadas.has(letra)) {
          if (!livre) livre = { indice: i, letra, forma: r.alvo };
        } else if (!ocupada) {
          ocupada = { letra, repetiu: usado };
        }
      } else if (r.veredito === 'quase' && !this.itensUsados.has(i) && r.erro < quaseErro
          && !this.letrasUsadas.has(letraDe(r.alvo))) {
        // A dica de grafia so para letra livre: numa usada ela so levaria a pessoa a sair.
        quaseErro = r.erro;
        quaseAlvo = r.alvo;
      }
    }

    if (livre) {
      this.letrasUsadas.set(livre.letra, { forma: livre.forma, jogadorId: socketId, nickname: jogador.nickname });
      const r = this.acertoNoCarrossel(socketId, jogador, livre.indice, livre.forma);
      return { ...r, letra: livre.letra };
    }
    if (ocupada) {
      this.publicarChat(jogador, texto);
      const motivo = ocupada.repetiu ? 'repetiu' : 'letra';
      this.eliminar(socketId, motivo);
      return { veredito: 'eliminado', motivo, letra: ocupada.letra };
    }
    if (quaseAlvo) return { veredito: 'quase', dica: mascaraDeAcerto(texto, quaseAlvo) };

    this.publicarChat(jogador, texto);
    this.eliminar(socketId, 'errou');
    return { veredito: 'eliminado', motivo: 'errou' };
  }

  /**
   * Dando dicas: tudo que a dupla vencedora digita durante a entrega.
   *
   * Quem deu o lance manda DICAS — uma palavra de cada vez, e so tem as que
   * prometeu. O parceiro manda PALPITES. O resto da mesa assiste calado: quem
   * leiloou pelas outras duplas ja viu a palavra e entregaria tudo numa frase.
   */
  falarNaEntrega(socketId, jogador, texto) {
    const leilao = this.leilao;
    if (!leilao || !leilao.respondedor) return { veredito: 'bloqueado' };

    if (socketId === leilao.quemApostou) return this.darDica(socketId, jogador, texto);
    if (socketId === leilao.respondedor) return this.chutarPalavra(socketId, jogador, texto);
    return { erro: 'So a dupla que levou o leilao fala nesta rodada.' };
  }

  /** Uma dica na mesa: uma palavra, e nunca a resposta disfarcada. */
  darDica(socketId, jogador, texto) {
    const leilao = this.leilao;
    if (leilao.acertouEm !== null) return { erro: 'Seu parceiro ja acertou!' };
    if (/\s/.test(texto)) return { erro: 'Cada dica e uma palavra so.' };
    if (leilao.dicasUsadas.length >= leilao.aposta) {
      return { erro: 'Suas dicas acabaram. Agora e torcer.' };
    }
    if (this.dicaEntregaAPalavra(texto)) {
      return { erro: 'Essa palavra entrega a resposta. Escolha outra — esta nao conta.' };
    }

    leilao.dicasUsadas.push(texto);
    const restam = leilao.aposta - leilao.dicasUsadas.length;

    // A dica vai para a mesa inteira: e o espetaculo da rodada, e quem esta
    // de fora precisa ver do que a dupla foi capaz.
    this.publicarChat(jogador, texto);
    this.emitir('dicas:nova', {
      jogadorId: socketId,
      dica: texto,
      indice: leilao.dicasUsadas.length,
      total: leilao.aposta
    });

    return { veredito: 'dica', dica: texto, quantas: leilao.dicasUsadas.length, restam };
  }

  /** O palpite de quem esta adivinhando. Errar so queima relogio. */
  chutarPalavra(socketId, jogador, texto) {
    if (this.leilao.acertouEm !== null) return { veredito: 'bloqueado' };

    const alvo = this.perguntaAtual.itens[0];
    const r = avaliar(texto, alvo.oficial, alvo.variantes);

    if (r.veredito === 'certo') return this.acertoNaDica(socketId, jogador);
    if (r.veredito === 'quase') return { veredito: 'quase', dica: mascaraDeAcerto(texto, r.alvo) };

    // Errou: vai para o chat de propósito. Quem esta dando as dicas precisa
    // ouvir o chute torto para saber por onde puxar a proxima palavra.
    this.publicarChat(jogador, texto);
    return { veredito: 'chat' };
  }

  /**
   * A palavra saiu: a rodada acaba aqui e a conta e feita no `pagarDicas`.
   *
   * Guarda em que dica veio o acerto — nao muda a pontuacao (a rodada vale o
   * mesmo por uma dica ou por dez), mas e a historia que a tela conta.
   */
  acertoNaDica(socketId, jogador) {
    const palavra = this.perguntaAtual.resposta;
    this.leilao.acertouEm = this.leilao.dicasUsadas.length;
    this.progresso.set(socketId, new Set([0]));

    this.emitir('chat:mensagem', {
      tipo: 'acerto',
      jogadorId: socketId,
      nickname: jogador.nickname,
      avatar: jogador.avatar,
      pontos: 0,
      texto: palavra,
      item: true
    });
    this.emitir('dicas:acertou', {
      jogadorId: socketId,
      palavra,
      dicas: this.leilao.acertouEm,
      prometidas: this.leilao.aposta
    });

    this.agendar(() => this.encerrarRodada(), MS_APOS_ULTIMO);
    return { veredito: 'certo', item: palavra, quantos: 1, necessarias: 1, pontos: 0 };
  }

  /**
   * A dica esta carregando a resposta?
   *
   * Vale para os dois lados: `senna` dentro de "Ayrton Senna" e "formigueiro"
   * em volta de `Formiga`. Tres letras ja bastam para entregar (`sol` dentro
   * de `solar`), e perder uma dica boa por excesso de zelo custa menos do que
   * ver a palavra escapar de graca.
   */
  dicaEntregaAPalavra(texto) {
    const limpa = normalizar(texto);
    if (!limpa) return false;

    const formas = [this.perguntaAtual.resposta, ...(this.perguntaAtual.aceita || [])]
      .map(normalizar)
      .filter(Boolean);

    return formas.some((forma) => forma === limpa
      || (forma.length >= MIN_LETRAS_ENTREGA && limpa.includes(forma))
      || (limpa.length >= MIN_LETRAS_ENTREGA && forma.includes(limpa)));
  }

  /**
   * Presente Grego: um item entregue. Ainda não vale ponto nenhum — no fim é
   * tudo ou nada, e quem leva é a equipe que apostou ou a que duvidou.
   */
  acertoNoPresente(socketId, jogador, indice) {
    const meus = this.progresso.get(socketId) || new Set();
    meus.add(indice);
    this.progresso.set(socketId, meus);
    this.itensUsados.add(indice);
    this.leilao.entregues.add(indice);
    const entregues = this.leilao.entregues.size;

    const nomeItem = this.perguntaAtual.itens[indice].oficial;
    const aposta = this.leilao.aposta;

    this.emitir('chat:mensagem', {
      tipo: 'acerto',
      jogadorId: socketId,
      nickname: jogador.nickname,
      avatar: jogador.avatar,
      pontos: 0,
      texto: nomeItem
    });
    this.emitir('presente:progresso', {
      jogadorId: socketId,
      nickname: jogador.nickname,
      item: nomeItem,
      quantos: entregues,
      aposta
    });

    // Entregou o prometido: não faz sentido segurar o resto do relógio.
    if (entregues >= aposta) this.agendar(() => this.encerrarRodada(), MS_APOS_ULTIMO);

    return { veredito: 'item', item: nomeItem, quantos: entregues, necessarias: aposta };
  }

  publicarChat(jogador, texto) {
    this.emitir('chat:mensagem', {
      tipo: 'jogador',
      jogadorId: jogador.id,
      nickname: jogador.nickname,
      avatar: jogador.avatar,
      texto
    });
  }

  /** Aviso do sistema no chat (início de rodada, resposta revelada...). */
  avisar(texto, destaque = false) {
    this.emitir('chat:mensagem', { tipo: 'sistema', texto, destaque });
  }

  todosAcertaram() {
    const esperados = this.esperados();
    // O mais perto: quem chutou fora da lista tambem ja jogou a vez
    // dele, entao nao ha mais o que esperar dele nesta rodada.
    return esperados.length > 0 && esperados.every((id) => this.acertos.has(id)
      || (this.ehRanking() && this.errouRanking.has(id)));
  }

  /**
   * A rodada nao tem mais o que esperar: cada um acertou, gastou a vez (Mais
   * ou Menos Pontos) ou gastou as chances. Diferente de `todosAcertaram`, que
   * decide a espera do resultado: quem ficou sem chances nao acertou, e a tela
   * da resposta fica o tempo cheio para essa pessoa.
   */
  ninguemMaisPontua() {
    const esperados = this.esperados();
    if (!esperados.length) return false;
    // Eu te conheço: quem fecha a rodada sao as confirmacoes, nao os acertos.
    if (this.ehEuTeConheco() || this.ehMaria() || this.ehSenso() || this.ehCarta()) return false;
    // Pergunta secreta: quem fecha e a roda — um acerto, ou a palavras acabando.
    // Cante o refrao: quem fecha e a vez — um acerto, ou todo mundo tentou.
    if (this.ehSecreta() || this.ehCante()) return false;
    // Qual e a musica e Alternativas: cada um clica uma vez, certo ou errado.
    if (this.ehOpcoes()) {
      return esperados.every((id) => this.opcoesEscolhidas.has(id));
    }
    return esperados.every((id) => this.acertos.has(id)
      || this.errouRanking.has(id) || this.chancesRestantes(this.jogadores.get(id)) === 0);
  }

  /**
   * Modo Tempo e Escalada: todos respondem a mesma pergunta ao mesmo tempo,
   * digitando livre. Os outros modos ja tem regra propria para o palpite — a
   * vez do Carrossel, o respondedor do leilao, a vez unica do O mais perto, o palpite fechado do 1 eh bom.
   */
  usaChances() {
    return !this.ehCarrossel() && !this.ehLeilao() && !this.ehRanking() && !this.ehVeni()
      && !this.ehOpcoes() && !this.ehEuTeConheco() && !this.ehSecreta() && !this.ehMaria() && !this.ehSenso()
      && !this.ehCante() && !this.ehCarta();
  }

  /**
   * Qual e a musica: o clique numa das quatro opcoes. Vale um por pessoa, e
   * nao da para trocar. Certo, na sala do modo vale de 1000 a 100 so pelo
   * relogio (`pontosQualMusica`); sorteado na Bagunca, leva os pontos do Modo
   * Tempo: 10 nos primeiros 5s, 1 a menos a cada 5s, e 1 a menos para cada um
   * que acertou antes. Errado, zero.
   *
   * Ninguem fica sabendo na hora se acertou — nem quem clicou. A certa so
   * aparece no resultado, senao a mesa descobriria pelo placar ou pela cara
   * de quem clicou antes.
   */
  escolherOpcao(socketId, indice) {
    const jogador = this.jogadores.get(socketId);
    if (!jogador) return { erro: 'Voce nao esta nesta sala.' };
    if (!this.ehOpcoes()) return { erro: 'Esta sala nao joga com opcoes.' };
    if (this.ehTela(socketId)) return { erro: 'Este aparelho e a tela do jogo presencial: ele nao joga.' };
    if (this.pausa) return { erro: 'O jogo esta pausado.' };
    if (this.estado !== 'pergunta' || !this.perguntaAtual || !this.perguntaAtual.opcoes) {
      return { erro: this.ehQualMusica() ? 'Nao ha musica tocando agora.' : 'Nao ha pergunta aberta agora.' };
    }
    if (this.alternativasAbertas === false) return { erro: 'Espere as alternativas aparecerem.' };
    if (!Number.isInteger(indice) || indice < 0 || indice >= this.perguntaAtual.opcoes.length) {
      return { erro: 'Essa opcao nao existe.' };
    }
    if (this.opcoesEscolhidas.has(socketId)) {
      return { erro: this.ehQualMusica() ? 'Voce ja escolheu nesta musica.' : 'Voce ja escolheu nesta pergunta.' };
    }

    const ms = Date.now() - this.inicioPergunta;
    this.opcoesEscolhidas.set(socketId, { indice, ms });

    if (indice === this.perguntaAtual.opcaoCerta) {
      // Na sala do modo, so o relogio: 1000 caindo ate 100. Sorteado na
      // Bagunca, como no Modo Tempo: o relogio tira 1 a cada 5s, e cada um que
      // acertou antes tira mais 1.
      const posicao = this.acertos.size + 1;
      // No Modo Tempo por alternativas a reta vai do inicio ao fim do tempo da pergunta.
      // E no campeonato so de alternativas (`porReta`) as duas rodadas pagam assim.
      const pontos = this.config.modo === 'qual-musica' || (this.config.porReta && this.ehQualMusica())
        ? pontosQualMusica(ms, this.limiteMusicaMs())
        : this.config.modo === 'tempo' || this.config.porReta
          ? pontosQualMusica(ms, this.duracaoPerguntaMs || this.config.segundosPorPergunta * 1000)
          : calcularPontos(ms, this.posicaoQueConta(posicao));
      jogador.pontos += pontos;
      jogador.acertos += 1;
      this.pontosRodada.set(socketId, pontos);
      this.acertos.set(socketId, { ms, pontos, posicao, bonus: 0 });
      if (this.primeiroAcertoEm === null) this.primeiroAcertoEm = Date.now();
    }

    // Vai o instante do clique (nao em que clicou): a barra do tempo marca
    // a foto de cada um no ponto em que escolheu.
    this.emitir('qual:escolheu', {
      jogadorId: socketId,
      ms,
      quantos: this.opcoesEscolhidas.size,
      total: this.jogam.size
    });

    if (this.ninguemMaisPontua()) this.agendar(() => this.encerrarRodada(), MS_APOS_ULTIMO);
    return { ok: true, indice };
  }

  /** Quantos palpites errados a pessoa ainda pode dar nesta pergunta. */
  chancesRestantes(jogador) {
    if (!this.usaChances()) return Infinity;
    const gastas = this.chancesGastas.get(jogador.id) || 0;
    return Math.max(CHANCES_POR_PERGUNTA - gastas, 0);
  }

  /**
   * Um palpite errado: desconta uma chance e devolve quantas sobraram. Quem
   * gastou a ultima pode ser justamente quem a rodada ainda esperava.
   */
  gastarChance(jogador) {
    this.chancesGastas.set(jogador.id, (this.chancesGastas.get(jogador.id) || 0) + 1);
    const restam = this.chancesRestantes(jogador);
    if (restam === 0 && this.ninguemMaisPontua()) {
      this.agendar(() => this.encerrarRodada(), MS_APOS_ULTIMO);
    }
    return restam;
  }

  /**
   * Fecha a conta do Presente Grego: é tudo ou nada.
   *
   * Entregou o que foi prometido, a equipe que apostou leva 10 cada; faltou um
   * item que seja, cada um das OUTRAS equipes leva 5. O lance alto não rende
   * mais ponto — rende o leilão, e o risco de não entregar.
   */
  pagarPresente() {
    const leilao = this.leilao;
    if (!leilao || !leilao.respondedor) return;

    leilao.ditas = leilao.entregues.size;
    leilao.conseguiu = leilao.ditas >= leilao.aposta;
    leilao.premio = leilao.conseguiu ? PONTOS_LEILAO : CONSOLO_LEILAO;

    const apostou = this.equipePorId(leilao.equipeAposta);
    const ids = leilao.conseguiu
      ? (apostou ? apostou.jogadores : [])
      : this.equipes.filter((e) => e.id !== leilao.equipeAposta).flatMap((e) => e.jogadores);
    this.pagarLeilao(ids, leilao.premio);

    if (!leilao.conseguiu) return;
    for (const id of leilao.respondedores) {
      const entregador = this.jogadores.get(id);
      if (entregador) entregador.acertos += 1;
    }
  }

  /**
   * Fecha a conta do Dando dicas: a rodada e que vale, nao a dica.
   *
   * Sair em uma dica ou em dez paga igual — o lance baixo nao rende mais
   * ponto, rende o direito de tentar. O que ele compra e o risco: se a palavra
   * nao sai, cada um das OUTRAS duplas leva 5, como nos outros leiloes.
   */
  pagarDicas() {
    const leilao = this.leilao;
    if (!leilao || !leilao.respondedor) return;

    leilao.ditas = leilao.dicasUsadas.length;
    leilao.conseguiu = leilao.acertouEm !== null;
    leilao.premio = leilao.conseguiu ? PONTOS_LEILAO : CONSOLO_LEILAO;

    // Só as duplas que estavam no leilão dividem a rodada; uma dupla que se
    // desfez no meio não leva nada.
    const donas = leilao.conseguiu
      ? [this.equipePorId(leilao.equipeAposta)]
      : leilao.equipes.filter((id) => id !== leilao.equipeAposta).map((id) => this.equipePorId(id));
    this.pagarLeilao(donas.filter(Boolean).flatMap((dupla) => this.presentesDe(dupla)), leilao.premio);

    const adivinhou = this.jogadores.get(leilao.respondedor);
    if (adivinhou && leilao.conseguiu) adivinhou.acertos += 1;
  }

  /**
   * Leilao Geral: quem levou o leilao e entregou o que prometeu leva 10. Se
   * nao chegou la, nao leva nada — e cada um dos outros leva 5.
   */
  pagarLeilaoGeral() {
    const leilao = this.leilao;
    if (!leilao || !leilao.respondedor) return;

    leilao.ditas = leilao.entregues.size;
    leilao.conseguiu = leilao.ditas >= leilao.aposta;
    leilao.premio = leilao.conseguiu ? this.premioDoLeilaoGeral() : 0;
    leilao.consolo = leilao.conseguiu ? 0 : CONSOLO_LEILAO;

    const dono = this.jogadores.get(leilao.respondedor);
    if (dono && leilao.conseguiu) {
      this.pagarLeilao([dono.id], leilao.premio);
      dono.acertos += 1;
    }

    if (leilao.consolo <= 0) return;
    const outros = [...this.jogam.keys()].filter((id) => id !== leilao.respondedor);
    this.pagarLeilao(outros, leilao.consolo);
  }

  /**
   * O mais perto: a resposta vale pela distancia ate a referencia.
   *
   * `distancia` e quantas posicoes separam o item da referencia (o 6o e o 8o,
   * com referencia no 7o, estao a 1). No fim da rodada quem ficou mais perto
   * leva 10, o seguinte 9, e distancias iguais empatam (`pagarRanking`). O
   * item dito vai publico no chat, sem a posicao — senao os outros repetiriam,
   * e a posicao entregaria a vizinhanca da lista.
   */
  acertoNoRanking(socketId, jogador, indice, agora) {
    const distancia = Math.abs(indice - this.perguntaAtual.alvo);
    const nomeItem = this.perguntaAtual.itens[indice].oficial;
    const ms = agora - this.inicioPergunta;
    const posicao = this.acertos.size + 1;

    this.itensUsados.add(indice);
    this.progresso.set(socketId, new Set([indice]));

    if (this.primeiroAcertoEm === null) this.primeiroAcertoEm = agora;
    this.acertos.set(socketId, { ms, pontos: 0, posicao, bonus: 0, distancia, lugarNaLista: indice + 1 });
    jogador.acertos += 1;

    this.emitir('chat:mensagem', {
      tipo: 'acerto',
      jogadorId: socketId,
      nickname: jogador.nickname,
      avatar: jogador.avatar,
      pontos: 0,
      posicao,
      ms,
      necessarias: 1,
      texto: nomeItem,
      item: true
    });

    this.emitir('rodada:acertou', {
      jogadorId: socketId,
      totalAcertos: this.acertos.size,
      totalJogadores: this.jogam.size,
      placar: this.placar()
    });

    if (this.todosAcertaram()) this.agendar(() => this.encerrarRodada(), MS_APOS_ULTIMO);

    return { veredito: 'certo', pontos: 0, distancia, posicao, item: nomeItem, quantos: 1, necessarias: 1 };
  }

  /* ------------------------ Pontos pela colocacao ------------------------ */

  /**
   * Paga a rodada pela colocacao. `marcas` diz quanto cada um fez (itens
   * lembrados, valor da resposta, ate onde chegou no carrossel); quem fez 0
   * nao entra. O 1o leva 10, o 2o 9 — e quem empata divide a posicao: dois
   * em 1o levam 10 cada, e o seguinte e o 3o, com 8. Ninguem que entrou na
   * conta sai com menos de 1.
   */
  pagarPorColocacao(marcas) {
    // Duelo da Copa (carrosseis, Escalada, O mais perto): so quem ganhou leva.
    if (this.ehDuelo()) return this.pagarSoQuemGanhou(marcas);
    const valores = [...marcas.values()].filter((v) => v > 0);
    for (const [id, valor] of marcas) {
      if (!(valor > 0)) continue;
      const jogador = this.jogadores.get(id);
      if (!jogador) continue;
      const posicao = 1 + valores.filter((v) => v > valor).length;
      const pontos = Math.max(1, PONTOS_MAX_RODADA - (posicao - 1));
      jogador.pontos += pontos;
      this.pontosRodada.set(id, pontos);
      const antes = this.acertos.get(id);
      this.acertos.set(id, { ...(antes || { ms: null, bonus: 0 }), pontos, posicao, colocacao: true });
    }
  }

  /** Escalada: quem lembrou mais itens da lista fica na frente. */
  pagarEscalada() {
    const marcas = new Map();
    for (const [id, itens] of this.progresso) marcas.set(id, itens.size);
    this.pagarPorColocacao(marcas);
  }

  /**
   * O mais perto: quem ficou mais perto da referencia fica na frente. A marca
   * e o tamanho da lista menos a distancia, entao e sempre positiva e
   * distancias iguais empatam.
   */
  pagarRanking() {
    const total = this.perguntaAtual.itens.length;
    const marcas = new Map();
    for (const [id, acerto] of this.acertos) {
      if (acerto.distancia != null) marcas.set(id, total - acerto.distancia);
    }
    this.pagarPorColocacao(marcas);
  }

  /**
   * Carrossel: quem sobrou e o 1o (todos empatados, se a lista acabou com
   * mais de um vivo); depois, quem saiu por ultimo, e assim ate o primeiro
   * que saiu.
   */
  pagarCarrossel() {
    const marcas = new Map();
    this.eliminados.forEach((id, i) => marcas.set(id, i + 1));
    for (const id of this.vivos) marcas.set(id, this.eliminados.length + 1);
    this.pagarPorColocacao(marcas);
  }

  /**
   * Duelo da Copa: so quem ficou na frente leva (5); o outro nao leva nada.
   * Se os dois empatam na frente (no alfabetizado, as letras acabaram com os
   * dois de pe), os dois levam.
   */
  pagarSoQuemGanhou(marcas) {
    const melhor = Math.max(0, ...marcas.values());
    if (!(melhor > 0)) return;
    for (const [id, valor] of marcas) {
      if (valor !== melhor) continue;
      const jogador = this.jogadores.get(id);
      if (!jogador) continue;
      jogador.pontos += PONTOS_DUELO;
      this.pontosRodada.set(id, PONTOS_DUELO);
      const antes = this.acertos.get(id);
      this.acertos.set(id, { ...(antes || { ms: null, bonus: 0 }), pontos: PONTOS_DUELO, posicao: 1, colocacao: true });
    }
  }

  /** Leiloes: soma `pontos` na rodada de cada um em `ids`. */
  pagarLeilao(ids, pontos) {
    for (const id of ids) {
      const jogador = this.jogadores.get(id);
      if (!jogador) continue;
      jogador.pontos += pontos;
      this.pontosRodada.set(id, (this.pontosRodada.get(id) || 0) + pontos);
      this.acertos.set(id, { ms: null, pontos: this.pontosRodada.get(id), posicao: null, bonus: 0 });
    }
  }

  /** O que esta pessoa fez na rodada de leilao, para o resultado. */
  papelNoPresente(socketId) {
    if (!this.ehLeilao() || !this.leilao) return null;

    // No Dando dicas os dois lados da dupla trabalham, e cada um do seu jeito.
    if (this.ehDandoDicas()) {
      if (this.leilao.quemApostou === socketId) return 'dicou';
      if (this.leilao.respondedor === socketId) return 'adivinhou';
      const dupla = this.equipeDe(socketId);
      return dupla && this.leilao.fora.includes(dupla.id) ? 'passou' : null;
    }

    if (this.respondeNaEntrega(socketId)) return 'respondeu';
    if (this.leilao.quemApostou === socketId) return 'apostou';
    if (this.leilao.quemDuvidou === socketId && !this.ehLeilaoGeral()) return 'duvidou';
    if (this.ehLeilaoGeral()) {
      const posto = this.equipes.find((e) => e.jogadores.includes(socketId));
      if (posto && this.leilao.fora.includes(posto.id)) return 'passou';
    }
    return null;
  }

  /** Como o leilão terminou, para a tela de resultado. */
  resumoDoPresente() {
    const l = this.leilao;
    if (!l) return null;
    return {
      modo: this.modo,
      aposta: l.aposta,
      ditas: l.ditas,
      premio: l.premio,
      consolo: l.consolo || 0,
      conseguiu: l.conseguiu,
      respondedor: l.respondedor,
      respondedores: l.respondedores,
      equipeAposta: l.equipeAposta,
      equipeDuvidou: l.equipeDuvidou,
      equipeVencedora: l.conseguiu ? l.equipeAposta : l.equipeDuvidou,
      historico: l.historico,
      // Dando dicas: as palavras que foram gastas e em qual delas a ficha caiu.
      dicasUsadas: l.dicasUsadas,
      acertouEm: l.acertouEm,
      equipes: this.equipes.map((d) => ({ id: d.id, nome: d.nome, icone: d.icone, cor: d.cor }))
    };
  }

  /* --------------------- Pular a rodada por votação --------------------- */

  /** Metade mais um: 2 votos numa sala de 3, 3 numa de 4, 4 numa de 6. */
  votosParaPular() {
    return Math.floor([...this.jogadores.values()].filter((j) => j.online).length / 2) + 1;
  }

  /** A partida esta rolando, em qualquer fase dela. */
  emPartida() {
    return this.estado !== 'lobby' && this.estado !== 'fim';
  }

  /** A rodada está no ar, em qualquer uma das fases em que dá para pular. */
  rodadaNoAr() {
    return this.estado === 'categoria' || this.estado === 'leilao' || this.estado === 'pergunta';
  }

  /**
   * Voto para pular a rodada. Clicar de novo tira o voto — a pessoa pode
   * mudar de ideia enquanto a votação não fecha.
   */
  votarPular(socketId) {
    if (this.pausa) return { erro: 'O jogo esta pausado.' };
    if (!this.jogadores.has(socketId)) return { erro: 'Voce nao esta nesta sala.' };
    if (!this.rodadaNoAr()) return { erro: 'Nao ha rodada para pular agora.' };

    if (this.pulos.has(socketId)) this.pulos.delete(socketId);
    else this.pulos.add(socketId);

    const necessarios = this.votosParaPular();
    const jogador = this.jogadores.get(socketId);
    this.avisar(this.pulos.has(socketId)
      ? `${jogador.nickname} quer pular (${this.pulos.size} de ${necessarios}).`
      : `${jogador.nickname} tirou o voto de pular (${this.pulos.size} de ${necessarios}).`);

    this.emitir('rodada:pular', {
      votos: this.pulos.size,
      necessarios,
      quem: [...this.pulos]
    });

    if (this.pulos.size >= necessarios) this.pularRodada();
    return { ok: true, votou: this.pulos.has(socketId), votos: this.pulos.size, necessarios };
  }

  /**
   * A maioria não quis esta rodada: ela morre aqui e a próxima começa.
   *
   * A resposta é revelada mesmo assim — quem votou para pular normalmente
   * votou por não saber, e ficar sem saber é pior que a rodada perdida.
   *
   * **A rodada pulada não aconteceu**, e por isso não deixa rastro no placar:
   * o que foi ganho nela volta atrás. Senão a rodada valeria pelo tanto que
   * deu tempo de responder antes de a votação fechar, que é só uma questão
   * de quem clicou mais rápido no botão.
   */
  pularRodada() {
    if (!this.rodadaNoAr()) return;
    this.limparTemporizador();
    this.estado = 'resultado';

    const pergunta = this.perguntaAtual;
    const resposta = pergunta ? this.revelacaoSimples(pergunta) : { texto: '—', lista: [] };
    const devolvidos = this.desfazerPontosDaRodada();

    this.avisar(`A sala pulou a rodada. A resposta era: ${resposta.texto}`, true);
    if (devolvidos.length) {
      this.avisar(`A rodada nao contou: ${devolvidos
        .map((d) => `${d.nickname} perdeu ${d.pontos}`).join(', ')}.`);
    }

    this.emitir('rodada:resultado', {
      rodada: this.rodada,
      titulo: 'Rodada pulada',
      resposta: resposta.texto,
      listaCompleta: resposta.lista,
      listaParcial: resposta.parcial,
      necessarias: pergunta ? pergunta.necessarias : 0,
      aceita: pergunta ? pergunta.aceita : [],
      // Rodada pulada não mede a pergunta: quase ninguém tentou responder.
      dificuldade: { valor: 0, nivel: 'sem conta', cor: '#6f6791' },
      opcoes: pergunta && pergunta.opcoes ? { lista: pergunta.opcoes, certa: pergunta.opcaoCerta } : null,
      secreta: pergunta && pergunta.palavras ? { palavras: pergunta.palavras } : null,
      // Quem tinha pontuado e quanto voltou atras, para a tela contar isso.
      devolvidos,
      detalhes: [],
      placar: this.placar(),
      duracaoMs: MS_RESULTADO,
      // A musica pulada tambem conta na partida que acaba pelo numero delas.
      acabou: this.acabouAPartida()
    });

    this.seguirOuTerminar(MS_RESULTADO);
  }

  /** Depois do resultado: a proxima rodada, ou o fim se a partida ja acabou. */
  seguirOuTerminar(ms) {
    this.agendar(() => {
      if (this.acabouAPartida()) this.terminar();
      else this.proximaRodada();
    }, ms);
  }

  /**
   * Devolve ao placar o que foi ganho na rodada que está sendo desfeita.
   *
   * `pontosRodada` guarda tudo que cada um somou nesta rodada, então basta
   * subtrair. O acerto também volta: ele é critério de desempate, e uma rodada
   * que não aconteceu não deveria desempatar nada. Ele é olhado à parte porque
   * dá para ter acerto sem ponto (a Escalada só paga no fim da rodada) e ponto
   * sem acerto (a metade de quem só acertou a saga do filme).
   *
   * @returns {{jogadorId:string, nickname:string, pontos:number}[]} quem perdeu o que
   */
  desfazerPontosDaRodada() {
    const devolvidos = [];
    // O Senso Comum conta os acertos da rodada no quadro dele, nao em `acertos`.
    const noQuadro = this.ehSenso() && this.senso ? this.senso.acertosPor : new Map();

    for (const id of new Set([...this.pontosRodada.keys(), ...this.acertos.keys(), ...noQuadro.keys()])) {
      const jogador = this.jogadores.get(id);
      if (!jogador) continue;

      if (this.acertos.has(id) || noQuadro.has(id)) jogador.acertos = Math.max(0, jogador.acertos - 1);

      const pontos = this.pontosRodada.get(id) || 0;
      if (pontos <= 0) continue;
      jogador.pontos = Math.max(0, jogador.pontos - pontos);
      devolvidos.push({ jogadorId: id, nickname: jogador.nickname, pontos });
    }

    this.pontosRodada = new Map();
    this.acertos = new Map();
    return devolvidos;
  }

  /**
   * A resposta sem o que é de cada modo — serve para a rodada que acabou
   * antes de ser jogada.
   */
  revelacaoSimples(pergunta) {
    // Eu te conheço: o ranking da base, se ela ja tinha mexido nas cartas.
    if (this.ehEuTeConheco() && this.eu) {
      const base = this.rankingDaBaseEu();
      return base
        ? { texto: this.textoRankingEu(base), lista: [], parcial: false }
        : { texto: `${this.eu.nickname} ainda nao tinha rankeado`, lista: [], parcial: false };
    }
    // Maria vai com as outras nao tem resposta: era so a pergunta.
    if (this.ehMaria()) return { texto: pergunta.pergunta, lista: [], parcial: false };
    // Carta na manga: a palavra, se ja tinha saido. A carta de ninguem e revelada.
    if (this.ehCarta() && this.carta) {
      return { texto: this.carta.palavra || `${this.carta.nickname} ainda estava escolhendo`, lista: [], parcial: false };
    }
    // Senso Comum: o quadro inteiro.
    if (this.ehSenso() && this.senso) {
      const lista = this.senso.quadro.map((r) => `${r.texto} ${r.porcento}%`);
      return { texto: lista.slice(0, ITENS_MARIA).join(' · '), lista, parcial: false };
    }
    if (pergunta.necessarias === 1 && pergunta.resposta) {
      return { texto: pergunta.resposta, lista: [], parcial: false };
    }
    if (pergunta.fixo) {
      const lista = pergunta.itens.map((i) => i.oficial);
      return { texto: lista.join(', '), lista, parcial: false };
    }
    return {
      texto: `qualquer ${pergunta.necessarias} de ${pergunta.itens.length} possiveis`,
      lista: embaralhar(pergunta.itens.map((i) => i.oficial)).slice(0, 12),
      parcial: true
    };
  }

  /**
   * Rodada que não tem como continuar (alguém saiu no meio do leilão, uma
   * equipe se desfez). Ninguém pontua e a partida segue na rodada seguinte.
   */
  cancelarRodada(motivo) {
    if (this.estado !== 'leilao' && this.estado !== 'pergunta') return;
    this.limparTemporizador();
    this.estado = 'resultado';

    this.avisar(`Rodada cancelada: ${motivo}.`, true);
    this.emitir('rodada:resultado', {
      rodada: this.rodada,
      titulo: 'Rodada cancelada',
      resposta: motivo,
      listaCompleta: [],
      listaParcial: false,
      necessarias: 0,
      aceita: [],
      dificuldade: { valor: 0, nivel: 'sem conta', cor: '#6f6791' },
      detalhes: [],
      placar: this.placar(),
      duracaoMs: MS_RESULTADO,
      acabou: this.acabouAPartida()
    });

    this.seguirOuTerminar(MS_RESULTADO);
  }

  encerrarRodada() {
    if (this.estado !== 'pergunta') return;
    if (this.ehEuTeConheco()) return this.encerrarEu();
    if (this.ehMaria()) return this.encerrarMaria();
    if (this.ehSenso()) return this.encerrarSenso();
    if (this.ehCarta()) return this.encerrarCarta();
    this.limparTemporizador();

    if (this.ehDandoDicas()) this.pagarDicas();
    else if (this.ehLeilaoGeral()) this.pagarLeilaoGeral();
    else if (this.ehPresenteGrego()) this.pagarPresente();

    // Os modos sem relogio pagam aqui, pela colocacao na rodada.
    if (this.ehCarrossel()) this.pagarCarrossel();
    else if (this.ehRanking()) this.pagarRanking();
    else if (this.modo === 'escalada' && this.perguntaAtual.necessarias > 1) this.pagarEscalada();

    // Se ninguém ficou de fora, a espera é mais curta.
    const msResultado = this.todosAcertaram() ? MS_RESULTADO_TODOS : MS_RESULTADO;
    this.estado = 'resultado';

    const tempos = [...this.acertos.values()].map((a) => a.ms);
    const participantes = Math.max(this.jogadoresNaRodada, this.acertos.size, 1);

    // A dificuldade sobe quando pouca gente acerta, quando demoram muito e
    // quando a sala acerta menos do que as notas dela na categoria prometiam.
    // No Presente Grego a rodada não mede a pergunta: responde uma pessoa só,
    // contra um alvo que ela nem escolheu. Registrar isso sujaria a
    // estatística da lista, então aqui a dificuldade é só lida.
    // Os modos musicais tambem so leem: na Corrida so uma pessoa chega a
    // acertar, e no Qual e a musica um em cada quatro acerta no chute.
    // Pergunta secreta tambem: so uma pessoa acerta, e com a pergunta pela metade.
    // Alternativas tambem: com quatro opcoes, um em cada quatro acerta no chute.
    // O acerto delas vai para um contador proprio, so para a aba Estatisticas.
    if (this.ehAlternativas() && !this.perguntaAtual.isca) {
      acertosAlternativas.registrar(this.perguntaAtual.id, { respostas: participantes, acertos: this.acertos.size });
    }
    const novaDificuldade = this.ehLeilao() || this.ehRanking() || this.ehMusical() || this.ehSecreta() || this.ehAlternativas()
      || this.ehCante() || this.perguntaAtual.isca
      ? dificuldade.dificuldadeDe(this.perguntaAtual.id, this.perguntaAtual.difBase)
      : dificuldade.registrar(this.perguntaAtual.id, this.perguntaAtual.difBase, {
          jogadores: participantes,
          tempos,
          duracaoMs: this.config.segundosPorPergunta * 1000,
          sala: this.salaDaRodada(this.perguntaAtual)
        });

    const pergunta = this.perguntaAtual;

    const detalhes = [...this.jogam.values()].map((jogador) => {
      const acerto = this.acertos.get(jogador.id) || null;
      const meus = this.progresso.get(jogador.id) || new Set();
      return {
        jogadorId: jogador.id,
        nickname: jogador.nickname,
        avatar: jogador.avatar,
        acertou: Boolean(acerto),
        posicao: acerto ? acerto.posicao : null,
        // Nos modos sem relogio a posicao e a colocacao na rodada, nao a ordem do acerto.
        colocacao: Boolean(acerto && acerto.colocacao),
        ganhou: this.pontosRodada.get(jogador.id) || 0,
        bonus: acerto && acerto.bonus ? acerto.bonus : 0,
        // Filme de saga: acertou a saga, mas nao o filme.
        saga: !acerto && this.sagas.has(jogador.id),
        ms: acerto ? acerto.ms : null,
        total: jogador.pontos,
        // Escalada: o que a pessoa conseguiu lembrar, mesmo sem completar.
        itens: [...meus].map((i) => pergunta.itens[i].oficial),
        necessarias: pergunta.necessarias,
        // Carrossel: quem sobreviveu à rodada e quem caiu no caminho.
        eliminado: this.ehCarrossel() ? !this.vivos.has(jogador.id) : false,
        // Presente Grego e Dando dicas: de que time é e o que fez nesta rodada.
        equipe: this.temEquipes() ? (this.equipeDe(jogador.id) || {}).id || null : null,
        papel: this.papelNoPresente(jogador.id),
        // Qual e a musica: a opcao que a pessoa clicou (null se nao clicou).
        escolha: this.ehOpcoes() && this.opcoesEscolhidas.has(jogador.id)
          ? pergunta.opcoes[this.opcoesEscolhidas.get(jogador.id).indice]
          : null,
        // ... e qual delas, para o bicho da pessoa aparecer em cima da opcao.
        escolhaIndice: this.ehOpcoes() && this.opcoesEscolhidas.has(jogador.id)
          ? this.opcoesEscolhidas.get(jogador.id).indice
          : null
      };
    });

    detalhes.sort((a, b) => (a.posicao ?? Infinity) - (b.posicao ?? Infinity));

    this.anotarRodadaNosPerfis(pergunta, novaDificuldade);

    const acabou = this.acabouAPartida();

    // Como revelar depende do tipo: uma resposta só, um conjunto fechado
    // ("os 8 campeoes do mundo") ou um repertório aberto ("paises da Africa").
    let textoResposta;
    let listaCompleta = [];

    if (this.ehDandoDicas()) {
      const l = this.leilao;
      const dicador = this.jogadores.get(l.quemApostou);
      const adivinhou = this.jogadores.get(l.respondedor);
      const dupla = this.equipePorId(l.equipeAposta);
      const quantas = `${l.aposta} ${l.aposta === 1 ? 'dica' : 'dicas'}`;
      textoResposta = l.conseguiu
        ? `${adivinhou ? adivinhou.nickname : 'O parceiro'} disse "${pergunta.resposta}" na dica ${
          l.acertouEm} de ${l.aposta} — a ${dupla ? dupla.nome : 'dupla'} leva ${l.premio} pts`
        : `a palavra era ${pergunta.resposta}, e ${quantas} nao bastaram — ${
          l.premio} pts para cada uma das outras duplas`;
    } else if (this.ehLeilaoGeral()) {
      const l = this.leilao;
      const dono = this.jogadores.get(l.respondedor);
      const nome = dono ? dono.nickname : 'Quem levou o leilao';
      listaCompleta = embaralhar(
        pergunta.itens.filter((_, i) => !this.itensUsados.has(i)).map((i) => i.oficial)
      ).slice(0, 12);
      textoResposta = l.conseguiu
        ? `${nome} prometeu ${l.aposta} e entregou — leva ${l.premio} pts`
        : `${nome} disse ${l.ditas} de ${l.aposta} — leva ${l.premio} pts, e cada um dos outros leva ${l.consolo}`;
    } else if (this.ehPresenteGrego()) {
      const l = this.leilao;
      const nome = this.nomesQueRespondem(l.respondedores, 'Quem foi desafiado');
      const varios = l.respondedores.length > 1;
      const dono = this.equipePorId(l.conseguiu ? l.equipeAposta : l.equipeDuvidou);
      listaCompleta = embaralhar(
        pergunta.itens.filter((_, i) => !this.itensUsados.has(i)).map((i) => i.oficial)
      ).slice(0, 12);
      const quantas = `${l.aposta} ${l.aposta === 1 ? 'resposta' : 'respostas'}`;
      textoResposta = l.conseguiu
        ? `${nome} ${varios ? 'entregaram' : 'entregou'} ${quantas} — a ${dono ? dono.nome : 'equipe'} leva ${l.premio} pts`
        : `${nome} ${varios ? 'disseram' : 'disse'} ${l.ditas} de ${l.aposta} — a ${dono ? dono.nome : 'equipe'} leva ${l.premio} pts por ter duvidado`;
    } else if (this.ehRanking()) {
      // A vizinhanca da referencia, e o que cada um disse com a posicao.
      const alvo = pergunta.alvo;
      const de = Math.max(0, alvo - VIZINHOS_NO_RESULTADO);
      const ate = Math.min(pergunta.itens.length - 1, alvo + VIZINHOS_NO_RESULTADO);
      listaCompleta = [];
      for (let i = de; i <= ate; i++) {
        listaCompleta.push(`${i + 1}. ${pergunta.itens[i].oficial}${i === alvo ? ' ◀' : ''}`);
      }
      const ditos = [...this.acertos.entries()]
        .filter(([, a]) => a.distancia != null)
        .sort((a, b) => a[1].distancia - b[1].distancia)
        .map(([id, a]) => {
          const j = this.jogadores.get(id);
          const nome = j ? j.nickname : '?';
          return `${nome}: ${pergunta.itens[a.lugarNaLista - 1].oficial} (${a.lugarNaLista}o, a ${a.distancia})`;
        });
      textoResposta = `a referencia era o ${alvo + 1}o, ${pergunta.itens[alvo].oficial}`
        + (ditos.length ? ` — ${ditos.join('; ')}` : '');
    } else if (this.ehCarrossel()) {
      const sobraram = [...this.vivos].map((id) => this.jogadores.get(id)).filter(Boolean);
      listaCompleta = this.ehAlfa()
        ? this.exemplosDasLetrasLivres()
        : embaralhar(pergunta.itens.filter((_, i) => !this.itensUsados.has(i)).map((i) => i.oficial)).slice(0, 12);
      const nomes = sobraram.map((j) => j.nickname).join(', ');
      textoResposta = sobraram.length
        ? `${sobraram.length > 1 ? 'sobraram' : 'sobrou'}: ${nomes}`
        : 'ninguem sobrou';
    } else if (this.ehCante()) {
      const c = pergunta.cante;
      textoResposta = `"${c.frase}" — ${c.titulo}${c.artista ? ` (${c.artista})` : ''}`;
    } else if (pergunta.necessarias === 1 && pergunta.resposta) {
      textoResposta = pergunta.resposta;
    } else if (pergunta.fixo) {
      listaCompleta = pergunta.itens.map((i) => i.oficial);
      textoResposta = listaCompleta.join(', ');
    } else {
      listaCompleta = embaralhar(pergunta.itens.map((i) => i.oficial)).slice(0, 12);
      textoResposta = pergunta.livre
        ? `${pergunta.itens.length} possiveis — quem lembrou mais ficou na frente`
        : `qualquer ${pergunta.necessarias} de ${pergunta.itens.length} possiveis`;
    }

    this.avisar(this.ehLeilao()
      ? `Fim do leilao: ${textoResposta}`
      : `A resposta era: ${textoResposta}`, true);

    this.emitir('rodada:resultado', {
      rodada: this.rodada,
      // O Presente Grego não tem "a resposta certa": tem uma aposta que saiu
      // ou não saiu.
      titulo: this.ehLeilao() ? 'Fim do leilao' : 'Resposta certa',
      resposta: textoResposta,
      presente: this.ehLeilao() ? this.resumoDoPresente() : null,
      // 1 eh bom 2 ok 3 eh demais: no fim aparecem as tres, ate as que nao deu tempo de ler.
      dicas: this.ehVeni() ? pergunta.dicas : null,
      // Dando dicas: as palavras que a dupla gastou, na ordem em que sairam.
      dicasDadas: this.ehDandoDicas() && this.leilao ? this.leilao.dicasUsadas : null,
      // Qual e a musica: agora sim, qual das quatro era a certa.
      opcoes: pergunta.opcoes ? { lista: pergunta.opcoes, certa: pergunta.opcaoCerta } : null,
      // Pergunta secreta: a pergunta inteira, ate as palavras que nao abriram.
      secreta: pergunta.palavras ? { palavras: pergunta.palavras } : null,
      // Cante o refrao: a musica, a frase e o que o microfone ouviu de cada um.
      cante: this.ehCante() && pergunta.cante
        ? {
            titulo: pergunta.cante.titulo,
            artista: pergunta.cante.artista,
            frase: pergunta.cante.frase,
            cantaram: this.cante ? this.cante.cantaram : []
          }
        : null,
      listaCompleta,
      listaParcial: !pergunta.fixo && pergunta.necessarias > 1,
      necessarias: pergunta.necessarias,
      livre: Boolean(pergunta.livre),
      aceita: pergunta.aceita,
      dificuldade: {
        valor: Math.round(novaDificuldade),
        nivel: dificuldade.nivelDe(novaDificuldade).nome,
        cor: dificuldade.nivelDe(novaDificuldade).cor
      },
      detalhes,
      placar: this.placar(),
      duracaoMs: msResultado,
      acabou
    });

    this.seguirOuTerminar(msResultado);
  }

  /**
   * Leva a rodada para o perfil de cada um (conquistas, números de sempre).
   *
   * Quem acertou sai da diferença em `jogador.acertos`, e não de
   * `this.acertos`: nos leilões o acerto é contado em outro lugar, e assim
   * vale para todos os modos do mesmo jeito.
   */
  anotarRodadaNosPerfis(pergunta, valorDificuldade) {
    // A dificuldade de ANTES desta rodada: a de depois ja carrega o resultado dela.
    const difAntes = Number.isFinite(pergunta.dificuldade) ? pergunta.dificuldade : valorDificuldade;
    const categoria = this.categoriaMedida(pergunta);
    const medeCategoria = Boolean(categoria) && this.rodadaMedeTodos();

    const quantosAcertaram = [...this.jogam.values()]
      .filter((j) => j.acertos > (j.acertosAnotados || 0)).length;

    const acertaram = new Set();
    for (const jogador of this.jogam.values()) {
      const acertou = jogador.acertos > (jogador.acertosAnotados || 0);
      if (acertou) acertaram.add(jogador.id);
      jogador.acertosAnotados = jogador.acertos;
      jogador.sequencia = acertou ? (jogador.sequencia || 0) + 1 : 0;

      const mediu = medeCategoria && this.naRodada.has(jogador.id);
      if (mediu) {
        jogador.rodadasMedidas = (jogador.rodadasMedidas || 0) + 1;
        if (!acertou) jogador.errosPartida = (jogador.errosPartida || 0) + 1;
      }

      const acerto = this.acertos.get(jogador.id);
      const ms = acerto && Number.isFinite(acerto.ms) ? acerto.ms : null;
      const novas = perfis.anotarRodada(jogador.cliente, jogador.nickname, {
        acertou,
        ms,
        // Quanto sobrava no relogio quando acertou (para o "no ultimo segundo").
        restanteMs: ms !== null && this.duracaoPerguntaMs ? this.duracaoPerguntaMs - ms : null,
        // O unico a acertar numa rodada com pelo menos 4 pessoas.
        soEle: acertou && quantosAcertaram === 1 && this.naRodada.size >= 4,
        primeiro: Boolean(acerto && acerto.posicao === 1),
        dificuldade: difAntes,
        categoria,
        sequencia: jogador.sequencia,
        medeCategoria: mediu
      });
      this.anunciarConquistas(jogador, novas);
    }

    this.disputarInsignia(pergunta);
    registro.fecharRodada(this, pergunta, acertaram);

    // Quem estava em ultimo quando a partida chegou na metade: se vencer, foi virada.
    if (!this.ultimosNaMetade && this.jogam.size >= 2 && this.andamento() >= 0.5) {
      const menor = Math.min(...[...this.jogam.values()].map((j) => j.pontos));
      const maior = Math.max(...[...this.jogam.values()].map((j) => j.pontos));
      this.ultimosNaMetade = new Set(menor < maior
        ? [...this.jogam.values()].filter((j) => j.pontos === menor).map((j) => j.id)
        : []);
    }
  }

  /**
   * Os pontos do melhor adversario (de outra equipe, nos modos em equipe). Na
   * Bagunca a equipe dura uma rodada so: o parceiro dela e adversario no resto.
   */
  pontosDoSegundo(jogador) {
    const minhaEquipe = this.temEquipes() && !this.ehBagunca() ? this.equipeDe(jogador.id) : null;
    let segundo = null;
    for (const outro of this.jogam.values()) {
      if (outro.id === jogador.id) continue;
      if (minhaEquipe && this.equipeDe(outro.id) === minhaEquipe) continue;
      segundo = segundo === null ? outro.pontos : Math.max(segundo, outro.pontos);
    }
    return segundo;
  }

  /**
   * A categoria de verdade da pergunta (a Escalada tem uma de mentira, so para
   * a tela). Musica conta pelo estilo dela: cada estilo tem nota e insignia.
   */
  categoriaMedida(pergunta) {
    return pergunta && !pergunta.isca && pergunta.categoria
      && (CATEGORIAS.some((c) => c.id === pergunta.categoria.id) || ehEstilo(pergunta.categoria.id))
      ? pergunta.categoria.id
      : null;
  }

  /**
   * Quem viu a pergunta abrir, com a nota na categoria e se acertou, para a
   * dificuldade comparar o que a sala fez com o que as notas prometiam. So
   * nas rodadas que medem todo mundo: nas outras quem nao acertou nem sempre
   * errou, e ai nao ha surpresa nenhuma.
   *
   * Sai ANTES de a rodada entrar no perfil, porque a nota de depois ja traz
   * o resultado dela — o mesmo cuidado que a nota tem com a dificuldade. O
   * acerto e contado igual ao de anotarRodadaNosPerfis.
   */
  salaDaRodada(pergunta) {
    const categoria = this.categoriaMedida(pergunta);
    if (!categoria || !this.rodadaMedeTodos()) return null;
    return [...this.naRodada]
      .map((id) => this.jogadores.get(id))
      .filter(Boolean)
      .map((j) => ({
        ...perfis.notaEfetiva(j.cliente, categoria),
        acertou: j.acertos > (j.acertosAnotados || 0)
      }));
  }

  /**
   * A rodada mede a categoria de TODO mundo que estava nela?
   *
   * So quando todos respondem a mesma pergunta ao mesmo tempo (Modo Tempo e
   * Escalada). No leilao responde uma pessoa so, no Carrossel a vez passa e
   * quem cai nem chega a responder, e as listas de O mais perto e o
   * Veni nao sao perguntas de categoria: nesses casos quem nao acertou nao
   * errou, e contar como erro puxaria a nota para baixo sem motivo.
   */
  rodadaMedeTodos() {
    // A Corrida musical mede como o Modo Tempo (todo mundo responde ate o
    // fim). No Qual e a musica um clique com quatro opcoes acerta no chute.
    // Pergunta secreta: responde um por vez, cada um com um pedaco da pergunta.
    return !this.ehLeilao() && !this.ehRanking() && !this.ehCarrossel() && !this.ehVeni()
      && !this.ehQualMusica() && !this.ehSecreta() && !this.ehAlternativas();
  }

  /**
   * De que insignia e a rodada, nos modos que disputam insignia (ver
   * insignias.js); null nos outros. O Modo Tempo, com ou sem alternativas,
   * vale pela categoria da pergunta; Carrossel, O mais perto e Pergunta
   * secreta, pelo assunto da lista ou da pergunta; o Veni, pela do modo.
   */
  categoriaDaDisputa(pergunta) {
    if (!pergunta || pergunta.isca) return null;
    // Corrida musical: como o Modo Tempo, pelo estilo da musica.
    if (this.modo === 'tempo' || this.ehCorrida()) return this.categoriaMedida(pergunta);
    // Escalada: a primeira rodada e uma pergunta comum; as outras, uma lista com assunto.
    if (this.modo === 'escalada') return pergunta.categoriaInsignia || this.categoriaMedida(pergunta);
    if (this.ehCarrossel() || this.ehRanking() || this.ehSecreta()) return pergunta.categoriaInsignia || null;
    if (this.ehVeni()) return insignias.CATEGORIA_VENI.id;
    return null;
  }

  /**
   * Como cada um terminou a rodada, para a disputa: `marca` (maior e melhor)
   * e `ordem` (desempate). Fica de fora quem nao chegou a disputar — na
   * Pergunta secreta, quem nao teve a vez.
   */
  marcaNaDisputa(id) {
    const acerto = this.acertos.get(id);
    const escaladaDeLista = this.modo === 'escalada' && this.perguntaAtual && this.perguntaAtual.necessarias > 1;
    if (this.ehCarrossel() || this.ehRanking() || escaladaDeLista) {
      return { marca: acerto && acerto.colocacao ? acerto.pontos : 0, ordem: null };
    }
    if (this.ehVeni()) return { marca: acerto ? acerto.pontos : 0, ordem: acerto ? acerto.posicao : null };
    if (this.ehSecreta()) {
      if (acerto) return { marca: 1, ordem: null };
      return this.secreta && this.secreta.erraram && this.secreta.erraram.has(id) ? { marca: 0, ordem: null } : null;
    }
    return { marca: acerto ? 1 : 0, ordem: acerto ? acerto.posicao : null };
  }

  /**
   * A insignia da rodada: se alguem ficou claramente na frente do dono, ela
   * muda de mao. So quem estava na rodada disputa. Roda depois de a rodada
   * entrar nos perfis, para a insignia de largada (categoria sem dono) ja
   * contar esta rodada nas 10.
   */
  disputarInsignia(pergunta) {
    const categoria = this.categoriaDaDisputa(pergunta);
    if (!categoria) return;
    const rodada = [...this.naRodada]
      .map((id) => this.jogadores.get(id))
      .filter((j) => j && j.cliente)
      .map((j) => {
        const marca = this.marcaNaDisputa(j.id);
        return marca && { cliente: j.cliente, nickname: j.nickname, ...marca };
      })
      .filter(Boolean);
    const lance = insignias.disputar(categoria, rodada);
    if (!lance) return;
    const c = insignias.CATEGORIAS.find((x) => x.id === categoria);
    const nome = c ? `${c.icone} ${c.nome}` : categoria;
    this.avisar(lance.tipo === 'tomou'
      ? `🏅 ${lance.para} tomou a insignia de ${nome} de ${lance.de}!`
      : `🏅 ${lance.para} e o primeiro dono da insignia de ${nome}`);
    this.emitir('insignia:troca', {
      categoria, nome: c ? c.nome : categoria, icone: c ? c.icone : '🏅',
      tipo: lance.tipo, de: lance.de || null, para: lance.para
    });
  }

  /** Conquista nova: a pessoa recebe o aviso dela e a sala fica sabendo. */
  anunciarConquistas(jogador, novas) {
    if (!novas.length) return;
    this.emitirPara(jogador.id, 'conquista:nova', { conquistas: novas });
    for (const c of novas) this.avisar(`${jogador.nickname} desbloqueou ${c.icone} ${c.nome}`);
  }

  terminar() {
    this.esquecerPausa();
    // Partida pelo numero de musicas nao tem meta: vence quem fez mais pontos.
    const maior = Math.max(0, ...[...this.jogam.values()].map((j) => j.pontos));
    const meta = this.fimPorMusicas() ? maior : this.config.metaPontos;
    // Chamado duas vezes, a partida contaria dobrado no perfil.
    const jaTerminou = this.estado === 'fim';
    for (const jogador of jaTerminou ? [] : this.jogam.values()) {
      const venceu = Boolean(meta) && jogador.pontos >= meta;
      const segundo = this.pontosDoSegundo(jogador);
      const novas = perfis.fimDePartida(jogador.cliente, jogador.nickname, {
        venceu,
        pontos: jogador.pontos,
        rodadas: this.rodada,
        jogadores: this.jogam.size,
        // Sem errar: pelo menos 5 rodadas medidas e nenhuma errada.
        perfeita: (jogador.rodadasMedidas || 0) >= 5 && (jogador.errosPartida || 0) === 0,
        lavada: venceu && segundo !== null && jogador.pontos >= 2 * segundo,
        porUmTriz: venceu && segundo !== null && jogador.pontos - segundo <= Math.max(1, meta * 0.05),
        virada: venceu && Boolean(this.ultimosNaMetade && this.ultimosNaMetade.has(jogador.id))
      });
      this.anunciarConquistas(jogador, novas);
    }

    const aviso = jaTerminou ? false : registro.finalizar(this, [...this.jogam.values()]
      .filter((j) => Boolean(meta) && j.pontos >= meta).map((j) => j.nickname));

    this.estado = 'fim';
    this.limparTemporizador();
    this.perguntaAtual = null;
    // Na Bagunca o placar final e de cada um: a equipe da ultima rodada sai dele.
    this.modoAtual = null;
    if (!jaTerminou || !this.placarFinal) this.placarFinal = this.placarComQuemSaiu();
    this.emitir('jogo:fim', {
      placar: this.placarFinal,
      metaPontos: this.config.metaPontos,
      // A tela do fim diz "meta de 120 pts" ou "15 musicas".
      totalMusicas: this.fimPorMusicas() ? (this.config.totalMusicas || TOTAL_MUSICAS_PADRAO) : null,
      rodadas: this.rodada,
      aviso: aviso || undefined
    });
  }

  /** As categorias que esta sala sorteia. */
  categoriasDaSala() {
    return categoriasEmJogo(this.config);
  }

  /** O que o navegador de alguem contou (saiu da tela, copiou...): so entra no registro. */
  anotarAtividade(socketId, dados) {
    registro.anotar(this, socketId, dados);
  }

  /** Partida nova: os pontos que quem saiu fez na anterior nao valem mais. */
  zerarQuemSaiu() {
    this.placarFinal = null;
    for (const ficha of this.desligados.values()) {
      Object.assign(ficha, { pontos: 0, acertos: 0, naPartida: false, acerto: null });
    }
  }

  /** Volta ao saguão mantendo os jogadores, para uma nova partida. */
  voltarAoLobby() {
    this.esquecerPausa();
    this.limparTemporizador();
    this.fita = [];
    this.zerarQuemSaiu();
    this.estado = 'lobby';
    this.rodada = 0;
    this.perguntaAtual = null;
    this.modoAtual = null;
    this.acertos = new Map();
    this.sagas = new Map();
    this.progresso = new Map();
    this.itensUsados = new Set();
    this.pontosRodada = new Map();
    this.pulos = new Set();
    this.errouRanking = new Set();
    this.chancesGastas = new Map();
    this.opcoesEscolhidas = new Map();
    this.eu = null;
    this.secreta = null;
    // As equipes continuam como estavam: quem já escolheu não escolhe de novo.
    this.leilao = null;
    for (const jogador of this.jogadores.values()) {
      jogador.pontos = 0;
      jogador.acertos = 0;
    }
  }

  /**
   * O lider troca as regras sem precisar abrir outra sala: so fora da partida,
   * e a sala volta para a espera com as regras novas. A config ja chega
   * validada pelo `index.js`, do mesmo jeito que na criacao.
   */
  reconfigurar(socketId, config) {
    if (!this.ehLider(socketId)) return { erro: 'So o lider muda as regras da sala.' };
    if (this.estado !== 'lobby' && this.estado !== 'fim') {
      return { erro: 'So da para mudar as regras com a partida parada.' };
    }

    const modo = MODOS.find((m) => m.id === config.modo);
    this.config = modo && modo.musical
      ? { ...config, categorias: ['ouvir'], subs: [], fora: [] }
      : config;
    this.voltarAoLobby();

    // Presencial ligado agora: a tela comeca no lider. Desligado: ninguem e tela.
    const lider = [...this.jogadores.values()].find((j) => j.lider);
    if (!this.config.presencial) this.telaId = null;
    else if (!this.telaId || !this.jogadores.has(this.telaId)) this.telaId = lider ? lider.id : null;
    // As equipes acompanham o modo novo: a tela do presencial nao joga, e
    // quem estava sem time ganha um se o modo agora joga em equipes.
    if (this.telaId) this.tirarDasEquipes(this.telaId);
    for (const id of this.jogadores.keys()) this.encaixarNaEquipe(id);
    this.renomearEquipes();
    return { ok: true };
  }

  /* ------------------------------ Auxiliares ------------------------------ */

  /** Quem joga, do mais ao menos pontos. Com `comTela` vem junto a tela do presencial, que o saguao lista. */
  placar(comTela = false) {
    return [...(comTela ? this.jogadores : this.jogam).values()]
      .map((j) => {
        const equipe = this.temEquipes() ? this.equipeDe(j.id) : null;
        return {
          id: j.id,
          nickname: j.nickname,
          avatar: j.avatar,
          pontos: j.pontos,
          acertos: j.acertos,
          lider: j.lider,
          online: j.online,
          tela: this.ehTela(j.id),
          // As categorias em que a pessoa tem a insignia (o melhor de agora).
          insignias: insignias.doCliente(j.cliente),
          // Quem a pessoa ja derrotou com cada insignia (para o "passar o mouse").
          derrotados: insignias.derrotadosDoCliente(j.cliente),
          // Nos modos em equipe todo mundo do time pontua junto, então o
          // placar precisa dizer quem é de quem.
          equipe: equipe ? equipe.id : null,
          equipeNome: equipe ? equipe.nome : null,
          equipeIcone: equipe ? equipe.icone : null
        };
      })
      .sort(porPontos);
  }

  /** O placar da partida inteira: quem esta na sala e quem saiu no meio dela. */
  placarComQuemSaiu() {
    const sairam = [...this.desligados.values()].filter((d) => d.naPartida && !d.tela).map((d) => ({
      id: d.id,
      nickname: d.nickname,
      avatar: d.avatar,
      pontos: d.pontos,
      acertos: d.acertos,
      lider: false,
      online: false,
      saiu: true,
      tela: false,
      insignias: insignias.doCliente(d.cliente),
      derrotados: insignias.derrotadosDoCliente(d.cliente),
      equipe: null,
      equipeNome: null,
      equipeIcone: null
    }));
    return this.placar().concat(sairam).sort(porPontos);
  }

  estadoPublico() {
    return {
      codigo: this.codigo,
      estado: this.estado,
      config: this.config,
      rodada: this.rodada,
      // Na Bagunca, o modo da rodada que esta no ar (quem entra no meio precisa dele).
      modoDaRodada: this.modo,
      jogadores: this.placar(true),
      // A tela do fim desenha este, e nao os jogadores de agora: quem sai
      // depois do fim nao some do podio.
      placarFinal: this.estado === 'fim' ? this.placarFinal : null,
      equipes: this.equipes.map((e) => ({
        id: e.id, nome: e.nome, icone: e.icone, cor: e.cor, jogadores: e.jogadores
      })),
      tetoEquipe: this.tamanhoEquipe,
      // O saguao desenha os + e − a partir daqui, e a dica embaixo da lista
      // vem pronta do servidor: a regra de quem pode comecar mora em um lugar so.
      formato: this.temEquipes()
        ? {
            equipes: this.equipes.length,
            tamanho: this.tamanhoEquipe,
            minEquipes: MIN_EQUIPES,
            maxEquipes: MAX_EQUIPES,
            minTamanho: MIN_TAMANHO_EQUIPE,
            maxTamanho: MAX_TAMANHO_EQUIPE,
            rotulo: this.rotuloEquipe(),
            semEquipe: this.semEquipe(),
            falta: this.oQueFaltaNasEquipes()
          }
        : null,
      avataresLivres: this.avataresLivres(),
      // Quem entra com o jogo pausado ja abre a tela de pausa.
      pausa: this.pausa ? { por: this.pausa.por, ...(this.pausa.modo ? { modo: this.pausa.modo } : {}) } : null
    };
  }

  agendar(fn, ms) {
    // Pausado: o que for agendado espera a volta, com o tempo inteiro. Igual
    // ao caminho normal, agendar a rodada derruba o relogio da vez.
    if (this.pausa) {
      this.pausa.rodada = { fn, restante: ms };
      this.pausa.vez = null;
      return;
    }
    this.limparTemporizador();
    this.agendado = { fn, fim: Date.now() + ms };
    this.temporizador = setTimeout(() => {
      this.agendado = null;
      fn();
    }, ms);
  }

  /** O relogio que corre a parte do da rodada: a vez no carrossel, o lance no leilao. */
  agendarVez(fn, ms) {
    if (this.pausa) {
      this.pausa.vez = { fn, restante: ms };
      return;
    }
    this.pararVez();
    this.agendadoVez = { fn, fim: Date.now() + ms };
    this.temporizadorVez = setTimeout(() => {
      this.agendadoVez = null;
      fn();
    }, ms);
  }

  pararVez() {
    clearTimeout(this.temporizadorVez);
    this.temporizadorVez = null;
    this.agendadoVez = null;
    if (this.pausa) this.pausa.vez = null;
  }

  limparTemporizador() {
    if (this.temporizador) {
      clearTimeout(this.temporizador);
      this.temporizador = null;
    }
    this.agendado = null;
    if (this.temporizadorVez) {
      clearTimeout(this.temporizadorVez);
      this.temporizadorVez = null;
    }
    this.agendadoVez = null;
  }

  /* ------------------------------ Pausa ------------------------------ */

  /**
   * O lider para o jogo.
   *
   * Os dois relogios param onde estavam e guardam quanto faltava. Ninguem
   * responde, vota ou da lance ate continuar: com o relogio parado, daria
   * para pensar (ou combinar no chat) com todo o tempo do mundo.
   */
  pausar(socketId) {
    const jogador = this.jogadores.get(socketId);
    if (!this.ehLider(socketId)) return { erro: 'So o lider pode pausar o jogo.' };
    if (!this.emPartida()) return { erro: 'Nao tem partida rolando.' };
    if (this.pausa) return { ok: true };

    this.pausarRelogios(jogador.nickname);
    this.avisar(`${jogador.nickname} pausou o jogo.`, true);
    return { ok: true };
  }

  /**
   * Para os dois relogios onde estavam e avisa a sala. `modo` vai junto quando
   * quem pausou foi a Bagunca, para a tela da pausa mostrar a regra dele.
   */
  pausarRelogios(por, modo = null) {
    this.pausa = { ...this.guardarRelogios(), por, ...(modo ? { modo } : {}) };
    this.emitir('sala:pausa', { pausado: true, por, ...(modo ? { modo } : {}) });
  }

  /**
   * O lider continua. Cada relogio volta com o que faltava, e os horarios de
   * inicio andam o tempo que ficou parado: a pontuacao por tempo nao conta a
   * pausa.
   */
  continuar(socketId) {
    const jogador = this.jogadores.get(socketId);
    if (!this.ehLider(socketId)) return { erro: 'So o lider pode continuar o jogo.' };
    if (!this.pausa) return { ok: true };

    const pausa = this.pausa;
    this.pausa = null;
    this.soltarRelogios(pausa);

    this.emitir('sala:pausa', { pausado: false, por: jogador.nickname });
    this.avisar(`${jogador.nickname} continuou o jogo.`, true);

    // A imagem que faltava chegou durante a pausa: a pergunta abre agora.
    this.reverImagem();
    return { ok: true };
  }

  /** Tira a pausa sem retomar os relogios: a partida recomecou ou acabou. */
  esquecerPausa() {
    if (!this.pausa) return;
    this.pausa = null;
    this.emitir('sala:pausa', { pausado: false, por: null });
  }

  destruir() {
    // Partida que acabou no meio (todo mundo saiu): o registro fica assim mesmo.
    if (this.registro && !this.registro.fim) registro.finalizar(this, [], { interrompida: true });
    this.limparTemporizador();
    this.jogadores.clear();
  }
}

/** Ordem do placar: pontos, depois acertos, depois o nome. */
function porPontos(a, b) {
  return b.pontos - a.pontos || b.acertos - a.acertos || a.nickname.localeCompare(b.nickname);
}

/**
 * Categorias que entram no sorteio: as marcadas e as que só tiveram alguma
 * parte marcada.
 */
function categoriasEmJogo(config) {
  const donas = (config.subs || []).map((s) => String(s).split(':')[0]);
  const ids = new Set([...(config.categorias || []), ...donas]);
  return CATEGORIAS.map((c) => c.id).filter((id) => ids.has(id));
}

/**
 * As perguntas de uma categoria conforme as partes escolhidas.
 *
 * Categoria marcada vem inteira, menos as partes desmarcadas (`fora`).
 * Categoria desmarcada com parte marcada (`subs`) traz só essas partes.
 */
function perguntasEscolhidas(config, idCategoria) {
  const prefixo = idCategoria + ':';
  const partes = (lista) => new Set((lista || [])
    .filter((s) => s.startsWith(prefixo)).map((s) => s.slice(prefixo.length)));
  const todas = (QUESTOES[idCategoria] || []).map((p) => ({ ...p, categoria: idCategoria }));

  if ((config.categorias || []).includes(idCategoria)) {
    const fora = partes(config.fora);
    return todas.filter((p) => !(p.sub && fora.has(p.sub)));
  }
  const soEstas = partes(config.subs);
  return todas.filter((p) => p.sub && soEstas.has(p.sub));
}

/**
 * Modo Tempo: so as perguntas de uma categoria que caem na faixa escolhida.
 *
 * A posicao e o lugar da pergunta na fila da mais facil para a mais dificil,
 * (lugar + 0,5) / total, em 0-100. Empate e comum — pergunta que nunca caiu
 * fica na base escrita a mao —, e com a posicao media do empate um bloco de
 * 60 perguntas iguais entraria inteiro ou ficaria inteiro de fora. Pelo
 * lugar, cada faixa leva a fatia dela: a de 0 a 33 leva um terco, sempre.
 * Empate se desfaz pela ordem do arquivo, para a faixa nao mudar a cada
 * chamada.
 *
 * Cada ponto da barra vale meio ponto para cada lado: 0 a 33 vai ate 33,5 e
 * 34 a 66 comeca dali. Sem isso a pergunta na posicao 33,4 nao caia em
 * nenhuma das duas.
 */
function naFaixa(categoria, perguntas, faixa) {
  if (!faixa || (faixa.min <= 0 && faixa.max >= 100)) return perguntas;
  const ordem = perguntas
    .map((q, i) => ({ q, i, dif: dificuldade.dificuldadeDe(idDaPergunta(categoria, q), q.dif ?? 40) }))
    .sort((a, b) => a.dif - b.dif || a.i - b.i);
  const dentro = new Set();
  ordem.forEach(({ q }, lugar) => {
    const posicao = (100 * (lugar + 0.5)) / ordem.length;
    if (posicao >= faixa.min - 0.5 && posicao < faixa.max + 0.5) dentro.add(q);
  });
  return perguntas.filter((q) => dentro.has(q));
}

module.exports = {
  Sala, AVATARES, CATEGORIAS, MODOS, FORMAS_RESPOSTA, FORMA_RESPOSTA_PADRAO, MAX_JOGADORES, MAX_TEXTO, CHANCES_POR_PERGUNTA,
  LIMITE_MUSICA_PADRAO, TOTAL_MUSICAS_PADRAO,
  MODOS_SORTEAVEIS, PERGUNTAS_ATE_SORTEIO, PERGUNTAS_ATE_SORTEIO_PADRAO, MIN_JOGADORES_EQUIPES,
  SEGUNDOS_SORTEIO, SEGUNDOS_SORTEIO_PADRAO, PROPORCOES_IMAGEM, PROPORCAO_IMAGEM_PADRAO,
  PROPORCOES_MUSICA, PROPORCAO_MUSICA_PADRAO,
  FAIXA_PADRAO, FAIXA_MIN_LARGURA, NIVEIS_FAIXA, TITULOS_FAIXA,
  gerarCodigo, calcularPontos, pontosDaSaga, BONUS_FILME_DA_SAGA, pontosQualMusica, QUAL_ESCALA_META, indicePerguntas, categoriasEmJogo, perguntasEscolhidas,
  sortearInicio, montarOpcoes, tipoMusical, idDaPergunta, configDaBagunca,
  faixaDe, naFaixa, tituloDaFaixa, MS_VEZ_SECRETA, MIN_PALAVRAS_SECRETA,
  pontuarMaria, ITENS_MARIA, MS_MARIA
};
