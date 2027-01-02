'use strict';

/*
 * Notas de versao, da mais nova para a mais velha.
 *
 * E o que a aba "Novidades" do saguao mostra. Cada entrada e uma leva de
 * mudancas que foi para o ar junto — nao e o log do git, e a versao que o
 * jogador entende: o que mudou para ele.
 *
 * Ao publicar uma leva nova, acrescente no TOPO da lista:
 *
 *   { versao: '1.9', data: '2026-10-02', titulo: 'O que mudou', itens: [...] }
 *
 * `data` no formato ANO-MES-DIA, e cada item em uma frase, sem jargao de
 * codigo. `testes/notas.test.js` cobra o formato e a ordem.
 */

const NOTAS = [
  {
    versao: '1.76',
    data: '2027-01-02',
    titulo: 'Campeonato de Ano-Novo e antiban',
    itens: [
      'Campeonato valendo agora aparece no topo do inicio, com o nome, a data, quanto falta e o botao Inscreva-se.',
      'Os campeonatos ganharam o tema Ano-Novo: taca com fogos e o relogio na meia-noite, medalhas proprias e um podio com queima de fogos.',
      'Quem cria o campeonato volta a escolher o tema: Classico ou Ano-Novo.',
      'Bans: saiu o ban de modo, e agora da para banir ate 3 categorias (eram 2), alem das 2 partes.',
      'O mais perto nao cai mais nas partidas de campeonato. Nas salas normais ele continua.',
      'Chegou o antiban: cada um protege 1 categoria, que fica na partida mesmo que o adversario a tenha banido.'
    ]
  },
  {
    versao: '1.75',
    data: '2026-12-31',
    titulo: 'Que movimento e este?',
    itens: [
      'Esportes ganhou a parte Movimentos de treino: aparece um boneco animado fazendo um exercicio e e preciso dizer qual e.',
      'Sao 69 movimentos de academia e de CrossFit, do supino ao devil press. Vale o nome em portugues ou em ingles, e da para jogar so essa parte.'
    ]
  },
  {
    versao: '1.74',
    data: '2026-12-31',
    titulo: 'Convite direto para o campeonato',
    itens: [
      'A tela do campeonato ganhou o botao Convidar com um link. Quem abre o link cai direto nela, sem passar pelo inicio.',
      'A mesma tela agora explica como o campeonato funciona, com a meta e os tempos dele, e a inscricao e feita ali: e so escrever o nome.',
      'Se o servidor reiniciar, o campeonato, os inscritos e a chave continuam la. A partida que estava rolando recomeca pelos bans.'
    ]
  },
  {
    versao: '1.73',
    data: '2026-12-31',
    titulo: 'Estatisticas: o acerto nas alternativas',
    itens: [
      'A aba Estatisticas ganhou a coluna Alternativas, com quanto cada pergunta e acertada quando a sala responde escolhendo uma das quatro opcoes. Conta das partidas daqui para a frente.',
      'O acerto de quem escreve e a dificuldade continuam separados, porque nas alternativas da para acertar no chute.'
    ]
  },
  {
    versao: '1.72',
    data: '2026-12-31',
    titulo: 'Teclado do jogo, para quem quiser',
    itens: [
      'No celular e no tablet da para usar um teclado do proprio jogo, que abre na hora de responder e fecha sozinho em qualquer aparelho, inclusive no iPhone.',
      'O padrao continua sendo o teclado do seu celular. Para trocar, escolha "Do jogo" em "Meu teclado", na sala: vale so para voce e fica guardado no aparelho. No meio da partida, o botao ⌨️ do chat traz o do jogo e a tecla 📱 volta para o do celular.',
      'Com o teclado do celular, o iPhone so abre com um toque. Agora, na hora de responder, um aviso aparece e basta tocar em qualquer lugar livre da tela, sem mirar no campo.',
      'Celular deitado, tablet e a "Versao para computador" do navegador tambem abrem e recolhem o teclado na hora certa.',
      'O teclado recolhe tambem quando voce gasta o unico palpite da rodada, e nao sobe mais nas rodadas de arrastar cartas.',
      'Depois de conversar no chat, tocar fora do campo fecha o teclado.',
      'No placar, quem tem muitas insignias nao perde mais o nome: elas ficam embaixo dele, as tres primeiras e um "+N" com o resto.',
      'No celular, a faixa do placar cabe na tela, rola para o lado e ja abre mostrando voce.'
    ]
  },
  {
    versao: '1.71',
    data: '2026-12-31',
    titulo: 'RuneScape so com as cidades conhecidas',
    itens: [
      'Nas Cidades do RuneScape ficaram so oito: Lumbridge, Varrock, Falador, Draynor Village, Al Kharid, Port Sarim, Barbarian Village e Edgeville.'
    ]
  },
  {
    versao: '1.70',
    data: '2026-12-30',
    titulo: 'Personagens de anime e de series',
    itens: [
      'Entraram 65 personagens de anime com foto, de Naruto, Dragon Ball e One Piece a Chainsaw Man, Spy x Family e Frieren.',
      'Pain e Nagato sao perguntas diferentes: cada um tem a sua foto, e o nome de um nao vale para o outro.',
      'Entraram mais 57 personagens de series, de Supernatural e The Vampire Diaries a The Boys e A Familia Addams.',
      'Do Brasil chegaram Ze Pequeno, Saci, Horacio, Penadinho, Franjinha e Anjinho.'
    ]
  },
  {
    versao: '1.69',
    data: '2026-12-30',
    titulo: 'Futebol com os campeoes de cada ano',
    itens: [
      'Futebol ganhou tres partes: Futebol brasileiro, Futebol europeu e Futebol de selecoes.',
      'Quem foi o campeao de cada ano desde 1970 na Libertadores, no Brasileirao, na Champions, na Eurocopa e na Copa America, desde 1989 na Copa do Brasil, e em todas as Copas do Mundo.',
      'Entraram tambem apelidos, classicos, estadios, artilheiros e finais, e seis listas de campeoes na Escalada.'
    ]
  },
  {
    versao: '1.68',
    data: '2026-12-30',
    titulo: 'Categorias arrumadas por assunto',
    itens: [
      'As categorias agora vem separadas em Conhecimento, Esportes, Filmes, series e TV, Musica, Games e Cultura pop e dia a dia.',
      'As partes de cada categoria ficam junto dela, sem parecer que sao da categoria vizinha.'
    ]
  },
  {
    versao: '1.67',
    data: '2026-12-30',
    titulo: 'Personagens do Brasil e das series',
    itens: [
      'Entraram 55 personagens brasileiros com foto: A Grande Familia, Os Trapalhoes, Sai de Baixo, a Escolinha, O Auto da Compadecida, o Sitio e as novelas.',
      'Entraram tambem 33 personagens de series, filmes, desenhos e games, de Tony Soprano e Alf ao Mestre dos Magos.'
    ]
  },
  {
    versao: '1.66',
    data: '2026-12-30',
    titulo: 'Harry Potter',
    itens: [
      'Harry Potter virou categoria, com 276 perguntas em sete partes que da para escolher separadas: Personagens, Feiticos, Casas, Lugares, Criaturas, Objetos e pocoes, e Curiosidades.',
      'As fotos de personagens de Harry Potter sairam de Cinema & TV e foram para a categoria nova, junto com 13 fotos para dizer de que casa cada um e.',
      'A Escalada ganhou 3 listas: feiticos, lugares e as quatro casas de Hogwarts.',
      'O nome "Conhecimentos gerais" nao sai mais para fora da caixa na escolha de categorias.'
    ]
  },
  {
    versao: '1.65',
    data: '2026-12-30',
    titulo: 'Filtros de categoria salvos na sua conta',
    itens: [
      'Quem entra com o Google pode salvar as categorias marcadas como um filtro com nome, e escolher ele numa lista em cima das categorias na proxima vez, em qualquer aparelho.',
      'Dois filtros ja vem prontos: Kids, com desenhos, bichos, herois e jogos, e Brasileirinho, com TV aberta, novela, futebol, ditados e o que quem tem mais de 40 sabe de cor.'
    ]
  },
  {
    versao: '1.64',
    data: '2026-12-29',
    titulo: 'Caiu, voltou, continua jogando',
    itens: [
      'Perder a conexao, bloquear o celular ou fechar a aba nao tira mais ninguem da sala: o lugar, os pontos e a equipe ficam guardados, e o nome aparece apagado no placar ate a pessoa voltar.',
      'Quem volta cai direto na pergunta que esta no ar, com o relogio certo e o que ja tinha respondido, sem esperar a proxima rodada.',
      'Recarregar a pagina no meio da partida volta sozinho para a sala.',
      'O placar final mostra tambem quem saiu no meio da partida, e nao muda quando as pessoas vao saindo da sala.'
    ]
  },
  {
    versao: '1.63',
    data: '2026-12-29',
    titulo: 'Super-herois com foto',
    itens: [
      'A categoria Super-herois ganhou 77 perguntas com imagem: 53 herois de filmes e series, de Homem de Ferro a Jaspion, e 24 de desenhos e quadrinhos, de Super Choque a Ravena.'
    ]
  },
  {
    versao: '1.62',
    data: '2026-12-29',
    titulo: 'Fotos novas de atletas, musicos e personagens',
    itens: [
      'Fotos novas para 95 atletas, musicos e personagens que ja estavam no jogo.',
      'Mais 44 famosos para reconhecer pela foto: pilotos de Formula 1, surfistas, skatistas, atletas olimpicos e musicos. Eles tambem entram no Carta na manga.'
    ]
  },
  {
    versao: '1.61',
    data: '2026-12-28',
    titulo: 'Alternativas de Counter-Strike, series e desenhos',
    itens: [
      'As 466 perguntas novas de Counter-Strike, series e desenhos ganharam alternativas erradas escritas uma a uma, do mesmo tipo da resposta: jogador com jogador, personagem com personagem da mesma serie.'
    ]
  },
  {
    versao: '1.60',
    data: '2026-12-28',
    titulo: 'Carros, plantas, musculos e formulas com imagem',
    itens: [
      'Categoria nova: Carros, com 39 modelos para reconhecer pela foto.',
      'Ciencia ganhou fotos de plantas e musculos, Matematica ganhou formulas para dar o nome, e Geografia ganhou mais paises destacados no mapa.',
      'Frases ganhou bordoes de programas de TV e a parte Famosos e historia, com o ano de cada frase.'
    ]
  },
  {
    versao: '1.59',
    data: '2026-12-28',
    titulo: '89 musicas novas para ouvir',
    itens: [
      'Agora sao 718 musicas no jogo. Entraram brasileiras de Raul Seixas, Belchior, Elis Regina, Djavan, Ze Ramalho, Cazuza, Cidade Negra, Skank e outros.',
      'Tem mais sertanejo classico: Trio Parada Dura, Sergio Reis, Joao Mineiro e Marciano, Milionario e Jose Rico, Rick e Renner e outros.',
      'E classicos de fora: Imagine, I Will Survive, September, Africa, Never Gonna Give You Up, Sweet Home Alabama e The Final Countdown.',
      'Quando a pergunta e o nome da musica, uma das opcoes erradas agora e uma frase da propria letra: em Evidencias aparece "Chega de Mentiras".'
    ]
  },
  {
    versao: '1.58',
    data: '2026-12-28',
    titulo: 'Rodada pulada nao conta mais ponto',
    itens: [
      'Quem tiver pontuado numa rodada que a mesa pulou perde o que ganhou nela: a rodada nao aconteceu, entao nao deixa rastro no placar.',
      'O acerto tambem volta atras em todos os modos, porque ele e criterio de desempate.',
      'Quem perdeu o que aparece no chat e na tela de resultado.'
    ]
  },
  {
    versao: '1.57',
    data: '2026-12-28',
    titulo: 'Counter-Strike, series e desenhos',
    itens: [
      'Counter-Strike virou categoria, com 79 perguntas em quatro partes que da para escolher separadas: Lendas, Mapas, Armas e Times.',
      'Series e TV saiu de dentro de Cinema & TV e virou categoria, com 767 perguntas e uma parte para cada serie: da para jogar so iCarly, so Chaves ou so Friends. Sao 19 partes.',
      'Desenhos ganhou 122 perguntas do que passava no Bom Dia & Cia, na TV Globinho e nos canais infantis: Padrinhos Magicos, Jackie Chan, Dragao Ocidental, Meninas Superpoderosas, Winx, Kim Possible e muito mais.',
      'A Escalada ganhou 21 listas: mapas, armas, times e jogadores de CS, personagens de series e de desenhos, e as series e os desenhos de cada canal.'
    ]
  },
  {
    versao: '1.56',
    data: '2026-12-28',
    titulo: 'Alternativas que fazem sentido',
    itens: [
      'Respondendo por alternativas, as opcoes erradas de Complete a frase, Televisao brasileira e do resto de Cinema agora sao escritas para cada pergunta.',
      'Nas fotos, as opcoes sao da mesma obra ou do mesmo tipo: personagem de Enrolados com gente de Enrolados, logo de carro com outros carros.',
      'Uma pergunta de Cinema sobre Bicho de Sete Cabecas descrevia outro filme e foi corrigida.'
    ]
  },
  {
    versao: '1.55',
    data: '2026-12-28',
    titulo: 'Escolha quanto de musica cai',
    itens: [
      'No Modo Tempo e na Bagunca, ao configurar a sala da para escolher quanto das perguntas e de musica: so musicas, 2:1, 1:1, 1:2, 1:5, 1:10 ou sem musica.',
      'Com uma proporcao escolhida, a musica cai mesmo sem a categoria Ouvir musicas marcada.',
      'A escolha de imagem ou texto continua valendo para as outras perguntas.'
    ]
  },
  {
    versao: '1.54',
    data: '2026-12-27',
    titulo: 'Entrar pelo QR code ficou mais simples',
    itens: [
      'Quem le o QR code da sala ve um recado com o codigo dela e o campo do nome em destaque, com o botao Entrar logo abaixo: e so digitar o nome e tocar em Entrar.',
      'Quem chega pelo QR code nao ve mais o convite de entrar com o Google, para nao atrapalhar na hora de entrar.'
    ]
  },
  {
    versao: '1.53',
    data: '2026-12-27',
    titulo: 'Teclado do celular so na hora de responder',
    itens: [
      'No celular, o teclado sobe quando chega a pergunta (ou a sua vez) e recolhe assim que a sua resposta conta: acertou, acabaram as chances, a vez passou ou a rodada acabou.',
      'Assim a tela fica livre para ver a resposta certa e o placar. Para conversar, e so tocar no campo.',
      'Na Escalada nada muda: o teclado fica aberto a rodada inteira, para ir mandando um item atras do outro.'
    ]
  },
  {
    versao: '1.52',
    data: '2026-12-25',
    titulo: 'Qual e a musica sem espera na Bagunca',
    itens: [
      'Na Bagunca, o Qual e a musica entra direto, sem a tela de ler a regra: aparece so o estilo da musica, como a categoria no Modo Tempo.',
      'No presencial, quem e a tela volta a conseguir rolar a sala de espera e as regras no computador.',
      'Cada tela abre do comeco, e nao mais na altura em que a anterior estava.'
    ]
  },
  {
    versao: '1.51',
    data: '2026-12-23',
    titulo: 'Modo novo: Carta na manga',
    itens: [
      'Um jogador sorteado recebe 3 palavras e 10 cartas com fotos de famosos, atletas e personagens, e escolhe uma palavra e uma carta em 1 minuto.',
      'Os outros recebem 3 cartas cada e poem na mesa a que mais combina com a palavra. Depois todos votam em qual e a carta de quem estava na vez.',
      'Achar a carta vale 2 pontos, e cada voto na sua carta vale 1. Precisa de 3 ou mais jogadores, e tambem entra no sorteio da Bagunca.',
      'No RuneScape ficaram so tres bosses: Nex, The Nightmare e King Black Dragon.',
      'Fotos novas para 25 atores e atrizes.',
      '365 personagens novos com imagem: Mario, Sonic, princesas e viloes da Disney, desenhos do Cartoon e da Hanna-Barbera, herois da Marvel e da DC, Star Wars, Game of Thrones e filmes classicos.'
    ]
  },
  {
    versao: '1.50',
    data: '2026-12-21',
    titulo: 'Campeonato so de alternativas, para o celular',
    itens: [
      'Ao criar um campeonato da para escolher "So alternativas": a partida mistura o Modo Tempo com 4 alternativas e o Qual e a musica, e ninguem precisa digitar.',
      'Nele cada acerto vale de 1000 a 100, so pelo tempo da resposta, na Copa e no Tradicional.'
    ]
  },
  {
    versao: '1.49',
    data: '2026-12-21',
    titulo: 'Categoria nova: RuneScape',
    itens: [
      'Chegou a categoria RuneScape, toda com imagem e dividida em quatro partes: Habilidades, Armas e armaduras, Bosses e Cidades.',
      'Todas as habilidades pelo icone, inclusive as que so existem no RuneScape 3, como Summoning e Necromancy.',
      'Nas Cidades aparece um pedaco do mapa com o nome riscado, e voce diz que cidade eh. Vale responder em ingles, em portugues ou pelo apelido, como KBD e Jad.'
    ]
  },
  {
    versao: '1.48',
    data: '2026-12-21',
    titulo: 'Programas da TV brasileira e Kings League',
    itens: [
      'Nova lista com 92 programas da televisao brasileira, como Jornal Nacional, TV Globinho, Bom Dia e Cia, Panico na TV, Topa Tudo por Dinheiro e Os Donos da Bola.',
      'Novela vale como uma resposta so: nao adianta citar uma novela por vez.',
      'Categoria nova: Televisao brasileira, com 133 perguntas sobre programas, apresentadores e bordoes. As perguntas de TV brasileira que estavam em Cinema & TV e em Brasil e nostalgia mudaram para ela.',
      'Dentro dela, Rostos da TV junta as fotos de apresentadores e comentaristas.',
      'O 1 eh bom 2 ok 3 eh demais ganhou mais 50 palavras, como Ampulheta, Brigadeiro, Camaleao e Bumerangue.',
      'Categoria nova: Kings League, so de fotos. Adivinhe o time pelo escudo (com o nome borrado) e quem e cada um dos 20 presidentes, como Neymar, Jon Vlogs e Luva de Pedreiro. Quem so passou por um time tambem pergunta de que time ele e.',
      'Na parte Gente da Kings aparece quem nao e presidente, como Brabox e Lucaneta.'
    ]
  },
  {
    versao: '1.47',
    data: '2026-12-21',
    titulo: 'Copa do Solstício de verão',
    itens: [
      'Os campeonatos ganharam o tema Solstício de verão: taca com o sol a pino, medalhas de ouro, prata e bronze em forma de sol e um podio de fim de tarde na praia.',
      'Quem ficar do 1o ao 3o lugar numa copa valendo leva a medalha de verao para o perfil.'
    ]
  },
  {
    versao: '1.46',
    data: '2026-12-21',
    titulo: 'Categoria nova: Complete a frase',
    itens: [
      'A frase aparece com um tracinho no lugar da palavra que falta, e voce digita so a palavra: "Pau que nasce torto nunca se ----" e Endireita.',
      'Sao 103 ditados e frases populares, de "Agua mole em pedra dura" a "E bom porque e ruim; seria melhor se fosse pior", e 52 expressoes do dia a dia, como "Enfiar o pe na jaca" e "Chorar as pitangas".',
      'Na sala da para escolher as duas partes juntas ou so uma delas: Ditados populares ou Expressoes.'
    ]
  },
  {
    versao: '1.45',
    data: '2026-12-21',
    titulo: 'Gente da CazeTV, do ge TV e do YouTube',
    itens: [
      '8 fotos novas de reporteres, apresentadores e comentaristas da CazeTV e do ge TV, em Futebol: Defante, Chico Moedas, Fred Bruno, Bruno Formiga, Rodrigo Caio, Elias, Nene e Djalminha.',
      '28 youtubers e streamers grandes em Internet e memes: KondZilla, Enaldinho, Rezendeevil, AuthenticGames, T3ddy, Alanzoka, Cellbit, Kefera, Castanhari, Ibere do Manual do Mundo, Porchat, Duvivier e mais.',
      '6 cantores com canal grande em Musica: Simone Mendes, Luisa Sonza, Pedro Sampaio, MC Kevinho, MC Livinho e Thiaguinho.'
    ]
  },
  {
    versao: '1.44',
    data: '2026-12-20',
    titulo: 'Copa: quem ganha a rodada leva 5',
    itens: [
      'Nas partidas da Copa, quem ganha a rodada leva 5 e o outro nao leva nada: carrosseis, Escalada, O mais perto, Pergunta secreta, 1 eh bom 2 ok 3 eh demais, Leilao Geral e Corrida musical.',
      'So o Modo Tempo e o Qual e a musica (o das alternativas) continuam pagando pelo relogio.',
      'Antes o carrossel dava 10 para quem sobrava e 9 para quem saia, e perder quase nao custava. Fora da Copa nada muda.'
    ]
  },
  {
    versao: '1.43',
    data: '2026-12-20',
    titulo: 'Assistir as partidas, placar ao vivo e mais bans',
    itens: [
      'Agora cada um bane 1 modo, ate 2 categorias e ate 2 partes de categorias, tudo junto, antes de cada partida do campeonato.',
      'A chave mostra o placar ao vivo de cada partida que esta rolando, e no Tradicional aparece a classificacao de agora.',
      'Na chave do campeonato, a partida que esta rolando ganha o botao Assistir: quem nao joga ela acompanha as perguntas, o placar e o chat, sem responder nem escrever.',
      'No Tradicional, quem nao esta jogando (como o organizador) tambem pode assistir a partida.'
    ]
  },
  {
    versao: '1.42',
    data: '2026-12-20',
    titulo: 'Modo competitivo: campeonatos',
    itens: [
      'Chegou o Competitivo, no saguao: campeonatos com inscricao, bans e um campeao no fim.',
      'Na Copa a chave e sorteada e cada partida e 1 contra 1. Quem perde cai para a repescagem, a vida extra; perdeu de novo, esta fora. A grande final e uma partida so, sem vantagem para ninguem: quem ganhar leva.',
      'No Tradicional todo mundo joga junto numa partida so, e os pontos saem so do tempo da resposta: acertar depois de alguem nao tira nada.',
      'Antes de cada partida, cada um bane 1 modo e 1 categoria (ou ate 2 partes de categorias) em 1 minuto. A partida e uma Bagunca com os modos que sobraram, e os bans so aparecem quando ela comeca.',
      'A Copa anda por fases: as partidas equivalentes acontecem no mesmo horario (a final dos vencedores junto com a semifinal da repescagem). Entre uma fase e outra ha um intervalo, e nele da para ver os numeros do proximo adversario e o que ele ja baniu.',
      'O campeonato pode ter hora marcada para o sorteio, e pode ser valendo ou de teste: o de teste joga igual, mas sem taca e sem medalha.',
      'Os modos em equipe, o Eu te conheço e o Maria vai com as outras ficam fora do competitivo.',
      'No fim, um podio com a taca e o icone que cada um usou no campeonato. Do 1o ao 3o levam uma medalha para o perfil, e a Copa de Natal tem taca e medalhas de Natal.',
      'Mais icones para escolher: 80 no total, com bichos novos e personagens, Papai Noel e boneco de neve inclusos.'
    ]
  },
  {
    versao: '1.41',
    data: '2026-12-18',
    titulo: 'Alternativas depois da pergunta e mais tempo no presencial',
    itens: [
      'Com Alternativas da para escolher quando elas aparecem: junto com a pergunta, ou 2, 3, 5, 8 ou 10 segundos depois. Antes delas ninguem clica, e o relogio so comeca quando elas aparecem.',
      'Rodada so de alternativas nao mostra o chat, e o teclado do celular fica fechado.',
      'No presencial, quem escreve ganha 2 segundos a mais em cada pergunta, e mais 1 segundo por resposta a mais nos modos que pedem varias.',
      'No fim de uma partida presencial a tela voltou a ter o Jogar de novo.'
    ]
  },
  {
    versao: '1.40',
    data: '2026-12-17',
    titulo: 'Mais ou Menos Pontos vira O mais perto',
    itens: [
      'O modo agora se chama O mais perto: cada rodada sorteia uma lista e uma posicao de referencia, por exemplo "o 10o e Mexico".',
      'Cada um diz um item da lista, e quem cair mais perto da referencia leva 10, o seguinte 9. O 9o e o 11o estao igualmente perto e empatam.',
      'A propria referencia nao vale, e o que outra pessoa ja disse tambem nao. Fora da lista continua sendo zero, e cada um responde uma vez por rodada.',
      'No resultado aparecem os vizinhos da referencia e o que cada um disse, com a posicao. Por isso cada rodada usa uma lista nova.'
    ]
  },
  {
    versao: '1.39',
    data: '2026-12-12',
    titulo: 'Presencial com QR code e Presente Grego em trio',
    itens: [
      'No modo presencial a tela mostra um QR code na sala de espera: e so apontar a camera do celular para entrar, com o codigo ja preenchido.',
      'A tela do presencial nao rola mais: a imagem, o resultado e a classificacao se ajustam para caber na altura da TV.',
      'Presente Grego com equipes de tres: quem leiloa aposta pelos outros dois, e os dois respondem ao mesmo tempo. O que cada um acerta soma na conta da equipe.'
    ]
  },
  {
    versao: '1.38',
    data: '2026-12-09',
    titulo: 'Carrossel alfabetizado, listas maiores e sugestoes',
    itens: [
      'Modo novo, o Carrossel alfabetizado: sai um tema e o alfabeto na tela, e cada resposta usa uma letra. A letra que saiu fica marcada, com o que foi dito, e ninguem mais usa.',
      'Errou, usou uma letra que ja tinha saido ou deixou o tempo passar, sai da rodada. Se as letras com resposta acabarem antes de sobrar um, quem sobrou empata.',
      'Vale a letra do que voce disse: "Messi" usa o M, "Lionel Messi" usa o L.',
      'Listas novas que juntam outras: Personagens da DC (herois e viloes), Personagens da Marvel, Paises do mundo, Animais, Comidas, Esportes, Jogadores de futebol famosos e personagens de anime, de desenhos e de series.',
      'Listas amplas demais para saber o que tem nelas, como cidades, personagens da Disney, objetos da casa e aplicativos, nao entram no Carrossel alfabetizado.',
      'Dezesseis listas ganharam o que faltava, como Zanetti e Icardi nos argentinos, Udinese e Zenit nos times europeus e Xica da Silva nas novelas.',
      'Agora da para sugerir perguntas para qualquer modo pelo saguao, com imagem quando o modo mostra imagem. Elas passam por aprovacao antes de entrar no jogo.'
    ]
  },
  {
    versao: '1.37',
    data: '2026-12-09',
    titulo: 'Alternativas virou configuracao do Modo Tempo',
    itens: [
      'Alternativas nao e mais um modo: e a opcao Como responder, na criacao da sala, com Escrever ou Alternativas.',
      'Vale no Modo Tempo e nas rodadas de Modo Tempo da Bagunca. O padrao continua sendo escrever a resposta no chat.',
      'No Modo Tempo por alternativas o acerto vale de 1000 a 100 pelo relogio, e a meta vai vezes 100. Na Bagunca continua valendo ate 10.'
    ]
  },
  {
    versao: '1.36',
    data: '2026-12-08',
    titulo: 'Modo Alternativas e 293 perguntas de Conhecimentos gerais',
    itens: [
      'Modo novo, Alternativas: as mesmas perguntas de sempre, mas cada uma vem com 4 alternativas e a resposta e um clique.',
      'Vale 1000 pontos no primeiro instante e cai em linha reta ate 100 no fim do tempo, como no Qual e a musica. Um clique por pergunta, sem troca.',
      'A meta de pontos vai na mesma escala: escolher 120 e jogar ate 12.000.',
      'Categoria nova, Conhecimentos gerais, com 293 perguntas no estilo Show do Milhao, das faceis as dificeis.',
      'Algumas perguntas de Conhecimentos gerais so aparecem no modo Alternativas, porque so fazem sentido com as opcoes na tela.'
    ]
  },
  {
    versao: '1.35',
    data: '2026-12-07',
    titulo: '119 musicas novas: 629 para ouvir',
    itens: [
      'Ouvir musicas foi de 510 para 629 musicas, com foco em pop.',
      'Pop: Taylor Swift, Sabrina Carpenter, Bruno Mars, Britney Spears, Madonna, Spice Girls, Backstreet Boys, Katy Perry, Doja Cat, Golden e mais.',
      'Rock: Paramore, Linkin Park, Panic! at the Disco e All Time Low.',
      'Nacional: Kelly Key, Rouge, Sandy e Junior, Skank, Pabllo Vittar, Luisa Sonza e Gloria Groove.',
      'E sucessos de 2025 e 2026 no sertanejo, pagode, funk e forro, como Tubaroes, P do Pecado e Sua Boca Mente.'
    ]
  },
  {
    versao: '1.34',
    data: '2026-10-16',
    titulo: 'Qual e a musica vale ate 1000, e 136 musicas novas',
    itens: [
      'Na sala de Qual e a musica o acerto vale 1000 pontos no primeiro instante e cai em linha reta ate 100 no fim do tempo.',
      'So o relogio conta: acertar depois de alguem nao tira mais nada, e quem clica no mesmo instante leva o mesmo.',
      'A meta de pontos dessa sala vai na mesma escala: escolher 120 e jogar ate 12.000.',
      'Sorteado na Bagunca, o Qual e a musica continua valendo os 10 pontos do Modo Tempo.',
      'Ouvir musicas ganhou 136 musicas, de Asa Branca a Stairway to Heaven, com mais rap internacional, pagode e forro.'
    ]
  },
  {
    versao: '1.33',
    data: '2026-10-08',
    titulo: 'Volume da musica e Formula 1',
    itens: [
      'O tocador das rodadas de musica ganhou volume: um botao de mudo e uma barra. O volume fica guardado no navegador e vale para as proximas musicas.',
      'Esportes ganhou a parte Formula 1, com 76 perguntas novas: campeoes de cada ano, escuderias, os brasileiros, pistas, bandeiras e regras.',
      'Nas perguntas de piloto, o sobrenome basta: Hamilton, Senna, Verstappen.'
    ]
  },
  {
    versao: '1.32',
    data: '2026-10-08',
    titulo: 'Modo Tempo: escolha a dificuldade',
    itens: [
      'Quem cria a sala no Modo Tempo escolhe a faixa de dificuldade das perguntas, de 0 a 100, numa barra verde, amarela e vermelha: facil, medio e dificil.',
      'A faixa da o titulo da sala: Primata so com as faceis, Analfabeto do facil ao medio, Esquisito so no meio, Palestrinha do medio ao dificil e Pseudo intelectual so com as dificeis. De 0 a 100 continua Normal.',
      'A dificuldade e medida dentro de cada categoria, entao toda categoria tem pergunta em qualquer faixa.',
      'O titulo aparece no resumo da sala e na lista de salas abertas do saguao.'
    ]
  },
  {
    versao: '1.31',
    data: '2026-10-06',
    titulo: 'Bagunca: todos os modos num so',
    itens: [
      'Modo novo, Bagunca: 3 perguntas do Modo Tempo e um sorteio escolhe o modo da rodada seguinte. Depois volta o Modo Tempo, e assim ate alguem bater a meta.',
      'Quem cria a sala escolhe quantas perguntas do Modo Tempo vem antes de cada sorteio (de 0 a 6) e quais modos entram nele.',
      'Presente Grego e Dando dicas so entram no sorteio com 4 ou mais na sala, e as equipes saem sorteadas na hora.',
      'O mesmo modo nunca sai duas vezes seguidas, e a tela do sorteio mostra a regra do modo que saiu.'
    ]
  },
  {
    versao: '1.30',
    data: '2026-10-04',
    titulo: 'Pagode, samba e forro',
    itens: [
      'Ouvir musicas ganhou 26 musicas e chegou a 258.',
      'Pagode e samba: Zeca Pagodinho, Revelacao, Exaltasamba, Turma do Pagode, Raca Negra, Mumuzinho, Molejo, Menos e Mais e Seu Jorge.',
      'Forro: Falamansa e Esperando na Janela. E mais Natiruts, Gonzaguinha e Boate Azul.',
      'No Qual e a musica, pagode e forro tem opcoes do proprio estilo.'
    ]
  },
  {
    versao: '1.29',
    data: '2026-10-04',
    titulo: '85 musicas novas: 232 para ouvir',
    itens: [
      'Ouvir musicas foi de 147 para 232 musicas.',
      'Rock e pop: Queen, Nirvana, Bon Jovi, Guns N\' Roses, Eagles, a-ha, Cyndi Lauper, Red Hot Chili Peppers e mais.',
      'Nacional: Legiao Urbana, Charlie Brown Jr, Skank, Paralamas, Titas, Mamonas, Engenheiros, Armandinho, Papas da Lingua, Fresno, Tim Maia e Roberto Carlos.',
      'Sertanejo: Marilia Mendonca, Henrique e Juliano, Ze Neto e Cristiano, Chitaozinho e Xororo, Michel Telo, Simone Mendes e mais.',
      'As musicas que vieram de clipe ou de show perderam o que nao era musica: a cena antes da musica, a conversa e os aplausos do fim.'
    ]
  },
  {
    versao: '1.28',
    data: '2026-10-04',
    titulo: 'Corrida musical, Qual e a musica e 147 musicas',
    itens: [
      'Modo novo, Corrida musical: toca um pedaco de uma musica e o primeiro que acertar no chat leva os pontos. A musica para assim que alguem acerta.',
      'Modo novo, Qual e a musica: toca um pedaco e aparecem 4 opcoes. Um clique por musica, e quanto mais rapido, mais pontos. A certa so aparece no fim da rodada.',
      'Nos dois modos a partida pode acabar pela meta de pontos ou depois de 10, 15, 20 ou 30 musicas.',
      'A musica nao toca mais sempre do comeco: cada rodada sorteia um pedaco diferente, e todo mundo ouve o mesmo pedaco ao mesmo tempo.',
      'A sala escolhe por quanto tempo a musica toca, de 15 a 60 segundos. O padrao e 30.',
      'Ouvir musicas foi de 93 para 147 musicas, com bastante rap e funk nacional, Comunidade Nin-Jitsu, Nenhum de Nos, Cidadao Quem e Tim Maia.'
    ]
  },
  {
    versao: '1.27',
    data: '2026-10-04',
    titulo: '43 conquistas, e agora secretas',
    itens: [
      'As conquistas foram de 15 para 43: tem para quem e rapido, para quem acerta no sufoco, para quem joga sem errar e para quem vira o jogo.',
      'Varias vem em degraus: a primeira vez vale uma, depois 10 vezes, 50 vezes, e por ai vai.',
      'Agora elas sao secretas: no perfil aparece so um cadeado, e o que precisa fazer so aparece depois que a conquista sai.',
      'O que voce ja tinha conquistado continua la.'
    ]
  },
  {
    versao: '1.26',
    data: '2026-10-03',
    titulo: 'Estatisticas das perguntas',
    itens: [
      'O saguao ganhou o botao Estatisticas das perguntas: para cada pergunta, quantas vezes ela ja caiu, quanto acertam e quanto tempo levam, em media, para acertar.',
      'Da para buscar pelo texto da pergunta, filtrar por categoria ou parte dela e ordenar pelas mais feitas, mais ou menos acertadas, acerto mais rapido ou mais lento, e dificuldade.',
      'Em cima ficam os totais do que esta filtrado. Pergunta de imagem mostra a imagem, e a de musica tem um botao para ouvir o trecho.',
      'As respostas nao aparecem, para a aba nao virar cola no meio da partida.'
    ]
  },
  {
    versao: '1.25',
    data: '2026-10-01',
    titulo: 'Pausar o jogo',
    itens: [
      'O lider da sala agora tem um botao para pausar o jogo, no topo da pergunta e na tela da categoria.',
      'Pausado, os relogios param onde estavam e a tela "Jogo pausado" cobre a pergunta. Ninguem responde nem vota ate continuar.',
      'Quando o lider continua, o relogio segue de onde parou, e o tempo parado nao conta na pontuacao.'
    ]
  },
  {
    versao: '1.24',
    data: '2026-10-01',
    titulo: 'Quem da nome: leis, efeitos e sindromes',
    itens: [
      'Historia e Cultura ganhou a parte Quem da nome, com 94 perguntas sobre o nome por tras de leis, efeitos, paradoxos, sindromes e palavras.',
      'Leis de Murphy, de Gerson e de Parkinson, Lei Maria da Penha e Lei Rouanet. Efeitos Mandela, Streisand, Dunning-Kruger, Doppler e Tostines.',
      'Navalha de Ockham, gato de Schrodinger e problema de Monty Hall. Sindromes de Estocolmo e de Gabriela. E de onde vem o nome do sanduiche, da guilhotina e do boicote.',
      'O banco foi de 3854 para 3948 perguntas.'
    ]
  },
  {
    versao: '1.23',
    data: '2026-10-01',
    titulo: 'Ciencia ganha Botanica, Biologia e Quimica',
    itens: [
      'Mais 115 perguntas de ciencia, e a categoria agora tem tres partes para escolher na sala: Botanica, Biologia e Quimica.',
      'Botanica: como se classificam o morango (pseudofruto) e o abacaxi (infrutescencia), os tipos de fruto, a familia da laranjeira, a das orquideas, e as partes da flor e da planta.',
      'Biologia: reino, filo, classe, ordem, familia, genero e especie. Do cachorro aos primatas e aos bovinos, mais os filos dos animais e os reinos.',
      'Quimica: as familias da tabela periodica (o oxigenio e um calcogenio; os gases nobres sao outra familia), metais e ametais, misturas e pH.',
      'Na Escalada entram as listas de gases nobres, halogenios, metais alcalinos, frutas citricas, primatas e os cinco reinos.',
      'O banco foi de 3739 para 3854 perguntas, e Ciencia de 109 para 224.'
    ]
  },
  {
    versao: '1.22',
    data: '2026-10-01',
    titulo: 'Enter envia no celular',
    itens: [
      'No celular, o Enter do teclado agora envia a resposta num toque so, mesmo com o texto preditivo ligado. O teclado mostra a tecla Enviar.',
      'Tocar no botao de enviar nao fecha mais o teclado: ele fica aberto para a proxima resposta.'
    ]
  },
  {
    versao: '1.21',
    data: '2026-10-01',
    titulo: 'A imagem aparece antes do relogio comecar',
    itens: [
      'Pergunta com imagem (bandeira, foto, logo) agora baixa a imagem enquanto a categoria esta na tela.',
      'O relogio so comeca quando a imagem ja esta aparecendo para todo mundo: ninguem mais perde segundos olhando um quadro vazio.',
      'Se alguem ainda estiver baixando, a tela da categoria avisa quantos ja estao prontos. A sala espera no maximo 4 segundos a mais.'
    ]
  },
  {
    versao: '1.20',
    data: '2026-09-29',
    titulo: 'Painel de desempenho, e a sua nota agora mexe na dificuldade',
    itens: [
      'O perfil ganhou um painel: sua nota geral e a de cada categoria, com a variacao da ultima partida, a evolucao partida a partida e o seu acerto em cada faixa de dificuldade ao lado do que a sua nota esperava.',
      'Os chips em cima do painel trocam entre Geral e cada categoria. Clicar numa categoria da lista tambem abre ela no painel.',
      'A lista por categoria marca o seu ponto forte e o que pede treino, e mostra quanto cada nota andou na ultima partida.',
      'A dificuldade das perguntas agora olha quem jogou: quando a sala erra o que as notas dela prometiam acertar, a pergunta sobe; quando acerta o que era dado como perdido, desce. Errar entre craques pesa mais que errar entre novatos.',
      'Quem ainda esta com nota provisoria pesa pouco nessa conta, e quem nunca jogou nao pesa nada.'
    ]
  },
  {
    versao: '1.19',
    data: '2026-09-29',
    titulo: 'Mais 216 perguntas de series e desenhos',
    itens: [
      'Perguntas de dentro das series, no estilo dos quizzes de fa: qual e o nome do irmao do Chris, quem e o "Eu" de Eu, a Patroa e as Criancas, quantos meses de aluguel o Seu Madruga deve.',
      'Entraram Chaves, Chapolin, Um Maluco no Pedaco, Kenan e Kel, Hannah Montana, Dois Homens e Meio, Malcolm, A Grande Familia, Castelo Ra-Tim-Bum, Stranger Things, Wandinha, Round 6 e mais.',
      'Todo Mundo Odeia o Chris, Eu, a Patroa e as Criancas, Friends, Game of Thrones e La Casa de Papel ganharam perguntas novas.',
      'Desenhos agora tem perguntas sobre Os Simpsons, Bob Esponja, Scooby-Doo, Turma da Monica, Os Flintstones, Hora de Aventura e outros, alem das imagens.',
      'O banco foi de 3523 para 3739 perguntas, e Cinema & TV passou de 1136 para 1352.'
    ]
  },
  {
    versao: '1.18',
    data: '2026-09-26',
    titulo: 'Filmes em emojis e 246 perguntas de cinema',
    itens: [
      'Cinema & TV ganhou a parte Emojis: 81 charadas em que os emojis contam um filme, como 🦁👑🌅, ou formam o nome de um ator.',
      'Os emojis da charada aparecem grandes, numa linha so deles, embaixo da pergunta.',
      'Mais 165 perguntas de filmes: personagens, atores, diretores e frases famosas, de Frozen e Moana a Matrix, Star Wars e O Auto da Compadecida.',
      'O banco foi de 3277 para 3523 perguntas, e Cinema & TV passou de 890 para 1136.'
    ]
  },
  {
    versao: '1.17',
    data: '2026-09-26',
    titulo: 'Sua nota em cada categoria',
    itens: [
      'O perfil ganhou "Desempenho por categoria": uma nota de 0 a 100 em cada categoria que voce joga, com os acertos e a dificuldade media das perguntas.',
      'A nota leva em conta a dificuldade. Acertar pergunta dificil sobe muito e acertar facil sobe pouco; errar facil derruba muito e errar dificil quase nao pesa.',
      'Nota 70 quer dizer que, numa pergunta de dificuldade 70, a sua chance e meio a meio. Nas primeiras 5 rodadas de uma categoria a nota aparece como provisoria.',
      'Contam o Modo Tempo e a Escalada, em que todo mundo responde a mesma pergunta. Quem entra com a rodada no ar nao leva erro por ela.',
      'O login com Google agora aparece logo no saguao, com um "Agora nao" para quem prefere jogar sem conta. Sem login continua valendo tudo, so que o perfil fica neste navegador.'
    ]
  },
  {
    versao: '1.16',
    data: '2026-09-26',
    titulo: 'Conquistas, perfil e partida que esquenta',
    itens: [
      'A partida agora comeca pelas perguntas mais faceis e vai endurecendo conforme o lider chega perto da meta. A reta final e das mais dificeis.',
      'A comparacao e dentro de cada categoria: Rap tambem tem suas faceis no comeco e suas dificeis no fim.',
      'Novo botao "Meu perfil e conquistas" no saguao: partidas, vitorias, acertos e a maior sequencia de acertos, somando todas as partidas.',
      'Sao 15 conquistas, de Estreia e Primeira vitoria ate Relampago (acertar em menos de 2 segundos), Genio e Imparavel. Quando uma sai, aparece na hora e a sala fica sabendo.',
      'Sem login, o perfil e deste navegador: trocar de nickname nao perde nada, mas outro navegador comeca do zero.',
      'Com o botao "Fazer login com o Google" no perfil, ele passa a valer em qualquer aparelho. O que voce ja tinha jogado no navegador vai junto para a conta.',
      'Do Google, o jogo guarda so o seu primeiro nome e um numero que identifica a conta. E-mail e foto ficam de fora.',
      'O perfil ainda mostra quem mais venceu entre todos os jogadores.',
      'O que o jogo aprende passou a ficar guardado num banco de dados: a dificuldade de cada pergunta, o rodizio e os perfis nao zeram mais a cada atualizacao do site.'
    ]
  },
  {
    versao: '1.15',
    data: '2026-09-20',
    titulo: 'Mais 198 perguntas e leilao com mais tempo',
    itens: [
      'O banco foi de 2877 para 3075 perguntas: Historia e Cultura (192 para 252), Cinema & TV (635 para 688), Geografia (215 para 260) e Mainstream (123 para 163).',
      'Historia e Cultura ganhou muita cultura mesmo: compositores, pintores, escritores, o Louvre, o Teatro Amazonas, tango, forro, capoeira e o Quebra-Nozes.',
      'Geografia ganhou capitais de estado brasileiras, capitais do mundo, moedas, rios, vulcoes e biomas.',
      'Cinema ganhou classicos, diretores, atores e animacoes que faltavam — de Casablanca e Cidadao Kane a Barbie e Oppenheimer.',
      'O leilao ficou menos apertado: 9 segundos por lance, no lugar de 6. E quem ABRE o leilao tem 12, porque decide sem lance na mesa e ainda esta lendo a pergunta.',
      'O cartao do jogador na sala de espera parou de vazar por cima da equipe do lado quando o nome era comprido.'
    ]
  },
  {
    versao: '1.14',
    data: '2026-09-20',
    titulo: 'Menos pergunta repetida, e 177 perguntas novas',
    itens: [
      'O servidor passou a contar quantas vezes cada pergunta ja entrou, e usa isso para sortear: quem ja saiu perde chance ate as outras alcancarem.',
      'Quando todas estiverem empatadas, todas voltam a ter a mesma chance — e o que pesa e a distancia para a menos usada, nunca o numero absoluto.',
      'Nao e proibicao, e rodizio: a pergunta repetida ainda pode sair, so nao na mesma frequencia de quem nunca saiu.',
      'Antes, dentro de uma partida nada se repetia, mas a partida seguinte comecava de uma fila embaralhada do zero — e era ai que as mesmas perguntas voltavam.',
      'O banco foi de 2700 para 2877 perguntas, engordando as categorias mais magras: Rap (27 para 62), Animais (63 para 98), Comidas (67 para 99), Games (79 para 119) e Mainstream (88 para 123).',
      'Sobrenome de uma letra deixou de virar resposta aceita: "Cardi B" nao aceita mais so "B".'
    ]
  },
  {
    versao: '1.13',
    data: '2026-09-20',
    titulo: 'Caiu? Volta com os pontos',
    itens: [
      'Da para entrar na sala a qualquer momento, inclusive no meio de uma rodada — partida rolando tambem aparece na lista do saguao.',
      'Quem cai e volta com o MESMO nickname volta com tudo que era dele: os pontos, os acertos, o icone e a equipe. Maiuscula e acento nao atrapalham.',
      'E a aba volta sozinha: se a conexao cair, ela entra de novo no lugar em que voce estava, sem ninguem digitar nada.',
      'Quem chega no meio de uma rodada comeca a valer na seguinte, com a tela avisando disso.',
      'Se todo mundo sair, a sala congela em vez de seguir jogando sozinha, e espera 10 minutos por alguem — o placar fica intacto.',
      'Sair pelo botao continua sendo de proposito, e quem o lider expulsa nao volta com os pontos de antes.'
    ]
  },
  {
    versao: '1.12',
    data: '2026-09-19',
    titulo: 'Equipes do tamanho que voce quiser',
    itens: [
      'Nos modos em equipe da para montar a sala como quiser: um + a direita abre outra equipe e um + embaixo faz caber mais gente em cada uma. Duas equipes de tres, tres de dois, tres de tres, quatro de tres.',
      'Sao ate seis equipes e ate seis pessoas em cada. So o lider mexe nos botoes, e so antes de a partida comecar.',
      'Enquanto ninguem mexe, a sala se arruma sozinha como sempre fez: o Presente Grego engorda as duas equipes e o Dando dicas abre duplas novas. O Dando dicas com sala impar agora tem saida — e so aumentar o tamanho e virar trio.',
      'Quem chega e nao cabe em equipe nenhuma aparece separado, e o saguao diz o que falta para a partida poder comecar.',
      'O modo Veni, Vidi, Vici agora se chama "1 eh bom 2 ok 3 eh demais", que e o que a pontuacao dele faz.',
      'Nesse modo as respostas travadas aparecem logo abaixo das dicas, com o nome de quem escreveu embaixo de cada uma.',
      'E elas abrem assim que a mesa inteira responde, sem esperar os 15 segundos acabarem. Em compensacao, so da para trocar de ideia enquanto alguem ainda nao respondeu.'
    ]
  },
  {
    versao: '1.11',
    data: '2026-09-19',
    titulo: 'Dez listas novas no Mais ou Menos Pontos',
    itens: [
      'As 99 musicas mais ouvidas da historia do Spotify e os 80 albuns mais vendidos de todos os tempos.',
      'Os 98 livros mais vendidos da historia, com os titulos em portugues: O Alquimista em terceiro, atras de Um Conto de Duas Cidades e O Pequeno Principe.',
      'As 100 empresas mais valiosas do mundo, por valor de mercado.',
      'As 50 contas mais seguidas do Instagram e os 20 brasileiros mais seguidos.',
      'Os maiores artilheiros da historia do futebol (82 nomes) e os 25 maiores da Selecao Brasileira.',
      'Os 25 jogadores com mais titulos na carreira — a ordem e aproximada, porque as fontes divergem no total de cada um.',
      'Os 27 estados do Brasil, do mais populoso ao menos.',
      'A lista de bilheteria passou de 30 para 49 filmes.',
      'O banco foi de 15 para 25 listas e de 765 para 1.390 itens.',
      'Nas listas de gente o sobrenome basta: "Marquezine" vale por Bruna Marquezine, desde que nao acerte outro nome da mesma lista.'
    ]
  },
  {
    versao: '1.10',
    data: '2026-09-19',
    titulo: 'Dando dicas: o leilao ao contrario',
    itens: [
      'Dando dicas: jogado em duplas, com leilao AO CONTRARIO. Uma metade de cada dupla ve a mesma palavra secreta e leiloa em quantas dicas faz a outra metade acertar.',
      'O lance desce: cobrir e prometer MENOS dicas que a mesa. Quem nao quer descer mais passa, e quando sobra uma dupla so, ela tem que entregar.',
      'Cada dica e uma palavra solta, e palavra que carrega a resposta nao vale — nem um pedaco dela. Quem adivinha chuta a vontade, e o chute errado vai para o chat para o parceiro saber por onde puxar.',
      'A pontuacao e por rodada, nao por dica: a rodada vale 10 pontos, custe uma dica ou dez. Se a palavra nao sair, os 10 vao para cada uma das outras duplas.',
      'As duplas aparecem na sala de espera uma de cada vez, e a partida so comeca com todas completas — sao de dois, e o lance de abertura tem teto de 10 dicas.'
    ]
  },
  {
    versao: '1.9',
    data: '2026-09-19',
    titulo: 'Palpite fechado no Veni e tres rodadas por lista',
    itens: [
      'Veni, Vidi, Vici: cada dica abre uma janela de 15 segundos. O que voce escrever fica guardado e ninguem ve — nem quem esta do seu lado.',
      'Quando o tempo fecha, todos os palpites aparecem de uma vez. Quem acertou leva o que a dica valia (10, 6 ou 3), igual para todos.',
      'Ninguem acertou? Entra a dica seguinte, valendo menos. Acertou alguem, a rodada acaba ali — a palavra ja esta na tela.',
      'Da para trocar de ideia quantas vezes quiser ate o tempo acabar: vale o ultimo palpite escrito.',
      'O banco de palavras passou de 107 para 283, com dicas do tipo "impressora, caneta, pintor" (tinta) e "aeroporto, boate, Formula 1" (pista).',
      'Duas cartas nunca abrem com a mesma primeira dica: na janela de 15 segundos e so ela que esta na tela, e cada um tem um palpite.',
      'Entraram as cartas de tres campos diferentes — um filme, um personagem historico, um livro: "Tio Patinhas, Aquiles e O Hobbit" levam a Pes; "O Iluminado, Paris Hilton e Psicose" levam a Hotel.',
      'As mesmas referencias viraram 34 perguntas do jogo normal, na mao contraria: a carta pede a palavra, e a pergunta pede o nome — "quem perde a mao da espada em Game of Thrones?" ou "que heroi grego so podia ser ferido num ponto do calcanhar?".',
      'Sobrenome continua bastando nessas: "Lannister", "Kahlo" e "Krueger" valem o nome inteiro, e agora isso tambem vale para pergunta que comeca com "Que detetive..." ou "Que pintora...".',
      'Mais ou Menos Pontos: a mesma lista agora rende tres rodadas seguidas, e o que ja foi dito continua fora nas seguintes.',
      'Nesse modo cada um responde uma vez por rodada: chutou fora da lista, gastou a vez. Repetir o que outro disse nao gasta.',
      'O topo da lista so e revelado na terceira rodada — antes disso o resultado mostra apenas o que a mesa acertou.',
      'As listas ficaram bem maiores: 15 listas, varias com 100 nomes — paises, cidades, rios, estadios, jogos, artistas do Spotify, canais do YouTube e mais.'
    ]
  },
  {
    versao: '1.8',
    data: '2026-09-18',
    titulo: 'Dois modos novos: Veni, Vidi, Vici e Mais ou Menos Pontos',
    itens: [
      'Veni, Vidi, Vici: uma palavra e tres dicas, que entram uma por terco da rodada. Acertar na primeira vale 10 pontos, na segunda 6 e na terceira 3.',
      'As dicas sao soltas, nao frases: "Michael Jackson, Mike Tyson e Taffarel" levam a Luva. Sao 107 palavras no banco.',
      'Mais ou Menos Pontos: a lista vem em ordem e a posicao e a pontuacao. O primeiro da lista vale 1 ponto e o ultimo vale o tamanho dela; fora da lista, zero.',
      'Cinco listas para esse modo: paises por populacao e por area, cidades do Brasil, filmes de maior bilheteria e linguas mais faladas.',
      'Historia ganhou a parte Mitologia, com 40 perguntas: Helena de Troia, Prometeu, Icaro, Nefertiti, Odin e companhia.'
    ]
  },
  {
    versao: '1.7',
    data: '2026-09-18',
    titulo: 'Leilao Geral, equipes de verdade e leilao mais rapido',
    itens: [
      'Leilao Geral: cada um por si. Todo mundo ve a pergunta e aposta quantas respostas consegue dizer sozinho; quem nao cobre o lance sai da rodada.',
      'Quem leva o leilao ganha 2 pontos por resposta entregue. Se nao chegar no que prometeu, cada um dos outros leva o valor da aposta.',
      'Presente Grego agora e por equipes montadas na sala: da para trocar de lado no botao, e cada equipe leva metade da sala mais uma pessoa.',
      'Numero impar de jogadores passou a valer no Presente Grego: 3 contra 2 esta liberado.',
      'O leilao ficou mais rapido: 6 segundos por lance, no lugar de 15. A entrega passou a durar 2 segundos mais 4 por resposta prometida.',
      'O lider pode tirar alguem da sala em qualquer modo, pelo X ao lado do nome.'
    ]
  },
  {
    versao: '1.6',
    data: '2026-09-10',
    titulo: 'Ouvir musicas, Marcas e pontos turisticos',
    itens: [
      'Categoria Ouvir musicas: 93 trechos de 40 segundos, com duas perguntas cada — o nome da musica e quem canta.',
      'Categoria Marcas: 103 logos sem o nome escrito, divididos em carros, tecnologia, moda, comida e outras.',
      'Esportes ganhou os 29 times da NBA e o logo da liga; Futebol ganhou escudos; Cinema & TV ganhou fotos de novela, de atores e de gente da TV.',
      'Geografia ganhou a parte Pontos turisticos: 15 lugares, com pergunta do lugar e da cidade.',
      'Historia e Ciencia ganharam 35 perguntas: quem descobriu o que, datas e simbolos quimicos.',
      'Na criacao da sala, as partes de cada categoria ja comecam marcadas. Desmarcar uma tira so ela; marcar uma parte com a categoria desmarcada traz so aquela parte.'
    ]
  },
  {
    versao: '1.5',
    data: '2026-09-06',
    titulo: 'Presente Grego e votacao para pular',
    itens: [
      'Modo Presente Grego: um integrante leiloa quantas respostas o parceiro consegue dizer, e o parceiro so ve a pergunta no fim do leilao.',
      'Qualquer pessoa pode votar para pular a rodada; com metade mais um, ela morre na hora.',
      'O saguao passou a listar as salas abertas, com o modo e a lotacao, para entrar sem precisar do codigo.',
      'O "quase" mostra onde voce errou: quem digita "cera" com "cara" na frente ve "c_ra".'
    ]
  },
  {
    versao: '1.4',
    data: '2026-09-06',
    titulo: 'Carrossel, em duas versoes',
    itens: [
      'Modo Carrossel: a vez passa de um em um, 7 segundos para cada, e quem nao souber sai da rodada.',
      'Carrossel as cegas: a mesma coisa, sem a lista do que ja foi dito. Errar nao elimina; repetir o que ja saiu, sim.',
      'As rodadas 1 e 2 dao uma volta, 3 e 4 duas, e da 5 em diante tres.'
    ]
  },
  {
    versao: '1.0',
    data: '2026-09-01',
    titulo: 'O comeco',
    itens: [
      'Modo Tempo: a resposta e digitada no chat, e a pontuacao cai com o relogio e com quem acertou antes.',
      'Modo Escalada: cada rodada pede uma resposta a mais que a anterior.',
      'Banco de perguntas com imagem, e listas para as rodadas de varias respostas.'
    ]
  }
];

/** A versao que esta no ar: e a primeira da lista. */
const VERSAO = NOTAS[0].versao;

module.exports = { NOTAS, VERSAO };
