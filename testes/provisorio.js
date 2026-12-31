'use strict';

/*
 * Todo teste roda com dados provisorios: e a primeira linha de cada
 * testes/*.test.js. Aponta tudo o que o servidor guarda em server/dados
 * (rodizio, dificuldade, partidas, perfis...) para uma pasta temporaria so
 * deste processo, apagada no fim, e desliga o banco.
 *
 * Sem isto o teste gravava nos dados de verdade deste computador, e o que ja
 * tinha tocado nas partidas mudava o resultado do teste.
 *
 * Arquivo novo em server/dados: aceite a variavel no modulo e ponha aqui.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'pensarapido-teste-'));
for (const nome of ['usos', 'alternativas', 'dificuldade', 'partidas', 'perfis', 'insignias', 'senso', 'sugestoes', 'campeonatos']) {
  process.env[`${nome.toUpperCase()}_ARQUIVO`] = path.join(pasta, `${nome}.json`);
}
delete process.env.DATABASE_URL;

// Os modulos do servidor ainda gravam no 'exit'; a pasta so sai depois de todos.
const emitir = process.emit;
process.emit = function (evento, ...resto) {
  const saida = emitir.call(this, evento, ...resto);
  if (evento === 'exit') {
    try { fs.rmSync(pasta, { recursive: true, force: true }); } catch { /* fica para a limpeza do sistema */ }
  }
  return saida;
};
