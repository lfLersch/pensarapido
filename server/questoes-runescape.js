'use strict';

/**
 * RuneScape: habilidades, itens, bosses e cidades, tudo com imagem.
 *
 * As imagens estao em public/img/rs-*.webp e vem da wiki do Old School
 * RuneScape (e da wiki do RuneScape 3, nas habilidades que so existem la).
 * Nos mapas o nome da cidade foi apagado e riscado de vermelho na propria
 * imagem — ao acrescentar um mapa, confira que o nome nao aparece em nenhum
 * outro canto dele (Lumbridge Swamp, Catherby Bay...).
 *
 * A resposta e o nome em ingles, que e como se joga; `aceita` leva o nome em
 * portugues e os apelidos.
 *
 * Cada linha: [arquivo, resposta, dif, ...aceita]
 */

const montar = (sub, prefixo, pergunta, linhas) => linhas.map(([arquivo, resposta, dif, ...aceita]) => ({
  pergunta, sub, imagem: `/img/rs-${prefixo}-${arquivo}.webp`, resposta,
  ...(aceita.length ? { aceita } : {}), dif
}));

const HABILIDADES = [
  ['attack', 'Attack', 15, 'Ataque'],
  ['strength', 'Strength', 15, 'Forca'],
  ['defence', 'Defence', 15, 'Defense', 'Defesa'],
  ['ranged', 'Ranged', 20, 'Range', 'Ranging', 'Combate a distancia'],
  ['prayer', 'Prayer', 25, 'Oracao'],
  ['magic', 'Magic', 15, 'Mage', 'Magia'],
  ['runecraft', 'Runecraft', 40, 'Runecrafting', 'Criacao de runas'],
  ['hitpoints', 'Hitpoints', 15, 'HP', 'Constitution', 'Vida', 'Condicao fisica'],
  ['crafting', 'Crafting', 35, 'Artesanato'],
  ['mining', 'Mining', 15, 'Mineracao'],
  ['smithing', 'Smithing', 25, 'Metalurgia', 'Ferraria'],
  ['fishing', 'Fishing', 10, 'Pesca'],
  ['cooking', 'Cooking', 25, 'Culinaria', 'Cozinhar'],
  ['firemaking', 'Firemaking', 20, 'FM', 'Arte do fogo'],
  ['woodcutting', 'Woodcutting', 15, 'WC', 'Corte de lenha', 'Lenhador'],
  ['agility', 'Agility', 25, 'Agilidade'],
  ['herblore', 'Herblore', 35, 'Herbologia'],
  ['thieving', 'Thieving', 25, 'Roubo'],
  ['fletching', 'Fletching', 35, 'Arcoaria'],
  ['slayer', 'Slayer', 30, 'Exterminio'],
  ['farming', 'Farming', 25, 'Agricultura'],
  ['construction', 'Construction', 30, 'Construcao'],
  ['hunter', 'Hunter', 30, 'Hunting', 'Caca'],
  ['sailing', 'Sailing', 35, 'Navegacao'],
  ['summoning', 'Summoning', 50, 'Evocacao', 'Invocacao'],
  ['dungeoneering', 'Dungeoneering', 60, 'Dungeon'],
  ['divination', 'Divination', 60, 'Divinacao', 'Adivinhacao'],
  ['invention', 'Invention', 50, 'Invencao'],
  ['archaeology', 'Archaeology', 50, 'Arqueologia'],
  ['necromancy', 'Necromancy', 45, 'Necromancia']
];

