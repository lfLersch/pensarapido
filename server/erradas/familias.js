'use strict';

/**
 * As erradas das perguntas de imagem.
 *
 * "Qual personagem de Enrolados e esta?" tem uma pergunta so no banco, e o
 * sorteio completava com gente de outra obra (Rapunzel contra Berlim e
 * Dustin). Aqui ficam os nomes que faltam em cada enunciado pequeno: entram
 * logo depois das respostas das outras imagens com o mesmo enunciado.
 *
 * Os nomes sao so opcoes erradas; nao viram resposta nem pergunta. Enunciado
 * que nao existe no banco faz testes/alternativas.test.js falhar.
 */
const EXTRAS = {
  // Lugares
  'Em qual estado dos Estados Unidos fica este lugar?': ['Nevada', 'Utah', 'California', 'Texas', 'Colorado'],
  'Em qual estado do Brasil fica este lugar?': ['Bahia', 'Ceara', 'Alagoas', 'Rio Grande do Norte'],

  // Futebol e internet
  'Quem e este reporter da CazeTV?': ['Casimiro', 'Luis Felipe Freitas', 'Guilherme Beltrao'],
  'Quem e este apresentador do ge TV?': ['Casimiro', 'Tiago Leifert', 'Andre Hernan', 'Luis Felipe Freitas'],
  'Quem e este comentarista do ge TV?': ['Mauro Beting', 'PVC', 'Caio Ribeiro', 'Casimiro'],
  'De qual clube e este simbolo?': ['Chelsea', 'Arsenal', 'Manchester City', 'Tottenham'],
  'Quem e esta youtuber?': ['Niina Secrets', 'Taciele Alcolea', 'Bianca Andrade', 'Evelyn Regly'],
  'Quem e este humorista do Porta dos Fundos?': ['Antonio Tabet', 'Joao Vicente de Castro', 'Rafael Portugal', 'Luis Lobianco'],
  'Quem e este streamer?': ['Gaules', 'Cellbit', 'Casimiro', 'YoDa'],
  'Quem e esta streamer?': ['Cherryrar', 'Nyvi Estephan', 'Samira Close', 'Camila Loures'],
  'Quem e esta influenciadora?': ['Virginia Fonseca', 'Camila Loures', 'Bruna Marquezine', 'Jade Picon'],
  'Quem e este humorista?': ['Whindersson Nunes', 'Tiririca', 'Fabio Porchat', 'Tom Cavalcante'],
  'Quem e este influenciador?': ['Carlinhos Maia', 'Felipe Neto', 'Alvaro', 'Lucas Rangel'],
  'Quem e este personagem da Kings League?': ['Canarinho Pistola', 'Fuleco', 'Zabivaka', 'Goleo'],

  // TV
  'Quem e esta pessoa da TV?': ['Fatima Bernardes', 'Sandra Annenberg', 'Renata Vasconcellos', 'William Bonner', 'Erick Jacquin', 'Faustao'],
  'Que programa e este?': ['Sitio do Picapau Amarelo', 'Cocorico', 'Mundo da Lua', 'TV Colosso', 'Vila Sesamo'],
  'Quem e este comentarista?': ['Walter Casagrande', 'Caio Ribeiro', 'Juca Kfouri', 'Milton Neves'],
  'Quem e esta apresentadora?': ['Ellen DeGeneres', 'Oprah Winfrey', 'Tyra Banks', 'Drew Barrymore', 'Kelly Clarkson'],
  'Quem e este apresentador?': ['David Letterman', 'Jimmy Kimmel', 'Conan O\'Brien', 'Stephen Colbert'],

  // Novelas
  'Qual ator interpreta este personagem nesta foto?': ['Joaquin Phoenix', 'Jared Leto', 'Jack Nicholson', 'Christian Bale'],
  'De qual novela e esta personagem?': ['Paraiso Tropical', 'Celebridade', 'Belissima', 'Passione'],
  'De qual novela e este personagem?': ['A Favorita', 'Passione', 'Fina Estampa', 'Cheias de Charme'],
  'Qual atriz interpreta a personagem de blusa rosa?': ['Debora Falabella', 'Leticia Isnard', 'Nathalia Dill', 'Bruna Marquezine'],
  'Qual personagem de Avenida Brasil e esta?': ['Carminha', 'Nina', 'Suelen', 'Ivana'],

  // Animes
  'Qual personagem de Naruto e esta?': ['Ino Yamanaka', 'Tsunade', 'Temari', 'Tenten'],
  'Qual personagem de Sword Art Online e esta?': ['Sinon', 'Leafa', 'Silica', 'Lisbeth'],
  'Qual personagem de Yu Yu Hakusho e este?': ['Kurama', 'Koenma', 'Toguro'],
  'Qual personagem de Death Note e este?': ['Near', 'Mello', 'Soichiro Yagami', 'Touta Matsuda'],
  'Qual personagem de Attack on Titan e este?': ['Armin Arlert', 'Jean Kirstein', 'Erwin Smith', 'Reiner Braun'],
  'Qual personagem de Jujutsu Kaisen e este?': ['Megumi Fushiguro', 'Sukuna', 'Nanami', 'Yuta Okkotsu'],
  'Qual personagem de Demon Slayer e este?': ['Giyu Tomioka', 'Akaza', 'Tengen Uzui'],
  'Qual personagem de Dragon Ball e esta?': ['Videl', 'Lunch', 'Pan', 'Mai'],

  // Games
  'Qual personagem de Super Mario e este?': ['Toad', 'Wario', 'Waluigi'],
  'Qual personagem de Super Mario e esta?': ['Princesa Daisy', 'Rosalina', 'Toadette', 'Birdo'],
  'Qual personagem de Zelda e este?': ['Tingle', 'Skull Kid', 'Sidon', 'Zant'],
  'Qual personagem de Sonic e este?': ['Shadow', 'Silver', 'Metal Sonic'],

  // Series
  'Qual personagem de Friends e esta?': ['Janice', 'Ursula Buffay', 'Emily Waltham'],
  'Qual personagem de Friends e este?': ['Gunther', 'Mike Hannigan', 'Richard Burke'],
  'Qual personagem dos Simpsons e esta?': ['Patty Bouvier', 'Selma Bouvier', 'Edna Krabappel'],
  'Qual personagem da vila do Chaves e esta?': ['Popis', 'Paty', 'Dona Neves'],
  'Qual personagem de La Casa de Papel e esta?': ['Estocolmo', 'Tatiana', 'Alicia Sierra', 'Manila'],
  'Qual personagem do Sitio do Picapau Amarelo e esta?': ['Narizinho', 'Dona Benta', 'Tia Nastacia', 'Iara'],
  'Qual personagem de The Office e este?': ['Andy Bernard', 'Kevin Malone', 'Stanley Hudson', 'Toby Flenderson'],
  'Qual personagem de The Big Bang Theory e este?': ['Raj Koothrappali', 'Stuart Bloom', 'Barry Kripke'],
  'Qual personagem de Um Maluco no Pedaco e este?': ['Tio Phil', 'Geoffrey', 'Jazz', 'Nicky'],
  'Qual personagem de The Boys e este?': ['Hughie Campbell', 'Leitinho', 'Frances', 'Profundo', 'Trem-Bala'],
  'Qual personagem de How I Met Your Mother e este?': ['Marshall Eriksen', 'Ranjit', 'Carl', 'James Stinson'],
  'Qual personagem de The Walking Dead e este?': ['Rick Grimes', 'Hershel Greene', 'Carl Grimes', 'Merle Dixon'],
  'Qual personagem de Stranger Things e esta?': ['Joyce Byers', 'Erica Sinclair', 'Karen Wheeler'],
  'Qual personagem de The Vampire Diaries e este?': ['Elijah Mikaelson', 'Alaric Saltzman', 'Tyler Lockwood'],
  'Qual personagem de Supernatural e este?': ['Bobby Singer', 'Gabriel', 'Metatron'],
  'Qual personagem de A Familia Addams e este?': ['Feioso', 'Primo Itt', 'Maozinha'],

  // Desenhos
  'Qual personagem da Fenda do Biquini e esta?': ['Perola', 'Karen', 'Mindy', 'Vovo Calca Quadrada'],
  'Qual personagem de Hora de Aventura e este?': ['BMO', 'Conde de Limaograb', 'Lich', 'Gunter'],
  'Qual personagem de Os Padrinhos Magicos e este?': ['Jorgen Von Strangle', 'Chester', 'Professor Crocker', 'AJ'],
  'Qual personagem de As Meninas Superpoderosas e esta?': ['Senhorita Keane', 'Senhorita Bellum', 'Seducea'],
  'Qual personagem de Scooby-Doo e este?': ['Scooby-Loo', 'Scooby-Doo', 'Scooby-Dum'],
  'Qual personagem de Scooby-Doo e esta?': ['Thorn', 'Scooby-Dee', 'Googie', 'Marcie Fleach'],
  'Qual personagem dos Looney Tunes e esta?': ['Vovo', 'Penelope', 'Petunia', 'Bruxa Hazel'],
  'Qual personagem da Turma do Mickey e esta?': ['Clarabela', 'Vovo Donalda', 'Maga Patalojika'],
  'Qual personagem da Turma da Monica e este?': ['Franjinha', 'Anjinho', 'Floquinho', 'Xaveco'],
  'Qual personagem de desenho e esta?': ['Betty Boop', 'Penelope Charmosa', 'Olivia Palito', 'Daria'],

  // Filmes
  'Qual personagem de Crepusculo e este?': ['Emmett Cullen', 'Jasper Hale', 'Charlie Swan', 'Aro'],
  'Qual personagem de As Cronicas de Narnia e esta?': ['Susana Pevensie', 'Sra. Castor', 'Jill Pole'],
  'Qual personagem de X-Men e esta?': ['Tempestade', 'Jubileu', 'Lince Negra', 'Emma Frost'],
  'Qual personagem de Piratas do Caribe e este?': ['Jack Sparrow', 'Joshamee Gibbs', 'James Norrington', 'Barba Negra'],
  'Qual personagem de Matrix e este?': ['Cypher', 'Tank', 'Merovingio', 'O Arquiteto'],
  'Qual super-heroina e esta?': ['Mulher-Maravilha', 'Capita Marvel', 'Supergirl', 'Mulher Invisivel'],
  'Qual personagem de Frozen e esta?': ['Rainha Iduna', 'Honeymaren', 'Yelana'],
  'Qual personagem de Frozen e este?': ['Sven', 'Hans', 'Duque de Weselton', 'Marshmallow'],
  'Qual personagem de Monstros S.A. e este?': ['Randall', 'Henry J. Waternoose', 'Fungus', 'George Sanderson'],
  'Qual personagem de Monstros S.A. e esta?': ['Celia', 'Roz', 'Dona Flint'],
  'Qual personagem de Carros e este?': ['Doc Hudson', 'Luigi', 'Guido', 'Chick Hicks', 'Francesco Bernoulli'],
  'Qual personagem de Os Incriveis e este?': ['Gelado', 'Flecha', 'Sr. Incrivel', 'O Escavador'],
  'Qual personagem de Divertida Mente 2 e esta?': ['Inveja', 'Nostalgia', 'Vergonha', 'Alegria', 'Nojinho'],
  'Qual personagem de Madagascar e esta?': ['Gia', 'Nana', 'Chantel DuBois'],
  'Qual personagem de O Magico de Oz e esta?': ['Bruxa Ma do Leste', 'Tia Em', 'Madame Morrible'],

  // Disney
  'Qual personagem de A Bela Adormecida e esta?': ['Aurora', 'Fauna', 'Flora', 'Primavera'],
  'Qual personagem de A Pequena Sereia e esta?': ['Ariel', 'Vanessa', 'Carlotta', 'Atina'],
  'Qual personagem de A Pequena Sereia e este?': ['Sabidao', 'Rei Tritao', 'Principe Eric'],
  'Qual personagem de A Bela e a Fera e este?': ['Fera', 'LeFou', 'Lumiere', 'Horloge', 'Maurice'],
  'Qual personagem de Hercules e este?': ['Zeus', 'Filoctetes', 'Panico', 'Hercules'],
  'Qual personagem de Enrolados e esta?': ['Mamae Gothel', 'Rainha Arianna', 'Cassandra'],
  'Qual personagem de Enrolados e este?': ['Pascal', 'Maximus', 'Irmaos Stabbington', 'Rei Frederic'],
  'Qual personagem de A Princesa e o Sapo e esta?': ['Charlotte La Bouff', 'Mama Odie', 'Eudora'],
  'Qual personagem de Valente e esta?': ['Rainha Elinor', 'A Bruxa', 'Maudie'],
  'Qual personagem de 101 Dalmatas e esta?': ['Anita', 'Prenda', 'Nanny'],
  'Qual personagem de Peter Pan e este?': ['Sr. Smee', 'Joao Darling', 'Miguel Darling', 'Peter Pan'],
  'Qual personagem de Peter Pan e esta?': ['Princesa Tigrinha', 'Sra. Darling', 'Nana'],
  'Qual personagem de Pinoquio e este?': ['Gepeto', 'Joao Honesto', 'Stromboli', 'Figaro'],
  'Qual personagem de Ursinho Pooh e este?': ['Leitao', 'Bisonho', 'Abel', 'Corujao'],
  'Qual personagem de Alice no Pais das Maravilhas e esta?': ['Alice', 'Rainha Branca', 'Dinah'],
  'Qual personagem de Alice no Pais das Maravilhas e este?': ['Gato Risonho', 'Lebre de Marco', 'Rei de Copas', 'Tweedledee'],
  'Qual personagem de O Rei Leao e esta?': ['Sarabi', 'Shenzi', 'Sarafina', 'Kiara'],
  'Qual personagem de Viva: A Vida e uma Festa e este?': ['Hector', 'Ernesto de la Cruz', 'Dante', 'Tio Oscar'],

  // Enunciado que mistura homem e mulher (ver MULHERES)
  'Quem e este tenista?': ['Steffi Graf', 'Martina Navratilova', 'Maria Esther Bueno', 'Bia Haddad'],
  'Quem e este atleta?': ['Daiane dos Santos', 'Fofao', 'Rayssa Leal', 'Serena Williams', 'Simone Biles'],
  'Qual personagem da DC e esta?': ['Hera Venenosa', 'Talia al Ghul', 'Cacadora', 'Magia'],
  'Qual personagem da Marvel e este?': ['Carnificina', 'Rhino', 'Lagarto', 'Homem-Areia'],
  'Qual personagem da Marvel e esta?': ['Elektra', 'Silver Sable', 'Madame Teia', 'Mary Jane'],
  'Qual heroi japones e este?': ['Jiban', 'Ultraman', 'Kamen Rider', 'National Kid', 'Spectreman'],
  'Qual personagem de Two and a Half Men e este?': ['Jake Harper', 'Walden Schmidt', 'Herb Melnick'],
  'Qual personagem alienigena de serie e este?': ['Mork', 'Spock', 'Dick Solomon'],
  'Qual personagem de The Big Bang Theory e esta?': ['Emily Sweeney', 'Beverly Hofstadter', 'Priya'],
  'Qual personagem de Carrossel e este?': ['Jaime Palillo', 'Daniel Zapata', 'Davi Rabinovich', 'Kokimoto'],
  'Qual personagem de Carrossel e esta?': ['Valeria Ferreira', 'Marcelina Guerra', 'Alicia Gusman', 'Laura Gianolli'],
  'Qual personagem de Rebelde e esta?': ['Lupita Fernandez', 'Vico Paz', 'Celina Ferrer'],
  'Qual personagem de Grey\'s Anatomy e esta?': ['Izzie Stevens', 'Miranda Bailey', 'Lexie Grey'],
  'Qual personagem de Grey\'s Anatomy e este?': ['Alex Karev', 'George O\'Malley', 'Mark Sloan', 'Richard Webber'],
  'Qual personagem de Todo Mundo Odeia o Chris e este?': ['Chris', 'Doc', 'Joe Caruso'],
  'Qual personagem de Todo Mundo Odeia o Chris e esta?': ['Srta. Morello', 'Tasha', 'Vanessa'],
  'Qual personagem de Vikings e este?': ['Ragnar Lothbrok', 'Rollo', 'Bjorn', 'Ivar'],
  'Qual personagem de Vikings e esta?': ['Aslaug', 'Siggy', 'Helga'],
  'Qual personagem de Eu, a Patroa e as Criancas e esta?': ['Claire Kyle', 'Kady Kyle', 'Vanessa Scott'],
  'Qual personagem de Prison Break e este?': ['Michael Scofield', 'T-Bag', 'Fernando Sucre', 'Alexander Mahone'],
  'Qual personagem de Peaky Blinders e esta?': ['Ada Shelby', 'Grace Burgess', 'Lizzie Stark'],
  'Qual personagem de Lost e este?': ['Jack Shephard', 'John Locke', 'Hurley', 'Sayid Jarrah'],
  'Qual personagem de serie e este?': ['Nucky Thompson', 'Vic Mackey', 'Don Draper', 'Jimmy McNulty'],
  'Qual personagem de filme de terror e esta?': ['M3GAN', 'Regan MacNeil', 'Carrie White', 'Samara Morgan'],
  'Qual personagem de Homem-Aranha no Aranhaverso e esta?': ['Peni Parker', 'Tia May', 'Mary Jane', 'Rio Morales'],
  'Qual personagem de O Auto da Compadecida e este?': ['Severino de Aracaju', 'Major Antonio Morais', 'Padre Joao'],
  'Qual personagem de filme brasileiro e esta?': ['Dona Flor', 'Rosinha', 'Dora'],
  'Qual personagem de filme brasileiro e este?': ['Pedro Malasartes', 'Josue', 'Chico Xavier'],
  'Qual personagem de Cidade de Deus e este?': ['Ze Pequeno', 'Cenoura', 'Mane Galinha'],
  'Qual personagem de Tropa de Elite e este?': ['Capitao Nascimento', 'Andre Matias', 'Neto', 'Baiano'],
  'Qual personagem de A Grande Familia e este?': ['Beicola', 'Mendonca', 'Paulao'],
  'Qual personagem de A Grande Familia e esta?': ['Marilda', 'Gina'],
  'Qual personagem de Sai de Baixo e este?': ['Vava', 'Ataide'],
  'Qual personagem de Sai de Baixo e esta?': ['Cassandra', 'Edileuza', 'Neide Aparecida'],
  'Qual personagem da Escolinha e este?': ['Seu Peru', 'Joselino Barbacena', 'Seu Ptolomeu'],
  'Qual personagem da Escolinha e esta?': ['Catifunda', 'Dona Cacilda', 'Dona Capitu'],
  'Qual personagem do Castelo Ra-Tim-Bum e este?': ['Doutor Victor', 'Doutor Abobrinha', 'Zequinha', 'Pedro'],
  'Qual personagem do Sitio do Picapau Amarelo e este?': ['Saci', 'Tio Barnabe', 'Conselheiro'],
  'Qual personagem de Vale Tudo e esta?': ['Solange Duprat', 'Celina Junqueira'],
  'Qual personagem de Pantanal e esta?': ['Maria Marrua', 'Filo', 'Guta', 'Maria Bruaca'],
  'Qual personagem de Pantanal e este?': ['Velho do Rio', 'Jove', 'Tadeu'],
  'Qual personagem de novela e este?': ['Odorico Paraguacu', 'Jose Alfredo', 'Zeca Diabo'],
  'Qual personagem de novela e esta?': ['Gabriela', 'Dona Beija', 'Xica da Silva'],
  'Qual personagem de Roque Santeiro e esta?': ['Mocinha', 'Matilde', 'Dona Pombinha'],
  'Qual personagem de Roque Santeiro e este?': ['Professor Astromar', 'Florindo Abelha', 'Ze das Medalhas'],
  'Qual personagem de Tieta e esta?': ['Tonha', 'Carmosina', 'Elisa', 'Imaculada'],
  'Qual personagem de O Cravo e a Rosa e este?': ['Cornelio', 'Edmundo', 'Batista', 'Januario'],
  'Qual personagem de O Cravo e a Rosa e esta?': ['Bianca', 'Dinorah', 'Marcela', 'Lindinha'],
  'Qual personagem de Cobras & Lagartos e este?': ['Duda', 'Estevao', 'Omar'],
  'Qual personagem de O Clone e esta?': ['Jade', 'Latifa', 'Mel', 'Nazira'],
  'Qual personagem de Fina Estampa e este?': ['Rene Velmont', 'Pereirinha', 'Quinze', 'Antenor'],
  'Qual personagem de Escrava Isaura e este?': ['Alvaro', 'Miguel', 'Belchior', 'Andre'],
  'Qual personagem de Amor a Vida e este?': ['Cesar Khoury', 'Niko', 'Bruno', 'Ninho'],
  'Qual personagem de Paraiso Tropical e este?': ['Daniel', 'Antenor Cavalcanti', 'Jader'],
  'Qual personagem de Paraiso Tropical e esta?': ['Paula', 'Tais', 'Marion Novaes'],
  'Quem e este piloto de MotoGP?': ['Marc Marquez', 'Jorge Lorenzo', 'Casey Stoner', 'Dani Pedrosa'],
  'Quem e esta surfista?': ['Stephanie Gilmore', 'Carissa Moore', 'Silvana Lima', 'Maya Gabeira'],
  'Quem e este skatista?': ['Sandro Dias', 'Kelvin Hoefler', 'Nyjah Huston', 'Pedro Barros'],
  'Quem e esta skatista?': ['Pamela Rosa', 'Sky Brown', 'Dora Varella', 'Momiji Nishiya'],
  'Quem e esta lutadora?': ['Amanda Nunes', 'Cris Cyborg', 'Holly Holm', 'Valentina Shevchenko'],
  'Quem e este golfista?': ['Phil Mickelson', 'Rory McIlroy', 'Jack Nicklaus', 'Jordan Spieth']
};

