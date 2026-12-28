'use strict';
require('./provisorio');

/*
 * Sugestoes de perguntas: cada modo aceita o seu formato, a imagem so entra
 * onde o modo mostra imagem, e a fila guarda, lista e muda o estado.
 */

const os = require('os');
const fs = require('fs');
const path = require('path');
// Os testes nao podem sujar o dado de verdade.
process.env.SUGESTOES_ARQUIVO = path.join(os.tmpdir(), `sugestoes-teste-${process.pid}.json`);
delete process.env.DATABASE_URL;

const sugestoes = require('../server/sugestoes.js');
const { MODOS } = require('../server/sala.js');

let falhas = 0;
const conferir = (nome, obtido, esperado) => {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log((ok ? 'ok   ' : 'FALHA'), nome.padEnd(58), JSON.stringify(obtido),
    ok ? '' : '<-- esperava ' + JSON.stringify(esperado));
};

const categorias = new Set(['geografia', 'esportes:nba']);
const validar = (s) => sugestoes.validar(s, categorias);

/* ---------------- Os modos ---------------- */

const idsDosModos = new Set(MODOS.map((m) => m.id));
conferir('todo modo sugerivel existe no jogo',
  Object.keys(sugestoes.MODOS_SUGESTAO).filter((id) => !idsDosModos.has(id)), []);
conferir('todo formato usado existe',
  Object.values(sugestoes.MODOS_SUGESTAO).flatMap((r) => r.formatos).filter((f) => !sugestoes.FORMATOS[f]), []);

/* ---------------- Validacao ---------------- */

const normal = {
  modo: 'tempo', formato: 'normal', categoria: 'geografia',
  dados: { pergunta: '  Qual e a capital da   Australia? ', resposta: 'Canberra', aceita: ['canberra', 'Canberra', ''] }
};
const r1 = validar(normal);
conferir('normal: limpa espacos', r1.sugestao.dados.pergunta, 'Qual e a capital da Australia?');
conferir('normal: aceita sem vazios e sem repetidos', r1.sugestao.dados.aceita, ['canberra']);
conferir('normal: sem imagem fica null', r1.sugestao.imagem, null);
conferir('categoria com parte vale', validar({ ...normal, categoria: 'esportes:nba' }).erro, undefined);
conferir('categoria inventada nao vale', validar({ ...normal, categoria: 'xyz' }).erro, 'Escolha a categoria.');
conferir('modo inventado nao vale', validar({ ...normal, modo: 'xyz' }).erro, 'Escolha o modo de jogo.');
conferir('formato errado para o modo', validar({ ...normal, formato: 'lista' }).erro, 'Esse formato nao serve para esse modo.');
conferir('sem resposta', validar({ ...normal, dados: { pergunta: 'Pergunta longa?' } }).erro, 'Escreva a resposta.');

const jpeg = 'data:image/jpeg;base64,' + Buffer.from('abc').toString('base64');
conferir('imagem enviada entra no Modo Tempo', validar({ ...normal, imagem: jpeg }).sugestao.imagem, jpeg);
conferir('link https entra', validar({ ...normal, imagem: 'https://x.org/a.jpg' }).sugestao.imagem, 'https://x.org/a.jpg');
conferir('link http nao entra', validar({ ...normal, imagem: 'http://x.org/a.jpg' }).erro, 'O link da imagem precisa comecar com https://.');
conferir('SVG nao entra', validar({ ...normal, imagem: 'data:image/svg+xml;base64,PHN2Zz4=' }).erro, 'A imagem precisa ser JPG, PNG ou WebP.');
conferir('imagem grande demais', validar({ ...normal, imagem: 'data:image/jpeg;base64,' + 'A'.repeat(800 * 1024) }).erro,
  'A imagem ficou grande demais. Tente outra.');
conferir('Pergunta secreta ignora a imagem',
  validar({ ...normal, modo: 'pergunta-secreta', imagem: jpeg,
    dados: { pergunta: 'um dois tres quatro cinco seis sete oito nove dez onze doze treze?', resposta: 'X' } }).sugestao.imagem, null);
conferir('Pergunta secreta pede 13 palavras',
  validar({ ...normal, modo: 'pergunta-secreta', dados: { pergunta: 'Pergunta curta demais?', resposta: 'X' } }).erro,
  'Na Pergunta secreta a pergunta precisa de pelo menos 13 palavras.');