const ITENS = [
  ['abyssal-whip', 'Abyssal whip', 15, 'Whip', 'Chicote abissal', 'Chicote'],
  ['dragon-scimitar', 'Dragon scimitar', 20, 'D scim', 'D scimmy', 'Dragon scim', 'Cimitarra de dragao'],
  ['rune-scimitar', 'Rune scimitar', 20, 'R scim', 'Rune scim', 'Rune scimmy', 'Cimitarra de runa'],
  ['dragon-dagger', 'Dragon dagger', 25, 'DDS', 'DDP', 'Adaga de dragao'],
  ['dragon-longsword', 'Dragon longsword', 35, 'D long', 'Dragon long'],
  ['dragon-battleaxe', 'Dragon battleaxe', 40, 'D baxe'],
  ['dragon-halberd', 'Dragon halberd', 40, 'D hally', 'Alabarda de dragao'],
  ['dragon-warhammer', 'Dragon warhammer', 40, 'DWH'],
  ['dragon-claws', 'Dragon claws', 30, 'D claws', 'Garras de dragao'],
  ['dragon-pickaxe', 'Dragon pickaxe', 30, 'D pick', 'Picareta de dragao'],
  ['granite-maul', 'Granite maul', 35, 'G maul', 'Gmaul'],
  ['elder-maul', 'Elder maul', 55],
  ['armadyl-godsword', 'Armadyl godsword', 35, 'AGS'],
  ['bandos-godsword', 'Bandos godsword', 45, 'BGS'],
  ['saradomin-godsword', 'Saradomin godsword', 45, 'SGS'],
  ['zamorak-godsword', 'Zamorak godsword', 45, 'ZGS'],
  ['twisted-bow', 'Twisted bow', 30, 'Tbow'],
  ['dark-bow', 'Dark bow', 45, 'Dbow', 'Arco negro'],
  ['magic-shortbow', 'Magic shortbow', 40, 'MSB'],
  ['toxic-blowpipe', 'Toxic blowpipe', 35, 'Blowpipe', 'BP', 'Zarabatana'],
  ['tumekens-shadow', 'Tumeken\'s shadow', 50, 'Shadow', 'Tumeken'],
  ['osmumtens-fang', 'Osmumten\'s fang', 55, 'Fang'],
  ['voidwaker', 'Voidwaker', 60],
  ['ghrazi-rapier', 'Ghrazi rapier', 50, 'Rapier'],
  ['barrelchest-anchor', 'Barrelchest anchor', 55, 'Anchor', 'Ancora'],
  ['excalibur', 'Excalibur', 45],
  ['ibans-staff', 'Iban\'s staff', 50, 'Iban staff', 'Iban'],
  ['rune-2h-sword', 'Rune 2h sword', 35, 'Rune 2h', 'R2h'],
  ['rubber-chicken', 'Rubber chicken', 40, 'Galinha de borracha', 'Frango de borracha'],
  ['dharoks-greataxe', 'Dharok\'s greataxe', 40, 'Dharok greataxe', 'Dharok axe', 'Dharok\'s axe'],
  ['veracs-flail', 'Verac\'s flail', 45, 'Verac flail'],
  ['karils-crossbow', 'Karil\'s crossbow', 45, 'Karil crossbow', 'Karil\'s bow'],
  ['guthans-warspear', 'Guthan\'s warspear', 55, 'Guthan spear', 'Guthan\'s spear'],
  ['torags-hammers', 'Torag\'s hammers', 50, 'Torag hammers'],
  ['ahrims-staff', 'Ahrim\'s staff', 55, 'Ahrim staff'],
  ['dharoks-helm', 'Dharok\'s helm', 45, 'Dharok helm'],
  ['rune-platebody', 'Rune platebody', 20, 'Rune plate', 'Peitoral de runa'],
  ['dragon-chainbody', 'Dragon chainbody', 35, 'Dragon chain', 'D chain'],
  ['dragon-platebody', 'Dragon platebody', 40, 'Dragon plate', 'D plate'],
  ['dragon-med-helm', 'Dragon med helm', 35, 'Dragon med', 'D med'],
  ['dragon-full-helm', 'Dragon full helm', 40, 'Dragon full', 'Dfh'],
  ['dragon-boots', 'Dragon boots', 25, 'D boots', 'Botas de dragao'],
  ['dragon-defender', 'Dragon defender', 40, 'D defender', 'Defender'],
  ['dragonfire-shield', 'Dragonfire shield', 35, 'DFS'],
  ['elysian-spirit-shield', 'Elysian spirit shield', 45, 'Elysian', 'Ely'],
  ['green-dhide-body', 'Green d\'hide body', 35, 'Green dragonhide body', 'Green dhide'],
  ['bandos-chestplate', 'Bandos chestplate', 35, 'BCP'],
  ['armadyl-chestplate', 'Armadyl chestplate', 40, 'ACP'],
  ['justiciar-faceguard', 'Justiciar faceguard', 60, 'Justiciar helm', 'Justiciar'],
  ['fighter-torso', 'Fighter torso', 40, 'Torso'],
  ['slayer-helmet', 'Slayer helmet', 40, 'Slayer helm'],
  ['helm-of-neitiznot', 'Helm of neitiznot', 45, 'Neitiznot helm', 'Neitiznot'],
  ['barrows-gloves', 'Barrows gloves', 40, 'B gloves', 'Luvas de Barrows'],
  ['mithril-gloves', 'Mithril gloves', 50, 'Mith gloves'],
  ['fire-cape', 'Fire cape', 15, 'Capa de fogo', 'Firecape'],
  ['infernal-cape', 'Infernal cape', 30, 'Capa infernal'],
  ['obsidian-cape', 'Obsidian cape', 45, 'Capa de obsidiana'],
  ['avas-accumulator', 'Ava\'s accumulator', 50, 'Accumulator', 'Avas'],
  ['amulet-of-glory', 'Amulet of glory', 30, 'Glory', 'Amuleto da gloria'],
  ['amulet-of-fury', 'Amulet of fury', 40, 'Fury', 'Amuleto da furia'],
  ['berserker-ring', 'Berserker ring', 45, 'B ring', 'Anel do berserker'],
  ['lightbearer', 'Lightbearer', 60],
  ['blue-partyhat', 'Blue partyhat', 15, 'Partyhat', 'Party hat', 'Phat', 'Blue phat'],
  ['santa-hat', 'Santa hat', 15, 'Gorro de Papai Noel', 'Chapeu de Papai Noel', 'Gorro de Natal'],
  ['red-halloween-mask', 'Red halloween mask', 30, 'Halloween mask', 'H\'ween mask', 'Mascara de Halloween'],
  ['bunny-ears', 'Bunny ears', 30, 'Orelhas de coelho'],
  ['christmas-cracker', 'Christmas cracker', 40, 'Cracker']
];

