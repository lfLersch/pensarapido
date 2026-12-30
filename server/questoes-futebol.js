'use strict';

/**
 * Futebol: os campeoes ano a ano e as perguntas das partes brasileiro,
 * europeu e selecoes. O que e da America do Sul toda (Libertadores) e as
 * regras do jogo nao tem parte: ficam no futebol geral.
 *
 * As erradas dos campeoes saem dos outros campeoes da mesma taca em anos
 * vizinhos: "Liverpool" contra "Ajax" e "Bayern", nunca contra um clube daqui.
 */

/* Outras formas de escrever cada nome. */
const FORMAS = {
  'Atletico Mineiro': ['Atletico-MG', 'Galo'],
  'Athletico Paranaense': ['Athletico-PR', 'Athletico', 'Atletico Paranaense', 'Furacao'],
  'Sao Paulo': ['SPFC', 'Tricolor Paulista'],
  Internacional: ['Inter', 'Inter de Porto Alegre', 'Colorado'],
  Vasco: ['Vasco da Gama'],
  Sport: ['Sport Recife'],
  Paulista: ['Paulista de Jundiai'],
  Flamengo: ['Mengao'],
  Palmeiras: ['Verdao'],
  Corinthians: ['Timao'],
  Fluminense: ['Flu'],
  Botafogo: ['Fogao'],
  'Nacional do Uruguai': ['Nacional', 'Nacional de Montevideu'],
  'Atletico Nacional': ['Nacional de Medellin', 'Atletico Nacional de Medellin'],
  'Boca Juniors': ['Boca'],
  'River Plate': ['River'],
  'Estudiantes de La Plata': ['Estudiantes'],
  'Velez Sarsfield': ['Velez'],
  LDU: ['LDU Quito', 'LDU de Quito', 'Liga de Quito'],
  'Colo-Colo': ['Colo Colo'],
  'Bayern de Munique': ['Bayern', 'Bayern Munique', 'Bayern Munich'],
  'Manchester United': ['Man United', 'United'],
  'Manchester City': ['Man City', 'City'],
  'Real Madrid': ['Real'],
  Barcelona: ['Barca'],
  Juventus: ['Juve'],
  'Inter de Milao': ['Inter', 'Internazionale'],
  'Olympique de Marselha': ['Marselha', 'Olympique de Marseille', 'Marseille'],
  'Borussia Dortmund': ['Dortmund'],
  'Estrela Vermelha': ['Estrela Vermelha de Belgrado', 'Red Star'],
  'Steaua Bucareste': ['Steaua'],
  'PSV Eindhoven': ['PSV'],
  Hamburgo: ['Hamburger SV', 'HSV'],
  PSG: ['Paris Saint-Germain', 'Paris Saint Germain'],
  Holanda: ['Paises Baixos'],
  Alemanha: ['Alemanha Ocidental'],
  Tchecoslovaquia: ['Checoslovaquia']
};

/*
 * Cada taca: o primeiro ano e os campeoes em ordem, ou [ano, campeao] quando
 * as edicoes nao sao anuais. O ano da Champions e o da final.
 */
