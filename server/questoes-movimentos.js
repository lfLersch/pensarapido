'use strict';

/**
 * Movimentos de treino: aparece um GIF e e preciso dizer qual e o movimento.
 *
 * Os GIFs estao em public/img/movimento-*.gif, desenhados para o jogo (um
 * boneco 3D animado), sem nenhum texto que entregue a resposta. Cada um foi
 * aprovado pelo dono antes de entrar.
 *
 * Cada linha: [arquivo, resposta, dif, ...aceita]
 */

const ACADEMIA = [
  ['agachamento', 'Agachamento', 10, 'Agachamento livre', 'Back squat'],
  ['terra', 'Levantamento terra', 20, 'Terra', 'Deadlift'],
  ['supino', 'Supino', 10, 'Supino reto', 'Bench press'],
  ['rosca', 'Rosca direta', 15, 'Rosca', 'Rosca biceps'],
  ['martelo', 'Rosca martelo', 30, 'Martelo'],
  ['concentrada', 'Rosca concentrada', 35],
  ['testa', 'Triceps testa', 30, 'Testa'],
  ['pulley', 'Triceps pulley', 25, 'Triceps corda'],
  ['puxada', 'Puxada alta', 25, 'Puxada', 'Pulldown'],
  ['remadacurvada', 'Remada curvada', 30, 'Remada'],
  ['remadabaixa', 'Remada baixa', 35],
  ['serrote', 'Remada unilateral', 35, 'Serrote'],
  ['desenvolvimento', 'Desenvolvimento', 30, 'Desenvolvimento de ombro'],
  ['lateral', 'Elevacao lateral', 20],
  ['encolhimento', 'Encolhimento', 35, 'Encolhimento de ombros'],
  ['facepull', 'Face pull', 50],
  ['crucifixo', 'Crucifixo', 30, 'Fly'],
  ['crossover', 'Crossover', 35, 'Cross over'],
  ['pullover', 'Pullover', 50, 'Pull over'],
  ['barrafixa', 'Barra fixa', 10, 'Pull-up', 'Barra'],
  ['flexao', 'Flexao', 10, 'Flexao de braco'],
  ['paralelas', 'Mergulho', 25, 'Paralelas', 'Dips'],
  ['abdominal', 'Abdominal', 10, 'Sit-up'],
  ['infra', 'Abdominal infra', 30, 'Elevacao de pernas'],
  ['prancha', 'Prancha', 10, 'Prancha abdominal'],
  ['afundo', 'Afundo', 20, 'Passada', 'Lunge'],
  ['bulgaro', 'Agachamento bulgaro', 35, 'Bulgaro'],
  ['sumo', 'Agachamento sumo', 30, 'Sumo'],
  ['hack', 'Hack', 45, 'Agachamento hack'],
  ['legpress', 'Leg press', 15],
  ['extensora', 'Cadeira extensora', 20, 'Extensora'],
  ['flexora', 'Mesa flexora', 25, 'Flexora', 'Cadeira flexora'],
  ['abdutora', 'Abdutora', 30],
  ['adutora', 'Adutora', 30],
  ['panturrilha', 'Panturrilha', 20, 'Gemeos', 'Elevacao de panturrilha'],
  ['pelvica', 'Elevacao pelvica', 25, 'Hip thrust'],
  ['stiff', 'Stiff', 35, 'Levantamento terra romeno'],
  ['goodmorning', 'Good morning', 60, 'Bom dia'],
  ['esteira', 'Esteira', 10, 'Corrida'],
  ['bicicleta', 'Bicicleta', 10, 'Bike', 'Spinning'],
  ['eliptico', 'Eliptico', 25, 'Transport'],
  ['pularcorda', 'Pular corda', 10, 'Corda'],
  ['polichinelo', 'Polichinelo', 10, 'Jumping jack']
];

const CROSSFIT = [
  ['thruster', 'Thruster', 50],
  ['swing', 'Kettlebell swing', 35, 'Swing'],
  ['burpee', 'Burpee', 20],
  ['burpeebarra', 'Burpee over the bar', 50],
  ['devil', 'Devil press', 65],
  ['snatch', 'Snatch', 45, 'Arranco'],
  ['clean', 'Clean', 45],
  ['cleanjerk', 'Clean and jerk', 50, 'Arremesso'],
  ['pushpress', 'Push press', 55],
  ['pushjerk', 'Push jerk', 60, 'Jerk'],
  ['airsquat', 'Air squat', 35, 'Agachamento livre', 'Agachamento'],
  ['frontsquat', 'Front squat', 40, 'Agachamento frontal'],
  ['ohs', 'Overhead squat', 50, 'Agachamento overhead'],
  ['pistol', 'Pistol', 45, 'Agachamento unilateral'],
  ['wallball', 'Wall ball', 35, 'Wallball'],
  ['boxjump', 'Box jump', 30, 'Salto na caixa'],
  ['doubleunder', 'Double under', 40, 'Pulo duplo'],
  ['t2b', 'Toes to bar', 45, 'T2B', 'Pe na barra'],
  ['kipping', 'Kipping', 50, 'Kipping pull-up'],
  ['muscleup', 'Muscle-up', 40, 'Muscle up'],
  ['ringdip', 'Ring dip', 55, 'Dip na argola'],
  ['hspu', 'Handstand push-up', 50, 'HSPU', 'Flexao de cabeca para baixo'],
  ['ropeclimb', 'Rope climb', 35, 'Subida na corda'],
  ['remo', 'Remo', 25, 'Row', 'Remo ergometrico'],
  ['assault', 'Assault bike', 40, 'Air bike'],
  ['sled', 'Sled push', 45, 'Treno']
];

const QUESTOES_MOVIMENTOS = [...ACADEMIA, ...CROSSFIT].map(([arquivo, resposta, dif, ...aceita]) => ({
  pergunta: 'Que movimento e este?', sub: 'movimentos', imagem: `/img/movimento-${arquivo}.gif`, resposta,
  ...(aceita.length ? { aceita } : {}), dif
}));

module.exports = { QUESTOES_MOVIMENTOS };