// So estes tres: quem nao joga nao conhece os outros.
const BOSSES = [
  ['king-black-dragon', 'King Black Dragon', 20, 'KBD', 'Rei Dragao Negro'],
  ['nex', 'Nex', 40],
  ['the-nightmare', 'The Nightmare', 45, 'Nightmare']
];

const ERRADAS_BOSSES = ['Zulrah', 'Vorkath', 'Cerberus', 'Kraken', 'Giant Mole'];

const CIDADES = [
  ['lumbridge', 'Lumbridge', 10],
  ['lumbridge-castelo', 'Lumbridge', 10],
  ['lumbridge-regiao', 'Lumbridge', 15],
  ['varrock', 'Varrock', 15],
  ['falador', 'Falador', 15],
  ['draynor-village', 'Draynor Village', 20, 'Draynor'],
  ['al-kharid', 'Al Kharid', 20],
  ['edgeville', 'Edgeville', 25, 'Edge'],
  ['barbarian-village', 'Barbarian Village', 30, 'Gunnarsgrunn', 'Vila dos barbaros'],
  ['port-sarim', 'Port Sarim', 30],
  ['rimmington', 'Rimmington', 35],
  ['taverley', 'Taverley', 40, 'Taverly'],
  ['burthorpe', 'Burthorpe', 45],
  ['catherby', 'Catherby', 30],
  ['rellekka', 'Rellekka', 40],
  ['seers-village', 'Seers\' Village', 30, 'Seers', 'Camelot'],
  ['ardougne', 'Ardougne', 30, 'East Ardougne', 'Ardy'],
  ['yanille', 'Yanille', 40],
  ['tree-gnome-stronghold', 'Tree Gnome Stronghold', 45, 'Gnome Stronghold', 'Grand Tree'],
  ['tree-gnome-village', 'Tree Gnome Village', 45, 'Gnome Village'],
  ['witchaven', 'Witchaven', 60],
  ['port-khazard', 'Port Khazard', 55],
  ['canifis', 'Canifis', 40],
  ['port-phasmatys', 'Port Phasmatys', 50],
  ['mortton', 'Mort\'ton', 55],
  ['burgh-de-rott', 'Burgh de Rott', 60],
  ['darkmeyer', 'Darkmeyer', 55],
  ['slepe', 'Slepe', 65],
  ['meiyerditch', 'Meiyerditch', 60],
  ['pollnivneach', 'Pollnivneach', 50],
  ['nardah', 'Nardah', 50],
  ['sophanem', 'Sophanem', 55],
  ['menaphos', 'Menaphos', 55],
  ['brimhaven', 'Brimhaven', 45],
  ['musa-point', 'Musa Point', 40, 'Karamja'],
  ['tai-bwo-wannai', 'Tai Bwo Wannai', 60],
  ['shilo-village', 'Shilo Village', 50, 'Shilo'],
  ['marim', 'Marim', 55, 'Ape Atoll'],
  ['arceuus', 'Arceuus', 55],
  ['lovakengj', 'Lovakengj', 55],
  ['port-piscarilius', 'Port Piscarilius', 55, 'Piscarilius'],
  ['hosidius', 'Hosidius', 50],
  ['shayzien', 'Shayzien', 55],
  ['piscatoris', 'Piscatoris', 60, 'Piscatoris Fishing Colony'],
  ['lletya', 'Lletya', 60],
  ['prifddinas', 'Prifddinas', 45, 'Prif'],
  ['lunar-isle', 'Lunar Isle', 45],
  ['neitiznot', 'Neitiznot', 50],
  ['jatizso', 'Jatizso', 55],
  ['mos-le-harmless', 'Mos Le\'Harmless', 55],
  ['civitas-illa-fortis', 'Civitas illa Fortis', 50, 'Fortis', 'Civitas'],
  ['entrana', 'Entrana', 40],
  ['etceteria', 'Etceteria', 55]
];

const QUESTOES_RUNESCAPE = [
  ...montar('habilidades', 'skill', 'Que habilidade do RuneScape e essa?', HABILIDADES),
  ...montar('itens', 'item', 'Que item do RuneScape e esse?', ITENS),
  ...montar('bosses', 'boss', 'Que boss do RuneScape e esse?', BOSSES)
    // Sao so tres: sem isto a quarta alternativa seria uma cidade ou um item.
    .map((q) => ({ ...q, erradas: ERRADAS_BOSSES })),
  ...montar('cidades', 'cidade', 'Que cidade do RuneScape e essa, com o nome riscado no mapa?', CIDADES)
];

module.exports = { QUESTOES_RUNESCAPE };