const TACAS = [
  {
    pergunta: 'Qual clube foi campeao da Libertadores de {ano}?', de: 1970,
    campeoes: ['Estudiantes de La Plata', 'Nacional do Uruguai', 'Independiente', 'Independiente', 'Independiente',
      'Independiente', 'Cruzeiro', 'Boca Juniors', 'Boca Juniors', 'Olimpia',
      'Nacional do Uruguai', 'Flamengo', 'Penarol', 'Gremio', 'Independiente',
      'Argentinos Juniors', 'River Plate', 'Penarol', 'Nacional do Uruguai', 'Atletico Nacional',
      'Olimpia', 'Colo-Colo', 'Sao Paulo', 'Sao Paulo', 'Velez Sarsfield',
      'Gremio', 'River Plate', 'Cruzeiro', 'Vasco', 'Palmeiras',
      'Boca Juniors', 'Boca Juniors', 'Olimpia', 'Boca Juniors', 'Once Caldas',
      'Sao Paulo', 'Internacional', 'Boca Juniors', 'LDU', 'Estudiantes de La Plata',
      'Internacional', 'Santos', 'Corinthians', 'Atletico Mineiro', 'San Lorenzo',
      'River Plate', 'Atletico Nacional', 'Gremio', 'River Plate', 'Flamengo',
      'Palmeiras', 'Palmeiras', 'Flamengo', 'Fluminense', 'Botafogo',
      'Flamengo', 'Palmeiras']
  },
  {
    // 1970 e o Robertao, que a CBF conta como Brasileiro; 1987 vai a parte.
    pergunta: 'Qual clube foi campeao brasileiro de {ano}?', sub: 'brasileiro', de: 1970,
    campeoes: ['Fluminense', 'Atletico Mineiro', 'Palmeiras', 'Palmeiras', 'Vasco',
      'Internacional', 'Internacional', 'Sao Paulo', 'Guarani', 'Internacional',
      'Flamengo', 'Gremio', 'Flamengo', 'Flamengo', 'Fluminense',
      'Coritiba', 'Sao Paulo', null, 'Bahia', 'Vasco',
      'Corinthians', 'Sao Paulo', 'Flamengo', 'Palmeiras', 'Palmeiras',
      'Botafogo', 'Gremio', 'Vasco', 'Corinthians', 'Corinthians',
      'Vasco', 'Athletico Paranaense', 'Santos', 'Cruzeiro', 'Santos',
      'Corinthians', 'Sao Paulo', 'Sao Paulo', 'Sao Paulo', 'Flamengo',
      'Fluminense', 'Corinthians', 'Fluminense', 'Cruzeiro', 'Cruzeiro',
      'Corinthians', 'Palmeiras', 'Corinthians', 'Palmeiras', 'Flamengo',
      'Flamengo', 'Atletico Mineiro', 'Palmeiras', 'Palmeiras', 'Botafogo',
      'Flamengo', 'Flamengo']
  },
  {
    pergunta: 'Qual clube foi campeao da Copa do Brasil de {ano}?', sub: 'brasileiro', de: 1989,
    campeoes: ['Gremio', 'Flamengo', 'Criciuma', 'Internacional', 'Cruzeiro',
      'Gremio', 'Corinthians', 'Cruzeiro', 'Gremio', 'Palmeiras',
      'Juventude', 'Cruzeiro', 'Gremio', 'Corinthians', 'Cruzeiro',
      'Santo Andre', 'Paulista', 'Flamengo', 'Fluminense', 'Sport',
      'Corinthians', 'Santos', 'Vasco', 'Palmeiras', 'Flamengo',
      'Atletico Mineiro', 'Palmeiras', 'Gremio', 'Cruzeiro', 'Cruzeiro',
      'Athletico Paranaense', 'Palmeiras', 'Atletico Mineiro', 'Flamengo', 'Sao Paulo',
      'Flamengo', 'Corinthians', 'Palmeiras']
  },
  {
    pergunta: 'Qual clube ganhou a final da Champions League de {ano}?', sub: 'europeu', de: 1970,
    campeoes: ['Feyenoord', 'Ajax', 'Ajax', 'Ajax', 'Bayern de Munique',
      'Bayern de Munique', 'Bayern de Munique', 'Liverpool', 'Liverpool', 'Nottingham Forest',
      'Nottingham Forest', 'Liverpool', 'Aston Villa', 'Hamburgo', 'Liverpool',
      'Juventus', 'Steaua Bucareste', 'Porto', 'PSV Eindhoven', 'Milan',
      'Milan', 'Estrela Vermelha', 'Barcelona', 'Olympique de Marselha', 'Milan',
      'Ajax', 'Juventus', 'Borussia Dortmund', 'Real Madrid', 'Manchester United',
      'Real Madrid', 'Bayern de Munique', 'Real Madrid', 'Milan', 'Porto',
      'Liverpool', 'Barcelona', 'Milan', 'Manchester United', 'Barcelona',
      'Inter de Milao', 'Barcelona', 'Chelsea', 'Bayern de Munique', 'Real Madrid',
      'Barcelona', 'Real Madrid', 'Real Madrid', 'Real Madrid', 'Liverpool',
      'Bayern de Munique', 'Chelsea', 'Real Madrid', 'Manchester City', 'Real Madrid',
      'PSG', 'PSG']
  },
  {
    pergunta: 'Qual selecao foi campea da Eurocopa de {ano}?', sub: 'selecoes', alivio: 8,
    campeoes: [[1972, 'Alemanha'], [1976, 'Tchecoslovaquia'], [1980, 'Alemanha'], [1984, 'Franca'],
      [1988, 'Holanda'], [1992, 'Dinamarca'], [1996, 'Alemanha'], [2000, 'Franca'], [2004, 'Grecia'],
      [2008, 'Espanha'], [2012, 'Espanha'], [2016, 'Portugal'], [2020, 'Italia'], [2024, 'Espanha']]
  },
  {
    pergunta: 'Qual selecao foi campea da Copa America de {ano}?', sub: 'selecoes', alivio: 8,
    campeoes: [[1975, 'Peru'], [1979, 'Paraguai'], [1983, 'Uruguai'], [1987, 'Uruguai'], [1989, 'Brasil'],
      [1991, 'Argentina'], [1993, 'Argentina'], [1995, 'Uruguai'], [1997, 'Brasil'], [1999, 'Brasil'],
      [2001, 'Colombia'], [2004, 'Brasil'], [2007, 'Brasil'], [2011, 'Uruguai'], [2015, 'Chile'],
      [2016, 'Chile'], [2019, 'Brasil'], [2021, 'Argentina'], [2024, 'Argentina']]
  },
  {
    // 2010, 2014 e 2018 ja existiam, com outro enunciado (questoes-novas.js).
    pergunta: 'Qual selecao foi campea da Copa do Mundo de {ano}?', sub: 'selecoes', alivio: 18,
    campeoes: [[1930, 'Uruguai'], [1934, 'Italia'], [1938, 'Italia'], [1950, 'Uruguai'], [1954, 'Alemanha'],
      [1958, 'Brasil'], [1962, 'Brasil'], [1966, 'Inglaterra'], [1970, 'Brasil'], [1974, 'Alemanha'],
      [1978, 'Argentina'], [1982, 'Italia'], [1986, 'Argentina'], [1990, 'Alemanha'], [1994, 'Brasil'],
      [1998, 'Franca'], [2002, 'Brasil'], [2006, 'Italia'], [2010, null, 'Espanha'], [2014, null, 'Alemanha'],
      [2018, null, 'Franca'], [2022, 'Argentina'], [2026, 'Espanha']]
  }
];

