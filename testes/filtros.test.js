'use strict';
require('./provisorio');

/*
 * Filtros de categoria: so de quem entrou com o Google, salvos no perfil da
 * conta, e os dois prontos (Kids e Brasileirinho) apontando para partes que
 * existem.
 */

const { CATEGORIAS, QUESTOES } = require('../server/questions.js');
const { FILTROS_PRONTOS, MAX_FILTROS, limparEscolha } = require('../server/filtros.js');
const perfis = require('../server/perfis.js');

let falhas = 0;
const conferir = (nome, obtido, esperado) => {
  const ok = JSON.stringify(obtido) === JSON.stringify(esperado);
  if (!ok) falhas++;
  console.log((ok ? 'ok   ' : 'FALHA'), nome.padEnd(56), JSON.stringify(obtido),
    ok ? '' : '<-- esperava ' + JSON.stringify(esperado));
};

/* Os prontos: um id errado sumiria calado, entao cada um tem que sobreviver a limpeza. */
for (const f of FILTROS_PRONTOS) {
  const limpo = limparEscolha(f);
  for (const campo of ['categorias', 'fora', 'subs']) {
    conferir(`${f.nome}: ${campo} existem de verdade`, [...limpo[campo]].sort(), [...f[campo]].sort());
  }
  const vazias = f.subs.filter((s) => {
    const [cat, sub] = s.split(':');
    return !QUESTOES[cat].some((q) => q.sub === sub);
  });
  conferir(`${f.nome}: nenhuma parte sem pergunta`, vazias, []);
}

/* A limpeza do que vem da tela. */
conferir('id inventado some', limparEscolha({ categorias: ['cs', 'xx'], subs: ['cs:mapas', 'games:gta', 'games:xx'], fora: ['cs:armas', 'games:tiro'] }),
  { categorias: ['cs'], fora: ['cs:armas'], subs: ['games:gta'] });
conferir('nada marcado nao vale', limparEscolha({ categorias: [], subs: ['xx'] }), null);
conferir('lixo nao derruba', [limparEscolha(null), limparEscolha({ categorias: 'cs' })], [null, null]);

/* Sem conta: nem ver, nem salvar. */
const A = 'cliente-filtro-a';
const B = 'cliente-filtro-b';
const cs = { nome: 'So CS', categorias: ['cs'] };
conferir('sem login nao ve filtro', perfis.verFiltros(A), null);
conferir('sem login nao salva', Boolean(perfis.salvarFiltro(A, cs).erro), true);
conferir('sem login nao apaga', Boolean(perfis.apagarFiltro(A, 'x').erro), true);

/* Com conta. */
perfis.entrarComConta(A, 'g:filtro', 'Ana');
const nomes = (cliente) => perfis.verFiltros(cliente).meus.map((f) => f.nome);
conferir('com login ve os prontos', perfis.verFiltros(A).prontos.map((f) => f.nome), ['Kids', 'Brasileirinho']);
const salvo = perfis.salvarFiltro(A, cs);
conferir('salvou', [salvo.atualizado, nomes(A)], [false, ['So CS']]);
perfis.entrarComConta(B, 'g:filtro', 'Ana');
conferir('vale em outro aparelho da mesma conta', nomes(B), ['So CS']);
perfis.entrarComConta('cliente-filtro-c', 'g:outra', 'Bia');
conferir('nao aparece para outra conta', nomes('cliente-filtro-c'), []);

const denovo = perfis.salvarFiltro(A, { nome: ' so  cs ', categorias: ['cs', 'games'] });
conferir('mesmo nome atualiza o antigo', [denovo.atualizado, denovo.id === salvo.id, perfis.verFiltros(A).meus.length], [true, true, 1]);
conferir('sem nome nao salva', Boolean(perfis.salvarFiltro(A, { nome: '  ', categorias: ['cs'] }).erro), true);
conferir('nome de pronto nao pode', Boolean(perfis.salvarFiltro(A, { nome: 'kids', categorias: ['cs'] }).erro), true);
conferir('sem categoria nao salva', Boolean(perfis.salvarFiltro(A, { nome: 'Vazio' }).erro), true);
conferir('pedido vazio nao derruba', Boolean(perfis.salvarFiltro(A).erro), true);

for (let i = 1; i < MAX_FILTROS; i++) perfis.salvarFiltro(A, { nome: `F${i}`, categorias: [CATEGORIAS[0].id] });
conferir('chegou no limite', perfis.verFiltros(A).meus.length, MAX_FILTROS);
conferir('passou do limite', Boolean(perfis.salvarFiltro(A, { nome: 'Mais um', categorias: ['cs'] }).erro), true);
conferir('no limite ainda atualiza', perfis.salvarFiltro(A, cs).atualizado, true);

perfis.apagarFiltro(A, salvo.id);
conferir('apagou', nomes(A).includes('So CS'), false);

/* Vai para o arquivo. */
perfis.salvar();
const gravado = JSON.parse(require('fs').readFileSync(process.env.PERFIS_ARQUIVO, 'utf8'));
conferir('gravado no perfil da conta', gravado.perfis['g:filtro'].filtros.length, MAX_FILTROS - 1);

perfis.sairDaConta(A);
conferir('saiu da conta: sem filtros', perfis.verFiltros(A), null);
conferir('o outro aparelho continua com eles', nomes(B).length, MAX_FILTROS - 1);

console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO CERTO');
process.exit(falhas ? 1 : 0);
