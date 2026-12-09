'use strict';

/**
 * Sugestoes de perguntas: quem joga manda, o dono aprova ou recusa.
 *
 * Cada modo tem o seu formato de pergunta — o Modo Tempo e pergunta e
 * resposta, a Escalada e lista, o Mais ou Menos e lista em ORDEM, o 1 eh bom
 * e palavra com tres dicas —, entao a sugestao tambem. `MODOS_SUGESTAO` diz
 * o que cada modo aceita, e a tela de sugestao monta o formulario daqui.
 *
 * Nada aprovado entra no jogo sozinho: a aprovacao so marca. Quem aprova
 * copia a entrada pronta (a tela do dono gera o trecho de codigo) para o
 * banco do modo.
 *
 * Grava como o resto: num arquivo no PC, no Postgres quando existe
 * DATABASE_URL. A imagem enviada vai junto, ja reduzida pelo navegador
 * (data URL), porque o disco do Render zera a cada deploy.
 */

const fs = require('fs');
const path = require('path');
const banco = require('./banco');

const ARQUIVO = process.env.SUGESTOES_ARQUIVO || path.join(__dirname, 'dados', 'sugestoes.json');

const MAX_TEXTO = 200;
const MAX_ITENS = 120;
const MAX_IMAGEM = 700 * 1024;        // caracteres da data URL (~500 KB de imagem)
const MAX_URL = 500;
const ESTADOS = ['pendente', 'aprovada', 'recusada'];

/** Os formatos. Os campos de cada um a tela monta; a conferencia fica em `validar`. */
const FORMATOS = {
  normal: { nome: 'Pergunta e resposta', icone: '❓' },
  lista: { nome: 'Lista de respostas', icone: '📋' },
  ordem: { nome: 'Lista em ordem', icone: '📈' },
  dicas: { nome: 'Palavra e tres dicas', icone: '🥇' },
  palavra: { nome: 'Palavra secreta', icone: '💡' },
  musica: { nome: 'Musica', icone: '🎵' },
  coisas: { nome: 'Coisas para rankear', icone: '🫶' },
  top: { nome: 'Pergunta de top 5', icone: '🐑' }
};

/**
 * O que cada modo aceita. `imagem` diz se a pergunta normal daquele modo
 * pode ter imagem (a Pergunta secreta abre palavra por palavra: imagem
 * entregaria tudo).
 */
const MODOS_SUGESTAO = {
  tempo: { formatos: ['normal'], imagem: true, categoria: true },
  escalada: { formatos: ['lista', 'normal'], imagem: true, categoria: true },
  carrossel: { formatos: ['lista'], categoria: true },
  'carrossel-cego': { formatos: ['lista'], categoria: true },
  'carrossel-alfa': { formatos: ['lista'], categoria: true },
  'pergunta-secreta': { formatos: ['normal'], categoria: true },
  'presente-grego': { formatos: ['lista'], categoria: true },
  'leilao-geral': { formatos: ['lista'], categoria: true },
  ranking: { formatos: ['ordem'] },
  veni: { formatos: ['dicas'] },
  'dando-dicas': { formatos: ['palavra'] },
  corrida: { formatos: ['musica'] },
  'qual-musica': { formatos: ['musica'] },
  'eu-te-conheco': { formatos: ['coisas'] },
  maria: { formatos: ['top'] },
  'senso-comum': { formatos: ['top'] }
};

/* -------------------------------- Limpeza -------------------------------- */

const texto = (valor, max = MAX_TEXTO) => (typeof valor === 'string'
  ? valor.replace(/\s+/g, ' ').trim().slice(0, max)
  : '');

/** Lista de textos: cada item limpo, vazios fora, repetidos fora. */
function itens(valor, max = MAX_ITENS) {
  if (!Array.isArray(valor)) return [];
  const vistos = new Set();
  const saida = [];
  for (const bruto of valor) {
    const t = texto(bruto, 120);
    const chave = t.toLowerCase();
    if (!t || vistos.has(chave)) continue;
    vistos.add(chave);
    saida.push(t);
    if (saida.length >= max) break;
  }
  return saida;
}

/** Imagem: data URL de JPEG/PNG/WebP reduzida no navegador, ou um link https. */
function limparImagem(valor) {
  if (typeof valor !== 'string' || !valor) return { imagem: null };
  if (valor.startsWith('data:')) {
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(valor)) {
      return { erro: 'A imagem precisa ser JPG, PNG ou WebP.' };
    }
    if (valor.length > MAX_IMAGEM) return { erro: 'A imagem ficou grande demais. Tente outra.' };
    return { imagem: valor };
  }
  let url;
  try {
    url = new URL(valor);
  } catch {
    return { erro: 'O link da imagem nao parece um endereco.' };
  }
  if (url.protocol !== 'https:' || valor.length > MAX_URL) {
    return { erro: 'O link da imagem precisa comecar com https://.' };
  }
  return { imagem: url.href };
}