/** Quanto mais antigo o titulo, mais dificil de lembrar. */
function dificuldadeDoAno(ano) {
  if (ano >= 2019) return 25;
  if (ano >= 2010) return 38;
  if (ano >= 2000) return 48;
  if (ano >= 1990) return 58;
  if (ano >= 1980) return 66;
  return 74;
}

/** Tres outros campeoes da mesma taca, dos anos mais proximos. */
function erradasDoAno(edicoes, ano, certo) {
  const outros = [];
  for (const [, nome] of edicoes.slice().sort((a, b) => Math.abs(a[0] - ano) - Math.abs(b[0] - ano) || a[0] - b[0])) {
    if (nome && nome !== certo && !outros.includes(nome)) outros.push(nome);
    if (outros.length === 3) break;
  }
  return outros;
}

const CAMPEOES = TACAS.flatMap((taca) => {
  const crus = taca.de ? taca.campeoes.map((nome, i) => [taca.de + i, nome]) : taca.campeoes;
  // O terceiro item e o campeao de um ano que nao vira pergunta aqui, mas serve de errada.
  const edicoes = crus.map(([ano, nome, so]) => [ano, nome || so]);
  return crus.filter(([, nome]) => nome).map(([ano, nome]) => ({
    pergunta: taca.pergunta.replace('{ano}', ano),
    ...(taca.sub ? { sub: taca.sub } : {}),
    resposta: nome,
    ...(FORMAS[nome] ? { aceita: FORMAS[nome] } : {}),
    erradas: erradasDoAno(edicoes, ano, nome),
    dif: Math.max(12, dificuldadeDoAno(ano) - (taca.alivio || 0))
  }));
});

