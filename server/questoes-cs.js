'use strict';

/**
 * Counter-Strike: lendas, mapas, armas e times, no mesmo formato de
 * questions.js. O apelido do jogador e a resposta oficial, e o nome de
 * registro entra em `aceita`.
 */
const QUESTOES_CS = [
    // Lendas
    { pergunta: 'Qual brasileiro foi eleito o melhor jogador do mundo pela HLTV em 2016 e 2017?', sub: 'lendas', resposta: 'coldzera', aceita: ['Marcelo David'], dif: 35 },
    { pergunta: 'Qual jogador brasileiro ficou famoso pelo pulo com a AWP que matou quatro no Major de Columbus 2016?', sub: 'lendas', resposta: 'coldzera', aceita: ['Marcelo David'], dif: 40 },
    { pergunta: 'Qual jogador brasileiro, campeao dos dois Majors de 2016, e conhecido por entrar primeiro e jogar no agressivo?', sub: 'lendas', resposta: 'fer', aceita: ['Fernando Alvarenga'], dif: 50 },
    { pergunta: 'Qual jogador de suporte brasileiro, campeao dos dois Majors de 2016, tem apelido de comida mexicana?', sub: 'lendas', resposta: 'TACO', aceita: ['Epitacio de Melo'], dif: 40 },
    { pergunta: 'Qual AWPer ucraniano da NAVI foi eleito o melhor do mundo pela HLTV em 2018 e 2021?', sub: 'lendas', resposta: 's1mple', aceita: ['simple', 'Oleksandr Kostyliev'], dif: 30 },
    { pergunta: 'Qual AWPer frances da Vitality foi eleito o melhor do mundo pela HLTV em 2019 e 2020?', sub: 'lendas', resposta: 'ZywOo', aceita: ['Mathieu Herbaut'], dif: 35 },
    { pergunta: 'Qual jovem russo da Team Spirit foi eleito o melhor jogador do mundo pela HLTV em 2024?', sub: 'lendas', resposta: 'donk', aceita: ['Danil Kryshkovets'], dif: 45 },
    { pergunta: 'Qual jogador sueco da NiP e lembrado como o maior lurker da historia do CS?', sub: 'lendas', resposta: 'GeT_RiGhT', aceita: ['Get Right', 'Christopher Alesund'], dif: 50 },
    { pergunta: 'Qual jogador sueco da Fnatic foi eleito o melhor do mundo pela HLTV em 2015?', sub: 'lendas', resposta: 'olofmeister', aceita: ['olof', 'Olof Kajbjer'], dif: 50 },
    { pergunta: 'Qual AWPer dinamarques venceu quatro Majors com a Astralis?', sub: 'lendas', resposta: 'device', aceita: ['dev1ce', 'Nicolai Reedtz'], dif: 45 },
    { pergunta: 'Qual jogador dinamarques foi o primeiro a vencer cinco Majors, o ultimo com a Vitality em Paris 2023?', sub: 'lendas', resposta: 'dupreeh', aceita: ['Peter Rasmussen'], dif: 60 },
    { pergunta: 'Qual capitao dinamarques levou a Astralis aos quatro Majors entre 2017 e 2019?', sub: 'lendas', resposta: 'gla1ve', aceita: ['glaive', 'Lukas Rossander'], dif: 60 },
    { pergunta: 'Qual capitao dinamarques levou a FaZe ao titulo do Major de Antuerpia em 2022?', sub: 'lendas', resposta: 'karrigan', aceita: ['Finn Andersen'], dif: 50 },
    { pergunta: 'Qual jogador bosnio, famoso pela mira de rifle, passou pela mousesports, pela FaZe e pela G2?', sub: 'lendas', resposta: 'NiKo', aceita: ['Nikola Kovac'], dif: 40 },
    { pergunta: 'Qual jogador belga ficou conhecido como a "maquina de headshot" do CS:GO?', sub: 'lendas', resposta: 'ScreaM', aceita: ['Adil Benrlitom'], dif: 50 },
    { pergunta: 'Qual jogador polones do Virtus.pro virou meme pelo tamanho dos bracos?', sub: 'lendas', resposta: 'pashaBiceps', aceita: ['pasha', 'Jaroslaw Jarzabkowski'], dif: 50 },
    { pergunta: 'Qual AWPer russo, revelado pela base da NAVI, virou estrela da G2 ainda adolescente?', sub: 'lendas', resposta: 'm0NESY', aceita: ['monesy', 'Ilya Osipov'], dif: 55 },
    { pergunta: 'Qual streamer brasileiro, ex-jogador de CS 1.6, faz as transmissoes de CS mais vistas do Brasil?', sub: 'lendas', resposta: 'Gaules', aceita: ['Alexandre Borba'], dif: 25 },
    { pergunta: 'Quais irmaos brasileiros jogaram juntos na Immortals vice-campea do Major de 2017?', sub: 'lendas', resposta: 'HEN1 e LUCAS1', aceita: ['LUCAS1 e HEN1', 'Irmaos Teles'], dif: 60 },
    { pergunta: 'Qual capitao brasileiro ficou famoso pelo estilo ultra-agressivo a frente da FURIA?', sub: 'lendas', resposta: 'arT', aceita: ['Andrei Piovezan'], dif: 45 },
    { pergunta: 'Qual capitao americano levou a Cloud9 ao titulo do Major de Boston em 2018?', sub: 'lendas', resposta: 'tarik', aceita: ['Tarik Celik'], dif: 60 },

    // Mapas
    { pergunta: 'Qual mapa tem o "Palace", a "Jungle" e o "Connector"?', sub: 'mapas', resposta: 'Mirage', aceita: ['de_mirage'], dif: 35 },
    { pergunta: 'Qual mapa se passa numa vila italiana, com o "Apartamento" e a igreja perto da base B?', sub: 'mapas', resposta: 'Inferno', aceita: ['de_inferno'], dif: 40 },
    { pergunta: 'Qual mapa se passa numa usina nuclear, com uma base em cima da outra?', sub: 'mapas', resposta: 'Nuke', aceita: ['de_nuke'], dif: 30 },
    { pergunta: 'Qual mapa se passa num patio ferroviario, com vagoes de carga no meio das bases?', sub: 'mapas', resposta: 'Train', aceita: ['de_train'], dif: 35 },
    { pergunta: 'Qual mapa, lancado em 2020 na Operacao Broken Fang, tem ruinas de templo na selva?', sub: 'mapas', resposta: 'Ancient', aceita: ['de_ancient'], dif: 55 },
    { pergunta: 'Qual mapa se passa na zona de exclusao de Chernobyl?', sub: 'mapas', resposta: 'Cache', aceita: ['de_cache'], dif: 50 },
    { pergunta: 'Em qual mapa coldzera deu o pulo com a AWP que matou quatro no Major de Columbus 2016?', sub: 'mapas', resposta: 'Mirage', aceita: ['de_mirage'], dif: 60 },
    { pergunta: 'Em Inferno, como se chama o corredor curvo que leva a base B?', sub: 'mapas', resposta: 'Banana', dif: 40 },

    // Armas
    { pergunta: 'Qual rifle de precisao mata com um tiro no peito e custa 4750?', sub: 'armas', resposta: 'AWP', aceita: ['AWM', 'Magnum'], dif: 20 },
    { pergunta: 'Qual rifle dos terroristas mata com um tiro na cabeca, mesmo contra capacete?', sub: 'armas', resposta: 'AK-47', aceita: ['AK', 'AK47'], dif: 20 },
    { pergunta: 'Qual rifle dos contraterroristas tem uma versao com silenciador e outra sem?', sub: 'armas', resposta: 'M4', aceita: ['M4A4', 'M4A1', 'M4A1-S'], dif: 30 },
    { pergunta: 'Qual pistola israelense de calibre .50 mata com um tiro na cabeca?', sub: 'armas', resposta: 'Desert Eagle', aceita: ['Deagle'], dif: 30 },
    { pergunta: 'Qual e a pistola inicial dos terroristas?', sub: 'armas', resposta: 'Glock', aceita: ['Glock-18', 'Glock 18'], dif: 30 },
    { pergunta: 'Qual pistola com silenciador e a inicial dos contraterroristas?', sub: 'armas', resposta: 'USP-S', aceita: ['USP', 'P2000'], dif: 35 },
    { pergunta: 'Qual metralhadora pesada virou meme pelo spray que nao acaba nunca?', sub: 'armas', resposta: 'Negev', dif: 50 },
    { pergunta: 'Qual arma de choque mata com um disparo so, mas a curta distancia?', sub: 'armas', resposta: 'Zeus', aceita: ['Zeus x27', 'Taser'], dif: 45 },
    { pergunta: 'Qual submetralhadora belga de 50 balas tem o pente deitado em cima da arma?', sub: 'armas', resposta: 'P90', dif: 40 },
    { pergunta: 'Qual rifle de precisao leve e barato deixa acertar ate pulando?', sub: 'armas', resposta: 'SSG 08', aceita: ['Scout', 'SSG'], dif: 45 },
    { pergunta: 'Qual e o rifle barato dos contraterroristas, de origem francesa?', sub: 'armas', resposta: 'FAMAS', dif: 45 },
    { pergunta: 'Qual granada cega quem estiver olhando para ela?', sub: 'armas', resposta: 'Flashbang', aceita: ['Flash', 'Cegante'], dif: 25 },
    { pergunta: 'Qual granada espalha fogo no chao e e comprada pelos terroristas?', sub: 'armas', resposta: 'Molotov', aceita: ['Coquetel Molotov'], dif: 30 },
    { pergunta: 'Qual granada levanta uma nuvem que bloqueia a visao?', sub: 'armas', resposta: 'Smoke', aceita: ['Fumaca', 'Granada de fumaca'], dif: 25 },
    { pergunta: 'Qual item o contraterrorista compra para desarmar a bomba na metade do tempo?', sub: 'armas', resposta: 'Kit de desarme', aceita: ['Kit', 'Defuse kit', 'Kit defuse'], dif: 40 },
    { pergunta: 'Qual submetralhadora barata e a favorita dos terroristas em round de compra forcada?', sub: 'armas', resposta: 'MAC-10', aceita: ['MAC10', 'Mac'], dif: 45 },
    { pergunta: 'Qual rifle austriaco com luneta e exclusivo dos contraterroristas?', sub: 'armas', resposta: 'AUG', aceita: ['Steyr AUG'], dif: 45 },
    { pergunta: 'Qual rifle de precisao automatico e exclusivo dos contraterroristas?', sub: 'armas', resposta: 'SCAR-20', aceita: ['SCAR', 'SCAR20'], dif: 55 },
    { pergunta: 'Qual pistola barata dos terroristas ficou famosa por matar correndo e foi enfraquecida varias vezes?', sub: 'armas', resposta: 'Tec-9', aceita: ['Tec9', 'Tec 9'], dif: 45 },

    // Times
    { pergunta: 'Qual time ucraniano tem um nome em latim que quer dizer "nascidos para vencer"?', sub: 'times', resposta: 'Natus Vincere', aceita: ['NaVi', 'Na Vi'], dif: 30 },
    { pergunta: 'Qual time ucraniano venceu a IEM, a ESWC e os WCG em 2010, ainda no CS 1.6?', sub: 'times', resposta: 'Natus Vincere', aceita: ['NaVi', 'Na Vi'], dif: 50 },
    { pergunta: 'Qual time dinamarques venceu quatro Majors entre 2017 e 2019?', sub: 'times', resposta: 'Astralis', dif: 35 },
    { pergunta: 'Qual organizacao de estrelas internacionais venceu o Major de Antuerpia em 2022?', sub: 'times', resposta: 'FaZe', aceita: ['FaZe Clan'], dif: 45 },
    { pergunta: 'Qual time frances venceu em casa o Major de Paris, em 2023?', sub: 'times', resposta: 'Vitality', aceita: ['Team Vitality'], dif: 40 },
    { pergunta: 'Qual time brasileiro de CS 1.6 foi campeao mundial na ESWC de 2006?', sub: 'times', resposta: 'MIBR', aceita: ['Made in Brazil'], dif: 35 },
    { pergunta: 'Qual sigla de time brasileiro quer dizer "Made in Brazil"?', sub: 'times', resposta: 'MIBR', dif: 20 },
    { pergunta: 'Qual organizacao brasileira, de pantera no logo, tem KSCERATO e yuurih?', sub: 'times', resposta: 'FURIA', aceita: ['FURIA Esports'], dif: 25 },
    { pergunta: 'Qual time sueco comecou o CS:GO com 87 mapas seguidos sem perder em LAN?', sub: 'times', resposta: 'Ninjas in Pyjamas', aceita: ['NiP', 'Ninjas'], dif: 45 },
    { pergunta: 'Qual organizacao sueca, de camisa laranja, venceu tres Majors do CS:GO?', sub: 'times', resposta: 'Fnatic', dif: 40 },
    { pergunta: 'Qual time polones venceu o Major de Katowice em 2014?', sub: 'times', resposta: 'Virtus.pro', aceita: ['VP', 'Virtus pro'], dif: 50 },
    { pergunta: 'Qual time venceu o Major de Xangai em 2024, com donk?', sub: 'times', resposta: 'Team Spirit', aceita: ['Spirit'], dif: 50 },
    { pergunta: 'Qual foi o primeiro time norte-americano a vencer um Major, em Boston 2018?', sub: 'times', resposta: 'Cloud9', aceita: ['C9', 'Cloud 9'], dif: 45 },
    { pergunta: 'Qual organizacao de esports tem um cavalo azul no logo?', sub: 'times', resposta: 'Team Liquid', aceita: ['Liquid'], dif: 45 },
    { pergunta: 'Qual organizacao europeia foi fundada pelo ex-jogador de LoL ocelote?', sub: 'times', resposta: 'G2', aceita: ['G2 Esports'], dif: 50 },
    { pergunta: 'Qual organizacao brasileira juntou FalleN, fer e boltz em 2022, a line dos veteranos?', sub: 'times', resposta: 'Imperial', aceita: ['Imperial Esports'], dif: 60 },
    { pergunta: 'Qual time brasileiro foi vice-campeao do Major de Cracovia em 2017?', sub: 'times', resposta: 'Immortals', dif: 55 },
    { pergunta: 'Qual time finlandes chegou a final do Major de Katowice 2019 contra a Astralis?', sub: 'times', resposta: 'ENCE', dif: 55 },
    { pergunta: 'Qual time dinamarques perdeu a final do Major do Rio de Janeiro em 2022?', sub: 'times', resposta: 'Heroic', dif: 60 },
    { pergunta: 'Qual time venceu o Major do Rio de Janeiro em 2022?', sub: 'times', resposta: 'Outsiders', aceita: ['Virtus.pro', 'Virtus pro'], dif: 60 },
    { pergunta: 'Qual organizacao alema trocou o nome mousesports por uma sigla de quatro letras em 2021?', sub: 'times', resposta: 'MOUZ', dif: 45 },

    // Sem parte: vem com a categoria inteira
    { pergunta: 'O Counter-Strike nasceu como mod de qual jogo da Valve?', resposta: 'Half-Life', aceita: ['Half Life'], dif: 40 },
    { pergunta: 'Como se chamam os campeonatos mais importantes do CS, com apoio da Valve?', resposta: 'Majors', aceita: ['Major'], dif: 35 },
    { pergunta: 'Qual site e a referencia de estatisticas e ranking de jogadores de CS?', resposta: 'HLTV', aceita: ['HLTV.org'], dif: 45 },
    { pergunta: 'Como se chama o round em que o time economiza e quase nao compra nada?', resposta: 'Eco', aceita: ['Eco round', 'Save'], dif: 35 },
    { pergunta: 'Como se chama a situacao em que um jogador sozinho vence um round contra varios?', resposta: 'Clutch', dif: 35 },
    { pergunta: 'Como se chama matar os cinco adversarios sozinho no mesmo round?', resposta: 'Ace', dif: 30 },
    { pergunta: 'Qual lado planta a bomba?', resposta: 'Terroristas', aceita: ['Terrorista', 'TR'], dif: 15 },
    { pergunta: 'Qual frase o jogo anuncia, em ingles, quando a C4 e plantada?', resposta: 'Bomb has been planted', aceita: ['The bomb has been planted'], dif: 35 },
    { pergunta: 'Como se chama o primeiro round de cada metade, jogado so com armas de mao?', resposta: 'Pistol round', aceita: ['Pistol', 'Round de pistola'], dif: 40 },
    { pergunta: 'Qual e a arma branca que todo jogador tem e que faz correr mais rapido?', resposta: 'Faca', aceita: ['Knife'], dif: 20 },
];

module.exports = { QUESTOES_CS };