/**
 * Confere a sugestao inteira. Devolve `{ sugestao }` pronta para gravar ou
 * `{ erro }` com a frase para a tela.
 */
function validar(bruta, categoriasValidas = new Set()) {
  if (!bruta || typeof bruta !== 'object') return { erro: 'Sugestao invalida.' };
  const regra = MODOS_SUGESTAO[bruta.modo];
  if (!regra) return { erro: 'Escolha o modo de jogo.' };
  const formato = regra.formatos.includes(bruta.formato) ? bruta.formato : null;
  if (!formato) return { erro: 'Esse formato nao serve para esse modo.' };

  const d = bruta.dados && typeof bruta.dados === 'object' ? bruta.dados : {};
  let dados;
  switch (formato) {
    case 'normal': {
      dados = { pergunta: texto(d.pergunta, 300), resposta: texto(d.resposta), aceita: itens(d.aceita, 15) };
      if (dados.pergunta.length < 8) return { erro: 'Escreva a pergunta.' };
      if (!dados.resposta) return { erro: 'Escreva a resposta.' };
      if (bruta.modo === 'pergunta-secreta' && dados.pergunta.split(' ').length < 13) {
        return { erro: 'Na Pergunta secreta a pergunta precisa de pelo menos 13 palavras.' };
      }
      break;
    }
    case 'lista': {
      // Cada item pode ter variantes: "Estados Unidos / EUA".
      const respostas = itens(d.respostas).map((linha) => linha.split('/').map((p) => p.trim()).filter(Boolean));
      dados = { pergunta: texto(d.pergunta, 300), respostas, fixo: d.fixo === true };
      if (dados.pergunta.length < 8) return { erro: 'Escreva a pergunta.' };
      if (respostas.length < 2) return { erro: 'Ponha pelo menos 2 respostas na lista.' };
      break;
    }
    case 'ordem': {
      dados = { pergunta: texto(d.pergunta, 300), respostas: itens(d.respostas, 200), fonte: texto(d.fonte, 300) };
      if (dados.pergunta.length < 8) return { erro: 'Escreva o titulo da lista.' };
      if (dados.respostas.length < 10) return { erro: 'A lista em ordem precisa de pelo menos 10 itens.' };
      break;
    }
    case 'dicas': {
      dados = { resposta: texto(d.resposta, 60), dicas: itens(d.dicas, 3) };
      if (!dados.resposta) return { erro: 'Escreva a palavra.' };
      if (dados.dicas.length < 3) return { erro: 'Sao tres dicas, todas diferentes.' };
      break;
    }
    case 'palavra': {
      dados = { resposta: texto(d.resposta, 60) };
      if (!dados.resposta) return { erro: 'Escreva a palavra.' };
      break;
    }
    case 'musica': {
      dados = { musica: texto(d.musica, 120), artista: texto(d.artista, 120), link: texto(d.link, MAX_URL) };
      if (!dados.musica) return { erro: 'Escreva o nome da musica.' };
      if (!dados.artista) return { erro: 'Escreva quem canta.' };
      if (dados.link && !/^https:\/\//i.test(dados.link)) return { erro: 'O link precisa comecar com https://.' };
      break;
    }
    case 'coisas': {
      dados = { itens: itens(d.itens, 30) };
      if (!dados.itens.length) return { erro: 'Escreva pelo menos uma coisa.' };
      break;
    }
    case 'top': {
      dados = { pergunta: texto(d.pergunta, 120) };
      if (dados.pergunta.length < 6) return { erro: 'Escreva a pergunta de top 5.' };
      break;
    }
    default:
      return { erro: 'Formato desconhecido.' };
  }

  // Categoria: so nos modos que sorteiam do banco de perguntas.
  let categoria = null;
  if (regra.categoria) {
    categoria = categoriasValidas.has(bruta.categoria) ? bruta.categoria : null;
    if (!categoria) return { erro: 'Escolha a categoria.' };
  }

  // Imagem: so na pergunta normal dos modos que mostram imagem.
  let imagem = null;
  if (formato === 'normal' && regra.imagem) {
    const r = limparImagem(bruta.imagem);
    if (r.erro) return { erro: r.erro };
    imagem = r.imagem;
  }

  return {
    sugestao: {
      modo: bruta.modo,
      formato,
      categoria,
      dados,
      imagem,
      autor: texto(bruta.autor, 16) || null,
      obs: texto(bruta.obs, 300) || null
    }
  };
}

/* ------------------------------ Persistencia ------------------------------ */

/** Sem banco: tudo num arquivo, lido na hora (sao poucas e so o dono le). */
function lerArquivo() {
  try {
    const lista = JSON.parse(fs.readFileSync(ARQUIVO, 'utf8'));
    return Array.isArray(lista) ? lista : [];
  } catch (erro) {
    if (erro.code !== 'ENOENT') console.warn('Nao consegui ler as sugestoes:', erro.message);
    return [];
  }
}

function gravarArquivo(lista) {
  fs.mkdirSync(path.dirname(ARQUIVO), { recursive: true });
  fs.writeFileSync(ARQUIVO, JSON.stringify(lista), 'utf8');
}

const daLinha = (linha) => ({
  id: Number(linha.id),
  criadaEm: new Date(linha.criada_em).toISOString(),
  estado: linha.estado,
  modo: linha.modo,
  formato: linha.formato,
  categoria: linha.categoria,
  dados: linha.dados,
  imagem: linha.imagem,
  autor: linha.autor,
  obs: linha.obs
});

/** Grava uma sugestao ja validada. Devolve o id. */
async function guardar(sugestao) {
  if (banco.ativo()) {
    const { rows } = await banco.consultar(
      `INSERT INTO sugestoes (modo, formato, categoria, dados, imagem, autor, obs)
       VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7) RETURNING id`,
      [sugestao.modo, sugestao.formato, sugestao.categoria, JSON.stringify(sugestao.dados),
        sugestao.imagem, sugestao.autor, sugestao.obs]
    );
    return Number(rows[0].id);
  }
  const lista = lerArquivo();
  const id = lista.reduce((maior, s) => Math.max(maior, s.id), 0) + 1;
  lista.push({ id, criadaEm: new Date().toISOString(), estado: 'pendente', ...sugestao });
  gravarArquivo(lista);
  return id;
}

/** As sugestoes de um estado (ou todas), das mais novas para as mais velhas. */
async function listar(estado) {
  const filtro = ESTADOS.includes(estado) ? estado : null;
  if (banco.ativo()) {
    const { rows } = await banco.consultar(
      `SELECT * FROM sugestoes WHERE ($1::text IS NULL OR estado = $1) ORDER BY id DESC LIMIT 300`,
      [filtro]
    );
    return rows.map(daLinha);
  }
  return lerArquivo().filter((s) => !filtro || s.estado === filtro).reverse().slice(0, 300);
}

/** Quantas tem em cada estado. */
async function contagem() {
  const total = Object.fromEntries(ESTADOS.map((e) => [e, 0]));
  if (banco.ativo()) {
    const { rows } = await banco.consultar('SELECT estado, count(*)::int AS n FROM sugestoes GROUP BY estado');
    for (const { estado, n } of rows) total[estado] = n;
  } else {
    for (const s of lerArquivo()) total[s.estado] = (total[s.estado] || 0) + 1;
  }
  return total;
}

/** Aprova, recusa ou devolve para pendente. Devolve false se o id nao existe. */
async function decidir(id, estado) {
  if (!Number.isInteger(id) || !ESTADOS.includes(estado)) return false;
  if (banco.ativo()) {
    const { rowCount } = await banco.consultar(
      'UPDATE sugestoes SET estado = $2, decidida_em = now() WHERE id = $1', [id, estado]
    );
    return rowCount > 0;
  }
  const lista = lerArquivo();
  const alvo = lista.find((s) => s.id === id);
  if (!alvo) return false;
  alvo.estado = estado;
  alvo.decididaEm = new Date().toISOString();
  gravarArquivo(lista);
  return true;
}

/* ------------------------------ Limite de envio ------------------------------ */

// Quantas sugestoes uma rede manda por hora. Gente de verdade nao chega perto;
// um robo enchendo o banco de lixo para aqui.
const MAX_POR_HORA = 20;
const envios = new Map();   // origem -> horarios dos envios da ultima hora

function podeEnviar(origem, agora = Date.now()) {
  if (!origem) return true;
  const recentes = (envios.get(origem) || []).filter((t) => agora - t < 60 * 60 * 1000);
  if (recentes.length >= MAX_POR_HORA) {
    envios.set(origem, recentes);
    return false;
  }
  recentes.push(agora);
  envios.set(origem, recentes);
  return true;
}

module.exports = {
  FORMATOS, MODOS_SUGESTAO, ESTADOS, MAX_POR_HORA,
  validar, guardar, listar, contagem, decidir, podeEnviar
};