/**
 * Mulheres das imagens cujo enunciado nao diz se e homem ou mulher ("Quem e
 * este musico?", com a foto da Shakira). Sem isto a foto sozinha ja
 * eliminava as opcoes: Shakira contra Drake e Seu Jorge.
 */
const MULHERES = [
  // tenistas e atletas
  'Serena Williams', 'Venus Williams', 'Maria Sharapova', 'Naomi Osaka', 'Iga Swiatek', 'Steffi Graf',
  'Martina Navratilova', 'Maria Esther Bueno', 'Bia Haddad', 'Rebeca Andrade', 'Hortencia', 'Marta',
  'Daiane dos Santos', 'Fofao', 'Rayssa Leal', 'Simone Biles', 'Fabiana Murer', 'Maurren Maggi',
  // musica
  'Beyonce', 'Taylor Swift', 'Rihanna', 'Adele', 'Lady Gaga', 'Dua Lipa', 'Shakira', 'Ivete Sangalo',
  'Ludmilla', 'Marilia Mendonca', 'Pabllo Vittar', 'Amy Winehouse',
  // cinema
  'Scarlett Johansson', 'Emma Watson', 'Meryl Streep', 'Anne Hathaway', 'Jennifer Lawrence', 'Zendaya',
  'Fernanda Montenegro',
  // TV
  'Priscilla', 'Fatima Bernardes', 'Sandra Annenberg', 'Renata Vasconcellos'
];

module.exports = { EXTRAS, MULHERES };