const lista = validar({
  modo: 'escalada', formato: 'lista', categoria: 'geografia',
  dados: { pergunta: 'Cite paises da America do Sul', respostas: ['Brasil', 'Estados Unidos / EUA', ''], fixo: true }
});
conferir('lista: variantes com barra', lista.sugestao.dados.respostas, [['Brasil'], ['Estados Unidos', 'EUA']]);
conferir('lista: fixo', lista.sugestao.dados.fixo, true);
conferir('lista com 1 item nao vale',
  validar({ modo: 'carrossel', formato: 'lista', categoria: 'geografia', dados: { pergunta: 'Cite algo aqui', respostas: ['A'] } }).erro,
  'Ponha pelo menos 2 respostas na lista.');
conferir('Escalada tambem aceita pergunta normal', validar({ ...normal, modo: 'escalada' }).erro, undefined);

conferir('ordem pede 10 itens',
  validar({ modo: 'ranking', formato: 'ordem', dados: { pergunta: 'Maiores paises', respostas: ['a', 'b'] } }).erro,
  'A lista em ordem precisa de pelo menos 10 itens.');
conferir('ranking nao pede categoria',
  validar({ modo: 'ranking', formato: 'ordem', dados: { pergunta: 'Maiores paises', respostas: 'abcdefghij'.split('') } }).sugestao.categoria, null);
conferir('dicas pede tres diferentes',
  validar({ modo: 'veni', formato: 'dicas', dados: { resposta: 'Amarelo', dicas: ['Taxi', 'taxi', 'Pikachu'] } }).erro,
  'Sao tres dicas, todas diferentes.');
conferir('musica com link http nao vale',
  validar({ modo: 'corrida', formato: 'musica', dados: { musica: 'Aguas de Marco', artista: 'Elis', link: 'http://x' } }).erro,
  'O link precisa comecar com https://.');
conferir('top 5 do Maria', validar({ modo: 'maria', formato: 'top', dados: { pergunta: 'Top 5 sobremesas' } }).sugestao.dados,
  { pergunta: 'Top 5 sobremesas' });
conferir('coisas do Eu te conheco',
  validar({ modo: 'eu-te-conheco', formato: 'coisas', dados: { itens: ['Banho gelado', 'Acordar cedo'] } }).sugestao.dados.itens,
  ['Banho gelado', 'Acordar cedo']);

/* ---------------- Fila ---------------- */

(async () => {
  const id1 = await sugestoes.guardar(r1.sugestao);
  const id2 = await sugestoes.guardar(lista.sugestao);
  conferir('ids em sequencia', [id1, id2], [1, 2]);
  conferir('pendentes, a mais nova primeiro', (await sugestoes.listar('pendente')).map((s) => s.id), [2, 1]);
  conferir('aprova', await sugestoes.decidir(1, 'aprovada'), true);
  conferir('estado inventado nao vale', await sugestoes.decidir(2, 'xyz'), false);
  conferir('id que nao existe', await sugestoes.decidir(99, 'recusada'), false);
  conferir('contagem', await sugestoes.contagem(), { pendente: 1, aprovada: 1, recusada: 0 });
  conferir('todas', (await sugestoes.listar('')).length, 2);

  /* ---------------- Limite por rede ---------------- */
  const agora = Date.now();
  let aceitas = 0;
  for (let i = 0; i < sugestoes.MAX_POR_HORA + 5; i++) if (sugestoes.podeEnviar('1.2.3.4', agora)) aceitas++;
  conferir('limite por hora', aceitas, sugestoes.MAX_POR_HORA);
  conferir('outra rede segue livre', sugestoes.podeEnviar('5.6.7.8', agora), true);
  conferir('uma hora depois libera', sugestoes.podeEnviar('1.2.3.4', agora + 61 * 60 * 1000), true);
  conferir('rede interna nao tem limite', sugestoes.podeEnviar(null, agora), true);

  fs.rmSync(process.env.SUGESTOES_ARQUIVO, { force: true });
  console.log(falhas ? `\n${falhas} falha(s)` : '\nTudo certo.');
  process.exit(falhas ? 1 : 0);
})();