/* parte | pergunta | resposta | outras formas | dificuldade | tres erradas */
const AVULSAS = `
brasileiro|Qual clube e reconhecido pela CBF como campeao brasileiro de 1987, titulo que o Flamengo tambem reivindica?|Sport|Sport Recife|45|Guarani,Internacional,Santa Cruz
brasileiro|Qual clube carioca tem o urubu como mascote?|Flamengo||10|Vasco,Botafogo,Fluminense
brasileiro|Qual clube paulista tem o porco como mascote?|Palmeiras|Verdao|10|Santos,Corinthians,Portuguesa
brasileiro|Qual clube paulista e chamado de Timao?|Corinthians||10|Sao Paulo,Palmeiras,Ponte Preta
brasileiro|Qual clube paulista e chamado de Peixe?|Santos|Santos FC|12|Palmeiras,Portuguesa,Guarani
brasileiro|Qual clube carioca e chamado de Tricolor das Laranjeiras?|Fluminense|Flu|20|Botafogo,Vasco,Bangu
brasileiro|Qual clube pernambucano e chamado de Leao da Ilha?|Sport|Sport Recife|30|Santa Cruz,Nautico,Retro
brasileiro|Qual clube pernambucano e chamado de Timbu?|Nautico||40|Sport,Santa Cruz,Central
brasileiro|Qual clube pernambucano tem a cobra coral como simbolo?|Santa Cruz||40|Nautico,Sport,Salgueiro
brasileiro|Qual clube e chamado de Esquadrao de Aco?|Bahia|EC Bahia|30|Vitoria,Ceara,Fortaleza
brasileiro|Qual clube de Salvador tem o leao como mascote e joga no Barradao?|Vitoria|EC Vitoria|30|Bahia,Galicia,Ypiranga
brasileiro|Qual clube e chamado de Leao do Pici?|Fortaleza||30|Ceara,Remo,Vitoria
brasileiro|Qual clube e chamado de Vozao?|Ceara||30|Fortaleza,Ferroviario,Bahia
brasileiro|Qual clube e chamado de Furacao e joga na Arena da Baixada?|Athletico Paranaense|Athletico-PR,Athletico,Atletico Paranaense|22|Coritiba,Parana Clube,Londrina
brasileiro|Qual clube de Curitiba e chamado de Coxa?|Coritiba|Coxa-Branca|25|Athletico Paranaense,Parana Clube,Operario
brasileiro|Qual clube goiano e chamado de Esmeraldino?|Goias||35|Vila Nova,Atletico Goianiense,Goianesia
brasileiro|Qual clube de Belem e chamado de Papao da Curuzu?|Paysandu||35|Remo,Tuna Luso,Aguia de Maraba
brasileiro|Qual clube de Belem tem o Leao Azul como mascote?|Remo|Clube do Remo|40|Paysandu,Tuna Luso,Castanhal
brasileiro|Qual clube catarinense e chamado de Tigre?|Criciuma||35|Avai,Figueirense,Joinville
brasileiro|Qual clube catarinense perdeu quase todo o time num acidente de aviao em 2016?|Chapecoense|Chape|12|Avai,Figueirense,Criciuma
brasileiro|Qual clube paulista e chamado de Massa Bruta?|Red Bull Bragantino|Bragantino,RB Bragantino|35|Ituano,Mirassol,Novorizontino
brasileiro|Qual clube de Campinas e chamado de Macaca?|Ponte Preta||35|Guarani,Paulista,Ituano
brasileiro|Como se chama o classico entre Flamengo e Fluminense?|Fla-Flu|Fla Flu|10|Classico Vovo,Classico dos Milhoes,Classico da Rivalidade
brasileiro|Como se chama o classico entre Flamengo e Vasco?|Classico dos Milhoes||30|Classico Vovo,Fla-Flu,Classico dos Gigantes
brasileiro|Como se chama o classico entre Gremio e Internacional?|Gre-Nal|Grenal|10|Ca-Ju,Bra-Pel,Ba-Vi
brasileiro|Como se chama o classico entre Bahia e Vitoria?|Ba-Vi|Bavi|20|Gre-Nal,Re-Pa,Ca-Ju
brasileiro|Como se chama o classico entre Remo e Paysandu?|Re-Pa|Repa,Classico Rei da Amazonia|35|Ba-Vi,Bra-Pel,Ca-Ju
brasileiro|Como se chama o classico entre Athletico Paranaense e Coritiba?|Atletiba|Athletiba|35|Paratiba,Majestoso,Choque-Rei
brasileiro|Como se chama o classico entre Corinthians e Sao Paulo?|Majestoso||35|Choque-Rei,San-Sao,Derbi
brasileiro|Como se chama o classico entre Palmeiras e Sao Paulo?|Choque-Rei|Choque Rei|40|Majestoso,San-Sao,Derbi
brasileiro|Como se chama o classico entre Santos e Sao Paulo?|San-Sao|Sansao|40|Majestoso,Choque-Rei,Derbi
brasileiro|Em que ano o Santos foi rebaixado no Brasileirao pela primeira vez?|2023||22|
brasileiro|Em que ano o Corinthians foi rebaixado para a Serie B?|2007||28|
brasileiro|Em que ano o Cruzeiro foi rebaixado pela primeira vez?|2019||28|
brasileiro|Quem e o maior artilheiro da historia do Brasileirao?|Roberto Dinamite|Dinamite|45|Romario,Fred,Edmundo
brasileiro|Qual atacante fez 34 gols pelo Athletico Paranaense no Brasileirao de 2004, recorde de uma edicao?|Washington|Washington Coracao Valente|55|Alex Mineiro,Dagoberto,Dimba
brasileiro|Quem e o maior artilheiro da historia do Flamengo?|Zico|Galinho de Quintino|20|Gabigol,Romario,Bebeto
brasileiro|Qual goleiro fez mais de 100 gols pelo Sao Paulo?|Rogerio Ceni|Ceni|10|Marcos,Zetti,Dida
brasileiro|Qual goleiro do Palmeiras foi canonizado pela torcida como "Sao"?|Marcos|Sao Marcos|18|Weverton,Velloso,Fernando Prass
brasileiro|Qual clube ganhou a triplice coroa de 2003, com Alex de camisa 10?|Cruzeiro|Raposa|30|Santos,Sao Paulo,Palmeiras
brasileiro|Qual e o estadio do Bahia?|Fonte Nova|Arena Fonte Nova,Casa de Apostas Arena Fonte Nova|28|Barradao,Castelao,Arena Pernambuco
brasileiro|Qual e o estadio do Coritiba?|Couto Pereira||45|Arena da Baixada,Vila Capanema,Ressacada
brasileiro|Qual e o estadio do Sport, em Recife?|Ilha do Retiro||40|Aflitos,Arruda,Arena Pernambuco
brasileiro|Qual e o estadio que o Atletico Mineiro inaugurou em 2023?|Arena MRV||28|Mineirao,Independencia,Arena do Jacare
brasileiro|Qual e o estadio do Botafogo, construido para o Pan de 2007?|Nilton Santos|Engenhao,Estadio Nilton Santos|28|Sao Januario,Maracana,Luso-Brasileiro
europeu|Qual clube ingles e chamado de Gunners?|Arsenal||20|Tottenham,West Ham,Chelsea
europeu|Qual clube ingles e chamado de Red Devils?|Manchester United|Man United,United|18|Liverpool,Arsenal,Nottingham Forest
europeu|Qual clube ingles tem "You'll Never Walk Alone" como hino?|Liverpool||20|Everton,Manchester United,Newcastle
europeu|Qual clube ingles e chamado de Spurs?|Tottenham|Tottenham Hotspur|28|Arsenal,Crystal Palace,Fulham
europeu|Qual clube ingles e chamado de Hammers?|West Ham|West Ham United|45|Millwall,Wolverhampton,Aston Villa
europeu|Qual clube ingles e chamado de Toffees?|Everton||48|Liverpool,Burnley,Leeds United
europeu|Qual clube ingles e chamado de Magpies e joga no St. James' Park?|Newcastle|Newcastle United|45|Sunderland,Everton,Leeds United
europeu|Qual clube espanhol e chamado de Blaugrana?|Barcelona|Barca|18|Espanyol,Levante,Atletico de Madrid
europeu|Qual clube espanhol e chamado de Colchonero?|Atletico de Madrid|Atletico Madrid|30|Athletic Bilbao,Sevilla,Rayo Vallecano
europeu|Qual clube espanhol e chamado de Submarino Amarelo?|Villarreal||38|Las Palmas,Cadiz,Valencia
europeu|Qual clube de Milao e chamado de Nerazzurri?|Inter de Milao|Inter,Internazionale|32|Milan,Atalanta,Monza
europeu|Qual clube de Milao e chamado de Rossoneri?|Milan|AC Milan|30|Inter de Milao,Monza,Genoa
europeu|Qual clube italiano tem uma loba no escudo?|Roma|AS Roma|28|Lazio,Fiorentina,Torino
europeu|Qual clube italiano Diego Maradona levou a dois titulos nacionais?|Napoli||22|Juventus,Sampdoria,Lazio
europeu|Qual clube alemao tem a arquibancada chamada de Muralha Amarela?|Borussia Dortmund|Dortmund,BVB|25|Schalke 04,Bayern de Munique,Bayer Leverkusen
europeu|Qual clube alemao foi campeao invicto da Bundesliga em 2024?|Bayer Leverkusen|Leverkusen|30|Bayern de Munique,RB Leipzig,Stuttgart
europeu|Qual clube portugues tem a aguia como simbolo e joga no Estadio da Luz?|Benfica||22|Sporting,Porto,Braga
europeu|Qual clube portugues tem o dragao como simbolo?|Porto|FC Porto|22|Benfica,Sporting,Boavista
europeu|Qual clube de Lisboa tem o leao como simbolo?|Sporting|Sporting CP|28|Benfica,Belenenses,Porto
europeu|Qual clube escoces joga o classico Old Firm contra o Rangers?|Celtic||35|Hearts,Aberdeen,Hibernian
europeu|Qual clube holandes joga na Johan Cruyff Arena, em Amsterda?|Ajax||30|PSV Eindhoven,Feyenoord,Utrecht
europeu|Qual clube ingles joga em Old Trafford?|Manchester United|Man United,United|20|Manchester City,Liverpool,Leeds United
europeu|Qual clube ingles joga em Anfield?|Liverpool||20|Everton,Newcastle,Aston Villa
europeu|Qual clube ingles joga em Stamford Bridge?|Chelsea||25|Arsenal,Fulham,Tottenham
europeu|Qual clube espanhol joga no Camp Nou?|Barcelona|Barca|12|Real Madrid,Valencia,Sevilla
europeu|Qual estadio Milan e Inter dividem?|San Siro|Giuseppe Meazza|28|Olimpico de Roma,Allianz Stadium,Artemio Franchi
europeu|Como se chama o classico entre Real Madrid e Barcelona?|El Clasico|Clasico|15|Derbi da Capital,Old Firm,Le Classique
europeu|Qual clube ingles surpreendeu o mundo ao ganhar a Premier League de 2016?|Leicester|Leicester City|22|Southampton,Everton,West Ham
europeu|Qual clube ingles foi campeao invicto da Premier League em 2004?|Arsenal||32|Chelsea,Manchester United,Liverpool
europeu|Qual clube tem mais titulos da Champions League?|Real Madrid|Real|12|Milan,Barcelona,Bayern de Munique
europeu|Quem e o maior artilheiro da historia da Champions League?|Cristiano Ronaldo|CR7|15|Lionel Messi,Robert Lewandowski,Raul
europeu|Como se chama a primeira divisao da Espanha?|La Liga|Liga Espanhola,LaLiga|15|Segunda Division,Copa do Rei,Primeira Liga
europeu|Como se chama a primeira divisao da Alemanha?|Bundesliga||15|Eredivisie,Ligue 1,Super Lig
europeu|Como se chama a primeira divisao da Franca?|Ligue 1|Ligue Un|20|La Liga,Eredivisie,Bundesliga
europeu|Como se chama a primeira divisao da Holanda?|Eredivisie||40|Bundesliga,Ligue 1,Superliga
europeu|Qual clube frances foi heptacampeao nacional seguido, de 2002 a 2008?|Lyon|Olympique Lyonnais|40|PSG,Monaco,Bordeaux
geral|Qual clube argentino joga em La Bombonera?|Boca Juniors|Boca|15|River Plate,Racing,Velez Sarsfield
geral|Qual clube argentino joga no Monumental de Nunez?|River Plate|River|25|Boca Juniors,Independiente,San Lorenzo
geral|Como se chama o classico entre Boca Juniors e River Plate?|Superclasico|Superclassico|20|Classico de Avellaneda,El Clasico,Classico Rosarino
geral|Qual clube tem mais titulos da Libertadores?|Independiente||35|Boca Juniors,Penarol,River Plate
geral|Quem e o maior artilheiro da historia da Libertadores?|Alberto Spencer|Spencer|65|Fernando Morena,Gabigol,Pedro Rocha
geral|Qual e o unico clube equatoriano campeao da Libertadores?|LDU|LDU Quito,LDU de Quito,Liga de Quito|35|Barcelona de Guayaquil,Independiente del Valle,Emelec
geral|Qual e o unico clube chileno campeao da Libertadores?|Colo-Colo|Colo Colo|35|Universidad de Chile,Universidad Catolica,Cobreloa
geral|Qual e o unico clube paraguaio campeao da Libertadores?|Olimpia||38|Cerro Porteno,Libertad,Guarani do Paraguai
geral|Qual clube argentino era o time do coracao do papa Francisco?|San Lorenzo||28|Boca Juniors,Huracan,Racing
geral|Qual clube uruguaio e o grande rival do Nacional?|Penarol||28|Defensor,Danubio,Montevideo Wanderers
geral|Qual e o segundo torneio de clubes mais importante da America do Sul?|Copa Sul-Americana|Sul-Americana,Sudamericana|18|Recopa,Copa Mercosul,Copa America
geral|Qual e a sigla do arbitro de video?|VAR||8|FIFA,VDO,TVA
geral|A quantos metros do gol fica a marca do penalti?|11|11 metros,Onze|35|
geral|Que cartao expulsa o jogador na hora?|Vermelho|Cartao vermelho|4|Amarelo,Azul,Preto
selecoes|Qual selecao tem mais titulos da Copa do Mundo?|Brasil||5|Alemanha,Italia,Argentina
selecoes|Qual selecao tem mais titulos da Copa America?|Argentina||28|Uruguai,Brasil,Chile
selecoes|Qual selecao tem mais titulos da Eurocopa?|Espanha||32|Alemanha,Franca,Italia
selecoes|Qual selecao perdeu a final da Copa do Mundo de 2026?|Argentina||15|Franca,Inglaterra,Brasil
selecoes|Quem fez o gol do titulo da Espanha na final da Copa de 2026?|Ferran Torres|Ferran|35|Lamine Yamal,Pedri,Nico Williams
selecoes|Qual selecao perdeu a final da Copa do Mundo de 2018?|Croacia||22|Belgica,Inglaterra,Holanda
selecoes|Qual selecao perdeu a final da Copa do Mundo de 2014?|Argentina||22|Brasil,Holanda,Espanha
selecoes|Qual selecao perdeu a final da Copa do Mundo de 2010?|Holanda|Paises Baixos|28|Alemanha,Uruguai,Portugal
selecoes|Qual selecao perdeu a final da Copa do Mundo de 2006?|Franca||32|Alemanha,Portugal,Brasil
selecoes|Qual selecao perdeu a final da Copa do Mundo de 2002?|Alemanha||22|Turquia,Coreia do Sul,Inglaterra
selecoes|Qual selecao perdeu a final da Copa do Mundo de 1998?|Brasil||20|Holanda,Croacia,Italia
selecoes|Qual selecao perdeu a final da Copa do Mundo de 1994?|Italia||25|Suecia,Bulgaria,Holanda
selecoes|Qual selecao perdeu a final da Copa do Mundo de 1990?|Argentina||45|Italia,Inglaterra,Brasil
selecoes|Qual selecao perdeu a final da Copa do Mundo de 1970?|Italia||40|Uruguai,Alemanha,Inglaterra
selecoes|Qual selecao calou o Maracana no jogo decisivo da Copa de 1950?|Uruguai||18|Argentina,Espanha,Suecia
selecoes|Qual selecao fez 7 a 1 no Brasil?|Alemanha||4|Holanda,Belgica,Franca
selecoes|Qual pais sediou a Copa do Mundo de 1970?|Mexico||35|Inglaterra,Argentina,Chile
selecoes|Qual pais sediou a Copa do Mundo de 1978?|Argentina||40|Mexico,Espanha,Alemanha
selecoes|Qual pais sediou a Copa do Mundo de 1982?|Espanha||42|Italia,Mexico,Argentina
selecoes|Qual pais sediou a Copa do Mundo de 1986?|Mexico||38|Colombia,Espanha,Italia
selecoes|Qual pais sediou a Copa do Mundo de 1990?|Italia||38|Franca,Espanha,Estados Unidos
selecoes|Qual pais sediou a Copa do Mundo de 1994?|Estados Unidos|EUA,Estados Unidos da America|22|Mexico,Franca,Italia
selecoes|Qual pais sediou a Copa do Mundo de 1998?|Franca||22|Italia,Alemanha,Espanha
selecoes|Qual pais sediou a Copa do Mundo de 2006?|Alemanha||25|Franca,Africa do Sul,Inglaterra
selecoes|Qual pais sediou a Copa do Mundo de 2010?|Africa do Sul||15|Egito,Alemanha,Marrocos
selecoes|Qual pais sediou a Copa do Mundo de 2018?|Russia||12|Catar,Ucrania,Polonia
selecoes|Quem foi o artilheiro da Copa do Mundo de 2026?|Kylian Mbappe|Mbappe|20|Lionel Messi,Harry Kane,Erling Haaland
selecoes|Quem foi o artilheiro da Copa do Mundo de 2022?|Kylian Mbappe|Mbappe|18|Lionel Messi,Julian Alvarez,Olivier Giroud
selecoes|Quem foi o artilheiro da Copa do Mundo de 2018?|Harry Kane|Kane|32|Antoine Griezmann,Romelu Lukaku,Cristiano Ronaldo
selecoes|Quem foi o artilheiro da Copa do Mundo de 2014?|James Rodriguez|James|28|Thomas Muller,Neymar,Lionel Messi
selecoes|Quem foi o artilheiro da Copa do Mundo de 2006?|Miroslav Klose|Klose|38|Ronaldo,Thierry Henry,Hernan Crespo
selecoes|Quem foi o artilheiro da Copa do Mundo de 2002?|Ronaldo|Ronaldo Fenomeno,Fenomeno|12|Rivaldo,Miroslav Klose,Ronaldinho
selecoes|Quem foi o artilheiro da Copa do Mundo de 1998?|Davor Suker|Suker|58|Gabriel Batistuta,Ronaldo,Christian Vieri
selecoes|Quem foi o artilheiro da Copa do Mundo de 1986?|Gary Lineker|Lineker|58|Diego Maradona,Careca,Emilio Butragueno
selecoes|Quem foi o artilheiro da Copa do Mundo de 1982?|Paolo Rossi|Rossi|48|Zico,Karl-Heinz Rummenigge,Zbigniew Boniek
selecoes|Qual jogador frances fez 13 gols numa Copa so, a de 1958?|Just Fontaine|Fontaine|55|Raymond Kopa,Michel Platini,Eric Cantona
selecoes|Qual jogador e o unico a ganhar tres Copas do Mundo?|Pele|Edson Arantes do Nascimento,Rei Pele|10|Cafu,Ronaldo,Garrincha
selecoes|Quem perdeu o penalti que deu o tetra ao Brasil em 1994?|Roberto Baggio|Baggio|18|Franco Baresi,Daniele Massaro,Paolo Maldini
selecoes|Quem foi expulso da final da Copa de 2006 por uma cabecada?|Zinedine Zidane|Zidane|12|Marco Materazzi,Thierry Henry,David Trezeguet
selecoes|Quem fez o gol da "mao de Deus" na Copa de 1986?|Diego Maradona|Maradona|10|Jorge Valdano,Mario Kempes,Jorge Burruchaga
selecoes|Quem fez tres gols na final da Copa de 2022 e mesmo assim perdeu?|Kylian Mbappe|Mbappe|14|Olivier Giroud,Antoine Griezmann,Randal Kolo Muani
selecoes|Quem era o capitao que ergueu a taca do penta em 2002?|Cafu|Marcos Cafu|18|Roberto Carlos,Lucio,Ronaldo
selecoes|Qual selecao e chamada de Azzurra?|Italia||25|Franca,Grecia,Argentina
selecoes|Qual selecao e chamada de Celeste Olimpica?|Uruguai||25|Argentina,Grecia,Honduras
selecoes|Qual selecao dos anos 70 ficou conhecida como Laranja Mecanica?|Holanda|Paises Baixos|20|Belgica,Hungria,Polonia
selecoes|Qual selecao e chamada de Albiceleste?|Argentina||22|Uruguai,Paraguai,Honduras
selecoes|Qual selecao sul-americana e chamada de La Roja?|Chile||35|Peru,Paraguai,Colombia
selecoes|Qual selecao africana chegou a semifinal da Copa de 2022?|Marrocos||18|Senegal,Gana,Camaroes
selecoes|Em que cidade o Brasil ganhou o primeiro ouro olimpico do futebol masculino, em 2016?|Rio de Janeiro|Rio|15|Londres,Toquio,Sao Paulo
selecoes|Contra qual selecao o Brasil ganhou o ouro olimpico de 2016 nos penaltis?|Alemanha||25|Argentina,Espanha,Mexico
selecoes|Em que ano o Brasil ganhou o tetracampeonato mundial?|1994||12|
selecoes|Em que ano o Brasil ganhou a primeira Copa do Mundo?|1958||22|
selecoes|Em que ano o Brasil ganhou o tricampeonato mundial?|1970||22|
`.trim().split('\n').map((linha) => {
  const [parte, pergunta, resposta, formas, dif, erradas] = linha.split('|');
  return {
    pergunta,
    ...(parte === 'geral' ? {} : { sub: parte }),
    resposta,
    ...(formas ? { aceita: formas.split(',') } : {}),
    ...(erradas ? { erradas: erradas.split(',') } : {}),
    dif: Number(dif)
  };
});

