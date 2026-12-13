'use strict';

/**
 * Curiosidades: perguntas de "o unico que..." e de "o nome de fulano batiza
 * o que?", no espirito de "Hubble da nome a qual objeto?".
 *
 * Mesmo formato de questions.js (pergunta, resposta, aceita, dif, sub), ja
 * com as tres erradas do modo Alternativas. O enunciado e comprido de
 * proposito: traz contexto suficiente para so caber uma resposta.
 */
const QUESTOES_CURIOSIDADES = {
  historia: [
    // O nome de alguem batiza o que? (o caminho inverso de "Quem da nome")
    { pergunta: 'Lancado pela NASA em 1990 e em orbita da Terra ate hoje, que tipo de objeto leva o nome do astronomo americano Edwin Hubble?', sub: 'nomes', resposta: 'Telescopio espacial', aceita: ['Telescopio', 'Telescopio Hubble', 'Telescopio Espacial Hubble'], erradas: ['Sonda espacial', 'Estacao espacial', 'Satelite de comunicacao'], dif: 35 },
    { pergunta: 'Kelvin, o titulo de nobreza do fisico britanico William Thomson, da nome a unidade de medida de qual grandeza fisica?', sub: 'nomes', resposta: 'Temperatura', aceita: ['Temperatura absoluta'], erradas: ['Pressao', 'Energia', 'Corrente eletrica'], dif: 35 },
    { pergunta: 'James Watt, o escoces que aperfeicoou a maquina a vapor no seculo 18, da nome a unidade de medida de qual grandeza fisica?', sub: 'nomes', resposta: 'Potencia', aceita: ['Potencia eletrica'], erradas: ['Energia', 'Forca', 'Tensao eletrica'], dif: 45 },
    { pergunta: 'Alessandro Volta, o italiano que inventou a pilha eletrica em 1800, da nome a unidade de medida de qual grandeza fisica?', sub: 'nomes', resposta: 'Tensao eletrica', aceita: ['Tensao', 'Voltagem', 'Diferenca de potencial', 'DDP'], erradas: ['Corrente eletrica', 'Resistencia eletrica', 'Potencia'], dif: 45 },
    { pergunta: 'O frances Andre-Marie Ampere, um dos pais do eletromagnetismo, da nome a unidade de medida de qual grandeza fisica?', sub: 'nomes', resposta: 'Corrente eletrica', aceita: ['Corrente', 'Intensidade de corrente'], erradas: ['Tensao eletrica', 'Resistencia eletrica', 'Carga eletrica'], dif: 50 },
    { pergunta: 'Heinrich Hertz, o alemao que provou que as ondas de radio existem, da nome a unidade de medida de qual grandeza fisica?', sub: 'nomes', resposta: 'Frequencia', erradas: ['Comprimento de onda', 'Potencia', 'Energia'], dif: 50 },
    { pergunta: 'Blaise Pascal, o matematico frances que estudou os fluidos e o vacuo, da nome a unidade de medida de qual grandeza fisica?', sub: 'nomes', resposta: 'Pressao', erradas: ['Forca', 'Densidade', 'Temperatura'], dif: 50 },
    { pergunta: 'Alem da montadora de Elon Musk, o inventor servio Nikola Tesla da nome a unidade de medida de qual grandeza fisica?', sub: 'nomes', resposta: 'Campo magnetico', aceita: ['Inducao magnetica', 'Densidade de fluxo magnetico', 'Fluxo magnetico'], erradas: ['Corrente eletrica', 'Tensao eletrica', 'Potencia'], dif: 65 },
    { pergunta: 'O nome do bacteriologista alemao Julius Petri, assistente de Robert Koch, batiza qual objeto de laboratorio usado para cultivar bacterias?', sub: 'nomes', resposta: 'Placa de Petri', aceita: ['Placa', 'Disco de Petri', 'Capsula de Petri'], erradas: ['Tubo de ensaio', 'Bico de Bunsen', 'Lamina de microscopio'], dif: 45 },
    { pergunta: 'O nome do quimico alemao Robert Bunsen batiza qual equipamento de laboratorio que solta uma chama azul de gas para aquecer as substancias?', sub: 'nomes', resposta: 'Bico de Bunsen', aceita: ['Bico', 'Queimador', 'Queimador de Bunsen'], erradas: ['Placa de Petri', 'Frasco de Erlenmeyer', 'Lamparina a alcool'], dif: 45 },
    { pergunta: 'O nome do quimico alemao Emil Erlenmeyer batiza qual vidraria de laboratorio, em forma de cone, com fundo largo e gargalo estreito?', sub: 'nomes', resposta: 'Frasco', aceita: ['Frasco conico'], erradas: ['Becker', 'Proveta', 'Pipeta'], dif: 60 },
    { pergunta: 'O conde alemao Ferdinand von Zeppelin deu nome a qual tipo de aeronave mais leve que o ar, que ficou marcada pelo incendio do Hindenburg em 1937?', sub: 'nomes', resposta: 'Dirigivel', aceita: ['Balao dirigivel'], erradas: ['Hidroaviao', 'Planador', 'Balao de ar quente'], dif: 40 },
    { pergunta: 'O rei Mausolo, cujo tumulo gigante em Halicarnasso foi uma das Sete Maravilhas do Mundo Antigo, deu nome a que tipo de construcao?', sub: 'nomes', resposta: 'Mausoleu', aceita: ['Jazigo'], erradas: ['Panteao', 'Obelisco', 'Catacumba'], dif: 45 },
    { pergunta: 'Muita gente acha que Big Ben e o nome da torre do relogio do Parlamento, em Londres. Mas o apelido, na verdade, e de que?', sub: 'nomes', resposta: 'Sino', aceita: ['O sino', 'Grande sino', 'Sino do relogio', 'Sino principal'], erradas: ['Relogio', 'Ponteiro', 'Mostrador'], dif: 55 },
    { pergunta: 'No Brasil, o sobrenome do empresario americano King Camp Gillette virou o nome popular de qual objeto do dia a dia?', sub: 'nomes', resposta: 'Lamina de barbear', aceita: ['Lamina', 'Lamina de barbear descartavel'], erradas: ['Aparelho de cortar cabelo', 'Escova de dentes', 'Navalha'], dif: 40 },
    { pergunta: 'O rei viking Harald Dente Azul, que unificou a Dinamarca no seculo 10, da nome a qual tecnologia sem fio de celulares e fones?', sub: 'nomes', resposta: 'Bluetooth', erradas: ['Wi-Fi', 'NFC', 'Infravermelho'], dif: 50 },
    { pergunta: 'O sistema operacional de codigo aberto que tem um pinguim de mascote tirou o nome do primeiro nome de qual programador finlandes?', sub: 'nomes', resposta: 'Linus Torvalds', aceita: ['Linus', 'Torvalds'], erradas: ['Richard Stallman', 'Dennis Ritchie', 'Steve Wozniak'], dif: 50 },
    { pergunta: 'O libertador venezuelano Simon Bolivar, que lutou contra a Espanha no seculo 19, da nome a qual pais sul-americano sem saida para o mar?', sub: 'nomes', resposta: 'Bolivia', erradas: ['Paraguai', 'Equador', 'Venezuela'], dif: 20 },
    { pergunta: 'O premio que leva o nome do quimico sueco Alfred Nobel foi pago com a fortuna que ele fez inventando qual explosivo, em 1867?', sub: 'nomes', resposta: 'Dinamite', erradas: ['Polvora', 'TNT', 'Nitroglicerina'], dif: 40 },
    { pergunta: 'Lancada pela NASA em 1997, qual sonda leva o nome do astronomo italiano que descobriu quatro luas de Saturno e passou 13 anos orbitando o planeta?', sub: 'nomes', resposta: 'Cassini', aceita: ['Cassini-Huygens', 'Sonda Cassini'], erradas: ['Voyager', 'Juno', 'Galileo'], dif: 60 }
  ],

  ciencia: [
    // O unico que...
    { pergunta: 'Em qual planeta do Sistema Solar um dia inteiro, uma volta completa em torno do proprio eixo, dura mais do que um ano inteiro em volta do Sol?', resposta: 'Venus', erradas: ['Mercurio', 'Marte', 'Netuno'], dif: 60 },
    { pergunta: 'Qual planeta do Sistema Solar e o unico menos denso que a agua, a ponto de, numa banheira gigante o bastante, boiar?', resposta: 'Saturno', erradas: ['Jupiter', 'Urano', 'Netuno'], dif: 45 },
    { pergunta: 'Alem da Terra, qual e o unico corpo celeste em que o ser humano ja pisou, numa das seis missoes Apollo que pousaram la?', resposta: 'Lua', aceita: ['A Lua'], erradas: ['Marte', 'Venus', 'Fobos'], dif: 10 },
    { pergunta: 'Qual elemento quimico foi o unico descoberto primeiro no Sol, num eclipse de 1868, e so depois na Terra, e por isso leva o nome do deus grego do Sol?', sub: 'quimica', resposta: 'Helio', erradas: ['Hidrogenio', 'Neonio', 'Argonio'], dif: 50 },
    { pergunta: 'Qual osso do pescoco humano, em forma de ferradura e preso a lingua, e o unico do corpo que nao se articula com nenhum outro osso?', sub: 'biologia', resposta: 'Hioide', aceita: ['Osso hioide'], erradas: ['Atlas', 'Clavicula', 'Estribo'], dif: 70 },
    { pergunta: 'Qual parte do olho humano, a camada transparente da frente, nao tem vasos sanguineos e recebe o oxigenio direto do ar?', sub: 'biologia', resposta: 'Cornea', erradas: ['Retina', 'Iris', 'Pupila'], dif: 55 },
    { pergunta: 'Qual orgao humano e o unico capaz de se regenerar quase por inteiro, a ponto de um doador vivo poder ceder parte dele num transplante?', sub: 'biologia', resposta: 'Figado', erradas: ['Rim', 'Pancreas', 'Pulmao'], dif: 45 },
    { pergunta: 'Qual planta, de folhas que se fecham quando alguem encosta nelas, e famosa por ter um dos movimentos mais rapidos do reino vegetal?', sub: 'botanica', resposta: 'Dormideira', aceita: ['Sensitiva', 'Mimosa', 'Mimosa pudica', 'Nao-me-toque', 'Malicia'], erradas: ['Samambaia', 'Comigo-ninguem-pode', 'Babosa'], dif: 45 }
  ],

  animais: [
    { pergunta: 'A orelha externa, o pavilhao auricular que fica para fora da cabeca, so existe em qual classe de animais vertebrados?', resposta: 'Mamiferos', aceita: ['Mamifero'], erradas: ['Aves', 'Repteis', 'Anfibios'], dif: 40 },
    { pergunta: 'Penas so existem em uma classe de animais vivos hoje, descendente dos dinossauros, que tambem tem bico e poe ovos. Qual e ela?', resposta: 'Aves', aceita: ['Ave', 'Passaros'], erradas: ['Repteis', 'Mamiferos', 'Anfibios'], dif: 20 },
    { pergunta: 'Qual ave brasileira, que bate as asas mais de 50 vezes por segundo, e a unica capaz de voar de re, para tras?', resposta: 'Beija-flor', aceita: ['Colibri', 'Beija flor'], erradas: ['Andorinha', 'Martim-pescador', 'Bem-te-vi'], dif: 40 },
    { pergunta: 'Qual peixe de cabeca parecida com a de um cavalo e famoso porque e o macho que engravida, carrega os ovos numa bolsa e da a luz?', resposta: 'Cavalo-marinho', aceita: ['Cavalo marinho'], erradas: ['Peixe-palhaco', 'Baiacu', 'Moreia'], dif: 30 },
    { pergunta: 'Qual mamifero australiano de bico de pato poe ovos, nao tem mamilos e o macho tem um esporao venenoso nas patas de tras?', resposta: 'Ornitorrinco', erradas: ['Equidna', 'Lontra', 'Castor'], dif: 40 },
    { pergunta: 'Qual e o unico felino que vive em grupo, num bando com varias femeas aparentadas, os filhotes e um ou dois machos?', resposta: 'Leao', erradas: ['Tigre', 'Onca-pintada', 'Leopardo'], dif: 40 },
    { pergunta: 'Qual marsupial australiano tem impressoes digitais tao parecidas com as humanas que ate um perito pode se confundir?', resposta: 'Coala', erradas: ['Canguru', 'Vombate', 'Diabo-da-tasmania'], dif: 55 },
    { pergunta: 'Qual animal microscopico de oito patas, apelidado de urso-d\'agua, sobreviveu ate ao vacuo e a radiacao do espaco num experimento de 2007?', resposta: 'Tardigrado', aceita: ['Tardigrados'], erradas: ['Rotifero', 'Acaro', 'Paramecio'], dif: 60 },
    { pergunta: 'Qual e o unico continente do planeta onde nao vive nenhuma especie nativa de formiga, nem de cobra, nem de reptil algum?', resposta: 'Antartida', aceita: ['Antartica'], erradas: ['Oceania', 'Europa', 'America do Norte'], dif: 30 }
  ],

  comidas: [
    { pergunta: 'Qual alimento produzido por abelhas e tao dificil de estragar que potes de mais de tres mil anos foram achados ainda comestiveis em tumbas do Egito?', resposta: 'Mel', erradas: ['Azeite', 'Vinho', 'Geleia'], dif: 30 },
    { pergunta: 'Qual fruta vermelha e famosa por ser a unica com as "sementes" do lado de fora, espalhadas por toda a casca?', resposta: 'Morango', erradas: ['Framboesa', 'Amora', 'Pitanga'], dif: 20 }
  ]
};

module.exports = { QUESTOES_CURIOSIDADES };