/* As que ja existiam em Futebol e sao de uma das partes. */
const PARTE_DAS_ANTIGAS = [
  ['brasileiro', /^Qual clube (gaucho|mineiro|carioca|paulista|de Belo Horizonte)|^Qual (e o )?estadio|^Qual e o campeonato nacional de clubes do Brasil|^Qual tecnico portugues (ganhou|levou)/],
  ['europeu', /^Qual clube (italiano|alemao|frances)|liga de clubes da Inglaterra|^Qual torneio europeu|^Qual tecnico (catalao|alemao|portugues se)|^De qual clube e este simbolo/],
  ['selecoes', /^Qual selecao|pentacampeonato|selecao brasileira|^Qual torneio de selecoes|comandou o Brasil|^Qual tecnico gaucho levou|como treinador do Brasil/]
];

/** Poe a parte nas perguntas antigas que tem uma clara; as outras ficam no geral. */
function marcarPartes(perguntas) {
  for (const q of perguntas) {
    if (q.sub) continue;
    const achada = PARTE_DAS_ANTIGAS.find(([, regra]) => regra.test(q.pergunta));
    if (achada) q.sub = achada[0];
  }
}

module.exports = { QUESTOES_FUTEBOL: [...CAMPEOES, ...AVULSAS], CAMPEOES, marcarPartes };
