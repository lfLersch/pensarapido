'use strict';

/* ============================================================
   PensaRápido — cliente
   ============================================================ */

const socket = io();

const METAS_SUGERIDAS = [60, 90, 120, 150, 200];

const estado = {
  config: null,         // vem de /api/config
  eu: null,             // jogador local
  sala: null,           // estado público da sala
  escolhas: {
    categorias: new Set(),
    subs: new Set(),
    modo: 'tempo',
    metaPontos: 120,
    segundosPorPergunta: 20,
    proporcaoMusica: 'livre', // musicas:outras perguntas ('livre', 'so-musica', '1-5'...)
    proporcaoImagem: 'livre', // imagem:texto das perguntas ('livre', 'so-imagem', '5-1'...)
    presencial: false,    // todos no mesmo lugar: o lider e a tela, os outros jogam pelo celular
    resposta: 'escrever', // Modo Tempo: 'escrever' no chat ou clicar numa das 'alternativas'
    segundosAlternativas: 0, // Alternativas: quantos segundos a pergunta fica sozinha antes delas
    faixa: { min: 0, max: 100 },  // Modo Tempo: a faixa de dificuldade das perguntas
    limiteMusica: 30,     // por quanto tempo a musica toca, no maximo
    fimPor: 'pontos',     // modos musicais: 'pontos' ou 'musicas'
    totalMusicas: 15,
    perguntasAteSorteio: 3,    // Bagunca: perguntas do Modo Tempo entre um sorteio e outro
    segundosSorteio: 6,        // Bagunca: quanto tempo a regra do modo sorteado fica na tela
    pausarModoNovo: false,     // Bagunca: parar o jogo na primeira vez que um modo sai
    modosBagunca: new Set()    // Bagunca: os modos que entram na roleta
  },
  musica: null,     // a musica da rodada: { inicio, limite, abriuEm, parada }
  acertou: false,
  necessarias: 1,   // Escalada: quantas respostas a rodada pede
  meusItens: [],    // Escalada: o que já respondi nesta rodada
  emRodada: false,
  placar: [],       // ultimo placar recebido
  carrossel: null,  // Carrossel: { voltas, msPorVez, ordem } da rodada
  letras: null,     // Carrossel alfabetizado: o quadro das 26 letras
  secreta: null,    // Pergunta secreta: { total, ordem, abertas } da rodada
  vivos: null,      // Carrossel: quem ainda nao saiu
  presente: null,   // Presente Grego: { equipes, aposta, ... } da rodada
  votei: false,     // votei para pular a rodada atual
  contagem: null,
  urgencia: null,
  pausado: false,   // o lider pausou o jogo
  editandoSala: false, // a tela de configuracao esta mudando as regras da sala atual
};

/* ----------------------------- Atalhos ----------------------------- */

const $ = (id) => document.getElementById(id);
const criar = (tag, classe) => {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  return el;
};

function mostrarTela(id) {
  const mudou = !$(id).classList.contains('ativa');
  document.querySelectorAll('.tela').forEach((t) => t.classList.toggle('ativa', t.id === id));
  // No celular a tela de jogo fica travada no tamanho da tela (ver "Celular").
  document.documentElement.classList.toggle('jogando', id === 'tela-jogo');
  if (id !== 'tela-jogo') document.documentElement.classList.remove('so-alternativas');
  sincronizarPresencial();
  // A rolagem e da pagina, nao da tela: sem isto a tela nova abria na altura
  // em que a anterior estava. So quando troca, para nao pular no meio da leitura.
  if (mudou) window.scrollTo(0, 0);
  // Voltou ao saguao: a lista de salas abertas atualiza na hora.
  if (id === 'tela-lobby') {
    carregarSalasAbertas();
    try { carregarCampeonatos(); } catch (_) { /* o campeonato.js ainda nao carregou */ }
  }
  // Fora da partida o microfone do chat desliga (na carga da pagina ele ainda nem existe).
  if (id !== 'tela-jogo') { try { pararDitado(); } catch (_) { /* ainda carregando */ } }
}

function avisar(idElemento, mensagem) {
  const el = $(idElemento);
  el.textContent = mensagem || '';
  if (mensagem) {
    el.animate(
      [{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'translateX(0)' }],
      { duration: 220, iterations: 1 }
    );
  }
}

function brindar(texto) {
  const el = criar('div', 'brinde');
  el.textContent = texto;
  $('brindes').appendChild(el);
  setTimeout(() => el.remove(), 2800);
}

const plural = (n, um, muitos) => `${n} ${n === 1 ? um : muitos}`;

/* =====================================================================
   1. SAGUÃO
   ===================================================================== */

// Chegou pelo QR code (ou pelo link) de uma sala: o saguao fica so com o
// essencial — nome e Entrar —, sem o convite de login no caminho.
const CODIGO_DO_LINK = (new URLSearchParams(location.search).get('sala') || '')
  .toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);

// O convite de um campeonato: abre direto a tela dele (ver campeonato.js). O
// codigo sai daqui quando a pessoa deixa a tela do campeonato.
const conviteDoCamp = {
  codigo: (new URLSearchParams(location.search).get('campeonato') || '')
    .toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4),
  esquecer() {
    if (!this.codigo) return;
    this.codigo = '';
    history.replaceState(null, '', location.pathname);
  }
};

const inputNickname = $('input-nickname');
const inputCodigo = $('input-codigo');

inputNickname.value = localStorage.getItem('pensarapido:nickname') || '';

/**
 * A sala em que eu estava, guardada no navegador.
 *
 * E o que permite voltar sozinho quando a conexao cai: a aba reabre, acha o
 * codigo aqui e entra de novo com o mesmo nickname — que e o que o servidor
 * usa para devolver os pontos.
 */
// Quem eu sou na sala. Nao e o id do socket: ele muda a cada reconexao, e o do
// jogador continua o mesmo.
const meuId = () => estado.eu?.id ?? socket.id;

const salaLembrada = {
  guardar: (codigo) => {
    localStorage.setItem('pensarapido:sala', codigo);
    // So desta aba: e o que faz a pagina recarregada voltar sozinha, sem que
    // uma aba nova tome o lugar da que esta jogando.
    try { sessionStorage.setItem('pensarapido:sala', codigo); } catch { /* sem armazenamento */ }
  },
  destaAba: () => { try { return sessionStorage.getItem('pensarapido:sala') || ''; } catch { return ''; } },
  ler: () => localStorage.getItem('pensarapido:sala') || '',
  esquecer: () => {
    localStorage.removeItem('pensarapido:sala');
    try { sessionStorage.removeItem('pensarapido:sala'); } catch { /* sem armazenamento */ }
  }
};

/**
 * A carteirinha desta aba — um numero qualquer, guardado no navegador.
 *
 * Serve para o servidor reconhecer a MESMA aba voltando. So o nickname nao
 * basta: logo depois de uma queda o socket velho ainda parece vivo (atras de
 * proxy a conexao vira long-polling, e a morte so e notada no ping timeout),
 * e sem a carteirinha a pessoa voltava como "Ana (2)", do zero.
 */
function carteirinha() {
  let id = localStorage.getItem('pensarapido:cliente');
  if (!id) {
    id = (crypto.randomUUID && crypto.randomUUID())
      || `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem('pensarapido:cliente', id);
  }
  return id;
}

function nicknameValido() {
  const nome = inputNickname.value.trim();
  if (nome.length < 2) {
    avisar('aviso-lobby', 'Digite um nickname com pelo menos 2 caracteres.');
    inputNickname.focus();
    return null;
  }
  localStorage.setItem('pensarapido:nickname', nome);
  return nome;
}

$('btn-abrir-criar').addEventListener('click', async () => {
  if (!nicknameValido()) return;
  avisar('aviso-lobby', '');
  $('painel-entrar').hidden = true;
  await atualizarConfigSeMudou();
  modoDaTelaConfig(false);
  mostrarTela('tela-config');
});

/**
 * A aba ficou aberta enquanto o servidor ganhou modos novos (um deploy): a
 * configuracao que ela carregou ao abrir ja nao e a do servidor, e a sala
 * criada dali sairia sem os modos novos — na Bagunca, sem eles na roleta.
 * Antes de mostrar a configuracao, confere de novo e remonta se mudou.
 */
async function atualizarConfigSeMudou() {
  try {
    const nova = await fetch('/api/config').then((r) => r.json());
    const assinatura = (c) => JSON.stringify([c.versao, (c.modos || []).map((m) => m.id), c.bagunca && c.bagunca.modos]);
    if (estado.config && assinatura(nova) !== assinatura(estado.config)) await carregarConfig();
  } catch { /* sem rede agora: segue com a que ja tinha */ }
}

$('btn-abrir-entrar').addEventListener('click', () => {
  const painel = $('painel-entrar');
  painel.hidden = !painel.hidden;
  avisar('aviso-lobby', '');
  if (!painel.hidden) inputCodigo.focus();
});

inputCodigo.addEventListener('input', () => {
  inputCodigo.value = inputCodigo.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
});

function entrarNaSala() {
  const nickname = nicknameValido();
  if (!nickname) return;

  const codigo = inputCodigo.value.trim();
  if (codigo.length !== 4) return avisar('aviso-lobby', 'O codigo da sala tem 4 caracteres.');

  socket.emit('sala:entrar', { nickname, codigo, cliente: carteirinha() }, (resposta) => {
    if (resposta.erro) return avisar('aviso-lobby', resposta.erro);
    avisar('aviso-lobby', '');
    estado.eu = resposta.eu;
    estado.sala = resposta.sala;
    salaLembrada.guardar(resposta.codigo);
    inputCodigo.value = '';
    window.tirarDestaqueDoQr?.();
    if (resposta.voltou) brindar('Voce voltou, com os pontos de antes');
    // Pode ser uma sala com a partida ja rolando: a tela certa depende do
    // estado dela, nao e sempre o saguao.
    abrirTelaDaSala(resposta.sala, resposta.reprise);
  });
}

$('btn-entrar').addEventListener('click', entrarNaSala);
inputCodigo.addEventListener('keydown', (e) => { if (e.key === 'Enter') entrarNaSala(); });
inputNickname.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !$('painel-entrar').hidden) entrarNaSala();
});

/* --------------------------- Salas abertas --------------------------- */

/**
 * As salas que ainda aceitam gente, para entrar sem precisar que alguém dite
 * o código. Atualiza sozinha enquanto o saguão está na tela.
 */
async function carregarSalasAbertas() {
  if (!$('tela-lobby').classList.contains('ativa')) return;

  let salas;
  try {
    const resposta = await fetch('/api/salas');
    salas = await resposta.json();
  } catch {
    return; // sem rede: fica a lista que já está na tela
  }

  const lista = $('salas-lista');
  lista.innerHTML = '';
  for (const sala of salas) {
    const item = criar('li', 'sala-aberta');
    // Sala com partida no ar tambem aparece: da para cair e voltar, e quem
    // chega no meio comeca a valer na proxima rodada.
    const quando = sala.estado === 'fim'
      ? ' · entre partidas'
      : sala.estado === 'lobby' ? '' : ' · partida rolando';
    item.innerHTML = `
      <span class="sala-aberta__lider">${sala.avatar} ${escapar(sala.lider)}</span>
      <span class="sala-aberta__modo">${sala.icone} ${escapar(sala.modo)}${
        sala.titulo ? ` · ${escapar(sala.titulo)}` : ''}${sala.alternativas ? ' · Alternativas' : ''} · ${sala.codigo}${quando}</span>
      <span class="sala-aberta__gente">${sala.jogadores}/${sala.max}</span>
      <button class="btn btn--secundario sala-aberta__entrar" type="button">Entrar</button>`;
    item.querySelector('button').addEventListener('click', () => {
      inputCodigo.value = sala.codigo;
      entrarNaSala();
    });
    lista.appendChild(item);
  }

  $('salas-vazio').hidden = salas.length > 0;
  $('salas-contagem').textContent = salas.length ? String(salas.length) : '';
}

carregarSalasAbertas();
setInterval(carregarSalasAbertas, 4000);

/* =====================================================================
   2. CONFIGURAÇÃO DA SALA
   ===================================================================== */

$('btn-voltar-lobby').addEventListener('click', () => {
  // Mudando as regras da sala: voltar desiste e devolve a tela da sala.
  if (estado.editandoSala) {
    modoDaTelaConfig(false);
    if (estado.sala) return abrirTelaDaSala(estado.sala);
  }
  mostrarTela('tela-lobby');
});

/* ---------------------------- Novidades ----------------------------- */

/* ---------------------------- Perfil e conquistas ---------------------------- */

$('btn-abrir-perfil').addEventListener('click', () => {
  mostrarTela('tela-perfil');
  socket.emit('perfil:ver', { cliente: carteirinha() }, (resposta) => {
    if (resposta?.perfil) renderizarPerfil(resposta.perfil);
    renderizarMinhasInsignias(resposta?.perfil?.insignias || []);
  });
  fetch('/api/melhores')
    .then((r) => r.json())
    .then((dados) => renderizarMelhores(dados.jogadores || []))
    .catch(() => renderizarMelhores([]));
});
$('btn-voltar-perfil').addEventListener('click', () => mostrarTela('tela-lobby'));

/* ---------------------------- Estatisticas ---------------------------- *
 *
 * Uma pagina de perguntas por vez, com os totais do recorte inteiro em cima.
 * Filtro novo pede a primeira pagina de novo; "Mostrar mais" pede a seguinte
 * e junta embaixo. O servidor nao manda as respostas.
 */

const abaEstatisticas = {
  pagina: 0,
  carregadas: 0,
  pedido: 0,      // so vale a resposta do ultimo pedido: a busca dispara varios
  espera: null,   // a busca espera a pessoa parar de digitar
  audio: null,
  tocando: null   // o botao do trecho que esta tocando
};

// Cada coluna ordena num sentido e, clicada de novo, no contrario.
const ORDENS_DA_COLUNA = {
  vezes: ['vezes', 'menos-vezes'],
  acerto: ['acerto', 'menos-acerto'],
  alternativas: ['alternativas', 'menos-alternativas'],
  rapidas: ['rapidas', 'lentas'],
  dificuldade: ['dificuldade', 'menos-dificuldade']
};
const ORDENS_CRESCENTES = new Set(['menos-vezes', 'menos-acerto', 'menos-alternativas', 'rapidas', 'menos-dificuldade']);

const milhar = (n) => Number(n || 0).toLocaleString('pt-BR');
const emSegundos = (ms) => (ms === null || ms === undefined ? '—'
  : `${(ms / 1000).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`);

$('btn-abrir-estatisticas').addEventListener('click', () => {
  montarCategoriasDaAba();
  mostrarTela('tela-estatisticas');
  carregarEstatisticas();
});
$('btn-voltar-estatisticas').addEventListener('click', () => {
  pararTrecho();
  mostrarTela('tela-lobby');
});

$('est-busca').addEventListener('input', () => {
  clearTimeout(abaEstatisticas.espera);
  abaEstatisticas.espera = setTimeout(carregarEstatisticas, 250);
});
$('est-busca').addEventListener('keydown', (e) => {
  if (e.key !== 'Enter') return;
  clearTimeout(abaEstatisticas.espera);
  e.target.blur(); // no celular, fecha o teclado para mostrar a lista
  carregarEstatisticas();
});
for (const id of ['est-categoria', 'est-ordem', 'est-feitas']) {
  $(id).addEventListener('change', () => carregarEstatisticas());
}
$('est-mais').addEventListener('click', () => carregarEstatisticas({ mais: true }));

for (const botao of document.querySelectorAll('#est-tabela th[data-ordem] button')) {
  botao.addEventListener('click', () => {
    const [primeira, segunda] = ORDENS_DA_COLUNA[botao.parentElement.dataset.ordem];
    $('est-ordem').value = $('est-ordem').value === primeira ? segunda : primeira;
    carregarEstatisticas();
  });
}

/** As categorias e as partes delas, uma vez so (a configuracao nao muda). */
function montarCategoriasDaAba() {
  const select = $('est-categoria');
  if (select.options.length > 1 || !estado.config) return;
  for (const c of estado.config.categorias) {
    select.add(new Option(`${c.icone} ${c.nome}`, c.id));
    for (const s of c.subs || []) {
      select.add(new Option(`   ${s.icone} ${s.nome}`, `${c.id}:${s.id}`));
    }
  }
}

async function carregarEstatisticas({ mais = false } = {}) {
  const aba = abaEstatisticas;
  const pedido = ++aba.pedido;
  const pagina = mais ? aba.pagina + 1 : 0;

  const [categoria, sub] = $('est-categoria').value.split(':');
  const busca = $('est-busca').value.trim();
  const params = new URLSearchParams({ ordem: $('est-ordem').value, pagina: String(pagina) });
  if (categoria) params.set('categoria', categoria);
  if (sub) params.set('sub', sub);
  if (busca) params.set('busca', busca);
  if ($('est-feitas').checked) params.set('feitas', '1');

  marcarOrdemNaTabela();
  $('est-mais').disabled = true;
  $('est-tabela').setAttribute('aria-busy', 'true');

  let dados;
  try {
    const resposta = await fetch(`/api/estatisticas?${params}`);
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    dados = await resposta.json();
  } catch {
    if (pedido !== aba.pedido) return;
    $('est-tabela').removeAttribute('aria-busy');
    $('est-mais').disabled = false;
    if (mais) brindar('Nao deu para carregar mais agora. Tente de novo.');
    else mostrarVazioDaAba('Nao deu para carregar as estatisticas agora. Tente de novo daqui a pouco.');
    return;
  }
  if (pedido !== aba.pedido) return; // chegou depois de um pedido mais novo

  $('est-tabela').removeAttribute('aria-busy');
  aba.pagina = pagina;
  const corpo = $('est-linhas');
  if (!mais) {
    pararTrecho();
    corpo.innerHTML = '';
    aba.carregadas = 0;
    desenharResumoDaAba(dados.resumo);
  }
  for (const linha of dados.linhas) corpo.appendChild(linhaDaAba(linha));
  aba.carregadas += dados.linhas.length;

  const vazio = dados.total === 0;
  $('est-tabela').hidden = vazio;
  if (vazio) {
    mostrarVazioDaAba($('est-feitas').checked
      ? 'Nenhuma pergunta deste recorte caiu ainda.'
      : 'Nenhuma pergunta com esse texto nesta categoria.');
  } else {
    $('est-vazio').hidden = true;
  }
  $('est-contagem').textContent = vazio ? '' : `Mostrando ${milhar(aba.carregadas)} de ${milhar(dados.total)} perguntas`;

  const faltam = dados.total - aba.carregadas;
  $('est-mais').hidden = faltam <= 0;
  $('est-mais').disabled = false;
  $('est-mais').textContent = `Mostrar mais ${milhar(Math.min(faltam, dados.tamanho))}`;
}

function mostrarVazioDaAba(texto) {
  $('est-tabela').hidden = true;
  $('est-contagem').textContent = '';
  $('est-mais').hidden = true;
  $('est-vazio').textContent = texto;
  $('est-vazio').hidden = false;
}

/** O cabecalho da coluna em uso fica marcado, com o sentido para o leitor de tela. */
function marcarOrdemNaTabela() {
  const ordem = $('est-ordem').value;
  for (const th of document.querySelectorAll('#est-tabela th[data-ordem]')) {
    const ativa = ORDENS_DA_COLUNA[th.dataset.ordem].includes(ordem);
    th.classList.toggle('est-ordenada', ativa);
    th.classList.toggle('est-ordenada--crescente', ativa && ORDENS_CRESCENTES.has(ordem));
    if (ativa) th.setAttribute('aria-sort', ORDENS_CRESCENTES.has(ordem) ? 'ascending' : 'descending');
    else th.removeAttribute('aria-sort');
  }
}

function desenharResumoDaAba(r) {
  const numeros = [
    [milhar(r.feitas), `de ${milhar(r.perguntas)} perguntas ja cairam`],
    [milhar(r.vezes), 'vezes que elas cairam'],
    [r.acerto === null ? '—' : `${r.acerto}%`,
      r.respostas ? `de acerto, em ${milhar(r.respostas)} respostas` : 'de acerto'],
    [emSegundos(r.tempoMedioMs), 'tempo medio do acerto']
  ];
  $('est-resumo').innerHTML = numeros.map(([valor, rotulo]) => `
    <div class="perfil-numero">
      <span class="perfil-numero__valor">${valor}</span>
      <span class="perfil-numero__rotulo">${rotulo}</span>
    </div>`).join('');
}

function linhaDaAba(l) {
  const tr = criar('tr', 'est-linha' + (l.vezes ? '' : ' est-linha--nunca'));
  const c = categoriaDe(l.categoria);
  const sub = l.sub && (c.subs || []).find((s) => s.id === l.sub);
  const nivel = (estado.config?.niveis || []).find((n) => n.nome === l.nivel);

  const celulaDeAcerto = (porcento, acertos, respostas) => (porcento === null ? '<span class="est-sem">—</span>' : `
    <span class="est-acerto">
      <span class="est-barra" aria-hidden="true"><span style="width:${porcento}%"></span></span>
      <span>${porcento}%</span>
    </span>
    <span class="est-detalhe">${milhar(acertos)} de ${milhar(respostas)}</span>`);

  tr.innerHTML = `
    <td class="est-col-pergunta">
      <div class="est-pergunta">
        <div class="est-pergunta__textos">
          <span class="est-pergunta__texto">${escapar(l.pergunta)}</span>
          <span class="est-pergunta__onde">${c.icone} ${escapar(c.nome)}${
            sub ? ` · ${sub.icone} ${escapar(sub.nome)}` : ''}</span>
        </div>
      </div>
    </td>
    <td class="est-num" data-rotulo="Vezes">${l.vezes ? milhar(l.vezes) : '<span class="est-sem">0</span>'}</td>
    <td class="est-num" data-rotulo="Acerto">${celulaDeAcerto(l.acerto, l.acertos, l.respostas)}</td>
    <td class="est-num" data-rotulo="Tempo">${l.tempoMedioMs === null
      ? '<span class="est-sem">—</span>' : emSegundos(l.tempoMedioMs)}</td>
    <td class="est-num" data-rotulo="Alternativas">${
      celulaDeAcerto(l.acertoAlternativas, l.alternativas?.acertos, l.alternativas?.respostas)}</td>
    <td class="est-num" data-rotulo="Dificuldade">
      <span class="est-nivel"><i style="background:${nivel ? nivel.cor : 'var(--texto-fraco)'}"></i>${Math.round(l.dificuldade)}</span>
      <span class="est-detalhe">${escapar(l.nivel)}</span>
    </td>`;

  // A imagem e o audio sao o que separa "Que pais e este?" de outro igual.
  const pergunta = tr.querySelector('.est-pergunta');
  if (l.imagem) {
    const img = criar('img', 'est-miniatura');
    img.src = l.imagem;
    img.alt = '';
    img.loading = 'lazy';
    img.decoding = 'async';
    img.addEventListener('error', () => img.remove());
    pergunta.prepend(img);
  } else if (l.audio) {
    const botao = criar('button', 'est-trecho');
    botao.type = 'button';
    botao.textContent = '▶\uFE0E';
    botao.setAttribute('aria-label', 'Ouvir o trecho');
    botao.addEventListener('click', () => tocarTrecho(botao, l.audio));
    pergunta.prepend(botao);
  }
  return tr;
}

function tocarTrecho(botao, url) {
  const aba = abaEstatisticas;
  if (aba.tocando === botao) { pararTrecho(); return; }
  pararTrecho();
  aba.audio = aba.audio || new Audio();
  aplicarVolume(aba.audio);
  aba.audio.src = url;
  aba.audio.onended = pararTrecho;
  // O arquivo e a musica inteira: aqui toca 30s a partir de um terco dela,
  // que costuma ja ter passado da introducao.
  aba.audio.onloadedmetadata = () => {
    const inicio = (aba.audio.duration || 0) / 3;
    aba.audio.currentTime = inicio;
    aba.audio.ontimeupdate = () => { if (aba.audio.currentTime >= inicio + 30) pararTrecho(); };
  };
  // Trocar de trecho no meio interrompe o play anterior: so desmarca se
  // ainda for este que esta tocando.
  aba.audio.play().catch(() => { if (aba.tocando === botao) pararTrecho(); });
  aba.tocando = botao;
  botao.textContent = '■';
  botao.setAttribute('aria-label', 'Parar o trecho');
  botao.classList.add('est-trecho--tocando');
}

function pararTrecho() {
  const aba = abaEstatisticas;
  if (aba.audio) aba.audio.pause();
  if (aba.tocando) {
    aba.tocando.textContent = '▶\uFE0E';
    aba.tocando.setAttribute('aria-label', 'Ouvir o trecho');
    aba.tocando.classList.remove('est-trecho--tocando');
  }
  aba.tocando = null;
}

/**
 * Login com Google, opcional.
 *
 * O botao oficial do Google entrega um bilhete assinado; quem confere e o
 * servidor. Sem `googleClientId` na configuracao o login esta desligado e a
 * area nem aparece.
 */
let googlePronto = null;

function carregarGoogle() {
  if (!googlePronto) {
    googlePronto = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = () => {
        google.accounts.id.initialize({
          client_id: estado.config.googleClientId,
          callback: entrarComGoogle
        });
        resolve();
      };
      script.onerror = () => {
        googlePronto = null;
        reject(new Error('sem Google'));
      };
      document.head.appendChild(script);
    });
  }
  return googlePronto;
}

/**
 * O convite do saguao: oferece o login logo de cara, mas "Agora nao" some
 * com ele de vez neste navegador. Quem ja esta com a conta ligada nem ve.
 */
const SEM_LOGIN = 'pensarapido:semLogin';

function lerSemLogin() {
  try { return localStorage.getItem(SEM_LOGIN) === '1'; } catch { return false; }
}

function mostrarConviteDeLogin() {
  const convite = $('convite-login');
  convite.hidden = true;
  if (!estado.config?.googleClientId || lerSemLogin() || CODIGO_DO_LINK) return;

  socket.emit('perfil:ver', { cliente: carteirinha() }, (resposta) => {
    if (resposta?.perfil?.conta) return;
    carregarGoogle()
      .then(() => {
        const lugar = $('convite-google');
        lugar.innerHTML = '';
        google.accounts.id.renderButton(lugar, {
          theme: 'filled_black', text: 'signin_with', shape: 'pill', locale: 'pt-BR'
        });
        convite.hidden = false;
      })
      .catch(() => {});
  });
}

$('btn-convite-agora-nao').addEventListener('click', () => {
  $('convite-login').hidden = true;
  try { localStorage.setItem(SEM_LOGIN, '1'); } catch { /* sem armazenamento: o convite volta na proxima */ }
});

function entrarComGoogle({ credential }) {
  socket.emit('conta:entrar', { credencial: credential, cliente: carteirinha() }, (resposta) => {
    if (resposta?.erro) return brindar(resposta.erro);
    $('convite-login').hidden = true;
    renderizarPerfil(resposta.perfil);
    carregarFiltros();
    brindar('Conta ligada: seu perfil agora vale em qualquer aparelho.');
    for (const c of resposta.conquistas || []) brindar(`${c.icone} Conquista: ${c.nome}`);
    // Se foi o dono entrando pela tela do Competitivo, ja libera o criar.
    if ($('tela-competitivo').classList.contains('ativa')) conferirSePossoCriar();
  });
}

$('btn-conta-sair').addEventListener('click', () => {
  socket.emit('conta:sair', { cliente: carteirinha() }, (resposta) => {
    if (window.google?.accounts?.id) google.accounts.id.disableAutoSelect();
    if (resposta?.perfil) renderizarPerfil(resposta.perfil);
    carregarFiltros();
  });
});

function renderizarConta(perfil) {
  const area = $('perfil-conta');
  area.hidden = !estado.config?.googleClientId;
  if (area.hidden) return;

  const ligada = Boolean(perfil.conta);
  $('conta-texto').textContent = ligada
    ? `Conectado com o Google${perfil.conta.nome ? ` como ${perfil.conta.nome}` : ''}. Seu perfil vale em qualquer aparelho.`
    : 'Entre com o Google para levar seu perfil e suas conquistas para qualquer aparelho. O que voce ja jogou aqui vai junto.';
  $('btn-conta-sair').hidden = !ligada;

  const botao = $('conta-google');
  botao.hidden = ligada;
  botao.innerHTML = '';
  if (!ligada) {
    carregarGoogle()
      .then(() => google.accounts.id.renderButton(botao, {
        theme: 'filled_black', text: 'signin_with', shape: 'pill', locale: 'pt-BR'
      }))
      .catch(() => { $('conta-texto').textContent = 'O login com Google nao carregou. Confira a internet.'; });
  }
}

function renderizarPerfil(perfil) {
  renderizarConta(perfil);
  const numeros = [
    ['Partidas', perfil.partidas],
    ['Vitorias', perfil.vitorias],
    ['Acertos', perfil.acertos],
    ['Maior sequencia', perfil.maiorSequencia]
  ];
  $('perfil-numeros').innerHTML = numeros.map(([rotulo, valor]) => `
    <div class="perfil-numero">
      <span class="perfil-numero__valor">${valor}</span>
      <span class="perfil-numero__rotulo">${rotulo}</span>
    </div>`).join('');

  renderizarPainel(perfil);
  renderizarMedalhas(perfil.medalhas || []);

  const feitas = perfil.conquistas.filter((c) => c.quando).length;
  $('perfil-contagem').textContent = `${feitas}/${perfil.conquistas.length}`;
  // As que ainda nao sairam sao secretas: o servidor nem manda nome ou regra.
  $('perfil-conquistas').innerHTML = perfil.conquistas.map((c) => (c.secreta
    ? `
    <li class="conquista conquista--secreta">
      <span class="conquista__icone">🔒</span>
      <span class="conquista__nome">???</span>
      <span class="conquista__descricao">Conquista secreta</span>
    </li>`
    : `
    <li class="conquista conquista--feita" title="Desde ${new Date(c.quando).toLocaleDateString('pt-BR')}">
      <span class="conquista__icone">${c.icone}</span>
      <span class="conquista__nome">${escapar(c.nome)}</span>
      <span class="conquista__descricao">${escapar(c.descricao)}</span>
    </li>`)).join('');
}

/** O nome que cada tema de campeonato tem nas imagens de /img/copa. */
const ARTE_DO_TEMA = { classico: 'classica', anonovo: 'anonovo', natal: 'natal', verao: 'verao' };
const arteDoTema = (tema) => ARTE_DO_TEMA[tema] || ARTE_DO_TEMA.classico;

/** As medalhas do podio dos campeonatos, da mais nova para a mais velha. */
function renderizarMedalhas(medalhas) {
  $('perfil-medalhas-bloco').hidden = !medalhas.length;
  const ouros = medalhas.filter((m) => m.posicao === 1).length;
  $('perfil-medalhas-contagem').textContent = medalhas.length
    ? `${medalhas.length}${ouros ? ` · ${ouros} de ouro` : ''}` : '';
  const metal = { 1: 'Ouro', 2: 'Prata', 3: 'Bronze' };
  $('perfil-medalhas').innerHTML = medalhas.map((m) => {
    const arte = arteDoTema(m.tema);
    const data = new Date(m.quando).toLocaleDateString('pt-BR');
    return `
    <li class="perfil-medalha perfil-medalha--${m.posicao} perfil-medalha--${arte}" title="${escapar(m.nome)} · ${data}">
      <img class="perfil-medalha__img" src="/img/copa/medalha-${arte}-${m.posicao}.svg" alt="" />
      <span class="perfil-medalha__lugar">${metal[m.posicao] || ''} · ${m.posicao}º lugar</span>
      <span class="perfil-medalha__nome">${escapar(m.nome)}</span>
      <span class="perfil-medalha__data">${m.tipo === 'tradicional' ? 'Tradicional' : 'Copa'}${
        m.inscritos ? ` · ${m.inscritos} jogadores` : ''} · ${data}</span>
    </li>`;
  }).join('');
}

/* ---------------------------- Painel de desempenho ---------------------------- *
 *
 * O painel mostra um recorte por vez: "Geral" (todas as perguntas) ou uma
 * categoria. Os chips de cima escolhem o recorte, e tudo embaixo (nota,
 * evolucao, acerto por dificuldade) se redesenha para ele. Os graficos sao
 * SVG na mao, medidos na largura da tela, com o valor no hover e no teclado
 * e uma tabela com os mesmos numeros para quem nao enxerga o grafico.
 */

const painelDesempenho = { perfil: null, recorte: 'geral' };
const SVG = 'http://www.w3.org/2000/svg';

function noSvg(tag, atributos = {}, pai = null) {
  const no = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(atributos)) no.setAttribute(k, v);
  if (pai) pai.appendChild(no);
  return no;
}

function categoriaDe(id) {
  return (estado.config?.categorias || []).find((c) => c.id === id)
    || (estado.config?.estilos || []).find((c) => c.id === id)
    || (estado.config?.insignias || []).find((c) => c.id === id)
    || { id, nome: id, icone: '❓', cor: 'var(--primaria)' };
}

function renderizarPainel(perfil) {
  painelDesempenho.perfil = perfil;
  const existe = painelDesempenho.recorte === 'geral' || (perfil.desempenho || []).some((l) => l.id === painelDesempenho.recorte);
  if (!existe) painelDesempenho.recorte = 'geral';
  desenharFiltro();
  desenharRecorte();
  renderizarDesempenho(perfil.desempenho || [], perfil.destaques || {});
}

function escolherRecorte(id) {
  painelDesempenho.recorte = id;
  desenharFiltro();
  desenharRecorte();
}

function desenharFiltro() {
  const filtro = $('painel-filtro');
  filtro.innerHTML = '';
  const opcoes = [{ id: 'geral', rotulo: '🧠 Geral' },
    ...(painelDesempenho.perfil.desempenho || []).map((l) => {
      const c = categoriaDe(l.id);
      return { id: l.id, rotulo: `${c.icone} ${c.nome}` };
    })];
  for (const opcao of opcoes) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'subchip' + (opcao.id === painelDesempenho.recorte ? ' marcada' : '');
    chip.setAttribute('role', 'tab');
    chip.setAttribute('aria-selected', String(opcao.id === painelDesempenho.recorte));
    chip.textContent = opcao.rotulo;
    chip.addEventListener('click', () => escolherRecorte(opcao.id));
    filtro.appendChild(chip);
  }
}

/** A ficha do recorte escolhido: a geral, ou a de uma categoria. */
function fichaDoRecorte() {
  const p = painelDesempenho.perfil;
  if (painelDesempenho.recorte === 'geral') return { ...p.geral, titulo: 'Nota geral' };
  const l = p.desempenho.find((d) => d.id === painelDesempenho.recorte);
  return { ...l, titulo: `Nota em ${categoriaDe(l.id).nome}` };
}

function desenharRecorte() {
  const alvo = $('painel');
  const f = fichaDoRecorte();
  alvo.innerHTML = '';

  if (!f.rodadas) {
    alvo.innerHTML = '<p class="painel__vazio">Jogue uma partida no Modo Tempo ou na Escalada: a partir da primeira rodada o painel ganha sua nota, e a cada partida um ponto na evolucao.</p>';
    return;
  }

  // Cabecalho: a nota em destaque e tres numeros ao lado.
  const topo = document.createElement('div');
  topo.className = 'painel__topo';
  const variacao = Number.isFinite(f.variacao) && f.variacao !== 0
    ? `<span class="painel__variacao painel__variacao--${f.variacao > 0 ? 'sobe' : 'desce'}">${f.variacao > 0 ? '▲' : '▼'} ${Math.abs(Math.round(f.variacao))} na ultima partida</span>`
    : '';
  topo.innerHTML = `
    <div class="painel__nota">
      <span class="painel__rotulo"></span>
      <span class="painel__valor">${f.nota}</span>
      ${f.provisoria ? `<span class="painel__provisoria">provisoria · ${f.rodadas} de 5 rodadas</span>` : variacao}
      <span class="painel__sub">Meio a meio em perguntas de dificuldade ${f.nota} (${f.nivel})</span>
    </div>
    <div class="painel__kpis">
      <div class="kpi"><span class="kpi__valor">${f.aproveitamento}%</span><span class="kpi__texto"><span class="kpi__rotulo">Aproveitamento</span><span class="kpi__detalhe">${f.acertos} acertos em ${f.rodadas}</span></span></div>
      <div class="kpi"><span class="kpi__valor">${f.rodadas}</span><span class="kpi__texto"><span class="kpi__rotulo">Rodadas medidas</span><span class="kpi__detalhe">no Modo Tempo e na Escalada</span></span></div>
      <div class="kpi"><span class="kpi__valor">${f.dificuldadeMedia}</span><span class="kpi__texto"><span class="kpi__rotulo">Dificuldade media</span><span class="kpi__detalhe">das perguntas que voce pegou</span></span></div>
    </div>`;
  topo.querySelector('.painel__rotulo').textContent = f.titulo;
  alvo.appendChild(topo);

  const evolucao = cartaoDeGrafico(alvo, 'Evolucao da nota', 'Um ponto por partida, das ultimas 30.');
  desenharEvolucao(evolucao, f.historico || []);

  const niveis = cartaoDeGrafico(alvo, 'Acerto por dificuldade', 'A barra e quanto voce acertou em cada faixa; o traco, quanto a sua nota esperava.');
  desenharNiveis(niveis, f.porNivel || []);

  alvo.appendChild(tabelaDoRecorte(f));
}

function cartaoDeGrafico(alvo, titulo, descricao) {
  const cartao = document.createElement('div');
  cartao.className = 'painel__grafico';
  const h = document.createElement('h4');
  h.className = 'painel__titulo';
  h.textContent = titulo;
  const p = document.createElement('p');
  p.className = 'painel__descricao';
  p.textContent = descricao;
  const area = document.createElement('div');
  area.className = 'grafico';
  cartao.append(h, p, area);
  alvo.appendChild(cartao);
  return area;
}

/** A dica que segue o mouse (ou o foco): valor forte em cima, o rotulo embaixo. */
function dicaDo(area) {
  let dica = area.querySelector('.grafico__dica');
  if (!dica) {
    dica = document.createElement('div');
    dica.className = 'grafico__dica';
    dica.hidden = true;
    area.appendChild(dica);
  }
  return {
    mostrar(x, y, linhas) {
      dica.innerHTML = '';
      linhas.forEach(([valor, rotulo]) => {
        const linha = document.createElement('div');
        const forte = document.createElement('strong');
        forte.textContent = valor;
        const fraco = document.createElement('span');
        fraco.textContent = rotulo;
        linha.append(forte, fraco);
        dica.appendChild(linha);
      });
      dica.hidden = false;
      const largura = area.clientWidth;
      const w = dica.offsetWidth;
      dica.style.left = `${Math.min(Math.max(0, x - w / 2), Math.max(0, largura - w))}px`;
      dica.style.top = `${Math.max(0, y - dica.offsetHeight - 10)}px`;
    },
    esconder() { dica.hidden = true; }
  };
}

const dataCurta = (ms) => new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });

/** Linha da nota, partida a partida, com a mira que acha o ponto mais perto. */
function desenharEvolucao(area, pontos) {
  if (pontos.length < 2) {
    area.innerHTML = `<p class="painel__vazio">${pontos.length
      ? `Uma partida ate aqui, com nota ${pontos[0].nota}. A linha aparece a partir da segunda.`
      : 'A evolucao aparece quando voce terminar uma partida.'}</p>`;
    return;
  }
  const largura = Math.max(260, area.clientWidth || 320);
  const altura = 190;
  const m = { cima: 14, baixo: 24, esq: 30, dir: 34 };
  const x = (i) => m.esq + (i * (largura - m.esq - m.dir)) / (pontos.length - 1);
  const y = (v) => m.cima + ((100 - v) * (altura - m.cima - m.baixo)) / 100;

  const svg = noSvg('svg', {
    width: largura, height: altura, viewBox: `0 0 ${largura} ${altura}`, class: 'grafico__svg',
    tabindex: 0, role: 'img',
    'aria-label': `Evolucao da nota: de ${pontos[0].nota} para ${pontos[pontos.length - 1].nota} em ${pontos.length} partidas. Use as setas para ver cada partida.`
  });

  for (const v of [0, 25, 50, 75, 100]) {
    noSvg('line', { x1: m.esq, x2: largura - m.dir, y1: y(v), y2: y(v), class: v === 0 ? 'grafico__base' : 'grafico__grade' }, svg);
    noSvg('text', { x: m.esq - 8, y: y(v) + 4, class: 'grafico__eixo', 'text-anchor': 'end' }, svg).textContent = v;
  }
  noSvg('text', { x: m.esq, y: altura - 6, class: 'grafico__eixo' }, svg).textContent = dataCurta(pontos[0].quando);
  noSvg('text', { x: largura - m.dir, y: altura - 6, class: 'grafico__eixo', 'text-anchor': 'end' }, svg)
    .textContent = dataCurta(pontos[pontos.length - 1].quando);

  const caminho = pontos.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.nota).toFixed(1)}`).join(' ');
  noSvg('path', { d: `${caminho} L${x(pontos.length - 1)},${y(0)} L${x(0)},${y(0)} Z`, class: 'grafico__area' }, svg);
  noSvg('path', { d: caminho, class: 'grafico__linha' }, svg);

  const ultimo = pontos.length - 1;
  noSvg('circle', { cx: x(ultimo), cy: y(pontos[ultimo].nota), r: 4, class: 'grafico__ponto' }, svg);
  noSvg('text', { x: x(ultimo) + 9, y: y(pontos[ultimo].nota) + 4, class: 'grafico__valor' }, svg).textContent = pontos[ultimo].nota;

  const mira = noSvg('line', { y1: m.cima, y2: y(0), class: 'grafico__mira', visibility: 'hidden' }, svg);
  const foco = noSvg('circle', { r: 4, class: 'grafico__ponto', visibility: 'hidden' }, svg);
  area.appendChild(svg);
  const dica = dicaDo(area);

  let atual = null;
  const marcar = (i) => {
    atual = i;
    const p = pontos[i];
    mira.setAttribute('x1', x(i));
    mira.setAttribute('x2', x(i));
    foco.setAttribute('cx', x(i));
    foco.setAttribute('cy', y(p.nota));
    mira.setAttribute('visibility', 'visible');
    foco.setAttribute('visibility', 'visible');
    const anterior = i ? p.nota - pontos[i - 1].nota : null;
    const mudou = anterior === null ? 'primeira partida do grafico'
      : `${anterior > 0 ? '+' : ''}${anterior} desde a partida anterior`;
    dica.mostrar(x(i), y(p.nota), [[`Nota ${p.nota}`, `${dataCurta(p.quando)} · ${mudou}`]]);
  };
  const soltar = () => {
    atual = null;
    mira.setAttribute('visibility', 'hidden');
    foco.setAttribute('visibility', 'hidden');
    dica.esconder();
  };
  svg.addEventListener('pointermove', (e) => {
    const caixa = svg.getBoundingClientRect();
    const px = e.clientX - caixa.left;
    const passo = (largura - m.esq - m.dir) / (pontos.length - 1);
    marcar(Math.min(ultimo, Math.max(0, Math.round((px - m.esq) / passo))));
  });
  svg.addEventListener('pointerleave', soltar);
  svg.addEventListener('blur', soltar);
  svg.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    const i = atual === null ? ultimo : atual + (e.key === 'ArrowRight' ? 1 : -1);
    marcar(Math.min(ultimo, Math.max(0, i)));
  });
}

/** Uma coluna por faixa de dificuldade: a barra e o acerto, o traco e o esperado. */
function desenharNiveis(area, faixas) {
  const legenda = document.createElement('div');
  legenda.className = 'grafico__legenda';
  legenda.innerHTML = '<span><i class="chave chave--barra"></i>Seu acerto</span><span><i class="chave chave--traco"></i>Esperado pela sua nota</span>';
  area.appendChild(legenda);

  const largura = Math.max(260, area.clientWidth || 320);
  const altura = 200;
  const m = { cima: 22, baixo: 40, esq: 30, dir: 8 };
  const faixa = (largura - m.esq - m.dir) / faixas.length;
  const y = (v) => m.cima + ((100 - v) * (altura - m.cima - m.baixo)) / 100;
  const BARRA = 24;

  const svg = noSvg('svg', {
    width: largura, height: altura, viewBox: `0 0 ${largura} ${altura}`, class: 'grafico__svg', role: 'img',
    'aria-label': 'Acerto por faixa de dificuldade: ' + faixas.map((f) => f.rodadas
      ? `${f.nivel} ${f.aproveitamento}% (esperado ${f.esperado}%)` : `${f.nivel} sem rodadas`).join(', ')
  });
  for (const v of [0, 25, 50, 75, 100]) {
    noSvg('line', { x1: m.esq, x2: largura - m.dir, y1: y(v), y2: y(v), class: v === 0 ? 'grafico__base' : 'grafico__grade' }, svg);
    noSvg('text', { x: m.esq - 8, y: y(v) + 4, class: 'grafico__eixo', 'text-anchor': 'end' }, svg).textContent = `${v}%`;
  }
  area.appendChild(svg);
  const dica = dicaDo(area);

  faixas.forEach((f, i) => {
    const centro = m.esq + faixa * i + faixa / 2;
    noSvg('text', { x: centro, y: altura - 22, class: 'grafico__rotulo', 'text-anchor': 'middle' }, svg).textContent = f.nivel;
    // Na tela estreita a faixa nao tem lugar para "rodadas" escrito: fica o numero.
    const cabe = faixa >= 84;
    noSvg('text', { x: centro, y: altura - 8, class: 'grafico__eixo', 'text-anchor': 'middle' }, svg)
      .textContent = cabe ? (f.rodadas ? plural(f.rodadas, 'rodada', 'rodadas') : 'nenhuma') : String(f.rodadas);
    if (!f.rodadas) return;

    // Barra com a ponta de cima arredondada e a base reta, no chao do grafico.
    const topo = y(f.aproveitamento);
    const base = y(0);
    const r = Math.min(4, (base - topo) / 2);
    const esq = centro - BARRA / 2;
    const dir = centro + BARRA / 2;
    const grupo = noSvg('g', { class: 'grafico__coluna', tabindex: 0 }, svg);
    noSvg('rect', { x: m.esq + faixa * i, y: m.cima, width: faixa, height: base - m.cima, class: 'grafico__alvo' }, grupo);
    if (base - topo > 0.5) {
      noSvg('path', {
        d: `M${esq},${base} L${esq},${topo + r} Q${esq},${topo} ${esq + r},${topo} L${dir - r},${topo} Q${dir},${topo} ${dir},${topo + r} L${dir},${base} Z`,
        class: 'grafico__barra'
      }, grupo);
    }
    // O valor vai acima da barra e do traco, o que estiver mais alto: assim o traco nunca corta o numero.
    const acima = Number.isFinite(f.esperado) ? Math.min(topo, y(f.esperado)) : topo;
    noSvg('text', { x: centro, y: acima - 7, class: 'grafico__valor', 'text-anchor': 'middle' }, grupo).textContent = `${f.aproveitamento}%`;
    if (Number.isFinite(f.esperado)) {
      noSvg('line', { x1: centro - 18, x2: centro + 18, y1: y(f.esperado), y2: y(f.esperado), class: 'grafico__esperado' }, grupo);
    }

    const mostrar = () => {
      const diferenca = f.aproveitamento - f.esperado;
      const leitura = Math.abs(diferenca) < 5 ? 'dentro do esperado'
        : diferenca > 0 ? `${diferenca} pontos acima do esperado` : `${-diferenca} pontos abaixo do esperado`;
      dica.mostrar(centro, topo, [
        [`${f.aproveitamento}% de acerto`, `${f.nivel} · ${f.acertos} de ${f.rodadas}`],
        [`${f.esperado}% esperado`, leitura]
      ]);
    };
    grupo.addEventListener('pointerenter', mostrar);
    grupo.addEventListener('focus', mostrar);
    grupo.addEventListener('pointerleave', () => dica.esconder());
    grupo.addEventListener('blur', () => dica.esconder());
  });
}

/** Os mesmos numeros dos graficos, em tabela, para ler sem o grafico. */
function tabelaDoRecorte(f) {
  const detalhes = document.createElement('details');
  detalhes.className = 'painel__tabela';
  const resumo = document.createElement('summary');
  resumo.textContent = 'Ver os numeros em tabela';
  detalhes.appendChild(resumo);

  const tabela = (cabecalho, linhas) => {
    const t = document.createElement('table');
    const tr = t.createTHead().insertRow();
    for (const c of cabecalho) {
      const th = document.createElement('th');
      th.textContent = c;
      tr.appendChild(th);
    }
    const corpo = t.createTBody();
    for (const linha of linhas) {
      const r = corpo.insertRow();
      for (const c of linha) r.insertCell().textContent = c;
    }
    return t;
  };
  detalhes.appendChild(tabela(['Faixa', 'Rodadas', 'Acerto', 'Esperado'],
    (f.porNivel || []).map((n) => [n.nivel, n.rodadas, n.rodadas ? `${n.aproveitamento}%` : '—', n.rodadas ? `${n.esperado}%` : '—'])));
  if ((f.historico || []).length) {
    detalhes.appendChild(tabela(['Partida', 'Nota'],
      f.historico.map((h) => [new Date(h.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }), h.nota])));
  }
  return detalhes;
}

// A largura dos graficos e medida na hora: girou o celular, redesenha.
let esperaRedesenho = null;
window.addEventListener('resize', () => {
  if (!painelDesempenho.perfil || $('tela-perfil').classList.contains('ativa') === false) return;
  clearTimeout(esperaRedesenho);
  esperaRedesenho = setTimeout(desenharRecorte, 150);
});

/** Uma linha por categoria jogada: a nota, a barra, e um clique abre ela no painel. */
function renderizarDesempenho(linhas, destaques) {
  const lista = $('perfil-desempenho');
  if (!linhas.length) {
    lista.innerHTML = '<li class="desempenho__vazio">Jogue uma partida no Modo Tempo ou na Escalada para aparecer sua nota em cada categoria.</li>';
    return;
  }
  lista.innerHTML = linhas.map((l) => {
    const c = categoriaDe(l.id);
    const detalhe = l.provisoria
      ? `provisoria · ${plural(l.rodadas, 'rodada', 'rodadas')}`
      : `${l.aproveitamento}% de acerto em ${plural(l.rodadas, 'rodada', 'rodadas')} · dificuldade media ${l.dificuldadeMedia}`;
    const selo = l.id === destaques.forte ? '<span class="selo selo--forte">💪 ponto forte</span>'
      : l.id === destaques.fraco ? '<span class="selo selo--fraco">🎯 para treinar</span>' : '';
    const variacao = !l.provisoria && Number.isFinite(l.variacao) && Math.round(l.variacao) !== 0
      ? `<span class="desempenho__variacao desempenho__variacao--${l.variacao > 0 ? 'sobe' : 'desce'}">${l.variacao > 0 ? '▲' : '▼'} ${Math.abs(Math.round(l.variacao))}</span>`
      : '';
    return `
      <li>
        <button type="button" class="desempenho__linha${l.provisoria ? ' desempenho__linha--provisoria' : ''}" data-categoria="${escapar(l.id)}">
          <span class="desempenho__icone">${c.icone}</span>
          <span class="desempenho__meio">
            <span class="desempenho__nome">${escapar(c.nome)} ${selo}</span>
            <span class="desempenho__barra"><span style="width:${l.nota}%;background:${c.cor}"></span></span>
            <span class="desempenho__detalhe">${detalhe}</span>
          </span>
          <span class="desempenho__fim">
            <span class="desempenho__nota">${l.nota}</span>
            ${variacao}
          </span>
        </button>
      </li>`;
  }).join('');
  for (const botao of lista.querySelectorAll('[data-categoria]')) {
    botao.addEventListener('click', () => {
      escolherRecorte(botao.dataset.categoria);
      $('painel-filtro').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }
}

function renderizarMelhores(jogadores) {
  const lista = $('perfil-melhores');
  lista.innerHTML = jogadores.length
    ? jogadores.map((j) => `
      <li class="melhor">
        <span class="melhor__nome">${escapar(j.nickname)}</span>
        <span class="melhor__numeros">${plural(j.vitorias, 'vitoria', 'vitorias')} · ${plural(j.partidas, 'partida', 'partidas')}</span>
      </li>`).join('')
    : '<li class="melhor melhor--vazio">Ninguem terminou uma partida ainda.</li>';
}

// A insignia mudou de mao: a sala inteira fica sabendo.
socket.on('insignia:troca', (d = {}) => {
  brindar(d.tipo === 'tomou'
    ? `🏅 ${d.para} tomou a insignia de ${d.icone} ${d.nome}!`
    : `🏅 ${d.para} ganhou a insignia de ${d.icone} ${d.nome}`);
});

/* ------------------------------- Insignias ------------------------------- */

$('btn-abrir-insignias').addEventListener('click', abrirInsignias);
$('btn-perfil-insignias').addEventListener('click', abrirInsignias);
$('btn-voltar-insignias').addEventListener('click', () => mostrarTela('tela-lobby'));

function abrirInsignias() {
  mostrarTela('tela-insignias');
  $('lista-insignias').innerHTML = '<li class="melhor melhor--vazio">Carregando...</li>';
  $('insignias-resumo').textContent = '';
  socket.emit('insignias:ver', { cliente: carteirinha() }, (dados) => {
    if (!dados?.categorias) {
      $('lista-insignias').innerHTML = '<li class="melhor melhor--vazio">Nao deu para carregar agora. Tente de novo.</li>';
      return;
    }
    renderizarInsignias(dados);
  });
}


/** Todas as categorias: as com dono primeiro (as minhas no topo), depois as livres. */
function renderizarInsignias(dados) {
  $('insignias-minimo').textContent = dados.minimoRodadas || 10;
  const cats = [...dados.categorias].sort((a, b) => Boolean(b.dono?.eu) - Boolean(a.dono?.eu)
    || Boolean(b.dono) - Boolean(a.dono));
  const comDono = cats.filter((c) => c.dono);
  const minhas = comDono.filter((c) => c.dono.eu).length;
  $('insignias-resumo').textContent = `${comDono.length} de ${cats.length} categorias com dono`
    + (minhas ? ` · voce tem ${plural(minhas, 'insignia', 'insignias')}` : '');

  $('lista-insignias').innerHTML = cats.map((c) => {
    if (!c.dono) {
      return `
      <li class="insignia insignia--livre">
        <span class="insignia__icone">${c.icone}</span>
        <span class="insignia__texto">
          <span class="insignia__categoria">${escapar(c.nome)}</span>
          <span class="insignia__dono">Sem dono</span>
          <span class="insignia__melhores">Vai para quem chegar a ${dados.minimoRodadas || 10} perguntas nela</span>
        </span>
      </li>`;
    }
    const d = c.dono;
    const detalhes = [
      Number.isFinite(d.aproveitamento) ? `${d.aproveitamento.toLocaleString('pt-BR')}% de acerto (${d.rodadas})` : null,
      d.trocas ? `tomada em ${dataCurta(d.desde)} · ja trocou de mao ${plural(d.trocas, 'vez', 'vezes')}` : `desde ${dataCurta(d.desde)}`
    ].filter(Boolean).join(' · ');
    return `
      <li class="insignia${d.eu ? ' insignia--minha' : ''}" title="${escapar(`${d.nickname} ${textoDerrotados(d.derrotados)}`)}">
        <span class="insignia__icone">${c.icone}</span>
        <span class="insignia__texto">
          <span class="insignia__categoria">${escapar(c.nome)}</span>
          <span class="insignia__dono">🏅 ${escapar(d.nickname)}${d.eu ? ' (voce)' : ''}</span>
          <span class="insignia__melhores">${escapar(detalhes)}</span>
        </span>
      </li>`;
  }).join('');
}

/** No perfil: so as insignias da pessoa, como chips. */
function renderizarMinhasInsignias(minhas) {
  $('perfil-insignias').innerHTML = minhas.length
    ? minhas.map((i) => `<span class="minha-insignia" title="Desde ${new Date(i.desde).toLocaleDateString('pt-BR')} · ${escapar(textoDerrotados(i.derrotados))}">🏅 ${i.icone} ${escapar(i.nome)}</span>`).join('')
    : '<p class="perfil-explica">Voce ainda nao tem nenhuma. Para tomar uma, acerte uma pergunta que o dono dela errar.</p>';
}

// Conquista nova no meio do jogo: aparece na hora, uma de cada vez.
socket.on('conquista:nova', ({ conquistas } = {}) => {
  for (const c of conquistas || []) brindar(`${c.icone} Conquista: ${c.nome}`);
});

$('btn-abrir-notas').addEventListener('click', () => {
  montarNotas();
  mostrarTela('tela-notas');
});
$('btn-voltar-notas').addEventListener('click', () => mostrarTela('tela-lobby'));

/** Desenha as notas de versao que vieram com a configuracao. */
function montarNotas() {
  const lista = $('notas-lista');
  lista.innerHTML = '';

  for (const nota of estado.config.notas || []) {
    const item = criar('li', 'nota');
    const dia = nota.data.split('-').reverse().join('/');
    item.innerHTML = `
      <div class="nota__topo">
        <span class="nota__versao">v${escapar(nota.versao)}</span>
        <span class="nota__data">${dia}</span>
      </div>
      <h3 class="nota__titulo">${escapar(nota.titulo)}</h3>
      <ul class="nota__itens">${
        nota.itens.map((texto) => `<li>${escapar(texto)}</li>`).join('')}</ul>`;
    lista.appendChild(item);
  }
}

/* ----------------------------- Sugerir pergunta ----------------------------- */

/*
 * Cada modo tem o seu formato de pergunta (o servidor manda quais em
 * /api/config). Os campos de cada formato moram aqui; `chave` com ponto
 * ("dicas.0") vira lista, e `tipo` diz como o texto vira dado:
 * 'linhas' quebra por linha, 'virgulas' quebra por virgula.
 */
const CAMPOS_SUGESTAO = {
  normal: [
    { chave: 'pergunta', rotulo: 'Pergunta', area: true, max: 300, exemplo: 'Qual e a capital da Australia?' },
    { chave: 'resposta', rotulo: 'Resposta', max: 200, exemplo: 'Canberra' },
    { chave: 'aceita', rotulo: 'Outras formas que valem (opcional)', tipo: 'virgulas', max: 400,
      exemplo: 'Separe por virgula: Holanda, Paises Baixos' }
  ],
  lista: [
    { chave: 'pergunta', rotulo: 'Pergunta', area: true, max: 300, exemplo: 'Cite paises da America do Sul' },
    { chave: 'respostas', rotulo: 'Respostas, uma por linha', tipo: 'linhas', area: true, linhas: 8, max: 6000,
      exemplo: 'Brasil\nArgentina\nEstados Unidos / EUA   (com / para outras formas)' },
    { chave: 'fixo', rotulo: 'A lista e fechada: so vale ela inteira (ex.: os dois finalistas de uma Copa)', tipo: 'check' }
  ],
  ordem: [
    { chave: 'pergunta', rotulo: 'Titulo da lista', max: 300, exemplo: 'Os 50 paises mais populosos' },
    { chave: 'respostas', rotulo: 'Itens em ordem, do 1o ao ultimo, um por linha', tipo: 'linhas', area: true,
      linhas: 10, max: 12000, exemplo: 'India\nChina\nEstados Unidos\n...' },
    { chave: 'fonte', rotulo: 'Fonte da ordem (opcional)', max: 300, exemplo: 'Link ou nome da fonte' }
  ],
  dicas: [
    { chave: 'resposta', rotulo: 'Palavra', max: 60, exemplo: 'Amarelo' },
    { chave: 'dicas.0', rotulo: '1a dica (a mais enviesada)', max: 120, exemplo: 'Kill Bill' },
    { chave: 'dicas.1', rotulo: '2a dica', max: 120, exemplo: 'Taxi de Nova York' },
    { chave: 'dicas.2', rotulo: '3a dica (a mais direta)', max: 120, exemplo: 'Pikachu' }
  ],
  palavra: [
    { chave: 'resposta', rotulo: 'Palavra secreta', max: 60, exemplo: 'Bicicleta' }
  ],
  musica: [
    { chave: 'musica', rotulo: 'Nome da musica', max: 120, exemplo: 'Aguas de Marco' },
    { chave: 'artista', rotulo: 'Quem canta', max: 120, exemplo: 'Elis Regina e Tom Jobim' },
    { chave: 'link', rotulo: 'Link da musica (opcional)', max: 500, exemplo: 'https://www.youtube.com/...' }
  ],
  coisas: [
    { chave: 'itens', rotulo: 'Coisas para rankear, uma por linha', tipo: 'linhas', area: true, linhas: 6, max: 3000,
      exemplo: 'Pizza de abacaxi\nBanho gelado\nAcordar cedo' }
  ],
  top: [
    { chave: 'pergunta', rotulo: 'Pergunta de top 5', max: 120, exemplo: 'Top 5 sobremesas' }
  ]
};

// O que cada modo explica na hora de sugerir.
const DICAS_SUGESTAO = {
  'pergunta-secreta': 'A pergunta abre palavra por palavra: precisa de pelo menos 13 palavras, com mais de uma pista espalhada pela frase.',
  'carrossel-alfa': 'Lista grande, com resposta para quase toda letra do alfabeto (pode faltar no maximo 5 letras).',
  ranking: 'O jogo sorteia uma posicao e vale chegar perto dela: a ordem precisa vir de uma fonte. Pelo menos 10 itens.',
  veni: 'As dicas sao soltas, nao frases, e nenhuma pode conter a palavra.',
  'dando-dicas': 'Uma palavra que de para explicar com dicas de uma palavra so.',
  corrida: 'Musica conhecida, que a galera reconheca por um trecho.',
  'qual-musica': 'Musica conhecida, que a galera reconheca por um trecho.',
  'eu-te-conheco': 'Coisas que dividem opiniao: banho gelado, pizza com borda, acordar cedo.',
  maria: 'Resposta aberta, mas com favoritos que muita gente lembra.',
  'senso-comum': 'O quadro do Senso Comum sai das respostas do Maria vai com as outras.'
};

const sugestao = { formato: null, imagem: 'nenhuma', dataUrl: null, enviando: false };

$('btn-abrir-sugerir').addEventListener('click', () => {
  montarFormularioDeSugestao();
  if (!$('sug-autor').value) $('sug-autor').value = $('input-nickname').value.trim();
  $('sug-ok').hidden = true;
  avisar('aviso-sugerir', '');
  mostrarTela('tela-sugerir');
});
$('btn-voltar-sugerir').addEventListener('click', () => mostrarTela('tela-lobby'));

/** O select dos modos e o das categorias, uma vez so (a configuracao nao muda). */
function montarFormularioDeSugestao() {
  const select = $('sug-modo');
  if (select.options.length || !estado.config?.sugestoes) return;
  const regras = estado.config.sugestoes.modos;
  for (const modo of estado.config.modos) {
    if (regras[modo.id]) select.add(new Option(`${modo.icone} ${modo.nome}`, modo.id));
  }
  const categorias = $('sug-categoria');
  categorias.add(new Option('Escolha a categoria', ''));
  for (const c of estado.config.categorias) {
    if (c.id === 'ouvir') continue;   // musica tocada se sugere nos modos musicais
    categorias.add(new Option(`${c.icone} ${c.nome}`, c.id));
    for (const s of c.subs || []) categorias.add(new Option(`   ${s.icone} ${s.nome}`, `${c.id}:${s.id}`));
  }
  trocarModoDaSugestao();
}

function regraDaSugestao() {
  return estado.config.sugestoes.modos[$('sug-modo').value];
}

// Modo novo abre no formato principal dele (a Escalada e lista, mesmo vindo do Modo Tempo).
$('sug-modo').addEventListener('change', () => {
  sugestao.formato = null;
  trocarModoDaSugestao();
});

function trocarModoDaSugestao() {
  const regra = regraDaSugestao();
  $('sug-modo-dica').textContent = DICAS_SUGESTAO[$('sug-modo').value] || '';
  $('sug-categoria-bloco').hidden = !regra.categoria;

  if (!regra.formatos.includes(sugestao.formato)) sugestao.formato = regra.formatos[0];
  const chips = $('sug-formato');
  chips.innerHTML = '';
  $('sug-formato-bloco').hidden = regra.formatos.length < 2;
  for (const id of regra.formatos) {
    const f = estado.config.sugestoes.formatos[id];
    const chip = criar('button', 'subchip' + (id === sugestao.formato ? ' marcada' : ''));
    chip.type = 'button';
    chip.setAttribute('role', 'radio');
    chip.setAttribute('aria-checked', String(id === sugestao.formato));
    chip.textContent = `${f.icone} ${f.nome}`;
    chip.addEventListener('click', () => {
      sugestao.formato = id;
      trocarModoDaSugestao();
    });
    chips.appendChild(chip);
  }
  desenharCamposDaSugestao();
}

/** Os campos do formato escolhido. O que ja estava escrito num campo de mesma chave fica. */
function desenharCamposDaSugestao() {
  const caixa = $('sug-campos');
  const antes = {};
  for (const el of caixa.querySelectorAll('[data-chave]')) {
    antes[el.dataset.chave] = el.type === 'checkbox' ? el.checked : el.value;
  }
  caixa.innerHTML = '';
  for (const campo of CAMPOS_SUGESTAO[sugestao.formato]) {
    const rotulo = criar('label', campo.tipo === 'check' ? 'est-so-feitas sug__check' : 'campo');
    let el;
    if (campo.tipo === 'check') {
      el = criar('input');
      el.type = 'checkbox';
      el.checked = antes[campo.chave] === true;
      rotulo.append(el, document.createTextNode(` ${campo.rotulo}`));
    } else {
      const titulo = criar('span', 'campo__rotulo');
      titulo.textContent = campo.rotulo;
      el = criar(campo.area ? 'textarea' : 'input', 'est-campo' + (campo.area ? ' sug__area' : ''));
      if (campo.area) el.rows = campo.linhas || 2;
      else el.type = 'text';
      el.maxLength = campo.max;
      el.placeholder = campo.exemplo || '';
      el.autocomplete = 'off';
      if (typeof antes[campo.chave] === 'string') el.value = antes[campo.chave];
      rotulo.append(titulo, el);
    }
    el.dataset.chave = campo.chave;
    el.dataset.tipo = campo.tipo || 'texto';
    caixa.appendChild(rotulo);
  }
  const regra = regraDaSugestao();
  $('sug-imagem-bloco').hidden = !(sugestao.formato === 'normal' && regra.imagem);
}

/** O que esta escrito, no formato que o servidor espera. */
function dadosDaSugestao() {
  const dados = {};
  for (const el of $('sug-campos').querySelectorAll('[data-chave]')) {
    const tipo = el.dataset.tipo;
    let valor;
    if (tipo === 'check') valor = el.checked;
    else if (tipo === 'linhas') valor = el.value.split('\n').map((l) => l.trim()).filter(Boolean);
    else if (tipo === 'virgulas') valor = el.value.split(',').map((l) => l.trim()).filter(Boolean);
    else valor = el.value.trim();

    const [chave, indice] = el.dataset.chave.split('.');
    if (indice === undefined) dados[chave] = valor;
    else (dados[chave] = dados[chave] || [])[Number(indice)] = valor;
  }
  return dados;
}

/* A imagem: nenhuma, um arquivo (reduzido aqui antes de subir) ou um link. */
for (const chip of document.querySelectorAll('#sug-imagem-modo [data-imagem]')) {
  chip.addEventListener('click', () => {
    sugestao.imagem = chip.dataset.imagem;
    for (const outro of document.querySelectorAll('#sug-imagem-modo [data-imagem]')) {
      const marcado = outro === chip;
      outro.classList.toggle('marcada', marcado);
      outro.setAttribute('aria-checked', String(marcado));
    }
    $('sug-imagem-arquivo').hidden = sugestao.imagem !== 'arquivo';
    $('sug-imagem-link').hidden = sugestao.imagem !== 'link';
    mostrarPreviaDaSugestao();
  });
}

$('sug-imagem-link').addEventListener('input', mostrarPreviaDaSugestao);

$('sug-imagem-arquivo').addEventListener('change', async (e) => {
  const arquivo = e.target.files[0];
  sugestao.dataUrl = null;
  avisar('aviso-sugerir', '');
  if (arquivo) {
    try {
      sugestao.dataUrl = await reduzirImagem(arquivo);
    } catch {
      avisar('aviso-sugerir', 'Nao deu para abrir essa imagem. Tente outra (JPG, PNG ou WebP).');
    }
  }
  mostrarPreviaDaSugestao();
});

function imagemDaSugestao() {
  if ($('sug-imagem-bloco').hidden) return null;
  if (sugestao.imagem === 'arquivo') return sugestao.dataUrl;
  if (sugestao.imagem === 'link') return $('sug-imagem-link').value.trim() || null;
  return null;
}

function mostrarPreviaDaSugestao() {
  const previa = $('sug-imagem-previa');
  const fonte = imagemDaSugestao();
  previa.hidden = !fonte || (sugestao.imagem === 'link' && !/^https:\/\//i.test(fonte));
  if (!previa.hidden) previa.src = fonte;
  else previa.removeAttribute('src');
}

/**
 * Reduz a foto para no maximo 900px de lado, em JPEG. Foto de celular tem
 * 4 MB; assim chega com uns 100 KB e cabe no banco.
 */
async function reduzirImagem(arquivo) {
  const url = URL.createObjectURL(arquivo);
  try {
    const img = await new Promise((resolver, rejeitar) => {
      const el = new Image();
      el.onload = () => resolver(el);
      el.onerror = rejeitar;
      el.src = url;
    });
    const escala = Math.min(1, 900 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * escala));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * escala));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';   // PNG transparente nao vira fundo preto no JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const qualidade of [0.85, 0.7, 0.55, 0.4]) {
      const dataUrl = canvas.toDataURL('image/jpeg', qualidade);
      if (dataUrl.length < 650 * 1024) return dataUrl;
    }
    throw new Error('grande demais');
  } finally {
    URL.revokeObjectURL(url);
  }
}

$('sug-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (sugestao.enviando) return;
  avisar('aviso-sugerir', '');
  $('sug-ok').hidden = true;

  const regra = regraDaSugestao();
  if (sugestao.imagem === 'arquivo' && !$('sug-imagem-bloco').hidden && !sugestao.dataUrl) {
    return avisar('aviso-sugerir', 'Escolha o arquivo da imagem, ou marque "Sem imagem".');
  }
  const corpo = {
    modo: $('sug-modo').value,
    formato: sugestao.formato,
    categoria: regra.categoria ? $('sug-categoria').value : null,
    dados: dadosDaSugestao(),
    imagem: imagemDaSugestao(),
    obs: $('sug-obs').value.trim(),
    autor: $('sug-autor').value.trim()
  };

  sugestao.enviando = true;
  $('sug-enviar').disabled = true;
  try {
    const resposta = await fetch('/api/sugestoes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(corpo)
    });
    const r = await resposta.json().catch(() => ({}));
    if (!resposta.ok) {
      avisar('aviso-sugerir', r.erro || 'Nao deu para enviar agora. Tente de novo.');
      return;
    }
    // Enviou: limpa o que e da pergunta e deixa modo, categoria e nome para a proxima.
    for (const el of $('sug-campos').querySelectorAll('[data-chave]')) {
      if (el.type === 'checkbox') el.checked = false;
      else el.value = '';
    }
    $('sug-obs').value = '';
    $('sug-imagem-arquivo').value = '';
    $('sug-imagem-link').value = '';
    sugestao.dataUrl = null;
    mostrarPreviaDaSugestao();
    $('sug-ok').textContent = 'Valeu! Sua sugestao foi enviada e espera aprovacao. Quer mandar outra?';
    $('sug-ok').hidden = false;
    $('sug-ok').scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch {
    avisar('aviso-sugerir', 'Sem conexao com o servidor. Tente de novo.');
  } finally {
    sugestao.enviando = false;
    $('sug-enviar').disabled = false;
  }
});

async function carregarConfig() {
  const resposta = await fetch('/api/config');
  estado.config = await resposta.json();
  // A versao fica no rodape do saguao, ao lado do link das novidades.
  $('versao-atual').textContent = estado.config.versao ? `v${estado.config.versao}` : '';
  mostrarConviteDeLogin();
  montarCategorias();
  carregarFiltros();
  estado.escolhas.limiteMusica = estado.config.limiteMusicaPadrao || 30;
  estado.escolhas.totalMusicas = estado.config.totalMusicasPadrao || 15;
  montarModos();
  montarMetas();
  montarTempos();
  montarProporcao();
  montarProporcaoMusica();
  montarPresencial();
  montarFormaResposta();
  montarLimites();
  montarFim();
  montarBagunca();
  montarFaixa();
  sincronizarModo();
}

/** O modo escolhido e musical (Corrida musical, Qual e a musica)? */
function modoMusical(id = estado.escolhas.modo) {
  const modo = estado.config.modos.find((m) => m.id === id);
  return Boolean(modo && modo.musical);
}

/** A faixa de dificuldade e so do Modo Tempo. */
function temFaixa(id = estado.escolhas.modo) {
  return id === 'tempo';
}

/** Escrever ou escolher a alternativa: vale no Modo Tempo e nas rodadas dele na Bagunca. */
function temFormaResposta(id = estado.escolhas.modo) {
  return id === 'tempo' || id === 'bagunca';
}

/** Quanto de musica: vale no Modo Tempo e nas rodadas dele na Bagunca. */
const temProporcaoMusica = temFormaResposta;

/** Modo que nao usa as perguntas do banco (Eu te conheço): sem categoria, tempo ou imagem. */
function modoSemCategorias(id = estado.escolhas.modo) {
  const modo = estado.config.modos.find((m) => m.id === id);
  return Boolean(modo && modo.semCategorias);
}

/**
 * Os blocos da configuracao que valem para o modo escolhido.
 *
 * Nos modos musicais a categoria e sempre Ouvir musicas e a rodada dura o
 * limite da musica, entao somem as categorias e o tempo por pergunta; aparece
 * a escolha de acabar por pontos ou pelo numero de musicas.
 */
function sincronizarModo() {
  const musical = modoMusical();
  const bagunca = estado.escolhas.modo === 'bagunca';
  const semCategorias = modoSemCategorias();
  $('bloco-categorias').hidden = musical || semCategorias;
  $('bloco-tempo').hidden = musical || semCategorias;
  $('bloco-proporcao').hidden = musical || semCategorias;
  $('bloco-musica').hidden = !temProporcaoMusica();
  $('musica-dica').textContent = dicaDaMusica(estado.escolhas.proporcaoMusica);
  $('bloco-limite').hidden = semCategorias;
  $('bloco-fim').hidden = !musical;
  $('bloco-bagunca').hidden = !bagunca;
  $('bloco-faixa').hidden = !temFaixa();
  $('bloco-resposta').hidden = !temFormaResposta();
  const porMusicas = musical && estado.escolhas.fimPor === 'musicas';
  $('bloco-meta').hidden = porMusicas;
  sincronizarMetas();
  $('total-opcoes').hidden = !porMusicas;
  document.querySelectorAll('#fim-opcoes .pilula').forEach((p) => {
    p.classList.toggle('escolhida', p.dataset.fim === estado.escolhas.fimPor);
  });
  $('limite-dica').textContent = musical
    ? 'A rodada dura isso: a musica toca ate alguem acertar, ate todo mundo responder ou ate o limite. O pedaco e sorteado, nao e sempre o comeco.'
    : bagunca
      ? 'Vale para a categoria Ouvir musicas e para as rodadas musicais do sorteio: por quanto tempo a musica toca, no maximo.'
      : 'Vale para a categoria Ouvir musicas: por quanto tempo a musica toca, no maximo. O pedaco e sorteado, nao e sempre o comeco.';
  atualizarResumo();
}

/* ------------------------------ Bagunca ------------------------------ */

/** Os modos que a roleta da Bagunca pode sortear, com a cara de cada um. */
function modosSorteaveis() {
  const ids = estado.config.bagunca ? estado.config.bagunca.modos : [];
  return ids.map((id) => estado.config.modos.find((m) => m.id === id)).filter(Boolean);
}

/**
 * A configuracao da Bagunca: quantas perguntas do Modo Tempo ate cada
 * sorteio, e quais modos entram na roleta. Comeca com todos marcados.
 */
function montarBagunca() {
  const cfg = estado.config.bagunca;
  if (!cfg) return;
  estado.escolhas.perguntasAteSorteio = cfg.perguntasPadrao;
  estado.escolhas.modosBagunca = new Set(cfg.modos);

  montarPilulas($('bagunca-perguntas'), cfg.perguntas, (n) => String(n),
    estado.escolhas.perguntasAteSorteio, (n) => {
      estado.escolhas.perguntasAteSorteio = n;
      sincronizarBagunca();
    });

  // Quem ainda nao conhece os modos precisa de mais tempo na tela da roleta.
  estado.escolhas.segundosSorteio = cfg.segundosPadrao;
  montarPilulas($('bagunca-segundos'), cfg.segundos, (s) => `${s}s`,
    estado.escolhas.segundosSorteio, (s) => {
      estado.escolhas.segundosSorteio = s;
      sincronizarBagunca();
    });

  // Ou o jogo para de vez na primeira vez de cada modo, ate o lider continuar.
  estado.escolhas.pausarModoNovo = false;
  montarPilulas($('bagunca-pausar'), [false, true], (v) => (v ? 'Sim' : 'Nao'),
    estado.escolhas.pausarModoNovo, (v) => {
      estado.escolhas.pausarModoNovo = v;
      sincronizarBagunca();
    });

  const caixa = $('bagunca-modos');
  caixa.innerHTML = '';
  for (const modo of modosSorteaveis()) {
    const chip = criar('button', 'subchip');
    chip.type = 'button';
    chip.dataset.id = modo.id;
    chip.innerHTML = `${modo.icone} ${escapar(modo.nome)}`
      + (modo.equipes ? ` <span class="subchip__tag">${cfg.minEquipes}+</span>` : '');
    chip.title = modo.equipes
      ? `Em equipes: so entra no sorteio com ${cfg.minEquipes} ou mais na sala`
      : modo.descricao;
    chip.addEventListener('click', () => {
      const marcados = estado.escolhas.modosBagunca;
      if (marcados.has(modo.id)) marcados.delete(modo.id);
      else marcados.add(modo.id);
      sincronizarBagunca();
    });
    caixa.appendChild(chip);
  }
  sincronizarBagunca();
}

function sincronizarBagunca() {
  const marcados = estado.escolhas.modosBagunca;
  document.querySelectorAll('#bagunca-modos .subchip').forEach((chip) => {
    const marcado = marcados.has(chip.dataset.id);
    chip.classList.toggle('marcada', marcado);
    chip.setAttribute('aria-pressed', String(marcado));
  });

  const n = estado.escolhas.perguntasAteSorteio;
  $('bagunca-dica').textContent = n === 0
    ? 'Sem Modo Tempo no meio: toda rodada sai do sorteio, e o Modo Tempo entra na roleta.'
    : `${plural(n, 'pergunta', 'perguntas')} do Modo Tempo, um sorteio, uma rodada do modo sorteado — e de novo.`;

  // Os modos em equipe dependem de quem estiver na sala na hora do sorteio.
  const emEquipe = modosSorteaveis().filter((m) => m.equipes && marcados.has(m.id));
  const varios = emEquipe.length > 1;
  $('bagunca-equipes').hidden = emEquipe.length === 0;
  $('bagunca-equipes').textContent = emEquipe.length
    ? `${emEquipe.map((m) => m.nome).join(' e ')} ${varios ? 'jogam' : 'joga'} em equipes: so ${
      varios ? 'entram' : 'entra'} no sorteio com ${estado.config.bagunca.minEquipes} ou mais na sala, e as equipes saem sorteadas na hora.`
    : '';
  atualizarResumo();
}

$('btn-todos-modos').addEventListener('click', () => {
  estado.escolhas.modosBagunca = new Set(estado.config.bagunca.modos);
  sincronizarBagunca();
});

$('btn-nenhum-modo').addEventListener('click', () => {
  estado.escolhas.modosBagunca.clear();
  sincronizarBagunca();
});

/* -------------------- Faixa de dificuldade (Modo Tempo) -------------------- */

/** O nivel (facil, medio, dificil) de um ponto da faixa. */
function nivelDaFaixa(valor) {
  const { niveis } = estado.config.faixa;
  return niveis.find((n) => valor <= n.ate) || niveis[niveis.length - 1];
}

/** O titulo de uma faixa: o nivel onde ela comeca e o nivel onde termina. */
function tituloDaFaixa(faixa) {
  const de = nivelDaFaixa(faixa.min).id;
  const ate = nivelDaFaixa(faixa.max).id;
  return estado.config.faixa.titulos.find((t) => t.de === de && t.ate === ate);
}

const imagemDoTitulo = (titulo) => `img/titulos/${titulo.id}.svg`;

/**
 * A faixa de dificuldade do Modo Tempo: uma barra de duas alcas pintada de
 * verde, amarelo e vermelho, e um atalho para cada titulo.
 */
function montarFaixa() {
  const cfg = estado.config.faixa;
  if (!cfg) return;
  estado.escolhas.faixa = { ...cfg.padrao };

  // Onde cada nivel comeca e termina na barra: a divisa fica entre o ultimo
  // ponto de um nivel e o primeiro do outro (33 | 34 -> 33,5%).
  const divisas = cfg.niveis.map((n) => (n.ate >= 100 ? 100 : n.ate + 0.5));
  const pedacos = cfg.niveis.map((n, i) => ({ ...n, de: i ? divisas[i - 1] : 0, ate: divisas[i] }));
  document.querySelector('.faixa__trilho').style.background = `linear-gradient(90deg, ${
    pedacos.map((p) => `${p.cor} ${p.de}% ${p.ate}%`).join(', ')})`;

  // O nome de cada nivel embaixo do pedaco dele.
  const niveis = $('faixa-niveis');
  niveis.innerHTML = '';
  niveis.style.gridTemplateColumns = pedacos.map((p) => `${p.ate - p.de}fr`).join(' ');
  for (const nivel of cfg.niveis) {
    const rotulo = criar('span', 'faixa__nivel');
    rotulo.style.setProperty('--cor', nivel.cor);
    rotulo.textContent = nivel.nome;
    niveis.appendChild(rotulo);
  }

  // Atalhos: cada titulo leva a faixa do comeco do nivel dele ao fim do outro.
  const caixa = $('faixa-titulos');
  caixa.innerHTML = '';
  for (const titulo of cfg.titulos) {
    const de = cfg.niveis.find((n) => n.id === titulo.de);
    const ate = cfg.niveis.find((n) => n.id === titulo.ate);
    const chip = criar('button', 'titulo-chip');
    chip.type = 'button';
    chip.dataset.id = titulo.id;
    chip.title = `${de.de} a ${ate.ate}: ${titulo.dica}`;
    chip.innerHTML = `<img src="${imagemDoTitulo(titulo)}" alt="" width="28" height="28" /> ${escapar(titulo.nome)}`;
    chip.addEventListener('click', () => {
      estado.escolhas.faixa = { min: de.de, max: ate.ate };
      sincronizarFaixa();
    });
    caixa.appendChild(chip);
  }

  // As alcas nao se cruzam, nem chegam mais perto que a largura minima.
  const inputMin = $('faixa-min');
  const inputMax = $('faixa-max');
  inputMin.addEventListener('input', () => {
    estado.escolhas.faixa.min = Math.min(Number(inputMin.value), estado.escolhas.faixa.max - cfg.minLargura);
    sincronizarFaixa();
  });
  inputMax.addEventListener('input', () => {
    estado.escolhas.faixa.max = Math.max(Number(inputMax.value), estado.escolhas.faixa.min + cfg.minLargura);
    sincronizarFaixa();
  });

  // Clique na barra, fora das alcas: a alca mais perto vai ate ali.
  const controle = $('faixa-controle');
  controle.addEventListener('pointerdown', (evento) => {
    if (evento.target.tagName === 'INPUT') return; // pegou a alca: o proprio input cuida
    evento.preventDefault(); // senao o clique tira o foco da alca logo depois
    const barra = controle.getBoundingClientRect();
    const alca = parseFloat(getComputedStyle(controle).getPropertyValue('--alca')) || 0;
    const fracao = (evento.clientX - barra.left - alca / 2) / (barra.width - alca);
    const valor = Math.round(Math.min(1, Math.max(0, fracao)) * 100);
    const { min, max } = estado.escolhas.faixa;
    const input = valor <= min || Math.abs(valor - min) < Math.abs(valor - max) ? inputMin : inputMax;
    input.value = valor;
    input.dispatchEvent(new Event('input'));
    input.focus();
  });

  sincronizarFaixa();
}

function sincronizarFaixa() {
  const { min, max } = estado.escolhas.faixa;
  const nivelMin = nivelDaFaixa(min);
  const nivelMax = nivelDaFaixa(max);

  // Cada alca leva a cor do nivel onde esta, e o que fica fora da faixa apaga.
  for (const [input, valor, nivel] of [[$('faixa-min'), min, nivelMin], [$('faixa-max'), max, nivelMax]]) {
    input.value = valor;
    input.style.setProperty('--cor', nivel.cor);
    input.setAttribute('aria-valuetext', `${valor}, ${nivel.nome}`);
  }
  $('faixa-fora-min').style.width = `${min}%`;
  $('faixa-fora-max').style.width = `${100 - max}%`;

  const titulo = tituloDaFaixa(estado.escolhas.faixa);
  $('faixa').style.setProperty('--cor-de', nivelMin.cor);
  $('faixa').style.setProperty('--cor-ate', nivelMax.cor);
  $('faixa-imagem').src = imagemDoTitulo(titulo);
  $('faixa-nome').textContent = titulo.nome;
  $('faixa-dica').textContent = titulo.dica;
  $('faixa-valores').innerHTML = `<b style="color:${nivelMin.cor}">${min}</b> a <b style="color:${nivelMax.cor}">${max}</b>`;

  document.querySelectorAll('.titulo-chip').forEach((chip) => {
    const marcado = chip.dataset.id === titulo.id;
    chip.classList.toggle('escolhida', marcado);
    chip.setAttribute('aria-pressed', String(marcado));
  });
  atualizarResumo();
}

/** "Primata · 0 a 33", com a ilustracao, para os dois resumos. */
function resumoDaFaixa(faixa) {
  if (!faixa || !estado.config.faixa) return '';
  const titulo = tituloDaFaixa(faixa);
  return `<span class="resumo__faixa"><img src="${imagemDoTitulo(titulo)}" alt="" width="20" height="20" /><b>${
    escapar(titulo.nome)}</b> · ${faixa.min} a ${faixa.max}</span>`;
}

/** "7 modos · sorteio a cada 3 perguntas", para os dois resumos. */
function resumoDaBagunca(perguntas, quantosModos, segundos, pausarModoNovo) {
  const ritmo = perguntas === 0
    ? 'toda rodada sorteada'
    : `sorteio a cada <b>${perguntas}</b> ${perguntas === 1 ? 'pergunta' : 'perguntas'}`;
  const regra = segundos ? ` · <b>${segundos}s</b> para ler a regra` : '';
  const pausa = pausarModoNovo ? ' · pausa no modo novo' : '';
  return `<span><b>${quantosModos}</b> ${quantosModos === 1 ? 'modo' : 'modos'} · ${ritmo}${regra}${pausa}</span>`;
}

/** Pilulas de escolha unica: marca a do valor atual e chama `escolher` no clique. */
function montarPilulas(caixa, valores, rotulo, atual, escolher) {
  caixa.innerHTML = '';
  for (const valor of valores) {
    const pilula = criar('button', 'pilula');
    pilula.type = 'button';
    pilula.dataset.valor = String(valor);
    pilula.textContent = rotulo(valor);
    pilula.classList.toggle('escolhida', valor === atual);
    pilula.addEventListener('click', () => {
      escolher(valor);
      caixa.querySelectorAll('.pilula').forEach((p) => {
        p.classList.toggle('escolhida', p.dataset.valor === String(valor));
      });
      atualizarResumo();
    });
    caixa.appendChild(pilula);
  }
}

function montarLimites() {
  montarPilulas($('limite-opcoes'), estado.config.limitesMusica || [15, 20, 30, 45, 60],
    (s) => `${s}s`, estado.escolhas.limiteMusica, (s) => { estado.escolhas.limiteMusica = s; });
}

function montarFim() {
  montarPilulas($('total-opcoes'), estado.config.totaisMusicas || [10, 15, 20, 30],
    (n) => `${n} musicas`, estado.escolhas.totalMusicas, (n) => { estado.escolhas.totalMusicas = n; });
  document.querySelectorAll('#fim-opcoes .pilula').forEach((p) => {
    p.addEventListener('click', () => {
      estado.escolhas.fimPor = p.dataset.fim;
      sincronizarModo();
    });
  });
}

/**
 * Desenha as categorias separadas por assunto. `pecas(categoria)` devolve o
 * botao dela e a caixa das partes (ou null); a dividida em partes ocupa uma
 * linha so dela, para nao parecer que as partes sao da vizinha.
 */
function desenharGrupos(grade, pecas) {
  grade.innerHTML = '';
  for (const grupo of estado.config.grupos) {
    const doGrupo = estado.config.categorias.filter((c) => c.grupo === grupo.id);
    if (!doGrupo.length) continue;
    const titulo = criar('h4', 'grupo-categorias');
    titulo.textContent = `${grupo.icone} ${grupo.nome}`;
    grade.appendChild(titulo);

    for (const categoria of doGrupo) {
      const [botao, partes] = pecas(categoria);
      if (!partes) { grade.appendChild(botao); continue; }
      const linha = criar('div', 'categoria-linha');
      linha.append(botao, partes);
      grade.appendChild(linha);
    }
  }
}

function montarCategorias() {
  desenharGrupos($('grade-categorias'), (categoria) => {
    const item = criar('button', 'categoria');
    item.type = 'button';
    item.style.setProperty('--cor', categoria.cor);
    item.dataset.id = categoria.id;
    item.setAttribute('aria-pressed', 'false');
    item.innerHTML = `
      <span class="categoria__icone">${categoria.icone}</span>
      <span class="categoria__nome">${categoria.nome}</span>
      <span class="categoria__check">✔</span>`;

    item.addEventListener('click', () => {
      // Marcar a categoria marca todas as partes dela; desmarcar tira tudo.
      const marcada = estado.escolhas.categorias.has(categoria.id);
      if (marcada) estado.escolhas.categorias.delete(categoria.id);
      else estado.escolhas.categorias.add(categoria.id);
      for (const parte of partesDe(categoria)) {
        if (marcada) estado.escolhas.subs.delete(parte);
        else estado.escolhas.subs.add(parte);
      }
      sincronizarCategorias();
    });

    // Categoria dividida em partes: cada uma vira um chip ao lado dela.
    let caixa = null;
    if (categoria.subs && categoria.subs.length) {
      caixa = criar('div', 'subcategorias');
      caixa.dataset.de = categoria.id;

      for (const sub of categoria.subs) {
        const chip = criar('button', 'subchip');
        chip.type = 'button';
        chip.dataset.id = `${categoria.id}:${sub.id}`;
        chip.innerHTML = `${sub.icone} ${sub.nome}`;
        chip.title = `Perguntas de ${sub.nome} dentro de ${categoria.nome}`;

        // A parte liga e desliga sozinha: com a categoria marcada, desmarcar
        // tira só esta parte; com a categoria desmarcada, marcar traz só ela.
        chip.addEventListener('click', () => {
          if (estado.escolhas.subs.has(chip.dataset.id)) estado.escolhas.subs.delete(chip.dataset.id);
          else estado.escolhas.subs.add(chip.dataset.id);
          sincronizarCategorias();
        });

        caixa.appendChild(chip);
      }
    }
    return [item, caixa];
  });

  marcarTodasCategorias();
}

/** Tudo marcado: cada categoria com todas as partes. É assim que começa. */
function marcarTodasCategorias() {
  for (const c of estado.config.categorias) {
    estado.escolhas.categorias.add(c.id);
    partesDe(c).forEach((parte) => estado.escolhas.subs.add(parte));
  }
  sincronizarCategorias();
}

/** Partes de uma categoria, no formato 'categoria:parte'. */
function partesDe(categoria) {
  return (categoria.subs || []).map((s) => `${categoria.id}:${s.id}`);
}

/** Categorias que entram no jogo: as marcadas e as que têm alguma parte marcada. */
function categoriasEscolhidas() {
  return estado.config.categorias.filter((c) => estado.escolhas.categorias.has(c.id)
    || partesDe(c).some((parte) => estado.escolhas.subs.has(parte)));
}

function sincronizarCategorias() {
  document.querySelectorAll('.categoria').forEach((el) => {
    const marcada = estado.escolhas.categorias.has(el.dataset.id);
    el.classList.toggle('marcada', marcada);
    el.setAttribute('aria-pressed', String(marcada));
  });

  // Os chips ficam sempre à vista, mesmo com a categoria desmarcada: é assim
  // que se escolhe só uma parte dela. Só apagam quando nada ali vai para o jogo.
  document.querySelectorAll('.subcategorias').forEach((caixa) => {
    const alguma = [...estado.escolhas.subs].some((parte) => parte.startsWith(caixa.dataset.de + ':'));
    caixa.classList.toggle('apagada', !estado.escolhas.categorias.has(caixa.dataset.de) && !alguma);
  });

  document.querySelectorAll('.subchip').forEach((chip) => {
    const marcada = estado.escolhas.subs.has(chip.dataset.id);
    chip.classList.toggle('marcada', marcada);
    chip.setAttribute('aria-pressed', String(marcada));
  });

  marcarFiltroNaLista();
  atualizarResumo();
}

/** O que esta marcado, no formato que a sala e os filtros usam. */
function escolhaDeCategorias() {
  // Categoria marcada vai inteira, menos as partes desmarcadas (`fora`);
  // parte marcada de categoria desmarcada vai sozinha (`subs`).
  const { categorias: marcadas, subs } = estado.escolhas;
  return {
    categorias: [...marcadas],
    fora: estado.config.categorias.filter((c) => marcadas.has(c.id))
      .flatMap(partesDe).filter((parte) => !subs.has(parte)),
    subs: [...subs].filter((parte) => !marcadas.has(parte.split(':')[0]))
  };
}

/** Marca nas escolhas uma selecao guardada (as regras da sala ou um filtro). */
function aplicarEscolhaDeCategorias(escolha) {
  const e = estado.escolhas;
  const fora = new Set(escolha.fora || []);
  e.categorias = new Set(escolha.categorias);
  e.subs = new Set(escolha.subs || []);
  for (const c of estado.config.categorias) {
    if (!e.categorias.has(c.id)) continue;
    partesDe(c).filter((parte) => !fora.has(parte)).forEach((parte) => e.subs.add(parte));
  }
}

/* --------------------- Filtros salvos na conta do Google --------------------- *
 *
 * O servidor manda os prontos (Kids, Brasileirinho) e os da pessoa; sem login
 * ele manda null e a tela mostra o convite para entrar.
 */

/** null: sem login. */
let filtros = null;

const todosOsFiltros = () => (filtros ? [...filtros.meus, ...filtros.prontos] : []);

function carregarFiltros() {
  // Com o login desligado no servidor ninguem tem conta: nada aparece.
  if (!estado.config?.googleClientId) return;
  socket.emit('filtros:ver', { cliente: carteirinha() }, (resposta) => mostrarFiltros(resposta?.filtros || null));
}

function mostrarFiltros(novos) {
  filtros = novos;
  $('filtros-escolher').hidden = !filtros;
  $('filtros-salvar').hidden = !filtros;
  $('filtros-convite').hidden = Boolean(filtros);
  avisar('aviso-filtro', '');

  if (!filtros) {
    carregarGoogle()
      .then(() => {
        $('filtros-google').innerHTML = '';
        google.accounts.id.renderButton($('filtros-google'), {
          theme: 'filled_black', text: 'signin_with', shape: 'pill', locale: 'pt-BR'
        });
      })
      .catch(() => {});
    return;
  }

  const lista = $('filtros-lista');
  lista.innerHTML = '';
  lista.add(new Option('Escolher um filtro...', ''));
  const grupo = (rotulo, itens) => {
    if (!itens.length) return;
    const og = criar('optgroup');
    og.label = rotulo;
    for (const f of itens) og.appendChild(new Option(f.icone ? `${f.icone} ${f.nome}` : f.nome, f.id));
    lista.appendChild(og);
  };
  grupo('Meus filtros', filtros.meus);
  grupo('Prontos', filtros.prontos);
  marcarFiltroNaLista();
}

/** A lista mostra o filtro igual ao que esta marcado; mexeu numa categoria, nenhum. */
function marcarFiltroNaLista(preferido = $('filtros-lista').value) {
  if (!filtros) return;
  const chave = (e) => JSON.stringify([e.categorias, e.fora || [], e.subs || []].map((l) => [...l].sort()));
  const atual = chave(escolhaDeCategorias());
  const iguais = todosOsFiltros().filter((f) => chave(f) === atual);
  // Dois filtros com as mesmas categorias: fica o que a pessoa escolheu.
  const escolhido = iguais.find((f) => f.id === preferido) || iguais[0];
  $('filtros-lista').value = escolhido ? escolhido.id : '';
  $('btn-filtro-apagar').hidden = !filtros.meus.includes(escolhido);
}

$('filtros-lista').addEventListener('change', () => {
  const f = todosOsFiltros().find((x) => x.id === $('filtros-lista').value);
  if (!f) return marcarFiltroNaLista();
  aplicarEscolhaDeCategorias(f);
  // O nome ja escrito: para mudar um filtro seu basta mexer e salvar de novo.
  $('filtro-nome').value = filtros.meus.includes(f) ? f.nome : '';
  avisar('aviso-filtro', '');
  sincronizarCategorias();
});

$('filtros-salvar').addEventListener('submit', (evento) => {
  evento.preventDefault();
  const filtro = { nome: $('filtro-nome').value, ...escolhaDeCategorias() };
  socket.emit('filtros:salvar', { cliente: carteirinha(), filtro }, (resposta) => {
    if (!resposta?.filtros) return avisar('aviso-filtro', resposta?.erro || 'Nao deu para salvar. Tente de novo.');
    mostrarFiltros(resposta.filtros);
    marcarFiltroNaLista(resposta.id);
    $('filtro-nome').value = '';
    brindar(resposta.atualizado ? 'Filtro atualizado.' : 'Filtro salvo na sua conta.');
  });
});

$('btn-filtro-apagar').addEventListener('click', () => {
  const f = filtros?.meus.find((x) => x.id === $('filtros-lista').value);
  if (!f || !confirm(`Apagar o filtro "${f.nome}"?`)) return;
  socket.emit('filtros:apagar', { cliente: carteirinha(), id: f.id }, (resposta) => {
    if (!resposta?.filtros) return avisar('aviso-filtro', resposta?.erro || 'Nao deu para apagar. Tente de novo.');
    mostrarFiltros(resposta.filtros);
    $('filtro-nome').value = '';
    brindar('Filtro apagado.');
  });
});

$('btn-todas-categorias').addEventListener('click', marcarTodasCategorias);

$('btn-nenhuma-categoria').addEventListener('click', () => {
  estado.escolhas.categorias.clear();
  estado.escolhas.subs.clear();
  sincronizarCategorias();
});

function montarModos() {
  const grade = $('grade-modos');
  grade.innerHTML = '';

  for (const modo of estado.config.modos) {
    const item = criar('button', 'modo');
    item.type = 'button';
    item.dataset.id = modo.id;
    if (!modo.disponivel) item.classList.add('modo--indisponivel');
    if (modo.id === estado.escolhas.modo && modo.disponivel) item.classList.add('escolhido');

    item.innerHTML = `
      ${modo.disponivel ? '' : '<span class="modo__tag">Em breve</span>'}
      <div class="modo__topo">
        <span class="modo__icone">${modo.icone}</span>
        <span class="modo__nome">${modo.nome}</span>
      </div>
      <p class="modo__desc">${modo.descricao}</p>`;

    if (modo.disponivel) {
      item.addEventListener('click', () => {
        const antes = estado.escolhas.modo;
        estado.escolhas.modo = modo.id;
        ajustarMetaAoModo(antes, modo.id);
        document.querySelectorAll('.modo').forEach((m) => m.classList.toggle('escolhido', m.dataset.id === modo.id));
        sincronizarModo();
      });
    } else {
      item.disabled = true;
    }

    grade.appendChild(item);
  }
}

/**
 * No Qual e a musica e no Modo Tempo por alternativas cada acerto vale ate
 * 1000, e nao 10: a meta escolhida vale vezes a escala (120 vira 12000). O
 * servidor faz a mesma conta. Na Bagunca nao: la toda rodada vale ate 10.
 */
function escalaMeta(modo = estado.escolhas.modo, resposta = estado.escolhas.resposta) {
  const porReta = modo === 'qual-musica' || (modo === 'tempo' && resposta === 'alternativas');
  return porReta ? (estado.config.meta?.escalaQual || 1) : 1;
}

/**
 * "12.000 pts": a meta como ela vale no modo escolhido. Na configuracao da
 * sala que ja existe a meta chega do servidor na escala certa: `escala` 1.
 */
function textoMeta(valor, modo, escala = escalaMeta(modo)) {
  return `${(valor * escala).toLocaleString('pt-BR')} pts`;
}

/** As metas sugeridas: o modo de rodada longa e poucos pontos traz as dele. */
function metasDoModo(id = estado.escolhas.modo) {
  const modo = estado.config.modos.find((m) => m.id === id);
  return (modo && modo.metas) || METAS_SUGERIDAS;
}

/**
 * Trocou de modo: se as metas sugeridas mudam, a escolhida vai para a do modo
 * novo (e volta para 120 na saida). Meta que ele tambem sugere fica.
 */
function ajustarMetaAoModo(antes, agora) {
  const metas = metasDoModo(agora);
  if (metas === metasDoModo(antes)) return;
  if (!metas.includes(estado.escolhas.metaPontos)) {
    estado.escolhas.metaPontos = metas === METAS_SUGERIDAS ? 120 : metas[0];
    $('input-meta').value = estado.escolhas.metaPontos;
  }
  desenharPilulasDeMeta();
}

function montarMetas() {
  const inputMeta = $('input-meta');
  desenharPilulasDeMeta();

  inputMeta.addEventListener('input', () => {
    const valor = parseInt(inputMeta.value, 10);
    if (Number.isInteger(valor)) {
      estado.escolhas.metaPontos = valor;
      sincronizarMetas();
    }
  });

  sincronizarMetas();
}

function desenharPilulasDeMeta() {
  const caixa = $('meta-opcoes');
  const inputMeta = $('input-meta');
  caixa.innerHTML = '';

  for (const valor of metasDoModo()) {
    const pilula = criar('button', 'pilula');
    pilula.type = 'button';
    pilula.dataset.valor = String(valor);
    pilula.textContent = textoMeta(valor);
    pilula.addEventListener('click', () => {
      estado.escolhas.metaPontos = valor;
      inputMeta.value = valor;
      sincronizarMetas();
    });
    caixa.appendChild(pilula);
  }
}

function sincronizarMetas() {
  document.querySelectorAll('#meta-opcoes .pilula').forEach((p) => {
    p.classList.toggle('escolhida', Number(p.dataset.valor) === estado.escolhas.metaPontos);
    p.textContent = textoMeta(Number(p.dataset.valor));
  });
  const escala = escalaMeta();
  $('meta-sufixo').textContent = escala > 1 ? `x ${escala.toLocaleString('pt-BR')} pts` : 'pts';
  atualizarResumo();
}

function montarTempos() {
  const caixa = $('tempo-opcoes');
  caixa.innerHTML = '';

  for (const segundos of estado.config.segundosPermitidos) {
    const pilula = criar('button', 'pilula');
    pilula.type = 'button';
    pilula.dataset.valor = String(segundos);
    pilula.textContent = `${segundos}s`;
    pilula.classList.toggle('escolhida', segundos === estado.escolhas.segundosPorPergunta);
    pilula.addEventListener('click', () => {
      estado.escolhas.segundosPorPergunta = segundos;
      document.querySelectorAll('#tempo-opcoes .pilula').forEach((p) => {
        p.classList.toggle('escolhida', Number(p.dataset.valor) === segundos);
      });
      atualizarResumo();
    });
    caixa.appendChild(pilula);
  }
}

/* Imagem ou texto: quanto das perguntas e de imagem, na proporcao imagem:texto. */
const DICAS_PROPORCAO = {
  livre: 'Do jeito que o sorteio tirar, com e sem imagem.',
  'so-imagem': 'So perguntas com imagem: fotos, logos, bandeiras, cenas.',
  'so-texto': 'So perguntas escritas, sem imagem.'
};
function dicaDaProporcao(id) {
  if (DICAS_PROPORCAO[id]) return DICAS_PROPORCAO[id];
  const [img, txt] = id.split('-').map(Number);
  return `${plural(img, 'pergunta', 'perguntas')} com imagem para cada ${txt === 1 ? 'uma' : txt} de texto.`;
}

function montarProporcao() {
  const opcoes = estado.config.proporcoesImagem || [];
  estado.escolhas.proporcaoImagem = estado.config.proporcaoImagemPadrao || 'livre';
  montarPilulas($('proporcao-opcoes'), opcoes.map((o) => o.id),
    (id) => opcoes.find((o) => o.id === id).nome, estado.escolhas.proporcaoImagem, (id) => {
      estado.escolhas.proporcaoImagem = id;
      $('proporcao-dica').textContent = dicaDaProporcao(id);
      atualizarResumo();
    });
  $('proporcao-dica').textContent = dicaDaProporcao(estado.escolhas.proporcaoImagem);
}

/** "🖼 2:1 imagem:texto" no resumo, ou nada quando e o sorteio de sempre. */
function resumoDaProporcao(id) {
  if (!id || id === 'livre') return '';
  const nome = (estado.config.proporcoesImagem || []).find((o) => o.id === id)?.nome || id;
  return `<span>🖼 <b>${nome}</b>${/^\d/.test(nome) ? ' imagem:texto' : ''}</span>`;
}

/* Musicas: quanto das perguntas e de musica, na proporcao musicas:outras. */
function dicaDaMusica(id) {
  const naRoleta = estado.escolhas.modo === 'bagunca'
    ? ' Vale para as perguntas do Modo Tempo; os modos de musica do sorteio nao mudam.' : '';
  if (id === 'livre') return `So cai musica com a categoria Ouvir musicas marcada, na vez dela no sorteio.${naRoleta}`;
  if (id === 'sem-musica') return `Nenhuma pergunta de musica para ouvir, mesmo com a categoria marcada.${naRoleta}`;
  if (id === 'so-musica') return `So perguntas de musica: o nome dela ou quem canta.${naRoleta}`;
  const [mus, outras] = id.split('-').map(Number);
  return `${plural(mus, 'musica', 'musicas')} para cada ${outras === 1 ? 'outra pergunta' : `${outras} outras perguntas`}, mesmo sem a categoria Ouvir musicas marcada.${naRoleta}`;
}

function montarProporcaoMusica() {
  const opcoes = estado.config.proporcoesMusica || [];
  estado.escolhas.proporcaoMusica = estado.config.proporcaoMusicaPadrao || 'livre';
  montarPilulas($('musica-opcoes'), opcoes.map((o) => o.id),
    (id) => opcoes.find((o) => o.id === id).nome, estado.escolhas.proporcaoMusica, (id) => {
      estado.escolhas.proporcaoMusica = id;
      $('musica-dica').textContent = dicaDaMusica(id);
      atualizarResumo();
    });
}

/** "🎵 1:5 musicas:outras" no resumo, ou nada quando e o sorteio de sempre. */
function resumoDaMusica(idModo, id) {
  if (!temProporcaoMusica(idModo) || !id || id === 'livre') return '';
  const nome = (estado.config.proporcoesMusica || []).find((o) => o.id === id)?.nome || id;
  return `<span>🎵 <b>${nome}</b>${/^\d/.test(nome) ? ' musicas:outras' : ''}</span>`;
}

/* Onde vao jogar: cada um no seu aparelho, ou todos juntos olhando uma tela. */
const DICAS_PRESENCIAL = {
  false: 'Cada um no seu aparelho: todo mundo ve a pergunta e responde na propria tela.',
  true: 'Todos no mesmo lugar: um aparelho (a TV, o computador) e a tela e mostra a pergunta, a imagem e a musica, e nao joga. Comeca no seu: na sala, toque 📺 ao lado de outro aparelho para ele virar a tela, e voce joga pelo celular. Os outros entram pelo celular, que fica so com o teclado e as opcoes.'
};

function montarPresencial() {
  montarPilulas($('presencial-opcoes'), [false, true],
    (sim) => (sim ? '📺 Presencial, numa tela' : '📱 Cada um no seu'), estado.escolhas.presencial, (sim) => {
      estado.escolhas.presencial = sim;
      $('presencial-dica').textContent = DICAS_PRESENCIAL[sim];
    });
  $('presencial-dica').textContent = DICAS_PRESENCIAL[estado.escolhas.presencial];
}

/* Como responder: escrever no chat ou clicar numa das quatro alternativas. */
function montarFormaResposta() {
  const formas = estado.config.formasResposta || [];
  if (formas.length === 0) return;
  const dica = (id) => formas.find((f) => f.id === id)?.descricao || '';
  montarPilulas($('resposta-opcoes'), formas.map((f) => f.id),
    (id) => { const f = formas.find((x) => x.id === id); return `${f.icone} ${f.nome}`; },
    estado.escolhas.resposta, (id) => {
      estado.escolhas.resposta = id;
      $('resposta-dica').textContent = dica(id);
      $('atraso-alternativas').hidden = id !== 'alternativas';
      // A meta muda de escala: 120 vira 12.000 nas alternativas do Modo Tempo.
      sincronizarMetas();
    });
  $('resposta-dica').textContent = dica(estado.escolhas.resposta);
  $('atraso-alternativas').hidden = estado.escolhas.resposta !== 'alternativas';

  // Primeiro a pergunta, depois as alternativas: quanto tempo a pergunta fica sozinha.
  montarPilulas($('atraso-opcoes'), estado.config.segundosAlternativas || [0],
    (s) => (s === 0 ? 'Junto com a pergunta' : `${s}s depois`),
    estado.escolhas.segundosAlternativas, (s) => { estado.escolhas.segundosAlternativas = s; });
}

/** "🔠 Alternativas" no resumo, ou nada quando a resposta e escrita. */
const resumoDaResposta = (modo, resposta, atraso = 0) => (temFormaResposta(modo) && resposta === 'alternativas'
  ? `<span>🔠 <b>Alternativas</b>${atraso ? ` ${atraso}s depois` : ''}</span>` : '');

/** O link que entra direto na sala: o saguao abre com o codigo preenchido. */
const linkDaSala = (codigo) => `${location.origin}/?sala=${encodeURIComponent(codigo)}`;

/** Na tela do presencial, o QR code para quem chega entrar pelo celular. */
function mostrarQrDaSala(sala) {
  const mostrar = Boolean(sala.config.presencial && souTelaDoPresencial());
  $('codigo-qr').hidden = !mostrar;
  if (!mostrar) return;
  const src = `/api/qr?texto=${encodeURIComponent(linkDaSala(sala.codigo))}`;
  const img = $('codigo-qr-img');
  if (img.getAttribute('src') !== src) img.setAttribute('src', src);
}

/** "📺 Presencial" no resumo, ou nada quando cada um joga no seu. */
const resumoDoPresencial = (sim) => (sim ? '<span>📺 <b>Presencial</b>, numa tela</span>' : '');

/** Esta aba nao joga: e a tela do jogo presencial, ou so assiste. */
const souTela = () => Boolean(estado.assistindo) || souTelaDoPresencial();
/**
 * So a tela do presencial (a TV): ela muda a cara da pagina. E o aparelho que
 * o lider escolheu na sala, ou a tela do campeonato presencial assistindo.
 */
const souTelaDoPresencial = () => Boolean(estado.sala?.config?.presencial
  && (estado.eu?.tela || (estado.assistindo && estado.telaDoCampeonato)));
/** Esta aba e o celular de quem joga no presencial: so teclado e opcoes. */
const souControle = () => Boolean(estado.sala?.config?.presencial && estado.eu && !estado.eu.tela);

/** A cara da pagina acompanha o papel: tela, controle ou o jogo de sempre. */
function sincronizarPresencial() {
  document.body.classList.toggle('presencial', Boolean(estado.sala?.config?.presencial));
  document.body.classList.toggle('presencial--tela', souTelaDoPresencial());
  document.body.classList.toggle('presencial--controle', souControle());
  // Na tela nao tem chat: o lado e da classificacao.
  $('placar-titulo').textContent = souTelaDoPresencial() ? 'Classificacao' : 'Placar';
}

function atualizarResumo() {
  const musical = modoMusical();
  const semCategorias = modoSemCategorias();
  const total = musical || semCategorias ? 1 : categoriasEscolhidas().length;
  const modo = estado.config.modos.find((m) => m.id === estado.escolhas.modo);
  const bagunca = Boolean(modo && modo.bagunca);
  $('resumo-config').innerHTML = semCategorias
    ? `
    <span>${modo.icone} ${modo.nome}</span>
    <span>Meta <b>${textoMeta(estado.escolhas.metaPontos)}</b></span>
    <span>👥 <b>${modo.minJogadores || 2}+</b> jogadores</span>
    ${resumoDoPresencial(estado.escolhas.presencial)}`
    : musical
    ? `
    <span>${modo.icone} ${modo.nome}</span>
    <span>${resumoDoFim(estado.escolhas)}</span>
    <span>Musica de ate <b>${estado.escolhas.limiteMusica}s</b></span>
    ${resumoDoPresencial(estado.escolhas.presencial)}`
    : `
    <span>${plural(total, 'categoria', 'categorias')}</span>
    <span>${modo ? modo.icone + ' ' + modo.nome : '—'}</span>
    ${bagunca ? resumoDaBagunca(estado.escolhas.perguntasAteSorteio, estado.escolhas.modosBagunca.size, estado.escolhas.segundosSorteio, estado.escolhas.pausarModoNovo) : ''}
    ${modo ? resumoDaResposta(modo.id, estado.escolhas.resposta, estado.escolhas.segundosAlternativas) : ''}
    ${modo && temFaixa(modo.id) ? resumoDaFaixa(estado.escolhas.faixa) : ''}
    <span>Meta <b>${textoMeta(estado.escolhas.metaPontos)}</b></span>
    <span><b>${estado.escolhas.segundosPorPergunta}s</b> por pergunta</span>
    ${resumoDaProporcao(estado.escolhas.proporcaoImagem)}
    ${resumoDaMusica(estado.escolhas.modo, estado.escolhas.proporcaoMusica)}
    ${resumoDoPresencial(estado.escolhas.presencial)}
    ${modo && modo.equipes ? '<span>👥 <b>4+</b> jogadores, em equipes</span>' : ''}`;

  $('btn-criar').disabled = total === 0 || (bagunca && estado.escolhas.modosBagunca.size === 0);
}

/** "Meta 120 pts" ou "15 musicas", conforme a partida acaba. */
function resumoDoFim(config, escala) {
  return config.fimPor === 'musicas' && modoMusical(config.modo)
    ? `<b>${config.totalMusicas}</b> musicas`
    : `Meta <b>${textoMeta(config.metaPontos, config.modo, escala)}</b>`;
}

/**
 * A mesma tela serve para criar a sala e para mudar as regras dela depois da
 * partida: so trocam o titulo, o botao e para onde o voltar leva.
 */
function modoDaTelaConfig(editando) {
  estado.editandoSala = editando;
  $('config-titulo').textContent = editando ? 'Alterar regras' : 'Configurar sala';
  $('config-sub').textContent = editando
    ? 'Mude o que quiser: a galera continua na mesma sala, com o mesmo codigo.'
    : 'Ajuste as regras antes de chamar a galera.';
  $('btn-criar-icone').textContent = editando ? '💾' : '🎉';
  $('btn-criar-texto').textContent = editando ? 'Salvar e voltar a sala' : 'Criar sala';
  avisar('aviso-config', '');
}

/** Marca, numa fileira de pilulas, a do valor atual. */
function marcarPilula(idCaixa, valor) {
  $(idCaixa).querySelectorAll('.pilula').forEach((p) => {
    p.classList.toggle('escolhida', p.dataset.valor === String(valor));
  });
}

/**
 * Traz para as escolhas da tela as regras que a sala tem agora — a aba pode
 * ter recarregado depois de criar a sala, e ai as escolhas eram as de fabrica.
 */
function aplicarConfigNasEscolhas(cfg) {
  const e = estado.escolhas;
  const modo = estado.config.modos.find((m) => m.id === cfg.modo);
  if (!modo) return;
  e.modo = cfg.modo;
  // A meta chega do servidor ja multiplicada pela escala do modo.
  e.resposta = cfg.resposta || 'escrever';
  e.segundosAlternativas = cfg.segundosAlternativas || 0;
  e.metaPontos = Math.round(cfg.metaPontos / escalaMeta(cfg.modo, e.resposta));
  e.segundosPorPergunta = cfg.segundosPorPergunta;
  e.proporcaoImagem = cfg.proporcaoImagem || 'livre';
  e.proporcaoMusica = cfg.proporcaoMusica || 'livre';
  e.presencial = Boolean(cfg.presencial);
  e.limiteMusica = cfg.limiteMusica;
  e.fimPor = cfg.fimPor || 'pontos';
  e.totalMusicas = cfg.totalMusicas;
  if (cfg.faixa) e.faixa = { ...cfg.faixa };
  if (modo.bagunca) {
    e.perguntasAteSorteio = cfg.perguntasAteSorteio;
    e.segundosSorteio = cfg.segundosSorteio;
    e.pausarModoNovo = Boolean(cfg.pausarModoNovo);
    e.modosBagunca = new Set(cfg.modosBagunca || []);
  }
  // Modo musical e Eu te conheço nao guardam categoria: fica a marcacao que ja estava.
  if (!modo.musical && !modo.semCategorias) {
    aplicarEscolhaDeCategorias(cfg);
  }

  document.querySelectorAll('.modo').forEach((m) => m.classList.toggle('escolhido', m.dataset.id === e.modo));
  $('input-meta').value = e.metaPontos;
  desenharPilulasDeMeta();
  marcarPilula('tempo-opcoes', e.segundosPorPergunta);
  marcarPilula('proporcao-opcoes', e.proporcaoImagem);
  $('proporcao-dica').textContent = dicaDaProporcao(e.proporcaoImagem);
  marcarPilula('musica-opcoes', e.proporcaoMusica);
  $('musica-dica').textContent = dicaDaMusica(e.proporcaoMusica);
  marcarPilula('presencial-opcoes', e.presencial);
  $('presencial-dica').textContent = DICAS_PRESENCIAL[e.presencial];
  marcarPilula('resposta-opcoes', e.resposta);
  marcarPilula('atraso-opcoes', e.segundosAlternativas);
  $('atraso-alternativas').hidden = e.resposta !== 'alternativas';
  $('resposta-dica').textContent = (estado.config.formasResposta || []).find((f) => f.id === e.resposta)?.descricao || '';
  marcarPilula('limite-opcoes', e.limiteMusica);
  marcarPilula('total-opcoes', e.totalMusicas);
  marcarPilula('bagunca-perguntas', e.perguntasAteSorteio);
  marcarPilula('bagunca-segundos', e.segundosSorteio);
  marcarPilula('bagunca-pausar', e.pausarModoNovo);
  sincronizarCategorias();
  if (estado.config.faixa) sincronizarFaixa();
  if (estado.config.bagunca) sincronizarBagunca();
  sincronizarModo();
}

/** O lider abre a configuracao com as regras da sala, para mudar sem criar outra. */
async function abrirEdicaoDaSala() {
  if (!estado.sala) return;
  await atualizarConfigSeMudou();
  aplicarConfigNasEscolhas(estado.sala.config);
  modoDaTelaConfig(true);
  mostrarTela('tela-config');
}

$('btn-fim-regras').addEventListener('click', abrirEdicaoDaSala);
$('btn-sala-regras').addEventListener('click', abrirEdicaoDaSala);

socket.on('sala:reconfigurada', () => {
  if (!estado.eu?.lider) brindar('⚙️ O lider mudou as regras da sala');
});

$('btn-criar').addEventListener('click', () => {
  const nickname = inputNickname.value.trim();
  if (!estado.editandoSala && nickname.length < 2) {
    mostrarTela('tela-lobby');
    return avisar('aviso-lobby', 'Digite um nickname com pelo menos 2 caracteres.');
  }
  if (!modoMusical() && !modoSemCategorias() && categoriasEscolhidas().length === 0) {
    return avisar('aviso-config', 'Escolha pelo menos uma categoria.');
  }
  const bagunca = estado.escolhas.modo === 'bagunca';
  if (bagunca && estado.escolhas.modosBagunca.size === 0) {
    return avisar('aviso-config', 'Deixe pelo menos um modo no sorteio da Bagunca.');
  }

  const config = {
    ...escolhaDeCategorias(),
    modo: estado.escolhas.modo,
    metaPontos: estado.escolhas.metaPontos,
    segundosPorPergunta: estado.escolhas.segundosPorPergunta,
    proporcaoImagem: estado.escolhas.proporcaoImagem,
    proporcaoMusica: estado.escolhas.proporcaoMusica,
    presencial: estado.escolhas.presencial,
    limiteMusica: estado.escolhas.limiteMusica,
    fimPor: estado.escolhas.fimPor,
    totalMusicas: estado.escolhas.totalMusicas,
    ...(temFaixa() ? { faixa: { ...estado.escolhas.faixa } } : {}),
    ...(temFormaResposta() ? {
      resposta: estado.escolhas.resposta,
      segundosAlternativas: estado.escolhas.resposta === 'alternativas' ? estado.escolhas.segundosAlternativas : 0
    } : {}),
    ...(bagunca ? {
      perguntasAteSorteio: estado.escolhas.perguntasAteSorteio,
      segundosSorteio: estado.escolhas.segundosSorteio,
      pausarModoNovo: estado.escolhas.pausarModoNovo,
      modosBagunca: [...estado.escolhas.modosBagunca]
    } : {})
  };

  if (estado.editandoSala) {
    return socket.emit('sala:configurar', { config }, (resposta) => {
      if (resposta?.erro) return avisar('aviso-config', resposta.erro);
      modoDaTelaConfig(false);
      estado.sala = resposta.sala;
      renderizarSala();
      mostrarTela('tela-sala');
      brindar('⚙️ Regras atualizadas');
    });
  }

  socket.emit('sala:criar', { nickname, config, cliente: carteirinha() }, (resposta) => {
    if (resposta.erro) return avisar('aviso-config', resposta.erro);
    avisar('aviso-config', '');
    estado.eu = resposta.eu;
    estado.sala = resposta.sala;
    salaLembrada.guardar(resposta.codigo);
    renderizarSala();
    mostrarTela('tela-sala');
  });
});

/* =====================================================================
   3. SALA DE ESPERA
   ===================================================================== */

function nomeCategoria(id) {
  const c = estado.config.categorias.find((x) => x.id === id);
  return c ? `${c.icone} ${c.nome}` : id;
}

function renderizarSala() {
  const sala = estado.sala;
  if (!sala) return;

  $('codigo-texto').textContent = sala.codigo;
  mostrarQrDaSala(sala);

  const modo = estado.config.modos.find((m) => m.id === sala.config.modo);
  // Categoria que entrou só com uma parte também conta.
  const emJogo = [...new Set([...sala.config.categorias, ...(sala.config.subs || []).map((s) => s.split(':')[0])])];
  $('resumo-sala').innerHTML = modo && modo.semCategorias
    ? `
    <span>${modo.icone} ${modo.nome}</span>
    <span>Meta <b>${sala.config.metaPontos} pts</b></span>
    ${resumoDoPresencial(sala.config.presencial)}`
    : modo && modo.musical
    ? `
    <span>${modo.icone} ${modo.nome}</span>
    <span>${resumoDoFim(sala.config, 1)}</span>
    <span>Musica de ate <b>${sala.config.limiteMusica}s</b></span>
    ${resumoDoPresencial(sala.config.presencial)}`
    : `
    <span>${modo ? modo.icone + ' ' + modo.nome : '—'}</span>
    ${modo && modo.bagunca ? resumoDaBagunca(sala.config.perguntasAteSorteio, (sala.config.modosBagunca || []).length, sala.config.segundosSorteio, sala.config.pausarModoNovo) : ''}
    ${resumoDaResposta(sala.config.modo, sala.config.resposta, sala.config.segundosAlternativas)}
    ${resumoDaFaixa(sala.config.faixa)}
    <span>Meta <b>${sala.config.metaPontos} pts</b></span>
    <span><b>${sala.config.segundosPorPergunta}s</b> por pergunta</span>
    ${resumoDaProporcao(sala.config.proporcaoImagem)}
    ${resumoDaMusica(sala.config.modo, sala.config.proporcaoMusica)}
    ${resumoDoPresencial(sala.config.presencial)}
    <span>${plural(emJogo.length, 'categoria', 'categorias')}</span>`;
  $('resumo-sala').title = emJogo.map(nomeCategoria).join(', ');

  // Nos modos em equipe a sala vira um time por caixa; nos outros, uma lista só.
  const porEquipes = Boolean(modo && modo.equipes);
  const lista = $('lista-jogadores');
  lista.innerHTML = '';
  lista.hidden = porEquipes;
  $('equipes-sala').hidden = !porEquipes;

  if (porEquipes) desenharEquipesDaSala();
  else for (const jogador of sala.jogadores) lista.appendChild(crachaDeJogador(jogador));

  $('contador-jogadores').textContent = `${sala.jogadores.length}/${estado.config.maxJogadores}`;

  const souLider = sala.jogadores.some((j) => j.id === estado.eu?.id && j.lider);
  $('btn-iniciar').hidden = !souLider;
  $('btn-sala-regras').hidden = !souLider;
  $('texto-espera').hidden = souLider;

  // Nao adianta apertar iniciar com a sala torta — o servidor recusa. A frase
  // do que falta vem pronta de la, para a regra morar em um lugar so.
  const falta = porEquipes ? (sala.formato && sala.formato.falta) : null;
  // Na Bagunca a dica so avisa: a partida comeca, e o modo em equipe entra
  // no sorteio quando a sala tiver gente para ele.
  const aviso = falta || equipesForaDaBagunca(sala);
  const dica = $('dica-equipes');
  dica.hidden = !aviso;
  dica.textContent = aviso || '';
  $('btn-iniciar').disabled = Boolean(falta);
}

/** Bagunca com pouca gente: quais modos em equipe ficam fora do sorteio, numa frase. */
function equipesForaDaBagunca(sala) {
  if (sala.config.modo !== 'bagunca' || !estado.config.bagunca) return null;
  const minimo = estado.config.bagunca.minEquipes;
  if (sala.jogadores.length >= minimo) return null;
  const fora = (sala.config.modosBagunca || [])
    .map((id) => estado.config.modos.find((m) => m.id === id))
    .filter((m) => m && m.equipes);
  if (!fora.length) return null;
  return `Com menos de ${minimo} na sala, ${fora.map((m) => m.nome).join(' e ')} ${
    fora.length > 1 ? 'ficam' : 'fica'} fora do sorteio.`;
}

/** Um jogador na lista da sala, com o botao de expulsar para o lider. */
function crachaDeJogador(jogador) {
  const sala = estado.sala;
  const item = criar('li', 'jogador');
  marcarForaDoAr(item, jogador);
  const souEu = jogador.id === estado.eu?.id;
  const souLiderAgora = sala.jogadores.some((j) => j.id === estado.eu?.id && j.lider);
  // Presencial, com a partida parada: o lider escolhe qual aparelho e a tela.
  const podeEscolherTela = souLiderAgora && sala.config.presencial && (sala.estado === 'lobby' || sala.estado === 'fim');

  item.innerHTML = `
    <button class="jogador__avatar${souEu ? ' jogador__avatar--meu' : ''}"
            type="button"${souEu ? ' title="Clique para trocar de icone"' : ' disabled'}>
      ${jogador.avatar}
    </button>
    <span class="jogador__nome">${escapar(jogador.nickname)}${souEu ? '<span class="jogador__voce">(voce)</span>' : ''}</span>
    ${jogador.lider ? '<span class="coroa">👑 Lider</span>' : ''}
    ${jogador.tela ? '<span class="coroa">📺 Tela</span>' : ''}
    ${podeEscolherTela && !jogador.tela ? '<button class="jogador__tela" type="button" title="Usar este aparelho como a tela (ele nao joga)">📺</button>' : ''}
    ${souLiderAgora && !souEu ? '<button class="jogador__expulsar" type="button" title="Expulsar da sala">✕</button>' : ''}`;

  if (souEu) {
    item.querySelector('.jogador__avatar').addEventListener('click', abrirEscolhaAvatar);
  }

  const botaoTela = item.querySelector('.jogador__tela');
  if (botaoTela) {
    botaoTela.addEventListener('click', () => {
      const quem = souEu ? 'Este aparelho' : jogador.nickname;
      if (!confirm(`${quem} vira a tela do jogo e nao joga. Continuar?`)) return;
      socket.emit('sala:tela', { jogadorId: jogador.id }, (r) => {
        if (r?.erro) avisar('aviso-sala', r.erro);
      });
    });
  }

  const botaoExpulsar = item.querySelector('.jogador__expulsar');
  if (botaoExpulsar) {
    botaoExpulsar.addEventListener('click', () => {
      if (!confirm(`Expulsar ${jogador.nickname} da sala?`)) return;
      socket.emit('sala:expulsar', { jogadorId: jogador.id }, (r) => {
        if (r?.erro) avisar('aviso-sala', r.erro);
      });
    });
  }

  return item;
}

/**
 * Os times da sala, com o botao de entrar embaixo de cada um.
 *
 * O formato — quantas equipes e de que tamanho — vem do servidor e e o lider
 * quem mexe nele, pelo + da direita e pelo + de baixo.
 */
function desenharEquipesDaSala() {
  const sala = estado.sala;
  const caixa = $('equipes-grade');
  caixa.innerHTML = '';

  const formato = sala.formato || {};
  const teto = formato.tamanho || sala.tetoEquipe || 1;
  const porId = new Map(sala.jogadores.map((j) => [j.id, j]));
  const time = formato.rotulo || 'equipe';

  desenharBotoesDeFormato(formato);
  desenharSemEquipe(formato, porId);

  for (const equipe of sala.equipes || []) {
    const bloco = criar('div', 'equipe-sala');
    bloco.style.setProperty('--cor-equipe', equipe.cor);
    const minha = equipe.jogadores.includes(estado.eu?.id);
    const cheia = equipe.jogadores.length >= teto;
    bloco.classList.toggle('minha', minha);

    const cabecalho = criar('div', 'equipe-sala__cabecalho');
    cabecalho.innerHTML = `<span class="equipe-sala__nome">${equipe.icone} ${escapar(equipe.nome)}</span>
      <span class="equipe-sala__contagem">${equipe.jogadores.length}/${teto}</span>`;
    bloco.appendChild(cabecalho);

    const lista = criar('ul', 'lista-jogadores');
    for (const id of equipe.jogadores) {
      const jogador = porId.get(id);
      if (jogador) lista.appendChild(crachaDeJogador(jogador));
    }
    bloco.appendChild(lista);

    const botao = criar('button', 'btn btn--fantasma equipe-sala__entrar');
    botao.type = 'button';
    botao.disabled = minha || cheia;
    botao.textContent = minha
      ? 'Voce joga aqui'
      : (cheia ? `${time === 'dupla' ? 'Dupla' : 'Equipe'} cheia` : `Entrar nesta ${time}`);
    botao.addEventListener('click', () => {
      socket.emit('sala:equipe', { equipeId: equipe.id }, (r) => {
        if (r?.erro) avisar('aviso-sala', r.erro);
      });
    });
    bloco.appendChild(botao);

    caixa.appendChild(bloco);
  }
}

/**
 * Liga os + e − ao que a sala aceita agora.
 *
 * So o lider mexe, entao para os outros os botoes somem — fica so a conta,
 * que todo mundo precisa ler para saber quantos cabem.
 */
function desenharBotoesDeFormato(formato) {
  const souLider = estado.sala.jogadores.some((j) => j.id === estado.eu?.id && j.lider);
  const equipes = formato.equipes || 0;
  const tamanho = formato.tamanho || 0;

  $('conta-equipes').textContent = plural(equipes, 'equipe', 'equipes');
  $('conta-tamanho').textContent = `${tamanho} por ${formato.rotulo || 'equipe'}`;

  const ligar = (id, mostrar, travado, dica) => {
    const botao = $(id);
    botao.hidden = !mostrar;
    botao.disabled = travado;
    botao.title = dica;
  };

  ligar('btn-mais-equipe', souLider, equipes >= formato.maxEquipes,
    equipes >= formato.maxEquipes ? `O maximo e ${formato.maxEquipes} equipes` : 'Mais uma equipe');
  ligar('btn-menos-equipe', souLider, equipes <= formato.minEquipes,
    equipes <= formato.minEquipes ? 'Sem duas equipes nao ha disputa' : 'Fechar a ultima equipe');
  ligar('btn-mais-tamanho', souLider, tamanho >= formato.maxTamanho,
    tamanho >= formato.maxTamanho ? `O maximo e ${formato.maxTamanho} por equipe` : 'Cabe mais um em cada equipe');
  ligar('btn-menos-tamanho', souLider, tamanho <= formato.minTamanho,
    tamanho <= formato.minTamanho ? 'Uma equipe precisa de dois' : 'Um a menos em cada equipe');
}

/** Quem ficou de fora porque nao havia vaga: o lider resolve no +. */
function desenharSemEquipe(formato, porId) {
  const lista = $('lista-sem-equipe');
  const sobrando = formato.semEquipe || [];
  lista.innerHTML = '';
  lista.hidden = sobrando.length === 0;

  for (const id of sobrando) {
    const jogador = porId.get(id);
    if (jogador) lista.appendChild(crachaDeJogador(jogador));
  }
}

function mudarFormato(campo, delta) {
  socket.emit('sala:formato', { campo, delta }, (r) => {
    if (r?.erro) avisar('aviso-sala', r.erro);
    else avisar('aviso-sala', '');
  });
}

$('btn-mais-equipe').addEventListener('click', () => mudarFormato('equipes', 1));
$('btn-menos-equipe').addEventListener('click', () => mudarFormato('equipes', -1));
$('btn-mais-tamanho').addEventListener('click', () => mudarFormato('tamanho', 1));
$('btn-menos-tamanho').addEventListener('click', () => mudarFormato('tamanho', -1));

/**
 * Balao para trocar o proprio icone.
 *
 * Os livres vem do servidor junto com o estado da sala, entao a lista nunca
 * mostra um icone que outra pessoa acabou de pegar.
 */
function abrirEscolhaAvatar() {
  const antigo = document.getElementById('balao-avatar');
  if (antigo) return antigo.remove(); // clicar de novo fecha

  const livres = estado.sala?.avataresLivres || [];
  if (!livres.length) return brindar('Nao sobrou nenhum icone livre');

  const balao = criar('div', 'balao');
  balao.id = 'balao-avatar';
  balao.innerHTML = '<span class="balao__titulo">Escolha seu icone</span>';

  const grade = criar('div', 'balao__grade');
  for (const avatar of livres) {
    const opcao = criar('button', 'balao__opcao');
    opcao.type = 'button';
    opcao.textContent = avatar;
    opcao.addEventListener('click', () => {
      socket.emit('sala:trocarAvatar', { avatar }, (r) => {
        if (r?.erro) brindar(r.erro);
      });
      balao.remove();
    });
    grade.appendChild(opcao);
  }
  balao.appendChild(grade);

  const meu = document.querySelector('.jogador__avatar--meu');
  (meu ? meu.parentElement : document.body).appendChild(balao);

  // Clicar fora fecha.
  setTimeout(() => {
    document.addEventListener('click', function fecha(e) {
      if (!balao.contains(e.target)) {
        balao.remove();
        document.removeEventListener('click', fecha);
      }
    });
  }, 0);
}

socket.on('sala:expulso', () => {
  salaLembrada.esquecer();
  estado.sala = null;
  estado.eu = null;
  pararAnimacao();
  pararAudio();
  mostrarTela('tela-lobby');
  avisar('aviso-lobby', 'O lider tirou voce da sala.');
});

$('codigo-valor').addEventListener('click', async () => {
  const codigo = estado.sala?.codigo;
  if (!codigo) return;
  try {
    await navigator.clipboard.writeText(codigo);
  } catch {
    // Sem permissão de área de transferência: o jogador copia na mão.
  }
  const aviso = $('codigo-copiado');
  aviso.classList.add('visivel');
  setTimeout(() => aviso.classList.remove('visivel'), 1600);
});

$('btn-iniciar').addEventListener('click', () => {
  socket.emit('sala:iniciar', {}, (resposta) => {
    if (resposta?.erro) avisar('aviso-sala', resposta.erro);
  });
});

function sairDaSala() {
  if (estado.assistindo) return pararDeAssistir();
  // Sair no botao e de proposito: a aba esquece a sala e nao tenta voltar.
  salaLembrada.esquecer();
  const doCampeonato = Boolean(estado.sala?.config?.competitivo && estado.campeonato);
  const codigo = estado.sala?.codigo;
  socket.emit('sala:sair', {}, () => {
    // O codigo fica no campo: quem saiu so para trocar de nick volta em um toque.
    if (codigo && !doCampeonato) inputCodigo.value = codigo;
    estado.eu = null;
    estado.sala = null;
    pararAnimacao();
    // Saindo de uma partida do campeonato, volta para a chave dele.
    if (doCampeonato) renderizarCampeonato();
    mostrarTela(doCampeonato ? 'tela-campeonato' : 'tela-lobby');
  });
}

$('btn-sair-sala').addEventListener('click', sairDaSala);
$('btn-sair-jogo').addEventListener('click', () => {
  if (confirm(estado.assistindo ? 'Parar de assistir e voltar para a chave?' : 'Sair da sala e voltar ao inicio?')) sairDaSala();
});
$('btn-fim-sair').addEventListener('click', sairDaSala);

/* =====================================================================
   4. JOGO
   ===================================================================== */

const revelacao = $('revelacao');
const jogo = $('jogo');
const barraTempo = $('barra-tempo');
const cronometro = $('cronometro');
const caixaChat = $('chat-mensagens');
const formChat = $('chat-form');
const inputChat = $('chat-input');

function escapar(texto) {
  const div = document.createElement('div');
  div.textContent = texto;
  return div.innerHTML;
}

/**
 * O modo da rodada no ar. Fora da Bagunca e o da sala; nela muda a cada
 * sorteio, e e por ele que a tela decide o que mostrar.
 */
const modoDaRodada = () => estado.sala?.modoDaRodada || estado.sala?.config.modo;

/** Na Bagunca, a etiqueta de cima diz de que modo e a rodada. */
function escreverModo() {
  const bagunca = estado.sala?.config.modo === 'bagunca';
  $('jogo-modo').hidden = !bagunca;
  if (!bagunca) return;
  const modo = estado.config.modos.find((m) => m.id === modoDaRodada());
  $('jogo-modo-nome').textContent = modo ? `${modo.icone} ${modo.nome}` : '';
}

/**
 * Esvazia uma barra no tempo pedido.
 *
 * Quem anima é o próprio navegador, por transition — assim a barra não depende
 * de a aba estar pintando quadros.
 */
/*
 * Os relogios que estao na tela agora: a barra, o numero e o aviso de
 * "acabando". A pausa congela os tres onde estiverem e, na volta, cada um
 * segue com o que faltava. Relogio que comeca com o jogo pausado (a vez do
 * carrossel quando alguem sai, por exemplo) ja nasce parado.
 */
const relogio = { barra: null, numero: null, urgencia: null };

/*
 * Na reprise (voltar no meio da rodada) cada evento chega com ha quanto tempo
 * ele aconteceu: os relogios e a musica nascem ja andados desse tanto.
 */
let haQuantoMs = 0;

function animarBarra(barra, totalMs) {
  const duracaoMs = Math.max(0, totalMs - haQuantoMs);
  const cheia = totalMs > 0 ? duracaoMs / totalMs : 0;
  relogio.barra = { el: barra, fim: Date.now() + duracaoMs, restante: duracaoMs, parada: estado.pausado };
  barra.style.transition = 'none';
  barra.style.transform = `scaleX(${cheia})`;
  void barra.offsetWidth; // força o navegador a aplicar o estado inicial
  if (estado.pausado) return;
  barra.style.transition = `transform ${duracaoMs}ms linear`;
  barra.style.transform = 'scaleX(0)';
}

/**
 * Conta os segundos que faltam dentro de um elemento.
 *
 * Em setInterval de propósito: em aba de fundo o navegador segura os quadros
 * do rAF, mas continua chamando o intervalo (no pior caso, uma vez por
 * segundo — que é exatamente a precisão de que um contador precisa).
 */
function contarSegundos(elemento, totalMs, aoZerar) {
  pararContagem();
  const duracaoMs = Math.max(0, totalMs - haQuantoMs);
  const fim = Date.now() + duracaoMs;
  relogio.numero = { el: elemento, fim, aoZerar, restante: duracaoMs, parado: estado.pausado };
  if (estado.pausado) {
    if (elemento) elemento.textContent = Math.ceil(duracaoMs / 1000);
    return;
  }

  const escrever = () => {
    const restante = Math.max(0, fim - Date.now());
    const segundos = Math.ceil(restante / 1000);
    if (elemento && elemento.textContent !== String(segundos)) {
      elemento.textContent = segundos;
    }
    if (restante <= 0) {
      pararContagem();
      if (aoZerar) aoZerar();
    }
    return segundos;
  };

  escrever();
  estado.contagem = setInterval(escrever, 200);
}

function pararContagem() {
  if (estado.contagem) {
    clearInterval(estado.contagem);
    estado.contagem = null;
  }
}

/** Cronômetro da pergunta: barra + número + aviso de "acabando". */
function contarTempo(barra, duracaoMs, mostrarSegundos) {
  animarBarra(barra, duracaoMs);
  if (!mostrarSegundos) return;

  cronometro.classList.remove('urgente');
  contarSegundos($('cronometro-num'), duracaoMs);
  vigiarUrgencia(duracaoMs);
}

/** O "urgente" acompanha o mesmo intervalo do número. */
function vigiarUrgencia(totalMs) {
  const duracaoMs = Math.max(0, totalMs - haQuantoMs);
  const fim = Date.now() + duracaoMs;
  pararUrgencia();
  relogio.urgencia = { fim, restante: duracaoMs, parada: estado.pausado };
  if (estado.pausado) return;
  estado.urgencia = setInterval(() => {
    const segundos = Math.ceil(Math.max(0, fim - Date.now()) / 1000);
    cronometro.classList.toggle('urgente', segundos <= 5 && segundos > 0);
    if (segundos <= 0) pararUrgencia();
  }, 200);
}

/** Congela a barra, o numero e o "acabando" onde estiverem. */
function pausarRelogios() {
  const agora = Date.now();
  const barra = relogio.barra;
  if (barra && !barra.parada) {
    barra.restante = Math.max(0, barra.fim - agora);
    // A barra anda por transition: para parar, fixa a escala de agora.
    const matriz = getComputedStyle(barra.el).transform;
    const escala = matriz && matriz.startsWith('matrix(') ? parseFloat(matriz.slice(7)) : 0;
    barra.el.style.transition = 'none';
    barra.el.style.transform = `scaleX(${escala})`;
    barra.parada = true;
  }
  const numero = relogio.numero;
  if (numero && !numero.parado && estado.contagem) {
    numero.restante = Math.max(0, numero.fim - agora);
    numero.parado = true;
    pararContagem();
  }
  const urgencia = relogio.urgencia;
  if (urgencia && !urgencia.parada && estado.urgencia) {
    urgencia.restante = Math.max(0, urgencia.fim - agora);
    urgencia.parada = true;
    pararUrgencia();
  }
}

/** Cada relogio segue com o que faltava quando a pausa comecou. */
function retomarRelogios() {
  const barra = relogio.barra;
  if (barra && barra.parada) {
    barra.parada = false;
    barra.fim = Date.now() + barra.restante;
    void barra.el.offsetWidth;
    barra.el.style.transition = `transform ${barra.restante}ms linear`;
    barra.el.style.transform = 'scaleX(0)';
  }
  const numero = relogio.numero;
  if (numero && numero.parado) {
    numero.parado = false;
    contarSegundos(numero.el, numero.restante, numero.aoZerar);
  }
  const urgencia = relogio.urgencia;
  if (urgencia && urgencia.parada) vigiarUrgencia(urgencia.restante);
}

function pararUrgencia() {
  if (estado.urgencia) {
    clearInterval(estado.urgencia);
    estado.urgencia = null;
  }
}

function pararAnimacao() {
  pararContagem();
  pararUrgencia();
}

/* --------------------- 4a. Revelação da categoria --------------------- */

socket.on('rodada:categoria', (dados) => {
  estado.acertou = false;
  estado.emRodada = true;
  estado.votei = false;
  mostrarVotacao(0, 0);
  if (estado.sala && dados.modo) estado.sala.modoDaRodada = dados.modo;

  mostrarTela('tela-jogo');
  jogo.hidden = true;
  esconderSorteio();
  revelacao.hidden = false;

  atualizarBotoesDePausa();
  $('revelacao-rodada').textContent = rotuloDaRodada(dados);
  $('revelacao-icone').textContent = dados.categoria.icone;
  $('revelacao-nome').textContent = dados.categoria.nome;
  $('revelacao-nome').style.color = '';

  contarTempo($('revelacao-barra'), dados.duracaoMs, false);
  contarSegundos($('revelacao-num'), dados.duracaoMs);
  $('revelacao-espera').hidden = true;

  estado.carregando = dados.imagem ? 'a imagem' : (dados.audio ? 'a musica' : null);
  // Presencial: a imagem e a musica sao da tela. O celular nao baixa nada.
  if (souControle()) { /* so o teclado */ }
  else if (dados.imagem) preCarregarImagem(dados.imagem, dados.rodada);
  else if (dados.audio) preCarregarAudio(dados.audio, dados.rodada);

  if (dados.placar) renderizarPlacar(dados.placar);
});

/**
 * "Rodada 4", e na Bagunca o que ela e: o modo sorteado, ou em que pergunta
 * do Modo Tempo a sala esta ate o proximo sorteio.
 */
function rotuloDaRodada(dados) {
  const bagunca = dados.bagunca;
  if (!bagunca) return `Rodada ${dados.rodada}`;
  if (bagunca.pergunta) return `Rodada ${dados.rodada} · ${bagunca.pergunta} de ${bagunca.de} ate o sorteio`;
  const modo = estado.config.modos.find((m) => m.id === dados.modo);
  return modo ? `Rodada ${dados.rodada} · ${modo.icone} ${modo.nome}` : `Rodada ${dados.rodada}`;
}

/* ------------------------- 4a2. Sorteio da Bagunca ------------------------- */

/*
 * A roleta gira pelos modos que podiam sair, freando, e para no sorteado.
 * Quem sorteia e o servidor — a roleta e so o espetaculo, e chega ao fim
 * com folga para a mesa ler a regra do modo (e as equipes, se for o caso)
 * antes de a tela da categoria entrar.
 */
let roleta = null;

socket.on('bagunca:sorteio', (dados) => {
  estado.emRodada = true;
  estado.votei = false;
  if (estado.sala) estado.sala.modoDaRodada = dados.modo.id;

  mostrarTela('tela-jogo');
  jogo.hidden = true;
  revelacao.hidden = true;
  $('sorteio').hidden = false;
  atualizarBotoesDePausa();

  $('sorteio-rodada').textContent = `Sorteio · rodada ${dados.rodada}`;
  pararContagem();
  contarTempo($('sorteio-barra'), dados.duracaoMs, false);
  girarRoleta(dados);

  if (dados.placar) renderizarPlacar(dados.placar);
});

function girarRoleta(dados) {
  clearTimeout(roleta);
  const caixa = $('sorteio');
  caixa.classList.remove('sorteio--parou');
  $('sorteio-desc').hidden = true;
  $('sorteio-equipes').hidden = true;

  const opcoes = dados.roleta && dados.roleta.length > 1 ? dados.roleta : null;
  if (!opcoes || haQuantoMs > 2000) return pararRoleta(dados);

  // Cada passo demora um pouco mais que o anterior: uns dois segundos ao todo.
  const PASSOS = 16;
  let passo = 0;
  let i = Math.floor(Math.random() * opcoes.length);
  const girar = () => {
    if (passo >= PASSOS) return pararRoleta(dados);
    const modo = opcoes[i++ % opcoes.length];
    $('sorteio-icone').textContent = modo.icone;
    $('sorteio-nome').textContent = modo.nome;
    passo += 1;
    roleta = setTimeout(girar, 45 + passo * passo);
  };
  girar();
}

function pararRoleta(dados) {
  roleta = null;
  $('sorteio-icone').textContent = dados.modo.icone;
  $('sorteio-nome').textContent = dados.modo.nome;
  $('sorteio').classList.add('sorteio--parou');

  const desc = $('sorteio-desc');
  desc.textContent = dados.modo.descricao || '';
  desc.hidden = !dados.modo.descricao;

  // Modo em equipe: as equipes sairam junto com o sorteio.
  const lista = $('sorteio-equipes');
  lista.innerHTML = '';
  lista.hidden = !dados.equipes;
  for (const equipe of dados.equipes || []) {
    const item = criar('li', 'sorteio__equipe');
    item.style.setProperty('--cor-equipe', equipe.cor);
    item.innerHTML = `<b>${equipe.icone} ${escapar(equipe.nome)}</b> ${
      equipe.jogadores.map(escapar).join(', ')}`;
    lista.appendChild(item);
  }
}

function esconderSorteio() {
  clearTimeout(roleta);
  roleta = null;
  $('sorteio').hidden = true;
}

/**
 * Baixa a musica da pergunta durante a tela da categoria e ja deixa o audio
 * parado no ponto sorteado. O aviso ao servidor e o mesmo da imagem: a
 * pergunta so abre quando todo mundo esta pronto para ouvir o mesmo pedaco
 * ao mesmo tempo — na Corrida musical, quem ouve dois segundos depois perde.
 *
 * Cada pre-carga ganha um numero: um aviso atrasado da rodada anterior nao
 * pula o audio da rodada nova para o ponto velho.
 */
let preCarga = 0;
function preCarregarAudio(audio, rodada) {
  const player = $('tocador-audio');
  const minha = ++preCarga;
  pararAudio();
  estado.musica = null;
  if (player.getAttribute('src') !== audio.url) player.src = audio.url;

  let avisou = false;
  const avisar = () => {
    if (avisou || minha !== preCarga) return;
    avisou = true;
    socket.emit('rodada:imagemPronta', { rodada });
  };
  // Pronto e: ja pulou para o ponto e tem audio dali para a frente.
  const quandoPulou = () => {
    if (minha !== preCarga) return;
    if (player.readyState >= 3) return avisar();
    player.addEventListener('canplay', avisar, { once: true });
  };
  const pular = () => {
    if (minha !== preCarga) return;
    player.addEventListener('seeked', quandoPulou, { once: true });
    player.currentTime = audio.inicio || 0;
  };
  // Musica que nao carrega avisa igual: esperar por ela so atrasaria a sala.
  player.addEventListener('error', avisar, { once: true });
  if (player.readyState >= 1) pular();
  else player.addEventListener('loadedmetadata', pular, { once: true });
}

/**
 * Baixa a imagem da pergunta enquanto a categoria esta na tela, e avisa o
 * servidor quando ela esta pronta para aparecer. O relogio da pergunta so
 * comeca depois do aviso de todo mundo: assim ninguem perde segundos olhando
 * um quadro vazio. A imagem vai direto no <img> da pergunta, que ainda esta
 * escondido — quando a pergunta abrir, ela ja esta la.
 */
function preCarregarImagem(url, rodada) {
  const img = $('pergunta-imagem');
  if (img.getAttribute('src') !== url) img.src = url;
  const avisar = () => socket.emit('rodada:imagemPronta', { rodada });
  // decode() espera baixar E decodificar: so o "load" ainda deixaria a
  // imagem grande pintando aos pedacos no primeiro segundo.
  const pronta = img.decode
    ? img.decode()
    : new Promise((ok, falhou) => {
      if (img.complete) return ok();
      img.addEventListener('load', ok, { once: true });
      img.addEventListener('error', falhou, { once: true });
    });
  // Imagem quebrada avisa igual: esperar por ela so atrasaria a sala.
  pronta.then(avisar, avisar);
}

// A tela da categoria acabou, mas ainda tem gente baixando a imagem.
socket.on('rodada:aguardando', ({ prontos, total, duracaoMs } = {}) => {
  const aviso = $('revelacao-espera');
  aviso.textContent = `Carregando ${estado.carregando || 'a imagem'} para todo mundo… ${prontos} de ${total} prontos`;
  if (aviso.hidden) {
    aviso.hidden = false;
    // A barra recomeça: e o tempo maximo que a sala espera.
    contarTempo($('revelacao-barra'), duracaoMs, false);
    $('revelacao-num').textContent = '';
  }
});

/* --------------------------- 4b. Pergunta --------------------------- */

// Charada de emoji ("Que filme estes emojis representam? 🦁👑🌅"): os emojis
// do fim do enunciado descem para uma linha propria, grandes como no telao.
// O teclado numerico (1️⃣) e a bandeira (🇺🇸) tambem contam como emoji.
const EMOJIS_NO_FIM = /^(.*?)\s*((?:[0-9#*]️?⃣|[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}‍️]|\s)+)$/u;

// Quem disse? ('Quem disse esta frase? "Eu sou seu pai."'): a citacao do fim
// do enunciado desce para um bloco proprio, entre aspas grandes, como as
// charadas de emoji. Precisa vir depois de um "?" — so a categoria Quem disse?
// escreve assim.
const FRASE_NO_FIM = /^(.*\?)\s*"([^"]+)"$/;

function escreverPergunta(texto) {
  const alvo = $('pergunta-texto');
  const citacao = String(texto ?? '').match(FRASE_NO_FIM);
  if (citacao) {
    alvo.textContent = citacao[1];
    const frase = criar('span', 'pergunta__frase');
    frase.textContent = citacao[2];
    alvo.appendChild(frase);
    return;
  }
  const partes = String(texto ?? '').match(EMOJIS_NO_FIM);
  if (!partes || !/\p{Extended_Pictographic}/u.test(partes[2])) {
    alvo.textContent = texto;
    return;
  }
  alvo.textContent = partes[1];
  const emojis = criar('span', 'pergunta__emojis');
  emojis.textContent = partes[2].trim();
  alvo.appendChild(emojis);
}

socket.on('rodada:pergunta', (dados) => {
  atualizarBotoesDePausa();
  revelacao.hidden = true;
  esconderSorteio();
  jogo.hidden = false;
  mostrarTela('tela-jogo');

  estado.acertou = false;
  // Rodada de lista: o microfone manda cada item falado.
  estado.rodadaLista = (dados.necessarias || 1) > 1 || Boolean(dados.livre);

  // Rodada de clicar numa alternativa (Alternativas, Qual e a musica): nao ha o
  // que escrever, entao o chat some e o teclado do celular fecha.
  const soCliques = Boolean(dados.opcoes || dados.alternativasEmMs);
  document.documentElement.classList.toggle('so-alternativas', soCliques);
  if (soCliques && document.activeElement === inputChat) inputChat.blur();

  // Qual e a musica: a barra das fotos de quem ja escolheu comeca vazia.
  estado.duracaoOpcoes = dados.opcoes ? dados.duracaoMs : null;
  const marcas = $('barra-marcas');
  marcas.innerHTML = '';
  marcas.style.height = '';
  marcas.hidden = !dados.opcoes;

  $('jogo-codigo').textContent = estado.sala?.codigo || '----';
  $('jogo-rodada').textContent = dados.rodada;
  escreverMeta(dados.rodada);
  escreverModo();

  // A categoria fica pequena, logo acima da pergunta.
  $('pergunta-categoria').style.setProperty('--cor-categoria', dados.categoria.cor);
  // A citacao do Quem disse? usa a mesma cor.
  $('pergunta-texto').style.setProperty('--cor-categoria', dados.categoria.cor);
  $('pergunta-categoria-icone').textContent = dados.categoria.icone;
  $('pergunta-categoria-nome').textContent = dados.categoria.nome;

  escreverPergunta(dados.pergunta);
  $('pergunta-texto').classList.remove('pergunta__texto--segredo', 'pergunta__texto--celular', 'pergunta__texto--secreta');
  $('mascara').textContent = dados.mascara || '';

  // Perguntas de música mostram o trecho da letra em destaque, uma linha
  // por vez — quebrar as linhas é o que faz o trecho parecer uma letra.
  const letra = $('letra');
  const linhas = Array.isArray(dados.letra) ? dados.letra : (dados.letra ? [dados.letra] : []);
  letra.innerHTML = '';
  for (const texto of linhas) {
    const linha = criar('span', 'letra__linha');
    linha.textContent = texto;
    letra.appendChild(linha);
  }
  letra.hidden = linhas.length === 0;

  // 1 eh bom 2 ok 3 eh demais: a primeira dica entra com a pergunta; as outras duas
  // chegam sozinhas no meio da rodada.
  mostrarDicas(dados.veni);

  // O mais perto: a referencia fica a vista o tempo todo.
  const escala = $('ranking-aviso');
  escala.hidden = !dados.ranking;
  if (dados.ranking) {
    const r = dados.ranking;
    escala.textContent = `Referencia: ${r.posicao}o, ${r.referencia} (a lista tem ${r.total}). `
      + `Cada um responde uma vez: quem cair mais perto do ${r.posicao}o leva mais — o ${
        r.posicao - 1}o e o ${r.posicao + 1}o empatam. Fora da lista, zero.`;
    escala.title = r.fonte || '';
  }

  // Modo Escalada: painel com quantas respostas faltam.
  estado.necessarias = dados.necessarias || 1;
  // Escalada da Bagunca: sem numero, conta so quantas a pessoa ja lembrou.
  estado.livre = Boolean(dados.livre);
  estado.meusItens = [];
  const painel = $('escalada');
  // No Carrossel e no Presente Grego o painel "suas respostas — so voce ve"
  // nao cabe: ali cada acerto e publico, senao a pessoa seguinte repete o que
  // ja saiu (e no leilao a mesa inteira acompanha a entrega).
  painel.hidden = estado.necessarias < 2 || Boolean(dados.carrossel) || Boolean(dados.presente)
    || Boolean(dados.eu) || Boolean(dados.maria);
  if (!painel.hidden) {
    $('escalada-itens').innerHTML = '';
    atualizarEscalada();
  }

  // Presencial: a musica toca so na tela.
  montarAudio(souControle() ? null : dados.audio, dados.audioInicio, dados.audioLimiteMs);
  desenharOpcoes(dados.opcoes);
  // Eu te conheço: as cartas. No celular do presencial tambem — e la que se arrasta.
  mostrarEu(dados.eu);

  const figura = $('pergunta-figura');
  if (dados.imagem && !souControle()) {
    // Ja veio carregada na tela da categoria: trocar o src de novo faria
    // o navegador recomecar.
    if ($('pergunta-imagem').getAttribute('src') !== dados.imagem) $('pergunta-imagem').src = dados.imagem;
    $('pergunta-imagem').alt = dados.pergunta;
    figura.hidden = false;
  } else {
    figura.hidden = true;
    $('pergunta-imagem').removeAttribute('src');
  }

  $('resultado').hidden = true;
  $('status-respostas').textContent = '';

  inputChat.disabled = souTela();
  // Modo Tempo e Escalada: cada palpite errado gasta uma das chances.
  inputChat.placeholder = dados.chances
    ? `Escreva sua resposta… (${plural(dados.chances, 'chance', 'chances')})`
    : 'Escreva sua resposta…';
  if (!('ontouchstart' in window) && !souTela()) inputChat.focus();

  // Modo Carrossel: a fila de jogadores e de quem é a vez.
  const carrossel = $('carrossel');
  estado.carrossel = dados.carrossel || null;
  carrossel.hidden = !dados.carrossel;
  // Fora do alfabetizado o quadro some (na Bagunca o modo muda a cada rodada).
  if (!dados.carrossel) desenharLetras(null);
  if (dados.carrossel) {
    estado.vivos = new Set(dados.carrossel.ordem);
    montarFilaCarrossel(dados.carrossel.ordem, null);
    // Sem numero de voltas: a roda gira ate sobrar um.
    $('carrossel-volta').textContent = 'ate sobrar um';
    // Alfabetizado: o quadro abre antes da primeira vez.
    desenharLetras(dados.carrossel.letras || null);
    // Enquanto a vez não chega, ninguém escreve.
    mostrarDitos(dados.carrossel.visivel ? [] : null);
    trancarChat('Espere a sua vez…');
  }

  // Pergunta secreta: cada palavra vira uma ficha fechada, que abre uma por
  // vez em 'secreta:vez'. A fila do carrossel mostra de quem e a vez.
  estado.secreta = dados.secreta ? { ...dados.secreta, abertas: [] } : null;
  carrossel.classList.toggle('carrossel--secreta', Boolean(dados.secreta));
  if (dados.secreta) {
    desenharSecreta([], dados.secreta.total);
    carrossel.hidden = false;
    estado.vivos = new Set(dados.secreta.ordem);
    montarFilaCarrossel(dados.secreta.ordem, null);
    $('carrossel-vez').classList.remove('minha');
    $('carrossel-vez').textContent = 'A pergunta esta escondida';
    $('carrossel-volta').textContent = plural(dados.secreta.total, 'palavra', 'palavras');
    mostrarDitos(null);
    trancarChat('Espere a sua vez…');
  }

  // Cante o refrao: o botao do microfone, e o relogio ate o refrao.
  mostrarCante(dados.cante);
  montarLetraCante(dados.cante);
  if (dados.cante) inputChat.placeholder = 'Aperte 🎤 Cantar quando souber. Aqui e so conversa…';

  // Presente Grego: o leilao acabou, a pergunta abriu para a mesa inteira e
  // agora so quem foi desafiado escreve.
  if (dados.presente) abrirEntregaDoPresente(dados.presente);
  else { $('presente').hidden = true; $('segredo').hidden = true; }

  if (!dados.presente) mensagemSistema(`Rodada ${dados.rodada} · ${dados.categoria.nome}`);

  // 1 eh bom 2 ok 3 eh demais: aqui o campo nao e chat, e um palpite fechado — ele so
  // aparece para a mesa quando o tempo da dica acaba.
  if (dados.veni) {
    inputChat.placeholder = 'Trave sua resposta — ninguem ve ate a janela fechar…';
    $('status-respostas').textContent = 'Ninguem palpitou ainda.';
  }

  if (dados.eu) {
    inputChat.placeholder = 'A resposta e o arrasto das cartas. Aqui e so conversa…';
    $('status-respostas').textContent = '';
  }

  // Maria vai com as outras: as cinco linhas do top. O chat fecha ate o resultado.
  mostrarMaria(dados.maria);
  // Senso Comum: o quadro fechado. A vez de chutar chega logo depois, em senso:vez.
  mostrarSenso(dados.senso);
  // Carta na manga: a primeira fase. As cartas de cada um chegam em 'carta:mao'.
  mostrarCarta(dados.carta, dados.duracaoMs);

  // Alternativas com atraso: so a pergunta por enquanto. As opcoes chegam em
  // 'rodada:alternativas', e o relogio da resposta comeca com elas.
  if (dados.alternativasEmMs) {
    inputChat.placeholder = 'As alternativas ja vem. Aqui e so conversa…';
    $('status-respostas').innerHTML = 'Alternativas em <b id="alternativas-num"></b>s';
    pararContagem();
    $('cronometro-num').textContent = '…';
    // O relogio da resposta ainda nao comecou: a barra fica cheia e parada.
    relogio.barra = null;
    barraTempo.style.transition = 'none';
    barraTempo.style.transform = 'scaleX(1)';
    contarSegundos($('alternativas-num'), dados.alternativasEmMs);
    return;
  }

  // Qual e a musica: a resposta e o clique, o chat e so conversa.
  if (dados.opcoes) {
    inputChat.placeholder = 'Clique numa das opcoes. Aqui e so conversa…';
    $('status-respostas').textContent = 'Ninguem escolheu ainda.';
  } else if (modoDaRodada() === 'corrida') {
    inputChat.placeholder = `Nome da musica ou quem canta… (${plural(dados.chances, 'chance', 'chances')})`;
  }

  pararContagem();
  // No carrossel o relógio é de cada vez, não da rodada: quem conta é
  // 'carrossel:vez'.
  if (dados.duracaoMs) contarTempo(barraTempo, dados.duracaoMs, true);
  // Celular: o teclado sobe so se esta pergunta e de digitar e o campo ficou
  // aberto (no carrossel, por exemplo, ele espera a sua vez).
  if ('ontouchstart' in window && !soCliques && !dados.cante && !dados.eu && !inputChat.disabled) abrirTeclado();
  else recolherTeclado();
});

/** Alternativas com atraso: a pergunta ja esta na tela, e agora vem as opcoes. */
socket.on('rodada:alternativas', ({ opcoes, duracaoMs } = {}) => {
  if (!opcoes) return;
  estado.duracaoOpcoes = duracaoMs;
  const marcas = $('barra-marcas');
  marcas.innerHTML = '';
  marcas.hidden = false;
  desenharOpcoes(opcoes);
  inputChat.placeholder = 'Clique numa das opcoes. Aqui e so conversa…';
  recolherTeclado();
  $('status-respostas').textContent = 'Ninguem escolheu ainda.';
  pararContagem();
  if (duracaoMs) contarTempo(barraTempo, duracaoMs, true);
});

/** Deixa o campo de resposta indisponível com um aviso no lugar. */
function trancarChat(aviso) {
  // Pausado, o campo fica trancado: a mudanca vale para quando o jogo voltar.
  if (estado.pausado) {
    estado.chatDaPausa = { disabled: true, placeholder: aviso };
    return;
  }
  inputChat.disabled = true;
  inputChat.value = '';
  inputChat.placeholder = aviso;
  recolherTeclado();
}

/**
 * Libera o campo de resposta. `vez` diz se agora e hora de responder (o
 * teclado do celular sobe sozinho) ou so de conversar (fica recolhido).
 */
function destrancarChat(aviso, vez = true) {
  // Quem assiste uma partida do campeonato so le: o chat e dos jogadores.
  if (estado.assistindo) return trancarChat('Voce esta assistindo: so os jogadores escrevem.');
  if (estado.pausado) {
    estado.chatDaPausa = { disabled: false, placeholder: aviso };
    return;
  }
  inputChat.disabled = false;
  inputChat.placeholder = aviso;
  if (!('ontouchstart' in window)) inputChat.focus();
  else if (vez) abrirTeclado();
}

/** Desenha a fila do carrossel, marcando de quem é a vez e quem já saiu. */
function montarFilaCarrossel(ordem, jogadorDaVez) {
  const fila = $('carrossel-fila');
  fila.innerHTML = '';
  const porId = new Map((estado.placar || []).map((j) => [j.id, j]));

  for (const id of ordem) {
    const jogador = porId.get(id);
    const item = criar('li', 'carrossel__jogador');
    if (id === jogadorDaVez) item.classList.add('agora');
    if (estado.vivos && !estado.vivos.has(id)) item.classList.add('fora');
    item.innerHTML = `<span>${jogador ? jogador.avatar : '👤'}</span><span>${
      jogador ? escapar(jogador.nickname) : '—'}</span>`;
    fila.appendChild(item);
  }
}

/** Desenha a lista do que ja foi respondido nesta rodada. */
function mostrarDitos(ditos) {
  const caixa = $('carrossel-ditos');
  const lista = $('carrossel-lista');
  // No Carrossel as cegas o servidor manda null: nao existe lista para ver.
  if (!ditos) { caixa.hidden = true; estado.ditos = null; return; }
  lista.innerHTML = '';
  for (const nome of ditos) {
    const el = criar('li', 'carrossel__dito');
    el.textContent = nome;
    lista.appendChild(el);
  }
  // No alfabetizado o que ja saiu fica no quadro de letras, cada um na sua.
  caixa.hidden = ditos.length === 0 || Boolean(estado.letras);
  estado.ditos = ditos.slice();
}

/** A letra com que uma resposta comeca, como o servidor conta: sem acento. */
function letraInicial(texto) {
  const c = String(texto).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase().replace(/[^A-Z0-9]/g, '').charAt(0);
  return /^[A-Z]$/.test(c) ? c : null;
}

/**
 * Carrossel alfabetizado: o quadro das 26 letras. Livre, usada (com a
 * resposta e quem disse) ou sem resposta nenhuma na lista, ja riscada.
 * `null` esconde o quadro (os outros modos).
 */
function desenharLetras(letras) {
  const quadro = $('carrossel-letras');
  estado.letras = letras ? letras.map((l) => ({ ...l })) : null;
  quadro.hidden = !letras;
  if (!letras) return;
  quadro.innerHTML = '';
  for (const l of letras) {
    const el = criar('li', `alfabeto__letra alfabeto__letra--${l.estado}`);
    const letra = criar('span', 'alfabeto__l');
    letra.textContent = l.letra;
    el.appendChild(letra);
    if (l.estado === 'usada') {
      const dito = criar('span', 'alfabeto__dito');
      dito.textContent = l.forma;
      el.appendChild(dito);
      el.title = `${l.letra}: ${l.forma} — ${l.nickname}`;
    } else {
      el.title = l.estado === 'sem' ? `${l.letra}: nenhuma resposta comeca com ela` : `${l.letra}: livre`;
    }
    quadro.appendChild(el);
  }
  if ($('carrossel-ditos')) $('carrossel-ditos').hidden = true;
}

/** Marca a letra na hora do acerto, sem esperar a proxima vez (a ultima nao tem proxima). */
function marcarLetra(forma, nickname) {
  if (!estado.letras) return;
  const letra = letraInicial(forma);
  const alvo = estado.letras.find((l) => l.letra === letra);
  if (!alvo || alvo.estado === 'usada') return;
  Object.assign(alvo, { estado: 'usada', forma, nickname });
  desenharLetras(estado.letras);
}

/** Acrescenta um item na hora, sem esperar a proxima vez comecar. */
function registrarDito(nome) {
  if (estado.ditos === null) return;   // modo as cegas
  const ditos = estado.ditos || [];
  if (ditos.includes(nome)) return;
  mostrarDitos(ditos.concat(nome));
}

socket.on('carrossel:vez', (dados) => {
  estado.vivos = new Set(dados.vivos);
  // Alfabetizado: o quadro vem inteiro a cada vez (quem entrou no meio tambem ve).
  desenharLetras(dados.letras || null);
  // O às cegas manda `null` de propósito. Trocar por [] fazia o registrarDito
  // achar que havia lista e piscar a resposta embaixo até a próxima vez.
  mostrarDitos(dados.ditos);
  montarFilaCarrossel(dados.ordem, dados.jogadorId);

  const minha = dados.jogadorId === meuId();
  const porId = new Map((estado.placar || []).map((j) => [j.id, j]));
  const jogador = porId.get(dados.jogadorId);

  const rotulo = $('carrossel-vez');
  rotulo.classList.toggle('minha', minha);
  rotulo.textContent = minha ? 'Sua vez!' : `Vez de ${jogador ? jogador.nickname : '…'}`;
  $('carrossel-volta').textContent = dados.voltas
    ? `volta ${dados.volta} de ${dados.voltas}`
    : `volta ${dados.volta} · ate sobrar um`;

  if (minha) destrancarChat(dados.letras ? 'Rapido! Uma resposta numa letra livre…' : 'Rapido! Escreva sua resposta…');
  else trancarChat(`Vez de ${jogador ? jogador.nickname : 'outro jogador'}…`);

  pararContagem();
  contarTempo(barraTempo, dados.msPorVez, true);
});

/**
 * Pergunta secreta: a frase no lugar, com uma ficha fechada onde a palavra
 * ainda nao abriu. As palavras abrem em ordem sorteada, entao `abertas` tem
 * o tamanho da frase, com `null` nas fechadas. `nova` e o indice da que
 * acabou de abrir (so ela anima e ganha destaque). No fim da rodada `inteira`
 * traz a pergunta toda, e as que nao chegaram a abrir aparecem apagadas.
 */
function desenharSecreta(abertas, total, { nova = null, inteira = null } = {}) {
  const alvo = $('pergunta-texto');
  alvo.classList.add('pergunta__texto--secreta');
  alvo.innerHTML = '';
  for (let i = 0; i < total; i++) {
    const aberta = abertas[i] != null;
    const texto = aberta ? abertas[i] : (inteira ? inteira[i] : null);
    if (texto == null) {
      const ficha = criar('span', 'secreta__oculta');
      ficha.setAttribute('aria-label', 'palavra escondida');
      alvo.appendChild(ficha);
      continue;
    }
    const palavra = criar('span', 'secreta__palavra');
    palavra.textContent = texto;
    if (!aberta) palavra.classList.add('secreta__palavra--fechada');
    else if (i === nova) palavra.classList.add('secreta__palavra--nova');
    else palavra.classList.add('secreta__palavra--parada');
    alvo.appendChild(palavra);
  }
}

socket.on('secreta:vez', (dados) => {
  if (!estado.secreta) return;
  estado.secreta.abertas = dados.palavras;
  desenharSecreta(dados.palavras, dados.total, { nova: dados.nova });

  estado.vivos = new Set(dados.ordem);
  montarFilaCarrossel(dados.ordem, dados.jogadorId);
  const minha = dados.jogadorId === meuId();
  const jogador = (estado.placar || []).find((j) => j.id === dados.jogadorId);
  const nome = jogador ? jogador.nickname : 'outro jogador';
  const vale = plural(dados.valendo, 'ponto', 'pontos');

  const rotulo = $('carrossel-vez');
  rotulo.classList.toggle('minha', minha);
  rotulo.textContent = minha ? 'Sua vez! Um palpite so' : `Vez de ${nome}`;
  $('carrossel-volta').textContent = `valendo ${vale}`;

  if (minha) destrancarChat(`Valendo ${vale}! Qual e a resposta?`);
  else trancarChat(`Vez de ${nome}…`);

  pararContagem();
  contarTempo(barraTempo, dados.msPorVez, true);
});

socket.on('secreta:passou', (dados) => {
  if (dados.jogadorId === meuId()) trancarChat('A vez passou…');
  pararContagem();
  barraTempo.style.transform = 'scaleX(0)';
});

socket.on('carrossel:eliminado', (dados) => {
  estado.vivos = new Set(dados.vivos);
  if (estado.carrossel) montarFilaCarrossel(estado.carrossel.ordem, null);

  if (dados.jogadorId === meuId()) {
    trancarChat('Voce saiu desta rodada.');
    // Sem isto o rótulo continuava em "Sua vez!" depois de a pessoa cair.
    const rotulo = $('carrossel-vez');
    rotulo.classList.remove('minha');
    rotulo.textContent = 'Voce saiu desta rodada';
  }
});

/* --------------------- Pular a rodada por votação --------------------- */

/**
 * Desenha os dois botões de pular — o da tela de categoria e o do jogo.
 *
 * São dois porque a votação vale nas duas telas: dá para recusar a categoria
 * assim que ela aparece, e o voto continua valendo depois que a pergunta abre.
 */
function mostrarVotacao(votos, necessarios) {
  const texto = votos > 0 ? `${votos}/${necessarios}` : '';
  for (const [botao, marcador] of [['btn-pular', 'pular-votos'], ['btn-pular-rev', 'pular-votos-rev']]) {
    $(marcador).textContent = texto;
    $(botao).classList.toggle('votou', estado.votei);
  }
}

function votarPular() {
  socket.emit('sala:pular', {}, (r) => {
    if (r?.erro) return avisoParticular(r.erro);
    estado.votei = Boolean(r.votou);
    mostrarVotacao(r.votos, r.necessarios);
  });
}

$('btn-pular').addEventListener('click', votarPular);
$('btn-pular-rev').addEventListener('click', votarPular);

socket.on('rodada:pular', (dados) => {
  // O servidor manda quem votou, então o botão continua certo mesmo se o
  // callback do próprio clique chegar fora de ordem.
  estado.votei = dados.quem.includes(meuId());
  mostrarVotacao(dados.votos, dados.necessarios);
});

/* ------------------------ Modo Presente Grego ------------------------ */

/**
 * Limpa os blocos que só aparecem em alguns modos.
 *
 * O leilão entra na tela do jogo sem passar pelo `rodada:pergunta`, então
 * precisa apagar o que sobrou da rodada anterior por conta própria.
 */
function limparTabuleiro() {
  $('resultado').hidden = true;
  $('escalada').hidden = true;
  $('carrossel').hidden = true;
  $('letra').hidden = true;
  $('dicas').hidden = true;
  $('dicas').innerHTML = '';
  esconderPalpites();
  $('ranking-aviso').hidden = true;
  $('pergunta-figura').hidden = true;
  $('segredo').hidden = true;
  $('mascara').textContent = '';
  $('status-respostas').textContent = '';
  montarAudio(null);
  desenharOpcoes(null);
  mostrarEu(null);
  mostrarCarta(null);
}

/** Etiqueta de cima: a meta de pontos, ou em que musica a partida esta. */
function escreverMeta(rodada) {
  const config = estado.sala?.config;
  const porMusicas = Boolean(config && config.fimPor === 'musicas' && modoMusical(config.modo));
  $('jogo-meta-rotulo').textContent = porMusicas ? 'Musica' : 'Meta';
  $('jogo-meta').textContent = porMusicas
    ? `${rodada ?? estado.sala?.rodada ?? 0} de ${config.totalMusicas}`
    : config ? textoMeta(config.metaPontos, config.modo, 1) : '— pts';
}

/* --------------------------- Qual e a musica --------------------------- */

/** As quatro opcoes da rodada (ou nada, nos outros modos). */
function desenharOpcoes(opcoes) {
  const caixa = $('opcoes');
  caixa.innerHTML = '';
  caixa.hidden = !opcoes;
  estado.minhaOpcao = null;
  if (!opcoes) return;

  opcoes.forEach((texto, indice) => {
    const botao = criar('button', 'opcao');
    botao.type = 'button';
    botao.innerHTML = `<span class="opcao__letra">${'ABCD'[indice] || indice + 1}</span>`
      + `<span class="opcao__texto">${escapar(texto)}</span>`;
    // A tela do presencial mostra as opcoes, mas nao joga.
    if (souTela()) botao.disabled = true;
    else botao.addEventListener('click', () => escolherOpcao(indice));
    caixa.appendChild(botao);
  });
}

/**
 * Um clique por musica, sem troca. Ninguem fica sabendo na hora se acertou:
 * a certa so aparece no resultado.
 */
function escolherOpcao(indice) {
  if (estado.minhaOpcao !== null || estado.pausado) return;
  estado.minhaOpcao = indice;
  marcarMinhaOpcao(indice);

  socket.emit('sala:opcao', { indice }, (resposta) => {
    if (resposta?.erro) {
      estado.minhaOpcao = null;
      marcarMinhaOpcao(null);
      return avisoParticular(resposta.erro);
    }
    avisoParticular(modoDaRodada() === 'qual-musica'
      ? 'Resposta travada. A certa aparece quando a musica acabar.'
      : 'Resposta travada. A certa aparece quando o tempo acabar.');
  });
}

function marcarMinhaOpcao(indice) {
  [...$('opcoes').children].forEach((botao, i) => {
    botao.classList.toggle('escolhida', i === indice);
    botao.disabled = indice !== null;
  });
}

// Quantos ja clicaram — sem dizer em que, nem se acertaram. A foto de quem
// clicou fica na barra do tempo, no ponto em que ela estava naquele instante.
socket.on('qual:escolheu', ({ jogadorId, ms, quantos, total } = {}) => {
  $('status-respostas').textContent = `${quantos} de ${total} ja escolheram`;
  marcarNaBarra(jogadorId, ms);
});

function marcarNaBarra(jogadorId, ms) {
  const caixa = $('barra-marcas');
  const duracao = estado.duracaoOpcoes;
  if (caixa.hidden || !duracao || ms == null) return;
  const jogador = (estado.sala?.jogadores || []).find((j) => j.id === jogadorId);

  // A barra encolhe da direita para a esquerda: o ponto de quem clicou aos 2s
  // de 30s e onde a ponta dela estava, a 93% da largura.
  const onde = Math.min(98, Math.max(2, (1 - ms / duracao) * 100));
  const marca = criar('span', 'barra-marca' + (jogadorId === estado.eu?.id ? ' eu' : ''));
  marca.style.left = `${onde}%`;
  // Duas fotos coladas: a segunda desce uma linha para nao cobrir a primeira.
  const vizinhas = [...caixa.children].filter((m) => Math.abs(parseFloat(m.style.left) - onde) < 5).length;
  marca.style.top = `${vizinhas * 12}px`;
  caixa.style.height = `${Math.max(caixa.offsetHeight, 30 + vizinhas * 12)}px`;
  marca.title = `${jogador ? jogador.nickname : 'Alguem'} escolheu em ${(ms / 1000).toFixed(1)}s`;
  marca.innerHTML = `<span aria-hidden="true">${jogador ? jogador.avatar : '🎵'}</span><small>${(ms / 1000).toFixed(1)}s</small>`;
  caixa.appendChild(marca);
}

/**
 * No resultado: a certa em verde e, se a minha era outra, ela em vermelho. E
 * so agora, com todo mundo ja tendo escolhido (ou o tempo acabado), o bicho
 * de cada um aparece na opcao que marcou.
 */
function revelarOpcoes(opcoes, detalhes = []) {
  const botoes = [...$('opcoes').children];
  if (!opcoes || !botoes.length) return;
  botoes.forEach((botao, i) => {
    botao.disabled = true;
    botao.classList.toggle('certa', i === opcoes.certa);
    botao.classList.toggle('errada', i === estado.minhaOpcao && i !== opcoes.certa);

    const quem = detalhes.filter((d) => d.escolhaIndice === i);
    botao.querySelector('.opcao__quem')?.remove();
    if (!quem.length) return;
    const bichos = criar('span', 'opcao__quem');
    bichos.innerHTML = quem.map((d) => `<span class="opcao__bicho${d.jogadorId === estado.eu?.id ? ' eu' : ''}"
      title="${escapar(d.nickname)}">${d.avatar}</span>`).join('');
    botao.appendChild(bichos);
  });
}

/* ------------------------ 1 eh bom 2 ok 3 eh demais -------------------------- */

/** Comeca a lista de dicas da rodada (ou esconde, nos outros modos). */
function mostrarDicas(veni) {
  const lista = $('dicas');
  lista.innerHTML = '';
  lista.hidden = !veni;
  esconderPalpites();
  if (!veni) return;
  acrescentarDica(veni.dica, veni.indice, veni.vale);
}

function esconderPalpites() {
  const lista = $('palpites');
  if (!lista) return;
  lista.hidden = true;
  lista.innerHTML = '';
}

/**
 * Os palpites de todo mundo, abertos de uma vez.
 *
 * Enquanto a dica esta no ar ninguem ve nada — e o que faz o palpite valer:
 * se desse para ler o do vizinho, a primeira resposta certa valeria por todos.
 */
function mostrarPalpites(dados) {
  const lista = $('palpites');
  lista.innerHTML = '';
  lista.hidden = false;

  if (!dados.palpites.length) {
    const vazio = criar('li', 'palpite palpite--vazio');
    vazio.textContent = 'Ninguem arriscou nesta dica.';
    lista.appendChild(vazio);
    return;
  }

  for (const p of dados.palpites) {
    const item = criar('li', p.certo ? 'palpite palpite--certo' : 'palpite palpite--errado');
    // A resposta em cima e quem escreveu de subtitulo embaixo: o que a mesa
    // quer ler primeiro e o palpite, nao de quem ele e.
    item.innerHTML = `<span class="palpite__corpo">
        <span class="palpite__texto">${escapar(p.texto)}</span>
        <span class="palpite__quem">${escapar(p.avatar)} ${escapar(p.nickname)}</span>
      </span>
      <span class="palpite__marca">${p.certo ? '+' + dados.vale : '✗'}</span>`;
    lista.appendChild(item);
  }
}

/** Uma dica na tela, com quanto vale acertar a partir dela. */
function acrescentarDica(texto, indice, vale) {
  const lista = $('dicas');
  lista.hidden = false;

  const item = criar('li', 'dica');
  if (indice > 0) item.classList.add('dica--nova');
  item.innerHTML = `<span class="dica__texto">${escapar(texto)}</span>
    <span class="dica__vale">vale ${vale}</span>`;
  lista.appendChild(item);
}

socket.on('veni:dica', (dados) => {
  acrescentarDica(dados.dica, dados.indice, dados.vale);
  mensagemSistema(`Dica ${dados.indice + 1}: ${dados.dica} · agora vale ${dados.vale}`);

  // Janela nova: os palpites da anterior saem da tela e o relogio recomeca.
  esconderPalpites();
  $('status-respostas').textContent = 'Ninguem palpitou ainda.';
  destrancarChat('Trave sua resposta — ninguem ve ate a janela fechar…');
  pararContagem();
  if (dados.duracaoMs) contarTempo(barraTempo, dados.duracaoMs, true);
});

/** Quantos ja escreveram alguma coisa — o que, so no fim. */
socket.on('veni:palpitou', (dados) => {
  $('status-respostas').textContent = dados.quantos >= dados.total
    ? 'Todo mundo ja palpitou.'
    : `${dados.quantos} de ${dados.total} ja palpitaram`;
});

socket.on('veni:revelacao', (dados) => {
  mostrarPalpites(dados);
  if (dados.placar) renderizarPlacar(dados.placar);

  const certos = dados.palpites.filter((p) => p.certo);
  mensagemSistema(certos.length
    ? `${certos.map((p) => p.nickname).join(', ')} ${certos.length > 1 ? 'acertaram' : 'acertou'} — ${dados.vale} pts`
    : 'Ninguem acertou nesta dica.');

  $('status-respostas').textContent = certos.length
    ? `${certos.length} de ${dados.palpites.length} acertaram`
    : 'Nenhum acerto nesta dica.';

  trancarChat(dados.fim ? 'Fim da rodada…' : 'Ja vem a proxima dica…');
  pararContagem();
  contarTempo(barraTempo, dados.duracaoMs, true);
});

/* ---------------------------- Eu te conheço ---------------------------- */

/*
 * Cinco cartas numa fila, cada coisa com a sua cor, e o lugar (1o a 5o) em
 * cima. A cor e da coisa, nao do lugar: ela anda junto quando a carta e
 * arrastada, e no resultado da para bater o olho e ver onde cada uma foi parar.
 *
 * Arrastar e o jeito principal. Tocar numa carta e depois noutra troca as
 * duas de lugar — no celular, com o dedo cobrindo a carta, e mais facil.
 */
const CORES_EU = ['#e11d48', '#ea580c', '#16a34a', '#2563eb', '#9333ea'];

// A rodada no ar: { itens, escolhe, nickname, fase, ordem, mexe, travado }.
estado.conheco = null;

/** Desenha uma fila de cartas. `marcas[k]`: a carta do lugar k esta certa? */
function desenharFilaEu(alvo, itens, ordem, { mexe = false, marcas = null } = {}) {
  alvo.innerHTML = '';
  alvo.classList.toggle('eu__fila--mexe', mexe);

  const posicoes = criar('div', 'eu__posicoes');
  ordem.forEach((_, k) => {
    const lugar = criar('span', 'eu__posicao');
    lugar.textContent = `${k + 1}º`;
    posicoes.appendChild(lugar);
  });

  const cartas = criar('div', 'eu__cartas');
  ordem.forEach((item, k) => {
    const carta = criar('div', 'eu__carta');
    carta.dataset.item = item;
    carta.style.setProperty('--cor-carta', CORES_EU[item % CORES_EU.length]);
    carta.innerHTML = `<span class="eu__carta-texto">${escapar(itens[item])}</span>`;
    if (marcas) {
      carta.classList.add(marcas[k] ? 'eu__carta--certa' : 'eu__carta--errada');
      carta.insertAdjacentHTML('beforeend', `<i class="eu__marca">${marcas[k] ? '✓' : '✗'}</i>`);
    }
    cartas.appendChild(carta);
  });

  alvo.append(posicoes, cartas);
  ajustarTextoEu(cartas);
  if (mexe) ligarArrastoEu(cartas);
}

/**
 * Carta estreita (no celular sao uns 60px) e palavra comprida: "Refrigerante"
 * nao cabe. Em vez de quebrar a palavra no meio, a letra daquela carta
 * diminui ate a palavra caber; so o que nem em 9px cabe e quebrado.
 */
function ajustarTextoEu(cartas) {
  for (const texto of cartas.querySelectorAll('.eu__carta-texto')) {
    texto.style.fontSize = '';
    texto.classList.remove('eu__carta-texto--aperta');
    if (!texto.clientWidth) continue;   // painel escondido: nao ha o que medir
    let tamanho = parseFloat(getComputedStyle(texto).fontSize);
    while (texto.scrollWidth > texto.clientWidth && tamanho > 9) {
      tamanho -= 0.5;
      texto.style.fontSize = `${tamanho}px`;
    }
    if (texto.scrollWidth > texto.clientWidth) texto.classList.add('eu__carta-texto--aperta');
  }
}
window.addEventListener('resize', () => {
  document.querySelectorAll('#eu .eu__cartas').forEach(ajustarTextoEu);
});

/** A ordem que esta na tela agora: os itens, do 1o ao 5o lugar. */
const ordemDaFila = (cartas) => [...cartas.children].map((c) => Number(c.dataset.item));

/** Da para mexer nas cartas agora? */
const possoMexerEu = () => Boolean(estado.conheco && estado.conheco.mexe && !estado.conheco.travado
  && !estado.pausado);

/**
 * Anima as outras cartas do lugar antigo para o novo (FLIP): a fila muda de
 * uma vez no DOM, e cada carta desliza a diferenca.
 */
function reordenarComAnimacao(cartas, mexer, fixa = null) {
  const antes = new Map([...cartas.children].map((c) => [c, c.getBoundingClientRect().left]));
  mexer();
  for (const carta of cartas.children) {
    if (carta === fixa) continue;
    const dx = antes.get(carta) - carta.getBoundingClientRect().left;
    if (!dx) continue;
    carta.style.transition = 'none';
    carta.style.transform = `translateX(${dx}px)`;
    void carta.offsetWidth;
    carta.style.transition = '';
    carta.style.transform = '';
  }
}

function ligarArrastoEu(cartas) {
  let arrasto = null;
  let escolhida = null;   // tocar-e-trocar: a primeira carta tocada

  const soltarEscolhida = () => {
    if (escolhida) escolhida.classList.remove('eu__carta--escolhida');
    escolhida = null;
  };

  cartas.addEventListener('pointerdown', (e) => {
    const carta = e.target.closest('.eu__carta');
    if (!carta || !possoMexerEu() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    carta.setPointerCapture(e.pointerId);
    const caixa = carta.getBoundingClientRect();
    arrasto = {
      carta, id: e.pointerId, x0: e.clientX, y0: e.clientY,
      // Onde o dedo pegou a carta: ela anda presa nesse ponto.
      dx: e.clientX - caixa.left, dy: e.clientY - caixa.top, moveu: false
    };
  });

  cartas.addEventListener('pointermove', (e) => {
    if (!arrasto || e.pointerId !== arrasto.id) return;
    const { carta } = arrasto;
    if (!arrasto.moveu) {
      if (Math.hypot(e.clientX - arrasto.x0, e.clientY - arrasto.y0) < 6) return;
      arrasto.moveu = true;
      soltarEscolhida();
      carta.classList.add('eu__carta--arrastando');
    }
    if (!possoMexerEu()) return;

    // Em que lugar o dedo esta: a fila e dividida em cinco faixas iguais.
    const lista = [...cartas.children];
    const fila = cartas.getBoundingClientRect();
    const vaga = Math.max(0, Math.min(lista.length - 1,
      Math.floor((e.clientX - fila.left) / (fila.width / lista.length))));
    const atual = lista.indexOf(carta);
    if (vaga !== atual) {
      reordenarComAnimacao(cartas, () => {
        cartas.insertBefore(carta, vaga > atual ? lista[vaga].nextSibling : lista[vaga]);
      }, carta);
    }

    // A carta segue o dedo a partir do lugar em que ela esta agora.
    carta.style.transform = 'none';
    const base = carta.getBoundingClientRect();
    carta.style.transform = `translate(${e.clientX - arrasto.dx - base.left}px, ${
      e.clientY - arrasto.dy - base.top}px) rotate(-2deg) scale(1.06)`;
  });

  const soltar = (e) => {
    if (!arrasto || e.pointerId !== arrasto.id) return;
    const { carta, moveu } = arrasto;
    arrasto = null;

    if (moveu) {
      carta.classList.remove('eu__carta--arrastando');
      carta.style.transform = '';
      mandarRascunhoEu(ordemDaFila(cartas));
      return;
    }
    if (!possoMexerEu()) return;

    // Um toque: escolhe a carta, ou troca com a que ja estava escolhida.
    if (!escolhida) {
      escolhida = carta;
      carta.classList.add('eu__carta--escolhida');
    } else if (escolhida === carta) {
      soltarEscolhida();
    } else {
      const outra = escolhida;
      soltarEscolhida();
      reordenarComAnimacao(cartas, () => {
        const marcador = document.createComment('');
        cartas.replaceChild(marcador, carta);
        cartas.replaceChild(carta, outra);
        cartas.replaceChild(outra, marcador);
      });
      mandarRascunhoEu(ordemDaFila(cartas));
    }
  };
  cartas.addEventListener('pointerup', soltar);
  cartas.addEventListener('pointercancel', soltar);
}

/** Cada mexida vai para o servidor: se o tempo acabar, vale como ficou. */
function mandarRascunhoEu(ordem) {
  if (!estado.conheco) return;
  estado.conheco.ordem = ordem;
  socket.emit('eu:ordem', { ordem, final: false });
}

function confirmarEu() {
  const c = estado.conheco;
  if (!c || !possoMexerEu()) return;
  const ordem = ordemDaFila($('eu-fila').querySelector('.eu__cartas'));
  c.travado = true;
  $('eu-confirmar').disabled = true;
  socket.emit('eu:ordem', { ordem, final: true }, (resposta) => {
    if (resposta?.erro) {
      c.travado = false;
      $('eu-confirmar').disabled = false;
      return avisoParticular(resposta.erro);
    }
    c.ordem = ordem;
    $('eu-fila').classList.add('eu__fila--travada');
    $('eu-confirmar').hidden = true;
    $('eu-vez').innerHTML = c.souBase
      ? '<b>Confirmado!</b> Agora e ver quem te conhece de verdade.'
      : '<b>Confirmado!</b> Esperando o resto da mesa.';
  });
}
$('eu-confirmar').addEventListener('click', confirmarEu);

/**
 * A rodada abriu: todo mundo rankeia ao mesmo tempo. A base rankeia do jeito
 * dela; os outros tentam rankear igual a ela. Cada um comeca de uma ordem
 * sorteada aqui mesmo, no proprio navegador — se todos comecassem da mesma,
 * quem nao mexesse em nada acertaria a base que tambem nao mexeu.
 */
function mostrarEu(dados) {
  const painel = $('eu');
  painel.hidden = !dados;
  $('eu-todos').hidden = true;
  $('eu-fila').hidden = false;
  $('eu-legenda').hidden = false;
  $('eu-fila').classList.remove('eu__fila--travada', 'eu__fila--espera');
  if (!dados) {
    estado.conheco = null;
    $('eu-confirmar').hidden = true;
    return;
  }

  const souBase = dados.escolhe === meuId();
  const mexe = !souTela();
  const ordem = dados.itens.map((_, i) => i);
  for (let i = ordem.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ordem[i], ordem[j]] = [ordem[j], ordem[i]];
  }

  estado.conheco = {
    itens: dados.itens, escolhe: dados.escolhe, nickname: dados.nickname,
    ordem, mexe, souBase, travado: false
  };

  const quem = `${dados.avatar} ${escapar(dados.nickname)}`;
  const vale = `${dados.pontosPorLugar || 2} pts por coisa no lugar certo`;
  $('eu-vez').innerHTML = souTela()
    ? `A mesa esta rankeando. Quem chegar mais perto do ranking de <b>${quem}</b> leva mais.`
    : souBase
      ? '<b>Voce e a base!</b> Arraste do que voce mais gosta (1º) ao que menos gosta (5º) — a mesa tenta rankear igual a voce.'
      : `<b>Rankeie como ${quem} rankearia!</b> <span class="eu__vale">${vale}</span>`;

  desenharFilaEu($('eu-fila'), dados.itens, ordem, { mexe });
  if (!mexe) $('eu-fila').classList.add('eu__fila--espera');
  const botao = $('eu-confirmar');
  botao.hidden = !mexe;
  botao.disabled = false;
}

socket.on('eu:travou', ({ jogadorId, quantos, total } = {}) => {
  const base = estado.conheco && jogadorId === estado.conheco.escolhe && jogadorId !== meuId()
    ? ` · ${estado.conheco.nickname} (a base) ja confirmou` : '';
  $('status-respostas').textContent = `${quantos} de ${total} ja confirmaram${base}.`;
});

/** Uma fila de cartas pequenas, para a lista do resultado. */
function cartinhasEu(itens, ordem, certa) {
  return `<ol class="eu-cartinhas">${ordem.map((item, k) => {
    const marca = certa ? (item === certa[k] ? 'certa' : 'errada') : '';
    return `<li class="eu-cartinha ${marca ? 'eu-cartinha--' + marca : ''}" style="--cor-carta:${
      CORES_EU[item % CORES_EU.length]}" title="${k + 1}º"><span>${escapar(itens[item])}</span>${
      marca ? `<i>${marca === 'certa' ? '✓' : '✗'}</i>` : ''}</li>`;
  }).join('')}</ol>`;
}

/**
 * Resultado: o ranking da base em cartas grandes e, embaixo, uma linha por
 * pessoa — o nome, as cinco cartas dela (com o que bateu com a base) e os
 * pontos. As cartas ficam na mesma coluna das grandes de cima.
 */
function revelarEu(eu, detalhes = []) {
  if (!eu) return mostrarEu(null);
  $('eu').hidden = false;
  $('eu-confirmar').hidden = true;
  if (estado.conheco) estado.conheco.mexe = false;

  const base = `${eu.avatar} ${escapar(eu.nickname)}`;
  if (eu.ordem) {
    $('eu-vez').innerHTML = `O ranking de <b>${base}</b>`;
    desenharFilaEu($('eu-fila'), eu.itens, eu.ordem);
    $('eu-fila').classList.remove('eu__fila--travada', 'eu__fila--espera');
  } else {
    $('eu-vez').innerHTML = `<b>${base}</b> nao rankeou a tempo — sem base para comparar, ninguem pontua.`;
    $('eu-fila').hidden = true;
    $('eu-legenda').hidden = true;
  }

  const lista = $('eu-lista');
  lista.innerHTML = '';
  for (const d of detalhes) {
    if (!d.eu || d.eu.papel === 'fora') continue;
    const minha = d.jogadorId === meuId();
    const ehBase = d.eu.papel === 'rankeou';
    const item = criar('li', `eu-linha${minha ? ' eu-linha--minha' : ''}${ehBase ? ' eu-linha--base' : ''}`);
    // A base mostra o ranking dela sem marca; quem nem mexeu fica sem cartas.
    const meio = d.eu.ordem
      ? cartinhasEu(eu.itens, d.eu.ordem, ehBase ? null : eu.ordem)
      : '<span class="eu-linha__vazio">nao mexeu</span>';

    item.innerHTML = `
      <span class="eu-linha__nome" title="${escapar(d.nickname)}">${ehBase ? '🫶' : d.avatar} ${escapar(d.nickname)}</span>
      ${meio}
      <span class="eu-linha__pontos ${d.ganhou > 0 ? 'positivo' : ''}">${d.ganhou > 0 ? '+' + d.ganhou : '0'}</span>`;
    lista.appendChild(item);
  }
  $('eu-todos').hidden = !lista.children.length;
}

/* ------------------------ Maria vai com as outras ------------------------ */

/*
 * Cinco linhas, do 1o ao 5o, e um minuto para escrever. Cada letra vai para o
 * servidor (com um respiro): se o tempo acabar sem confirmar, vale o que
 * estava escrito. Enter pula para a linha seguinte e, na ultima, confirma.
 */
// A rodada no ar: { escrevo, travado, envio }.
estado.maria = null;

const camposMaria = () => [...$('maria-lista').querySelectorAll('.maria__campo')];
const listaMaria = () => camposMaria().map((c) => c.value.trim());
const possoEscreverMaria = () => Boolean(estado.maria && estado.maria.escrevo && !estado.maria.travado);

function mandarRascunhoMaria() {
  const m = estado.maria;
  if (!m) return;
  clearTimeout(m.envio);
  m.envio = setTimeout(() => {
    if (possoEscreverMaria()) socket.emit('maria:lista', { lista: listaMaria(), final: false });
  }, 300);
}

function confirmarMaria() {
  const m = estado.maria;
  if (!possoEscreverMaria()) return;
  clearTimeout(m.envio);
  const lista = listaMaria();
  m.travado = true;
  $('maria-confirmar').disabled = true;
  socket.emit('maria:lista', { lista, final: true }, (resposta) => {
    if (resposta?.erro) {
      m.travado = false;
      $('maria-confirmar').disabled = false;
      return avisoParticular(resposta.erro);
    }
    for (const campo of camposMaria()) campo.disabled = true;
    $('maria-lista').classList.add('maria__lista--travada');
    $('maria-confirmar').hidden = true;
    $('maria-vez').innerHTML = '<b>Confirmado!</b> Agora e esperar o resto da mesa.';
  });
}
$('maria-confirmar').addEventListener('click', confirmarMaria);

/** Monta as cinco linhas para quem escreve; quem nao escreve so acompanha. */
function mostrarMaria(dados) {
  const painel = $('maria');
  painel.hidden = !dados;
  $('maria-mesa').hidden = true;
  $('maria-lista').hidden = false;
  $('maria-lista').classList.remove('maria__lista--travada', 'maria__lista--resultado');
  const vinha = estado.maria;
  if (vinha) clearTimeout(vinha.envio);
  if (!dados) {
    estado.maria = null;
    $('maria-confirmar').hidden = true;
    // Rodada pulada ou cancelada no meio da escrita: o chat volta.
    if (vinha) destrancarChat('Digite uma mensagem…', false);
    return;
  }

  const escrevo = !souTela() && (!dados.quem || dados.quem.includes(meuId()));
  estado.maria = { escrevo, travado: false, envio: null };

  const lista = $('maria-lista');
  lista.innerHTML = '';
  if (escrevo) {
    for (let k = 0; k < dados.itens; k++) {
      const linha = criar('li', 'maria__linha');
      linha.innerHTML = `<span class="maria__lugar">${k + 1}º</span>
        <input class="maria__campo" type="text" maxlength="${dados.maxLetras}" autocomplete="off"
          autocapitalize="sentences" spellcheck="false" enterkeyhint="${k < dados.itens - 1 ? 'next' : 'done'}"
          aria-label="${k + 1}º lugar" />`;
      lista.appendChild(linha);
    }
    camposMaria().forEach((campo, k, todos) => {
      campo.addEventListener('input', mandarRascunhoMaria);
      campo.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (k < todos.length - 1) todos[k + 1].focus();
        else confirmarMaria();
      });
    });
  }

  const vale = `+${dados.pontosIgual} por coisa igual a de alguem · +${dados.pontosLugar} no mesmo lugar`;
  $('maria-vez').innerHTML = escrevo
    ? `<b>Escreva o seu top 5!</b> <span class="eu__vale">${vale}</span>`
    : `A mesa esta escrevendo o top 5… <span class="eu__vale">${vale}</span>`;
  $('maria-confirmar').hidden = !escrevo;
  $('maria-confirmar').disabled = false;
  $('status-respostas').textContent = `Ninguem confirmou ainda (0 de ${dados.escrevem}).`;
  // O chat fecha: o top de um viraria cola para os outros.
  trancarChat('Escreva o seu top 5 acima. O chat volta no resultado…');
  prepararCampos();
  if (escrevo && (usaTecladoDoJogo() || !('ontouchstart' in window))) setTimeout(() => camposMaria()[0]?.focus(), 50);
}

socket.on('maria:travou', ({ quantos, total } = {}) => {
  $('status-respostas').textContent = `${quantos} de ${total} ja confirmaram.`;
});

/*
 * O resultado do Maria e uma tabela: uma linha por pessoa, uma coluna por
 * lugar (1o a 5o). Cada coisa que mais de uma pessoa escreveu ganha uma cor,
 * a mesma em todas as linhas — da para bater o olho e ver quem pensou igual.
 * O que caiu no mesmo lugar para mais de uma pessoa ganha o 📍. O que so uma
 * pessoa escreveu fica cinza.
 */
const CORES_MARIA = ['#e11d48', '#2563eb', '#16a34a', '#ea580c', '#9333ea', '#0891b2', '#ca8a04', '#db2777',
  '#4f46e5', '#059669'];
const corMaria = (grupo) => CORES_MARIA[grupo % CORES_MARIA.length];

/** Uma celula da tabela: a coisa, pintada pela cor do grupo, com 📍 se coincidiu no lugar. */
function celulaMaria(texto, grupo, noLugar) {
  if (!texto) return '<li class="maria-celula maria-celula--vazia">—</li>';
  const cor = grupo === null || grupo === undefined ? '' : ` style="--cor-maria:${corMaria(grupo)}"`;
  const classe = grupo === null || grupo === undefined ? '' : noLugar ? ' maria-celula--lugar' : ' maria-celula--igual';
  return `<li class="maria-celula${classe}"${cor}${noLugar ? ` title="No mesmo lugar que mais ${noLugar}"` : ''}>
    <span>${escapar(texto)}</span>${noLugar ? '<i>📍</i>' : ''}</li>`;
}

/** Resultado: o que mais de um escreveu e, embaixo, o top de cada um lado a lado. */
function revelarMaria(maria, detalhes = []) {
  if (!maria) return mostrarMaria(null);
  if (estado.maria) {
    clearTimeout(estado.maria.envio);
    estado.maria.escrevo = false;
  }
  $('maria').hidden = false;
  $('maria-confirmar').hidden = true;
  $('maria-lista').hidden = true;

  const repetidas = maria.repetidas || [];
  $('maria-vez').innerHTML = '';

  const resumo = repetidas.map((r, g) => {
    const lugares = r.mesmoLugar.map((l) => `📍 ${l.pessoas} no ${l.lugar}º`).join(' · ');
    return `<li class="maria-repetida" style="--cor-maria:${corMaria(g)}">
      <i></i><b>${escapar(r.texto)}</b><span>${r.pessoas} pessoas${lugares ? ` · ${lugares}` : ''}</span></li>`;
  }).join('');

  const linhas = detalhes.filter((d) => d.maria && d.maria.papel !== 'fora').map((d) => {
    const m = d.maria;
    const minha = d.jogadorId === meuId();
    const meio = m.lista
      ? `<ol class="maria-celulas">${m.lista.map((t, k) => celulaMaria(t, m.grupo ? m.grupo[k] : null, m.noLugar[k])).join('')}</ol>`
      : '<span class="eu-linha__vazio">nao escreveu</span>';
    return `<li class="eu-linha maria-linha${minha ? ' eu-linha--minha' : ''}">
      <span class="eu-linha__nome" title="${escapar(d.nickname)}">${d.avatar} ${escapar(d.nickname)}</span>
      ${meio}
      <span class="eu-linha__pontos ${d.ganhou > 0 ? 'positivo' : ''}">${d.ganhou > 0 ? '+' + d.ganhou : '0'}</span></li>`;
  }).join('');

  const mesa = $('maria-mesa');
  mesa.hidden = false;
  mesa.innerHTML = `
    <p class="eu__vez eu__vez--todos">${repetidas.length
      ? 'Escreveram igual' : 'Ninguem escreveu nada igual — cada um pensou numa coisa.'}</p>
    ${resumo ? `<ul class="maria-repetidas">${resumo}</ul>` : ''}
    <p class="eu__vez eu__vez--todos">O top de cada um</p>
    <ol class="eu-lista">
      <li class="eu-linha maria-linha maria-linha--cabeca" aria-hidden="true"><span></span>
        <ol class="maria-celulas">${[1, 2, 3, 4, 5].map((n) => `<li>${n}º</li>`).join('')}</ol><span>pts</span></li>
      ${linhas}
    </ol>
    <p class="maria__legenda"><i class="maria-celula--igual"></i>mais de um escreveu
      <i class="maria-celula--lugar"></i>📍 no mesmo lugar · cinza: so a pessoa escreveu</p>`;
  destrancarChat('Digite uma mensagem…', false);
}

/* ---------------------------- Carta na manga ---------------------------- */

/*
 * Tres fases na mesma rodada: quem esta na vez escolhe a palavra e a carta,
 * os outros escolhem a carta deles, e todos menos ele votam. Clicar marca (e
 * ja avisa o servidor: se o tempo acabar, vale o que estava marcado);
 * confirmar trava.
 */
// A rodada no ar: { fase, narrador, nickname, avatar, palavra, sou, jogo,
// carta, escolhida, travado, minha }.
estado.carta = null;

const quemDaCarta = (c) => `${c.avatar} ${escapar(c.nickname)}`;

/** O que a pessoa fez na rodada, para a lista do resultado. */
function textoDaCarta(d) {
  if (d.papel === 'fora') return 'entrou depois';
  const votos = d.votos ? `${plural(d.votos, 'voto', 'votos')} na sua carta` : '';
  if (d.papel === 'vez') return votos || 'nenhum voto';
  const achou = d.achou ? 'achou a carta' : d.votou ? 'nao achou' : 'nao votou';
  return votos ? `${achou} · ${votos}` : achou;
}

/** Uma carta: a foto e o nome. `extra` e o que vai embaixo dela no resultado. */
function criarCarta({ imagem, nome }, { clicavel = false, extra = '' } = {}) {
  const el = criar(clicavel ? 'button' : 'div', 'carta-foto');
  if (clicavel) {
    el.type = 'button';
    el.setAttribute('aria-pressed', 'false');
  }
  el.innerHTML = `<img src="${escapar(imagem)}" alt="" draggable="false" />
    <span class="carta-foto__nome">${escapar(nome)}</span>${extra}`;
  return el;
}

function desenharCartas(cartas, opcoes = {}) {
  const mesa = $('carta-mesa');
  mesa.innerHTML = '';
  mesa.style.setProperty('--colunas-carta', Math.min(5, Math.max(3, cartas.length > 8 ? 5 : Math.ceil(cartas.length / (cartas.length > 5 ? 2 : 1)))));
  cartas.forEach((carta, k) => {
    const el = criarCarta(carta, opcoes);
    if (opcoes.clicavel) el.addEventListener('click', () => marcarCarta({ carta: k }));
    mesa.appendChild(el);
  });
}

const mandarCarta = (final, resposta) => {
  const c = estado.carta;
  socket.emit('carta:escolher', { fase: c.fase, carta: c.carta, palavra: c.escolhida, final }, resposta);
};

/** Marcou uma carta ou uma palavra. */
function marcarCarta(escolha) {
  const c = estado.carta;
  if (!c || !c.jogo || c.travado || estado.pausado) return;
  if (c.fase === 'voto' && escolha.carta === c.minha) return;
  if (escolha.carta !== undefined) c.carta = escolha.carta;
  if (escolha.palavra !== undefined) c.escolhida = escolha.palavra;
  mandarCarta(false);
  pintarEscolhaDaCarta();
}

function pintarEscolhaDaCarta() {
  const c = estado.carta;
  const marcar = (el, sim) => {
    el.classList.toggle('escolhida', sim);
    el.setAttribute('aria-pressed', String(sim));
  };
  [...$('carta-mesa').children].forEach((el, k) => {
    marcar(el, k === c.carta);
    el.disabled = c.travado || (c.fase === 'voto' && k === c.minha);
    el.classList.toggle('carta-foto--minha', c.fase === 'voto' && k === c.minha);
  });
  [...$('carta-palavras').children].forEach((el, k) => {
    marcar(el, k === c.escolhida);
    el.disabled = c.travado;
  });
  const botao = $('carta-confirmar');
  botao.hidden = !c.jogo || c.travado;
  botao.disabled = c.carta === null || (c.fase === 'vez' && c.escolhida === null);
  // A palavra some da tela do celular quando a pessoa rola ate as cartas:
  // o botao diz o que falta, e depois a dupla que vai ser confirmada.
  const texto = (caixa, k) => (k === null ? null : $(caixa).children[k]?.textContent.trim());
  const palavra = texto('carta-palavras', c.escolhida);
  const carta = texto('carta-mesa', c.carta);
  if (!carta) botao.textContent = 'Escolha uma carta';
  else if (c.fase === 'vez') botao.textContent = palavra ? `Confirmar: ${palavra} + ${carta}` : 'Escolha uma palavra';
  else botao.textContent = c.fase === 'voto' ? `Votar em ${carta}` : `Por na mesa: ${carta}`;
}

$('carta-confirmar').addEventListener('click', () => {
  const c = estado.carta;
  if (!c || !c.jogo || c.travado) return;
  const { fase } = c;
  c.travado = true;
  pintarEscolhaDaCarta();
  mandarCarta(true, (resposta) => {
    // A fase pode ter virado enquanto a resposta vinha.
    if (estado.carta !== c || c.fase !== fase) return;
    if (resposta?.erro) {
      c.travado = false;
      pintarEscolhaDaCarta();
      return avisoParticular(resposta.erro);
    }
    $('carta-vez').innerHTML = '<b>Confirmado!</b> Agora e esperar o resto da mesa.';
  });
});

/** Zera o painel para a fase que abre. */
function abrirFaseDaCarta(dados, jogo) {
  estado.carta = {
    ...dados, sou: dados.narrador === meuId() && !souTela(), jogo,
    carta: null, escolhida: null, travado: false, minha: null
  };
  $('carta').hidden = false;
  $('carta').classList.remove('carta--resultado');
  $('carta-mesa').innerHTML = '';
  $('carta-palavras').innerHTML = '';
  $('carta-palavras').hidden = true;
  $('carta-palavra').hidden = !dados.palavra;
  $('carta-palavra').textContent = dados.palavra || '';
  $('carta-confirmar').hidden = true;
  // No celular a caixa rola: cada fase comeca do alto, na palavra.
  document.querySelector('#jogo .pergunta').scrollTop = 0;
}

/** A rodada abriu: alguem esta escolhendo a palavra e a carta. */
function mostrarCarta(dados) {
  if (!dados) {
    $('carta').hidden = true;
    // Rodada pulada ou cancelada no meio: o chat volta.
    if (estado.carta) destrancarChat('Digite uma mensagem…', false);
    estado.carta = null;
    return;
  }
  const sou = dados.narrador === meuId() && !souTela();
  abrirFaseDaCarta(dados, sou);
  $('pergunta-texto').textContent = sou
    ? 'Sua vez: escolha uma palavra e uma carta'
    : `${dados.nickname} esta escolhendo uma palavra e uma carta`;
  $('carta-vez').innerHTML = sou
    ? 'Escolha a dupla que combina. Cada um que votar na sua carta te da <b>1 ponto</b>.'
    : `Quando a palavra sair, voce poe na mesa a carta que mais combina com ela. Depois, achar a carta de <b>${
      quemDaCarta(dados)}</b> vale <b>${dados.pontosAchar} pontos</b>.`;
  $('status-respostas').textContent = '';
  trancarChat('O chat volta no resultado…');
}

/** As cartas que so esta pessoa ve. */
socket.on('carta:mao', ({ fase, palavras, cartas } = {}) => {
  const c = estado.carta;
  if (!c || c.fase !== fase) return;
  if (palavras) {
    const caixa = $('carta-palavras');
    caixa.hidden = false;
    palavras.forEach((palavra, k) => {
      const botao = criar('button', 'carta__opcao');
      botao.type = 'button';
      botao.textContent = palavra;
      botao.addEventListener('click', () => marcarCarta({ palavra: k }));
      caixa.appendChild(botao);
    });
  }
  desenharCartas(cartas, { clicavel: true });
  pintarEscolhaDaCarta();
});

/** A palavra saiu (mesa), ou as cartas foram para a mesa (voto). */
socket.on('carta:fase', (dados) => {
  if (!estado.carta) return;   // chegou no meio: entra na proxima rodada
  const jogo = !souTela() && dados.quem.includes(meuId());
  abrirFaseDaCarta(dados, jogo);
  const { sou } = estado.carta;
  const quem = quemDaCarta(dados);

  if (dados.fase === 'mesa') {
    $('pergunta-texto').textContent = 'Qual carta combina mais com a palavra?';
    $('carta-vez').innerHTML = jogo
      ? `Ponha na mesa a sua carta. Cada voto nela vale <b>${dados.pontosVoto} ponto</b>.`
      : sou ? 'A sua palavra saiu. Os outros estao escolhendo a carta deles.'
        : 'Cada um esta escolhendo a carta dele.';
  } else {
    $('pergunta-texto').textContent = sou ? 'A mesa esta procurando a sua carta' : `Qual destas e a carta de ${dados.nickname}?`;
    $('carta-vez').innerHTML = jogo
      ? `Vote na carta que ${quem} escolheu para esta palavra. Acertou, <b>${dados.pontosAchar} pontos</b>.`
      : '';
    desenharCartas(dados.cartas, { clicavel: jogo });
    if (jogo) pintarEscolhaDaCarta();
  }
  $('status-respostas').textContent = `Ninguem confirmou ainda (0 de ${dados.total}).`;
  pararContagem();
  contarTempo(barraTempo, dados.duracaoMs, true);
});

/** Qual das cartas da mesa e a desta pessoa: nela nao da para votar. */
socket.on('carta:minha', ({ indice } = {}) => {
  const c = estado.carta;
  if (!c || c.fase !== 'voto') return;
  c.minha = indice;
  if (c.jogo) pintarEscolhaDaCarta();
  else $('carta-mesa').children[indice]?.classList.add('carta-foto--minha');
});

socket.on('carta:escolheu', ({ fase, quantos, total } = {}) => {
  if (!estado.carta || fase === 'vez') return;
  $('status-respostas').textContent = `${quantos} de ${total} ja confirmaram.`;
});

/** Resultado: a carta certa em destaque, o dono de cada uma e os icones de quem votou nela. */
function revelarCarta(dados) {
  if (!dados) return mostrarCarta(null);
  abrirFaseDaCarta(dados, false);
  $('carta').classList.add('carta--resultado');
  $('pergunta-texto').textContent = `A palavra de ${dados.nickname}`;
  $('carta-vez').innerHTML = '';
  desenharCartas(dados.cartas);
  const cartas = [...$('carta-mesa').children];
  dados.cartas.forEach((carta, k) => {
    const el = cartas[k];
    el.classList.toggle('carta-foto--certa', k === dados.certa);
    const dono = criar('span', 'carta-foto__dono');
    dono.textContent = carta.dono ? `${carta.dono.avatar} ${carta.dono.nickname}` : 'saiu da sala';
    el.appendChild(dono);
    // Embaixo da carta, o icone de cada um que votou nela.
    const lugar = criar('div', 'carta-lugar');
    el.replaceWith(lugar);
    const votos = criar('div', 'carta-lugar__votos');
    for (const v of carta.votos) {
      const icone = criar('span', 'carta-lugar__voto');
      icone.textContent = v.avatar;
      icone.title = v.nickname;
      icone.setAttribute('role', 'img');
      icone.setAttribute('aria-label', `voto de ${v.nickname}`);
      votos.appendChild(icone);
    }
    lugar.append(el, votos);
  });
  destrancarChat('Digite uma mensagem…', false);
}

/* ----------------------------- Senso Comum ----------------------------- */

/*
 * O quadro: uma linha fechada para cada resposta, da mais forte para a mais
 * fraca, que abre com o texto e a porcentagem quando alguem acerta. O chute
 * e o chat, escondido ate a vez fechar; quem saiu da rodada fica com o chat
 * trancado ate o resultado.
 */
// A rodada no ar: { linhas, outras, reveladas: Map(indice -> resposta) }.
estado.senso = null;

const nomeDe = (id) => {
  const j = (estado.placar || []).find((p) => p.id === id);
  return j ? `${j.avatar} ${escapar(j.nickname)}` : '?';
};

function desenharQuadroSenso({ todas = null, novas = [] } = {}) {
  const s = estado.senso;
  const quadro = $('senso-quadro');
  quadro.style.setProperty('--linhas-senso', Math.ceil(s.linhas / 2));
  quadro.innerHTML = '';
  for (let k = 0; k < s.linhas; k++) {
    const r = s.reveladas.get(k) || (todas && todas[k]) || null;
    const aberta = s.reveladas.has(k);
    const linha = criar('li', 'senso__linha' + (r ? ' senso__linha--aberta' : '')
      + (r && !aberta ? ' senso__linha--ninguem' : '') + (novas.includes(k) ? ' senso__linha--nova' : ''));
    linha.innerHTML = r
      ? `<span class="senso__num">${k + 1}</span><span class="senso__texto">${escapar(r.texto)}</span>
         <span class="senso__porcento">${r.porcento}%</span>`
      : `<span class="senso__num">${k + 1}</span><span class="senso__texto">?</span>`;
    if (r && r.acertou) linha.title = `${r.acertou} abriu`;
    quadro.appendChild(linha);
  }

  // O que passa das linhas do quadro: a contagem, e o que ja abriu ali.
  const outras = $('senso-outras');
  const fora = todas
    ? todas.slice(s.linhas)
    : [...s.reveladas.values()].filter((r) => r.indice >= s.linhas);
  outras.hidden = !s.outras;
  if (s.outras) {
    outras.innerHTML = `+ ${s.outras} ${s.outras === 1 ? 'resposta' : 'respostas'} com pouca gente`
      + (fora.length ? `: ${fora.map((r) => `${escapar(r.texto)} ${r.porcento}%`).join(' · ')}` : '');
  }
}

function mostrarSenso(dados) {
  const vinha = estado.senso;
  $('senso').hidden = !dados;
  $('senso-chutes').hidden = true;
  if (!dados) {
    estado.senso = null;
    if (vinha) destrancarChat('Digite uma mensagem…', false);
    return;
  }
  estado.senso = {
    linhas: dados.linhas, outras: dados.outras, vez: [],
    reveladas: new Map((dados.reveladas || []).map((r) => [r.indice, r]))
  };
  $('senso-vez').innerHTML = `O que <b>${dados.pessoas} pessoas</b> responderam no Maria vai com as outras. `
    + '<span class="eu__vale">acerto vale a % ÷ 10</span>';
  desenharQuadroSenso();
  trancarChat('Ja vai abrir a vez de chutar…');
}

socket.on('senso:vez', (dados) => {
  const s = estado.senso;
  if (!s) return;
  s.vez = dados.vez;
  $('senso-chutes').hidden = true;
  const minha = dados.vez.includes(meuId()) && !souTela();
  if (minha) destrancarChat('Seu chute — fica escondido ate o tempo acabar…');
  else trancarChat(dados.numero > 1 ? 'Voce saiu desta rodada. O chat volta no resultado…' : 'Voce entra na proxima rodada…');
  $('senso-vez').innerHTML = dados.numero === 1
    ? '<b>Todo mundo chuta!</b> Quem acertar a resposta mais alta continua.'
    : `<b>${minha ? 'Voce continua!' : 'Continuam chutando:'}</b> ${dados.vez.map(nomeDe).join(', ')}`;
  $('status-respostas').textContent = `Ninguem chutou ainda (0 de ${dados.vez.length}).`;
  pararContagem();
  contarTempo(barraTempo, dados.duracaoMs, true);
});

socket.on('senso:chutou', ({ quantos, total } = {}) => {
  $('status-respostas').textContent = quantos >= total ? 'Todo mundo da vez ja chutou.' : `${quantos} de ${total} ja chutaram.`;
});

socket.on('senso:revelacao', (dados) => {
  const s = estado.senso;
  if (!s) return;
  const antes = new Set(s.reveladas.keys());
  s.reveladas = new Map(dados.reveladas.map((r) => [r.indice, r]));
  desenharQuadroSenso({ novas: dados.reveladas.map((r) => r.indice).filter((k) => !antes.has(k)) });
  if (dados.placar) renderizarPlacar(dados.placar);

  const chutes = $('senso-chutes');
  chutes.hidden = false;
  chutes.innerHTML = dados.chutes.map((c) => `<li class="senso__chute ${c.acertou ? 'senso__chute--certo' : ''}">
      <span>${c.avatar} ${escapar(c.nickname)}</span>
      <b>${c.texto ? escapar(c.texto) : '—'}</b>
      <i>${c.acertou ? `✓ +${c.pontos}` : `✗ ${c.motivo}`}</i></li>`).join('');

  const seguem = dados.continuam.map(nomeDe);
  $('senso-vez').innerHTML = dados.fim
    ? '<b>Fim da rodada!</b> Ja vai abrir o quadro inteiro.'
    : `<b>Continua${seguem.length > 1 ? 'm' : ''}:</b> ${seguem.join(', ')}`;
  $('status-respostas').textContent = '';
  trancarChat(dados.fim ? 'Fim da rodada…' : 'Ja vem a proxima vez…');
  pararContagem();
  contarTempo(barraTempo, dados.duracaoMs, true);
});

/** Resultado: o quadro inteiro, com o que ninguem abriu apagado. */
function revelarSenso(dados) {
  if (!dados) return mostrarSenso(null);
  if (!estado.senso) {
    estado.senso = { linhas: Math.min(dados.linhas, dados.quadro.length), outras: 0, vez: [], reveladas: new Map() };
  }
  const s = estado.senso;
  s.linhas = Math.min(dados.linhas, dados.quadro.length);
  s.outras = Math.max(0, dados.quadro.length - s.linhas);
  s.reveladas = new Map(dados.quadro.filter((r) => r.acertou).map((r) => [r.indice, r]));
  $('senso').hidden = false;
  $('senso-vez').innerHTML = `O senso comum de <b>${dados.pessoas} pessoas</b>`;
  desenharQuadroSenso({ todas: dados.quadro });
  destrancarChat('Digite uma mensagem…', false);
}

/** No Leilao Geral cada um leiloa por si: nao ha parceiro, nem duvido. */
const leilaoGeral = () => modoDaRodada() === 'leilao-geral';

/** Dando dicas: leilao ao contrario, em duplas — o lance desce. */
const dandoDicas = () => modoDaRodada() === 'dando-dicas';

socket.on('leilao:comeco', (dados) => {
  revelacao.hidden = true;
  esconderSorteio();
  jogo.hidden = false;
  mostrarTela('tela-jogo');

  estado.acertou = false;
  estado.carrossel = null;
  estado.secreta = null;
  estado.presente = {
    equipes: dados.equipes, aposta: 0, equipeAposta: null,
    maxAposta: dados.maxAposta, reverso: Boolean(dados.reverso), fora: []
  };

  $('jogo-codigo').textContent = estado.sala?.codigo || '----';
  $('jogo-rodada').textContent = dados.rodada;
  escreverMeta(dados.rodada);
  escreverModo();

  $('pergunta-categoria').style.setProperty('--cor-categoria', dandoDicas() ? '#38bdf8' : '#f59e0b');
  $('pergunta-categoria-icone').textContent = dandoDicas() ? '💡' : (leilaoGeral() ? '🔨' : '🎁');
  $('pergunta-categoria-nome').textContent = dandoDicas()
    ? 'Dando dicas' : (leilaoGeral() ? 'Leilao geral' : 'Leilao');

  limparTabuleiro();

  // Quem vai responder não pode ler o enunciado: para essa pessoa a pergunta
  // chega só no fim do leilão, pelo `rodada:pergunta`.
  const souLeiloeiro = dados.equipes.some((d) => d.leiloeiro && d.leiloeiro.id === meuId());
  $('pergunta-texto').textContent = souLeiloeiro
    ? (dandoDicas() ? 'Vendo a palavra…' : 'Lendo a pergunta…')
    : souTela()
      ? (dandoDicas() ? 'Leilao rolando: a palavra e segredo de quem da as dicas.'
        : 'Leilao rolando: a pergunta aparece aqui quando ele acabar.')
    : dandoDicas()
      ? 'Seu parceiro esta leiloando por voce. Voce so descobre a palavra pelas dicas dele.'
      : 'Seu parceiro esta leiloando por voce. Voce so ve a pergunta quando o leilao acabar.';
  $('pergunta-texto').classList.toggle('pergunta__texto--segredo', !souLeiloeiro);
  // No leilao o enunciado e particular: o celular do presencial mostra.
  $('pergunta-texto').classList.add('pergunta__texto--celular');

  $('presente').hidden = false;
  $('presente-entrega').hidden = true;
  $('presente-forma').hidden = true;
  $('presente-itens').innerHTML = '';
  $('presente-itens').classList.toggle('presente__itens--dicas', dandoDicas());
  $('presente-fase').textContent = dandoDicas() ? 'Leilao ao contrario' : 'Leilao';
  $('presente-lance').textContent = 'sem lance ainda';
  desenharEquipes(null, null);

  trancarChat('O leilao esta rolando…');
  mensagemSistema(`Rodada ${dados.rodada} · ${
    dandoDicas() ? 'leilao ao contrario, em duplas'
      : leilaoGeral() ? 'leilao geral' : 'leilao em equipes'}`);
  pararContagem();
});

// Chega só para quem está leiloando.
socket.on('leilao:pergunta', (dados) => {
  // Dando dicas: quem leiloa nao le um enunciado — le a palavra que vai ter
  // que arrancar do parceiro, e ela fica a vista ate a rodada acabar.
  if (dados.segredo) {
    if (estado.presente) estado.presente.segredo = dados.segredo;
    $('pergunta-texto').textContent = 'Faca seu parceiro dizer:';
    mostrarSegredo(dados.segredo);
  } else {
    escreverPergunta(dados.pergunta);
  }
  $('pergunta-texto').classList.remove('pergunta__texto--segredo');
});

/** A palavra secreta em destaque, so na tela de quem da as dicas. */
function mostrarSegredo(palavra) {
  const caixa = $('segredo');
  caixa.textContent = palavra;
  caixa.hidden = !palavra;
}

/** Desenha as equipes com os papéis da rodada e quem está com a palavra. */
function desenharEquipes(equipeDaVez, equipeDoLance) {
  const lista = $('presente-equipes');
  lista.innerHTML = '';
  if (!estado.presente) return;

  for (const equipe of estado.presente.equipes) {
    const item = criar('li', 'presente__equipe');
    item.dataset.id = equipe.id;
    item.style.setProperty('--cor-equipe', equipe.cor);
    if (equipe.id === equipeDaVez) item.classList.add('agora');
    if (equipe.id === equipeDoLance) item.classList.add('topo');

    const quemResponde = equipe.respondedores?.length ? equipe.respondedores : [equipe.respondedor];
    const meu = [equipe.leiloeiro, ...quemResponde].some((p) => p && p.id === estado.eu?.id);
    if (meu) item.classList.add('minha');

    const fora = (estado.presente.fora || []).includes(equipe.id);
    if (fora) item.classList.add('fora');

    const lance = estado.presente.lances?.[equipe.id];
    const selo = lance ? `<span class="presente__valor">${lance}</span>` : '';
    const nomes = (icone, titulo, pessoa) => `<span class="presente__papel" title="${titulo}">${
      icone} ${escapar([].concat(pessoa).filter(Boolean).map((p) => p.nickname).join(' e ') || '—')}</span>`;

    item.innerHTML = leilaoGeral()
      ? `
      <span class="presente__equipe-nome">${equipe.icone} ${
        escapar(equipe.leiloeiro ? equipe.leiloeiro.nickname : equipe.nome)}</span>
      <span class="presente__papel">${fora ? 'passou' : 'no leilao'}</span>
      ${selo}`
      : dandoDicas()
        ? `
      <span class="presente__equipe-nome">${equipe.icone} ${escapar(equipe.nome)}</span>
      ${nomes('💡', 'leiloa e da as dicas', equipe.leiloeiro)}
      ${nomes('🤔', 'adivinha, sem ver a palavra', equipe.respondedor)}
      ${selo}`
        : `
      <span class="presente__equipe-nome">${equipe.icone} ${escapar(equipe.nome)}</span>
      ${nomes('🔨', 'leiloa esta rodada', equipe.leiloeiro)}
      ${nomes('🎁', 'responde esta rodada, sem ver a pergunta', quemResponde)}
      ${selo}`;
    lista.appendChild(item);
  }
}

socket.on('leilao:vez', (dados) => {
  if (!estado.presente) return;
  estado.presente.aposta = dados.aposta;
  estado.presente.vez = dados.jogadorId;

  const equipe = estado.presente.equipes.find((d) => d.id === dados.equipeId);
  const minha = dados.jogadorId === meuId();

  desenharEquipes(dados.equipeId, estado.presente.equipeAposta);

  $('presente-lance').textContent = dados.aposta > 0
    ? `lance na mesa: ${dandoDicas() ? plural(dados.aposta, 'dica', 'dicas') : dados.aposta}`
    : 'sem lance ainda';

  const vez = $('presente-vez');
  vez.classList.toggle('minha', minha);
  vez.textContent = minha
    ? (dandoDicas()
      ? 'Sua vez: em quantas dicas voce faz seu parceiro acertar?'
      : leilaoGeral()
        ? 'Sua vez: quantas voce consegue dizer sozinho?'
        : 'Sua vez: quantas o seu parceiro consegue dizer?')
    : `Vez de ${equipe && equipe.leiloeiro ? equipe.leiloeiro.nickname : '…'}`;

  const forma = $('presente-forma');
  forma.hidden = !minha;
  if (minha) {
    const campo = $('presente-input');
    const teto = dados.maximo ?? estado.presente.maxAposta ?? 60;
    campo.min = String(dados.minimo);
    campo.max = String(teto);
    // No leilao ao contrario o campo abre no lance mais seguro que ainda
    // cobre — um a menos que o da mesa; nos outros, no minimo para cobrir.
    campo.value = String(dandoDicas() ? teto : dados.minimo);
    campo.disabled = dados.podeApostar === false;
    $('presente-campo-rotulo').textContent = dandoDicas()
      ? 'Acerta em' : (leilaoGeral() ? 'Eu digo' : 'Meu parceiro diz');
    $('presente-apostar').disabled = dados.podeApostar === false;
    $('presente-apostar').textContent = dandoDicas() ? 'Faco em menos' : 'Apostar';

    const duvidar = $('presente-duvidar');
    const passar = $('presente-passar');
    duvidar.hidden = leilaoGeral() || dandoDicas();
    passar.hidden = !leilaoGeral() && !dandoDicas();
    duvidar.disabled = !dados.podeDuvidar;
    duvidar.title = dados.podeDuvidar
      ? `Duvido que a outra equipe faca ${dados.aposta}`
      : 'So da para duvidar de um lance que ja esta na mesa';
    passar.disabled = !dados.podePassar;
    passar.title = dados.podePassar
      ? 'Sai do leilao desta rodada'
      : 'Quem abre o leilao tem que apostar';
    if ((usaTecladoDoJogo() || !('ontouchstart' in window)) && !campo.disabled) campo.focus();
  }

  pararContagem();
  contarTempo(barraTempo, dados.msPorLance, true);
});

socket.on('leilao:passou', (dados) => {
  if (!estado.presente) return;
  estado.presente.fora = dados.fora || [];
  desenharEquipes(null, estado.presente.equipeAposta);
});

socket.on('leilao:lance', (dados) => {
  if (!estado.presente) return;
  estado.presente.aposta = dados.aposta;
  estado.presente.equipeAposta = dados.equipeId;
  estado.presente.lances = { [dados.equipeId]: dados.aposta };

  $('presente-lance').textContent = `lance na mesa: ${
    dandoDicas() ? plural(dados.aposta, 'dica', 'dicas') : dados.aposta}`;
  $('presente-forma').hidden = true;
  desenharEquipes(null, dados.equipeId);
});

socket.on('leilao:fim', (dados) => {
  if (!estado.presente) return;
  estado.presente.aposta = dados.aposta;
  estado.presente.respondedor = dados.respondedor;
  estado.presente.respondedores = dados.respondedores || [dados.respondedor];

  $('presente-forma').hidden = true;
  $('presente-fase').textContent = dandoDicas()
    ? 'Ninguem foi mais baixo!'
    : leilaoGeral() ? 'Ninguem cobriu!' : 'Duvidaram!';
  $('presente-lance').textContent = dandoDicas()
    ? `${plural(dados.aposta, 'dica', 'dicas')} para entregar`
    : `aposta cobrada: ${dados.aposta}`;
  desenharEquipes(dados.equipeDuvidou, dados.equipeAposta);

  const vez = $('presente-vez');
  const quemResponde = dados.respondedores || [dados.respondedor];
  const souEu = quemResponde.includes(meuId());
  const juntos = quemResponde.length > 1;
  // Quem responde junto comigo: "Bia" no celular da Ana.
  const parceiros = juntos
    ? quemResponde.filter((id) => id !== meuId())
      .map((id) => (estado.placar || []).find((j) => j.id === id)?.nickname).filter(Boolean).join(' e ')
    : '';
  const souODicador = dados.dicador === meuId();
  vez.classList.toggle('minha', souEu || souODicador);
  vez.textContent = dandoDicas()
    ? (souODicador
      ? `A dupla e sua! Prepare ${plural(dados.aposta, 'dica', 'dicas')} para ${dados.nicknameRespondedor}.`
      : souEu
        ? `${dados.nicknameDicador} vai te dar ${plural(dados.aposta, 'dica', 'dicas')}. Prepare-se!`
        : `${dados.nicknameDicador} tem ${plural(dados.aposta, 'dica', 'dicas')} para ${
          dados.nicknameRespondedor} acertar`)
    : leilaoGeral()
      ? (souEu
        ? `Voce levou o leilao! Prepare-se para dizer ${dados.aposta}.`
        : `${dados.nicknameRespondedor} levou o leilao e tem que dizer ${dados.aposta}`)
      : (souEu
        ? (juntos
          ? `${dados.nicknameDuvidou} duvidou! Voce e ${parceiros} tem que dizer ${dados.aposta}, juntos.`
          : `${dados.nicknameDuvidou} duvidou de voce! Prepare-se para dizer ${dados.aposta}.`)
        : `${dados.nicknameDuvidou} duvidou · ${dados.nicknameRespondedor} tem que dizer ${dados.aposta}`);

  pararContagem();
  contarTempo(barraTempo, dados.duracaoMs, true);
});

/** Depois do leilão a pergunta é pública e só o desafiado responde. */
function abrirEntregaDoPresente(presente) {
  if (!estado.presente) estado.presente = { equipes: [] };
  estado.presente.aposta = presente.aposta;
  estado.presente.respondedor = presente.respondedor;
  estado.presente.dicador = presente.dicador;
  estado.presente.entregues = [];

  if (dandoDicas()) return abrirEntregaDasDicas(presente);

  const quemResponde = presente.respondedores?.length ? presente.respondedores : [presente.respondedor];
  estado.presente.respondedores = quemResponde;
  const souEu = quemResponde.includes(meuId());
  const nomeDe = (id) => (estado.placar || []).find((j) => j.id === id)?.nickname;
  const nomesJuntos = (ids) => {
    const n = ids.map(nomeDe).filter(Boolean);
    return n.length > 1 ? `${n.slice(0, -1).join(', ')} e ${n[n.length - 1]}` : (n[0] || '');
  };
  const juntos = quemResponde.length > 1;
  const quem = { nickname: nomesJuntos(quemResponde) };
  const parceiros = nomesJuntos(quemResponde.filter((id) => id !== meuId()));

  $('presente').hidden = false;
  $('presente-forma').hidden = true;
  $('presente-fase').textContent = 'Entrega';
  $('presente-lance').textContent = `aposta de ${presente.aposta}`;
  desenharEquipes(presente.equipeAposta, presente.equipeAposta);

  const vez = $('presente-vez');
  vez.classList.toggle('minha', souEu);
  vez.textContent = souEu
    ? (juntos
      ? `Voce e ${parceiros}: ${presente.aposta} no total, somando os dois. Escreva no chat!`
      : `Voce prometeu ${presente.aposta}. Escreva no chat!`)
    : `${quem.nickname || (leilaoGeral() ? 'Quem levou o leilao' : 'A pessoa desafiada')
      } ${juntos ? 'tem que dizer, juntos,' : 'tem que dizer'} ${presente.aposta}`;

  $('presente-entrega').hidden = false;
  $('presente-itens').innerHTML = '';
  $('presente-rotulo').textContent = juntos
    ? 'respostas da equipe'
    : souEu ? 'suas respostas' : `respostas de ${quem.nickname || '…'}`;
  atualizarEntrega(0, presente.aposta);

  if (souEu) destrancarChat(`Diga ${plural(presente.aposta, 'resposta', 'respostas')}…`);
  else trancarChat(`${quem.nickname || 'Quem foi desafiado'} ${juntos ? 'estao' : 'esta'} respondendo…`);
}

/**
 * Dando dicas: a entrega tem duas pessoas escrevendo.
 *
 * Quem deu o lance manda as palavras — uma de cada vez, e só as que prometeu
 * — e o parceiro chuta. A mesa assiste: quem leiloou pelas outras duplas já
 * viu a palavra e entregaria tudo numa frase.
 */
function abrirEntregaDasDicas(presente) {
  const cracha = (id) => (estado.placar || []).find((j) => j.id === id);
  const adivinha = cracha(presente.respondedor);
  const dicador = cracha(presente.dicador);
  const souODicador = presente.dicador === meuId();
  const souEu = presente.respondedor === meuId();

  $('presente').hidden = false;
  $('presente-forma').hidden = true;
  $('presente-fase').textContent = 'Dicas';
  $('presente-lance').textContent = `teto de ${plural(presente.aposta, 'dica', 'dicas')}`;
  desenharEquipes(presente.equipeAposta, presente.equipeAposta);

  // A palavra continua a vista para quem esta dando as dicas, e so para ele.
  $('pergunta-texto').textContent = souODicador
    ? 'Faca seu parceiro dizer:'
    : 'Adivinhe a palavra pelas dicas.';
  mostrarSegredo(souODicador ? estado.presente.segredo : null);

  const vez = $('presente-vez');
  vez.classList.toggle('minha', souEu || souODicador);
  vez.textContent = souODicador
    ? `Uma palavra por dica. Voce tem ${plural(presente.aposta, 'dica', 'dicas')}.`
    : souEu
      ? `${dicador ? dicador.nickname : 'Seu parceiro'} esta te dando as dicas. Chute a vontade!`
      : `${dicador ? dicador.nickname : 'A dupla'} tenta em ${
        plural(presente.aposta, 'dica', 'dicas')} · ${adivinha ? adivinha.nickname : '…'} adivinha`;

  $('presente-entrega').hidden = false;
  $('presente-itens').innerHTML = '';
  $('presente-itens').classList.add('presente__itens--dicas');
  $('presente-rotulo').textContent = 'dicas dadas';
  atualizarEntrega(0, presente.aposta);

  if (souODicador) destrancarChat('Uma palavra por dica…');
  else if (souEu) destrancarChat('Chute a palavra!');
  else trancarChat(`${dicador ? dicador.nickname : 'A dupla'} esta dando as dicas…`);
}

socket.on('dicas:nova', (dados) => {
  const el = criar('li', 'presente__item presente__item--dica');
  el.textContent = `${dados.indice}. ${dados.dica}`;
  $('presente-itens').appendChild(el);
  atualizarEntrega(dados.indice, dados.total);

  // Gastou a ultima: quem deu as dicas nao tem mais o que fazer a nao ser
  // torcer, e o campo diz isso em vez de ficar convidando a escrever.
  if (dados.indice >= dados.total && dados.jogadorId === meuId()) {
    trancarChat('Suas dicas acabaram. Agora e torcer!');
  }
});

socket.on('dicas:acertou', (dados) => {
  $('presente-fase').textContent = 'Acertou!';
  $('presente-lance').textContent = `na dica ${dados.dicas} de ${dados.prometidas}`;
  const vez = $('presente-vez');
  vez.classList.add('minha');
  vez.textContent = `A palavra era ${dados.palavra}.`;
});

function atualizarEntrega(quantos, aposta) {
  const contador = $('presente-contador');
  contador.textContent = `${quantos} de ${aposta}`;
  contador.classList.toggle('completo', quantos >= aposta);
}

socket.on('presente:progresso', (dados) => {
  const el = criar('li', 'presente__item');
  const juntos = (estado.presente?.respondedores || []).length > 1;
  el.textContent = juntos && dados.nickname ? `${dados.item} · ${dados.nickname}` : dados.item;
  $('presente-itens').appendChild(el);
  atualizarEntrega(dados.quantos, dados.aposta);
});

$('presente-forma').addEventListener('submit', (evento) => {
  evento.preventDefault();
  const aposta = parseInt($('presente-input').value, 10);
  if (!Number.isInteger(aposta)) return avisoParticular('Escreva um numero inteiro.');

  socket.emit('sala:apostar', { aposta }, (resposta) => {
    if (resposta?.erro) avisoParticular(resposta.erro);
  });
});

$('presente-passar').addEventListener('click', () => {
  socket.emit('sala:passar', {}, (resposta) => {
    if (resposta?.erro) avisoParticular(resposta.erro);
  });
});

$('presente-duvidar').addEventListener('click', () => {
  socket.emit('sala:duvidar', {}, (resposta) => {
    if (resposta?.erro) avisoParticular(resposta.erro);
  });
});

/* --------------------------- Modo Escalada --------------------------- */

function atualizarEscalada() {
  const contador = $('escalada-contador');
  const quantos = estado.meusItens.length;
  contador.textContent = estado.livre
    ? `${quantos} ${quantos === 1 ? 'resposta' : 'respostas'}`
    : `${quantos} de ${estado.necessarias}`;
  contador.classList.toggle('completo', !estado.livre && quantos >= estado.necessarias);
}

function registrarItem(nome) {
  if (estado.meusItens.includes(nome)) return;
  estado.meusItens.push(nome);

  const el = criar('li', 'escalada__item');
  el.textContent = nome;
  $('escalada-itens').appendChild(el);
  atualizarEscalada();
}

/* ------------------------------ Audio -------------------------------- */

/**
 * Prepara o tocador da rodada.
 *
 * O arquivo e a musica inteira e a sala sorteia o ponto: todo mundo ouve o
 * mesmo pedaco, do segundo `inicio` ate o limite. A tela da categoria ja
 * baixou o audio e parou ali (preCarregarAudio), entao aqui e so dar o play.
 *
 * Tenta tocar sozinho, mas o navegador recusa som automatico em pagina sem
 * interacao recente. Quando recusa, o botao ganha destaque em vez de a
 * pergunta ficar muda sem ninguem entender por que — e o toque entra no ponto
 * em que os outros estao, nao no comeco do pedaco.
 */
function montarAudio(url, inicio = 0, limiteMs = null) {
  const caixa = $('tocador');
  const player = $('tocador-audio');

  pararAudio();
  estado.musica = null;

  if (!url) {
    caixa.hidden = true;
    player.removeAttribute('src');
    return;
  }

  caixa.hidden = false;
  caixa.classList.remove('tocando', 'travado', 'acabou');
  $('tocador-aviso').textContent = '';
  estado.musica = {
    inicio: inicio || 0,
    limite: limiteMs ? limiteMs / 1000 : Infinity,
    abriuEm: Date.now() - haQuantoMs,
    paradoMs: 0,       // quanto a rodada ficou pausada
    pausouEm: null
  };
  if (player.getAttribute('src') !== url) player.src = url;
  tocarNoPonto();
}

/** Segundos de musica que ja correram para a sala, sem contar a pausa. */
function musicaDecorrida() {
  const m = estado.musica;
  const pausaAgora = m.pausouEm ? Date.now() - m.pausouEm : 0;
  return Math.max(0, (Date.now() - m.abriuEm - m.paradoMs - pausaAgora) / 1000);
}

/** Toca do ponto em que a sala esta agora — ou avisa que o pedaco ja acabou. */
function tocarNoPonto() {
  const m = estado.musica;
  const player = $('tocador-audio');
  if (!m) return;

  const ponto = m.inicio + musicaDecorrida();
  if (ponto >= m.inicio + m.limite) return musicaAcabou();
  // Meio segundo de diferenca nao vale um pulo: pular tambem engasga.
  if (player.readyState >= 1 && Math.abs(player.currentTime - ponto) > 0.5) player.currentTime = ponto;
  else if (player.readyState < 1) {
    player.addEventListener('loadedmetadata', () => { player.currentTime = ponto; }, { once: true });
  }

  subirVolume(player);
  player.play()
    .then(() => marcarTocando(true))
    .catch(() => {
      // Autoplay bloqueado: quem toca e a pessoa.
      $('tocador').classList.add('travado');
      $('tocador-aviso').textContent = 'Toque para ouvir';
    });
}

/**
 * Entrada suave: o pedaco cai no meio de uma frase, e comecar no volume cheio
 * soa como um tranco. Sobe ate o volume que a pessoa escolheu. (O iPhone
 * ignora o volume do <audio>: la entra seco.)
 */
function subirVolume(player) {
  clearInterval(estado.subindoVolume);
  aplicarVolume(player);
  player.volume = 0;
  const comeco = Date.now();
  estado.subindoVolume = setInterval(() => {
    const fracao = Math.min(1, (Date.now() - comeco) / 600);
    player.volume = fracao * volumeDoAudio();
    if (fracao >= 1) clearInterval(estado.subindoVolume);
  }, 40);
}

/** O pedaco chegou ao limite da sala. */
function musicaAcabou() {
  const player = $('tocador-audio');
  player.pause();
  marcarTocando(false);
  $('tocador').classList.add('acabou');
  $('tocador-aviso').textContent = 'Fim do trecho';
}

function marcarTocando(sim) {
  $('tocador').classList.toggle('tocando', sim);
  $('tocador-botao').innerHTML = sim ? '&#10074;&#10074;' : '&#9654;';
}

function pararAudio() {
  const player = $('tocador-audio');
  if (!player) return;
  clearInterval(estado.subindoVolume);
  player.pause();
  marcarTocando(false);
}

$('tocador-botao').addEventListener('click', () => {
  const player = $('tocador-audio');
  $('tocador').classList.remove('travado');
  $('tocador-aviso').textContent = '';

  if (player.paused) {
    // A musica e da sala: voltar a tocar entra onde os outros estao.
    if (estado.musica) return tocarNoPonto();
    player.play().then(() => marcarTocando(true)).catch(() => {
      $('tocador-aviso').textContent = 'Nao consegui tocar este audio';
    });
  } else {
    player.pause();
    marcarTocando(false);
  }
});

// O limite: o arquivo e a musica inteira, quem para no fim do pedaco e a tela.
$('tocador-audio').addEventListener('timeupdate', () => {
  const m = estado.musica;
  const player = $('tocador-audio');
  if (m && !player.paused && player.currentTime >= m.inicio + m.limite) musicaAcabou();
});
// O timeupdate so vem a cada ~250 ms: o trecho passava do limite e, no Cante
// o refrao, vazava o comeco da frase. Enquanto toca, confere a cada 50 ms.
setInterval(() => {
  const m = estado.musica;
  const player = $('tocador-audio');
  if (m && m.limite !== Infinity && player && !player.paused &&
    player.currentTime >= m.inicio + m.limite) musicaAcabou();
}, 50);

/*
 * Destrava o som no primeiro toque na pagina.
 *
 * O iPhone so deixa tocar sozinho um <audio> que ja tocou dentro de um toque
 * da pessoa. Sem isso, na Corrida musical quem esta no celular teria que
 * tocar no "ouvir" a cada musica e largaria atras. Um instante de silencio no
 * primeiro toque (entrar, criar a sala, digitar o nome) resolve para o resto.
 */
const SILENCIO = 'data:audio/wav;base64,UklGRuwAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YcgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA==';
function destravarSom() {
  const player = $('tocador-audio');
  // Com musica carregada, mexer no src atrapalharia a rodada.
  if (estado.somDestravado || player.getAttribute('src')) return;
  player.src = SILENCIO;
  player.play()
    .then(() => {
      estado.somDestravado = true;
      player.pause();
      if (player.getAttribute('src') === SILENCIO) player.removeAttribute('src');
      document.removeEventListener('pointerdown', destravarSom, true);
      document.removeEventListener('keydown', destravarSom, true);
    })
    .catch(() => {
      if (player.getAttribute('src') === SILENCIO) player.removeAttribute('src');
    });
}
document.addEventListener('pointerdown', destravarSom, true);
document.addEventListener('keydown', destravarSom, true);

$('tocador-audio').addEventListener('ended', () => marcarTocando(false));
$('tocador-audio').addEventListener('error', () => {
  $('tocador').classList.remove('tocando');
  $('tocador-aviso').textContent = 'Audio indisponivel';
});

/* ------------------------------ Volume ------------------------------- */

// O volume e de cada navegador: fica guardado e vale para toda musica, da
// rodada e do trecho das estatisticas.
const VOLUME = 'pensarapido:volume';
const VOLUME_PADRAO = { nivel: 80, mudo: false };

function lerVolume() {
  try {
    const salvo = JSON.parse(localStorage.getItem(VOLUME));
    if (salvo && Number.isFinite(salvo.nivel)) {
      return { nivel: Math.min(100, Math.max(0, Math.round(salvo.nivel))), mudo: Boolean(salvo.mudo) };
    }
  } catch { /* sem armazenamento, ou guardado torto: fica o padrao */ }
  return { ...VOLUME_PADRAO };
}

function guardarVolume() {
  try { localStorage.setItem(VOLUME, JSON.stringify(estado.volume)); } catch { /* sem armazenamento: vale so ate fechar */ }
}

estado.volume = lerVolume();

// No iPhone o volume do <audio> e so do aparelho: a pagina escreve e ele
// continua em 1. La a barra nao mexeria em nada, entao fica so o mudo.
const volumeFixo = (() => {
  const teste = document.createElement('audio');
  teste.volume = 0.5;
  return teste.volume === 1;
})();

/**
 * O volume do <audio>, de 0 a 1, para o nivel da barra. A conta e o
 * quadrado: o ouvido sente o volume em escala, e na reta a metade de baixo
 * da barra seria quase toda alta.
 */
function volumeDoAudio() {
  return (estado.volume.nivel / 100) ** 2;
}

function aplicarVolume(player) {
  if (!player) return;
  player.muted = estado.volume.mudo || estado.volume.nivel === 0;
  player.volume = volumeDoAudio();
}

/** Mexeu no volume: vale na hora, inclusive no meio da entrada suave. */
function mudarVolume(mudanca) {
  Object.assign(estado.volume, mudanca);
  guardarVolume();
  clearInterval(estado.subindoVolume);
  aplicarVolume($('tocador-audio'));
  aplicarVolume(abaEstatisticas.audio);
  desenharVolume();
}

function desenharVolume() {
  const { nivel, mudo } = estado.volume;
  const calado = mudo || nivel === 0;
  const caixa = $('volume');
  caixa.classList.toggle('volume--mudo', calado);
  caixa.classList.toggle('volume--baixo', !calado && nivel < 50);
  const barra = $('volume-barra');
  barra.value = nivel;
  barra.hidden = volumeFixo;
  barra.style.setProperty('--nivel', `${calado ? 0 : nivel}%`);
  barra.setAttribute('aria-valuetext', calado ? 'Sem som' : `${nivel}%`);
  const botao = $('volume-mudo');
  botao.setAttribute('aria-pressed', String(calado));
  botao.setAttribute('aria-label', calado ? 'Ligar o som' : 'Tirar o som');
  botao.title = calado ? 'Ligar o som' : 'Tirar o som';
}

// Arrastar a barra liga o som de novo, como em qualquer tocador.
$('volume-barra').addEventListener('input', () => {
  mudarVolume({ nivel: Number($('volume-barra').value), mudo: false });
});

$('volume-mudo').addEventListener('click', () => {
  const { nivel, mudo } = estado.volume;
  // Calado pela barra no zero: o botao devolve um volume que se ouca.
  if (nivel === 0) return mudarVolume({ nivel: 50, mudo: false });
  mudarVolume({ mudo: !mudo });
});

desenharVolume();

/* ------------------------------- Chat -------------------------------- */

function adicionarMensagem(elemento) {
  caixaChat.appendChild(elemento);
  // Segura o histórico para o chat não crescer sem fim.
  while (caixaChat.children.length > 80) caixaChat.firstChild.remove();
  caixaChat.scrollTop = caixaChat.scrollHeight;
}

function mensagemSistema(texto, destaque = false) {
  const el = criar('div', 'msg msg--sistema' + (destaque ? ' destaque' : ''));
  el.textContent = texto;
  adicionarMensagem(el);
}

/**
 * Aviso que só quem escreveu enxerga — não vai para o chat de ninguém.
 *
 * `classe` troca a cor: o "quase" é amarelo, o item de lista é azul.
 * `dica` é a máscara de letras do "quase" ("c_ra"), que entra em destaque.
 */
function avisoParticular(texto, classe = 'msg--privado', dica = '') {
  const el = criar('div', `msg ${classe}`);
  el.innerHTML = `${escapar(texto)}
    ${dica ? `<code class="msg__mascara">${escapar(dica)}</code>` : ''}
    <span class="msg__so-voce">so voce esta vendo isto</span>`;
  adicionarMensagem(el);

  formChat.classList.remove('quase');
  void formChat.offsetWidth; // reinicia a animação
  formChat.classList.add('quase');
  setTimeout(() => formChat.classList.remove('quase'), 900);
}

/**
 * Item de lista acertado, no mesmo formato compacto do acerto — só que azul e
 * particular.
 *
 * Azul é a cor de "um item da lista"; verde fica reservado para quem fechou a
 * resposta inteira. Na Escalada a mensagem precisa ser particular: se fosse
 * pública, entregaria o item para os outros.
 */
function avisoDeItem(resposta) {
  const el = criar('div', 'msg msg--item');
  const eu = estado.eu || {};
  const quanto = resposta.pontos ? ` · +${resposta.pontos} pts` : '';
  const falta = resposta.necessarias && resposta.quantos != null && !resposta.livre
    ? ` · faltam ${resposta.necessarias - resposta.quantos}`
    : '';

  el.innerHTML = `${eu.avatar || ''} <b>${escapar(eu.nickname || 'Voce')}</b> acertou: `
    + `<b>${escapar(resposta.item)}</b>${quanto}${falta}`
    + '<span class="msg__so-voce">so voce esta vendo isto</span>';
  adicionarMensagem(el);
}

socket.on('chat:mensagem', (msg) => {
  if (msg.tipo === 'sistema') return mensagemSistema(msg.texto, msg.destaque);

  const souEu = msg.jogadorId === estado.eu?.id;

  if (msg.tipo === 'acerto') {
    // Acerto com `texto` é um item de lista (Carrossel, Presente Grego): azul.
    // Sem `texto`, é a resposta fechada da rodada: verde.
    // No às cegas o item vem sem `texto` (o nome não pode vazar), mas continua
    // sendo item de lista: `item` mantém o azul.
    const cor = (msg.texto || msg.item) ? 'msg--item' : 'msg--acerto';
    const el = criar('div', `msg ${cor}` + (souEu ? ' msg--eu' : ''));
    const quando = msg.ms != null ? ` em ${(msg.ms / 1000).toFixed(1)}s` : '';
    // No Carrossel vem tambem O QUE foi respondido: sem isso ninguem sabe o
    // que ja saiu, e repetir elimina.
    const oQue = msg.texto ? `: <b>${escapar(msg.texto)}</b>` : '';
    // No Presente Grego o item nao vale ponto na hora: a conta e no fim da
    // rodada, e e tudo ou nada.
    const ganho = msg.pontos ? ` · +${msg.pontos} pts` : '';
    // Filme de saga: acertou so a saga (metade), ou o filme com o bonus.
    const oQueAcertou = msg.saga ? 'acertou a saga' : 'acertou';
    const extra = msg.bonus ? ` (${msg.bonus} de bonus pelo filme)` : '';
    el.innerHTML = `${msg.avatar} <b>${escapar(msg.nickname)}</b> ${oQueAcertou}${oQue}${quando}${ganho}${extra}`;
    if (msg.texto && estado.carrossel) registrarDito(msg.texto);
    if (msg.texto && msg.item && estado.letras) marcarLetra(msg.texto, msg.nickname);
    adicionarMensagem(el);
    return;
  }

  const el = criar('div', 'msg' + (souEu ? ' msg--eu' : ''));
  el.innerHTML =
    `<span class="msg__nome">${msg.avatar} ${escapar(msg.nickname)}</span>: ${escapar(msg.texto)}`;
  adicionarMensagem(el);
});

formChat.addEventListener('submit', (evento) => {
  evento.preventDefault();
  enviarDoChat();
});

/*
 * O Enter do celular.
 *
 * No computador o Enter envia pelo proprio formulario. No celular nem sempre:
 * com texto preditivo, o teclado do Android trata o Enter como "confirmar a
 * palavra" (chega como tecla 229, sem a acao padrao de enviar), e alguns
 * teclados mandam uma quebra de linha no lugar da tecla. Era preciso tocar
 * duas vezes, ou no botao.
 *
 * Entao o Enter e tratado aqui, nos dois formatos, e o teclado mostra
 * "Enviar" (enterkeyhint="send"), que o navegador trata como acao: confirma a
 * palavra e envia num toque so. Quem esta compondo de verdade (japones,
 * chines) continua confirmando com o Enter sem enviar no meio.
 */
inputChat.addEventListener('keydown', (evento) => {
  if (evento.key !== 'Enter' || evento.isComposing || evento.keyCode === 229) return;
  evento.preventDefault();
  enviarDoChat();
});
inputChat.addEventListener('beforeinput', (evento) => {
  if (evento.inputType !== 'insertLineBreak' && evento.inputType !== 'insertParagraph') return;
  evento.preventDefault();
  enviarDoChat();
});
// Tocar no botao de enviar nao tira o foco do campo: o teclado do celular
// fica aberto para a proxima resposta.
formChat.querySelector('.chat__enviar').addEventListener('mousedown', (evento) => evento.preventDefault());
formChat.querySelector('.chat__enviar').addEventListener('touchstart', (evento) => {
  evento.preventDefault();
  enviarDoChat();
}, { passive: false });

/*
 * Celular: a tela de jogo travada.
 *
 * No celular a tela de jogo ocupa exatamente a area visivel — a que sobra
 * acima do teclado — e nao rola, nem para os lados nem para cima e para
 * baixo: o placar fica numa faixa no topo, a pergunta rola por dentro se for
 * grande, e o campo de resposta fica grudado embaixo, colado no teclado.
 *
 * O Safari do iPhone nao encolhe a pagina quando o teclado abre: ele desliza a
 * pagina para cima. Entao a altura e o topo da area visivel (visualViewport)
 * vao para o CSS, e a tela acompanha.
 */
// A segunda parte e o celular deitado, que passa dos 860px. A mesma conta esta no CSS.
const celular = window.matchMedia('(max-width: 860px), (pointer: coarse) and (max-height: 500px)');
const telaTravada = () => celular.matches && document.documentElement.classList.contains('jogando');
const ehCampo = (el) => Boolean(el && el.closest && el.closest('input, textarea, select, [contenteditable="true"]'));

let alturaCheia = 0;
function ajustarAreaVisivel() {
  const vv = window.visualViewport;
  const altura = vv ? vv.height : window.innerHeight;
  const topo = vv ? vv.offsetTop : 0;
  const raiz = document.documentElement;
  raiz.style.setProperty('--vv-altura', `${Math.round(altura)}px`);
  raiz.style.setProperty('--vv-topo', `${Math.round(topo)}px`);
  // O teclado aberto rouba bem mais que a barra do navegador.
  alturaCheia = Math.max(alturaCheia, altura);
  raiz.classList.toggle('teclado-aberto', altura < alturaCheia - 140 || !$('teclado-jogo').hidden);
}
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', ajustarAreaVisivel);
  window.visualViewport.addEventListener('scroll', ajustarAreaVisivel);
}
window.addEventListener('resize', ajustarAreaVisivel);
window.addEventListener('orientationchange', () => { alturaCheia = 0; setTimeout(ajustarAreaVisivel, 300); });
ajustarAreaVisivel();

// Por baixo da tela travada a pagina nao rola: se o Safari a deslizou, volta.
window.addEventListener('scroll', () => {
  if (telaTravada() && !document.documentElement.classList.contains('teclado-aberto')) window.scrollTo(0, 0);
});

/*
 * Nada de arrastar a tela. So rola o que tem rolagem propria e algo a rolar
 * (a pergunta grande, o chat, a faixa do placar); o resto do dedo nao mexe
 * a pagina. Pinca tambem nao: a tela nao da zoom.
 */
let toqueRola = false;
function temRolagem(el) {
  for (; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
    const estilo = getComputedStyle(el);
    if (/(auto|scroll)/.test(estilo.overflowY) && el.scrollHeight > el.clientHeight + 1) return true;
    if (/(auto|scroll)/.test(estilo.overflowX) && el.scrollWidth > el.clientWidth + 1) return true;
  }
  return false;
}
document.addEventListener('touchstart', (evento) => {
  if (!telaTravada()) return;
  toqueRola = ehCampo(evento.target) || temRolagem(evento.target);
}, { passive: true, capture: true });
document.addEventListener('touchmove', (evento) => {
  if (!telaTravada() || !evento.cancelable) return;
  if (evento.touches.length > 1 || !toqueRola) evento.preventDefault();
}, { passive: false });
document.addEventListener('gesturestart', (evento) => {
  if (telaTravada()) evento.preventDefault();
});

/*
 * O teclado do celular so aparece na vez de digitar.
 *
 * Abre quando a pergunta chega (ou quando chega a sua vez) e, assim que a
 * resposta foi computada — acertou, acabaram as chances, a vez passou, a
 * rodada acabou —, recolhe na hora: a tela volta inteira para a pergunta e o
 * resultado. Quem quiser conversar toca no campo e ele abre de novo.
 *
 * Na Escalada nao: ali a pessoa vai mandando item atras de item, e o teclado
 * fica aberto a rodada inteira, como sempre foi.
 */
let vezDeDigitar = false;
const tecladoFixo = () => modoDaRodada() === 'escalada';

/*
 * O aparelho escreve com teclado na tela. Nao basta a tela travada:
 * tablet e o "Versao para computador" do Chrome passam dos 860px e
 * continuam sem teclado de verdade.
 */
const dedo = window.matchMedia('(pointer: coarse)');
const tecladoNaTela = () => document.documentElement.classList.contains('jogando')
  && (celular.matches || dedo.matches);

/*
 * O iPhone so abre o teclado com um toque da pessoa: chamado pelo codigo, o
 * campo pega o foco e o teclado nao vem. No Android ele sobe sozinho, menos
 * antes do primeiro toque na pagina (recarregou no meio da partida). Nesses
 * casos um aviso aparece em cima do campo, e tocar em qualquer ponto livre da
 * tela abre o teclado (ver o touchend abaixo). O teclado do jogo nao depende
 * de nada disso: abre e fecha quando a gente quer.
 */
const tecladoSobeSozinho = () => usaTecladoDoJogo() || !NO_IOS && navigator.userActivation?.hasBeenActive !== false;

/** O aviso "toque para responder": so na vez de digitar, com o teclado fechado. */
function avisarToque() {
  formChat.classList.toggle('pede-toque', vezDeDigitar && tecladoNaTela()
    && !usaTecladoDoJogo() && !inputChat.disabled && document.activeElement !== inputChat);
  sincronizarTecladoDoJogo();
}

function abrirTeclado() {
  if (souTela() || document.documentElement.classList.contains('so-alternativas')) return;
  vezDeDigitar = true;
  if (tecladoNaTela() && tecladoSobeSozinho()) inputChat.focus({ preventScroll: telaTravada() });
  avisarToque();
}

function recolherTeclado() {
  vezDeDigitar = false;
  // No computador o campo segue com o foco: la nao ha teclado cobrindo a tela.
  if (!tecladoFixo() && tecladoNaTela() && document.activeElement === inputChat) inputChat.blur();
  avisarToque();
}

// Na vez de digitar, um toque em qualquer ponto livre da tela abre o teclado.
let toqueComecou = null;
document.addEventListener('touchstart', (evento) => {
  const t = evento.touches[0];
  toqueComecou = evento.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
}, { passive: true, capture: true });
document.addEventListener('touchend', (evento) => {
  const t = evento.changedTouches[0];
  if (!toqueComecou || Math.hypot(t.clientX - toqueComecou.x, t.clientY - toqueComecou.y) > 10) return;
  if (!vezDeDigitar || !tecladoNaTela() || inputChat.disabled || document.activeElement === inputChat) return;
  if (!evento.target.closest('#tela-jogo')) return;
  if (ehCampo(evento.target) || evento.target.closest('button, a, label, audio, [role="button"]')) return;
  inputChat.focus({ preventScroll: telaTravada() });
});

/*
 * Enquanto e a vez de digitar, o teclado nao fecha.
 *
 * Tocar num botao (pular, uma opcao, uma carta) tiraria o foco do campo e o
 * teclado fecharia — e reabriria no proximo toque no campo, empurrando a tela.
 * Com o campo em foco, o toque fora dele nao leva o foco embora (o clique
 * continua valendo). So outro campo de texto pode pegar o foco.
 */
document.addEventListener('mousedown', (evento) => {
  if (!tecladoNaTela() || document.activeElement !== inputChat) return;
  if (!vezDeDigitar && !tecladoFixo()) return;
  if (ehCampo(evento.target) || evento.target.closest('label')) return;
  evento.preventDefault();
}, true);
inputChat.addEventListener('blur', (evento) => {
  avisarToque();
  // No iPhone o foco pelo codigo volta sem o teclado: la fica o aviso.
  if (!tecladoNaTela() || !tecladoSobeSozinho() || ehCampo(evento.relatedTarget)) return;
  if (!vezDeDigitar && !tecladoFixo()) return; // recolheu de proposito, ou era so conversa
  if (!inputChat.offsetParent) return; // o campo sumiu da tela (saiu da sala)
  inputChat.focus({ preventScroll: telaTravada() });
});
inputChat.addEventListener('focus', avisarToque);

/*
 * O teclado do jogo.
 *
 * O padrao e o teclado do aparelho. Quem escolhe o do jogo, no celular ou no
 * tablet, ve um teclado desenhado pela pagina, e o do aparelho nem aparece
 * (inputmode="none"; o campo continua com o foco e o cursor).
 * Assim ele abre e fecha na hora certa em qualquer aparelho, ate no iPhone.
 *
 * E escolha de cada pessoa, na sala, guardada no aparelho. No meio da partida
 * o ⌨️ do chat passa para o do jogo e a tecla 📱 volta para o do celular.
 * Acento nao faz falta para responder (o servidor ignora), mas esta na pagina
 * "áé!" para quem conversa.
 */
const TECLADO_PADRAO = 'celular';
const CHAVE_TECLADO = 'pensarapido:teclado';
const tecladoJogo = $('teclado-jogo');
let tecladoEscolhido = TECLADO_PADRAO;
try {
  const guardado = localStorage.getItem(CHAVE_TECLADO);
  if (guardado === 'jogo' || guardado === 'celular') tecladoEscolhido = guardado;
} catch { /* sem armazenamento: vale o padrao */ }
function usaTecladoDoJogo() { return dedo.matches && tecladoEscolhido === 'jogo'; }

const CAMPOS_DO_JOGO = '#tela-jogo input[type="text"], #tela-jogo input[type="number"]';
/** O campo em que o teclado do jogo escreve agora, se algum tem o foco. */
function campoEmFoco() {
  const el = document.activeElement;
  return el && el.matches(CAMPOS_DO_JOGO) && !(el !== inputChat && el.disabled) ? el : null;
}

/** Liga ou desliga o teclado do aparelho nos campos do jogo. */
function prepararCampos() {
  const doJogo = usaTecladoDoJogo();
  for (const campo of document.querySelectorAll(CAMPOS_DO_JOGO)) {
    if (campo.dataset.inputmode === undefined) campo.dataset.inputmode = campo.getAttribute('inputmode') || '';
    const modo = doJogo ? 'none' : campo.dataset.inputmode;
    if (modo) campo.setAttribute('inputmode', modo);
    else campo.removeAttribute('inputmode');
  }
  $('escolha-teclado').hidden = !dedo.matches;
  $('chat-teclado').hidden = !dedo.matches || doJogo;
  for (const botao of $('escolha-teclado').querySelectorAll('button')) {
    botao.setAttribute('aria-pressed', String(botao.dataset.teclado === tecladoEscolhido));
  }
}

function sincronizarTecladoDoJogo() {
  const raiz = document.documentElement;
  const campo = campoEmFoco();
  const abre = usaTecladoDoJogo() && raiz.classList.contains('jogando') && !souTela()
    && Boolean(campo || (vezDeDigitar && !inputChat.disabled));
  if (tecladoJogo.hidden === abre) {
    tecladoJogo.hidden = !abre;
    if (abre) { desenharTeclas('letras'); tecladoAbriuEm = performance.now(); }
    else soltarTecla();
    raiz.style.setProperty('--altura-teclado', `${abre ? tecladoJogo.offsetHeight : 0}px`);
    ajustarAreaVisivel();
  }
  // Fora da tela travada (tablet) o teclado cobre o pe da pagina; e os campos
  // de dentro da pergunta podem ter ficado abaixo da dobra dela.
  if (abre && campo && (campo !== inputChat || !telaTravada())) campo.scrollIntoView({ block: 'nearest' });
}

function escolherTeclado(qual) {
  tecladoEscolhido = qual;
  try { localStorage.setItem(CHAVE_TECLADO, qual); } catch { /* vale so agora */ }
  prepararCampos();
  // O aparelho so troca de teclado quando o campo ganha o foco de novo.
  const campo = campoEmFoco();
  if (campo) { campo.blur(); campo.focus({ preventScroll: telaTravada() }); }
  avisarToque();
}

const PAGINAS_DO_TECLADO = {
  letras: ['1234567890', 'qwertyuiop', 'asdfghjklç', 'zxcvbnm'],
  sinais: ['1234567890', 'áàâãéêíóôõ', 'úü!?,:;()/', '"@#$%&+'],
};
let paginaDoTeclado = null;
function desenharTeclas(pagina) {
  if (paginaDoTeclado === pagina) return;
  paginaDoTeclado = pagina;
  tecladoJogo.innerHTML = '';
  const tecla = (texto, acao, nome, classe) => {
    const el = criar('button', `tecla${classe ? ` tecla--${classe}` : ''}`);
    el.type = 'button';
    el.tabIndex = -1;
    el.textContent = texto;
    el.dataset.acao = acao;
    if (nome) el.setAttribute('aria-label', nome);
    return el;
  };
  const letra = (l) => tecla(l, `+${l}`);
  const linhas = PAGINAS_DO_TECLADO[pagina].map((letras) => [...letras].map(letra));
  linhas[3].unshift(pagina === 'letras'
    ? tecla('áé!', 'sinais', 'Acentos e sinais', 'larga')
    : tecla('abc', 'letras', 'Letras', 'larga'));
  linhas[3].push(tecla('⌫', 'apagar', 'Apagar', 'larga'));
  linhas.push([
    tecla('📱', 'celular', 'Usar o teclado do celular', 'larga'),
    letra('-'), tecla('espaço', '+ ', 'Espaço', 'espaco'), letra("'"), letra('.'),
    tecla('Enviar', 'enviar', 'Enviar', 'enviar'),
  ]);
  for (const teclas of linhas) {
    const linha = criar('div', 'teclado__linha');
    linha.append(...teclas);
    tecladoJogo.appendChild(linha);
  }
}

/** Troca o trecho selecionado (ou insere no cursor) e avisa quem escuta o campo. */
function escreverNoCampo(campo, texto) {
  if (campo.type === 'number') {
    // Campo de numero nao tem cursor para o codigo: escreve e apaga no fim.
    if (texto && !/^\d$/.test(texto)) return;
    campo.value = texto ? campo.value + texto : campo.value.slice(0, -1);
  } else {
    let de = campo.selectionStart;
    const ate = campo.selectionEnd;
    if (!texto && de === ate) {
      if (!de) return;
      de -= [...campo.value.slice(0, de)].pop().length; // emoji ocupa mais de uma posicao
    }
    if (texto && campo.maxLength > 0 && campo.value.length - (ate - de) + texto.length > campo.maxLength) return;
    campo.setRangeText(texto, de, ate, 'end');
    // Texto maior que o campo: acompanha o cursor.
    if (campo.selectionEnd === campo.value.length) campo.scrollLeft = campo.scrollWidth;
  }
  campo.dispatchEvent(new Event('input', { bubbles: true }));
}

function apertarTecla(acao) {
  if (acao === 'letras' || acao === 'sinais') return desenharTeclas(acao);
  if (acao === 'celular') return escolherTeclado('celular');
  let campo = campoEmFoco();
  if (!campo) {
    campo = inputChat;
    campo.focus({ preventScroll: telaTravada() });
  }
  if (acao === 'apagar') return escreverNoCampo(campo, '');
  if (acao[0] === '+') return escreverNoCampo(campo, acao.slice(1));
  // Enviar: o mesmo caminho do Enter de verdade.
  const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
  if (campo.dispatchEvent(enter) && campo.form) campo.form.requestSubmit();
}

// Vale no apertar, nao no soltar: digitando rapido com dois dedos, o clique
// se perde. Segurar o ⌫ continua apagando.
let repeteTecla = null;
// As teclas nascem embaixo do dedo de quem acabou de tocar na tela: um toque
// duplo escreveria uma letra sem querer.
let tecladoAbriuEm = 0;
function soltarTecla() {
  clearTimeout(repeteTecla);
  repeteTecla = null;
  for (const el of tecladoJogo.querySelectorAll('.apertada')) el.classList.remove('apertada');
}
tecladoJogo.addEventListener('pointerdown', (evento) => {
  const el = evento.target.closest('.tecla');
  if (!el || evento.button > 0 || performance.now() - tecladoAbriuEm < 250) return;
  soltarTecla();
  el.classList.add('apertada');
  const { acao } = el.dataset;
  // O iPhone so abre o teclado dele no clique: essa tecla espera.
  if (acao === 'celular') return;
  apertarTecla(acao);
  if (acao === 'apagar') {
    const repetir = () => { apertarTecla(acao); repeteTecla = setTimeout(repetir, 70); };
    repeteTecla = setTimeout(repetir, 420);
  }
});
for (const fim of ['pointerup', 'pointercancel']) document.addEventListener(fim, soltarTecla);
// O leitor de tela clica sem encostar (detail 0).
tecladoJogo.addEventListener('click', (evento) => {
  const acao = evento.target.closest('.tecla')?.dataset.acao;
  if (acao && (acao === 'celular' || evento.detail === 0)) apertarTecla(acao);
});
// O toque nas teclas (e entre elas) nao tira o foco do campo nem da zoom.
tecladoJogo.addEventListener('mousedown', (evento) => evento.preventDefault());
tecladoJogo.addEventListener('touchstart', (evento) => {
  if (evento.target.closest('.tecla')?.dataset.acao !== 'celular') evento.preventDefault();
}, { passive: false });
tecladoJogo.addEventListener('contextmenu', (evento) => evento.preventDefault());

$('escolha-teclado').addEventListener('click', (evento) => {
  const qual = evento.target.closest('button')?.dataset.teclado;
  if (qual) escolherTeclado(qual);
});
$('chat-teclado').addEventListener('click', () => {
  escolherTeclado('jogo');
  inputChat.focus({ preventScroll: telaTravada() });
});
// Entre um campo e outro o foco passa pelo nada: espera ele chegar.
document.addEventListener('focusin', sincronizarTecladoDoJogo);
document.addEventListener('focusout', () => setTimeout(sincronizarTecladoDoJogo, 0));
window.addEventListener('resize', () => {
  if (!tecladoJogo.hidden) document.documentElement.style.setProperty('--altura-teclado', `${tecladoJogo.offsetHeight}px`);
});
dedo.addEventListener('change', () => { prepararCampos(); avisarToque(); });
prepararCampos();

/*
 * Pelo mesmo motivo, no aparelho de toque o campo nunca fica "disabled" de
 * verdade: campo desabilitado perde o foco e o teclado fecha a cada pergunta.
 * Trancado, ele so fica apagado e nao envia (enviarDoChat confere o
 * inputChat.disabled) — da ate para ir escrevendo enquanto a pergunta nao vem.
 */
if ('ontouchstart' in window || navigator.maxTouchPoints > 0) {
  let trancado = inputChat.hasAttribute('disabled');
  inputChat.removeAttribute('disabled');
  Object.defineProperty(inputChat, 'disabled', {
    configurable: true,
    get: () => trancado,
    set(valor) {
      trancado = Boolean(valor);
      inputChat.classList.toggle('trancado', trancado);
      inputChat.setAttribute('aria-disabled', String(trancado));
      avisarToque();
    },
  });
}

/*
 * A categoria (e a roleta da Bagunca) cobre a pergunta, mas o chat continua
 * embaixo, com o teclado: o CSS precisa saber a altura dele para centralizar
 * a categoria no espaco que sobra.
 */
if (window.ResizeObserver) {
  const chatJogo = document.querySelector('#tela-jogo .chat');
  new ResizeObserver(() => {
    document.documentElement.style.setProperty('--altura-chat', `${chatJogo.offsetHeight}px`);
  }).observe(chatJogo);
}

/*
 * No celular, com o teclado aberto, o resultado nasce abaixo da dobra da
 * caixa da pergunta: ela rola sozinha ate a resposta certa aparecer.
 */
function mostrarResultadoNoCelular() {
  if (!telaTravada()) return;
  // Depois que o resto da tela do resultado se arrumou. offsetTop (a caixa e
  // position: relative no celular) nao conta o deslize de entrada.
  setTimeout(() => {
    const caixa = document.querySelector('#jogo .pergunta');
    const topo = $('resultado').offsetTop - 10;
    if (topo - caixa.scrollTop > caixa.clientHeight * 0.45) caixa.scrollTo({ top: topo, behavior: 'smooth' });
  }, 60);
}

// Pergunta comprida ganha letra menor no celular, para caber sem rolar.
const textoPergunta = $('pergunta-texto');
function medirPergunta() {
  const tamanho = textoPergunta.textContent.length;
  textoPergunta.classList.toggle('pergunta__texto--longa', tamanho > 90);
  textoPergunta.classList.toggle('pergunta__texto--enorme', tamanho > 170);
}
new MutationObserver(medirPergunta).observe(textoPergunta, { childList: true, characterData: true, subtree: true });
medirPergunta();

function enviarDoChat(depois) {
  const texto = inputChat.value.trim();
  if (!texto || inputChat.disabled) {
    if (typeof depois === 'function') depois(null);
    return;
  }
  inputChat.value = '';

  socket.emit('sala:palpite', { texto }, (resposta) => {
    if (typeof depois === 'function') depois(resposta);
    if (!resposta) return;
    if (resposta.erro) return avisoParticular(resposta.erro);

    if (resposta.veredito === 'quase') {
      // A dica mostra ONDE errou: "c_ra" para quem escreveu "cera".
      avisoParticular('Quase! Faltou acertar as letras marcadas:',
        'msg--privado', resposta.dica);

    } else if (resposta.veredito === 'bloqueado') {
      avisoParticular(resposta.motivo === 'chances'
        ? 'Suas chances acabaram nesta pergunta. Segurei a mensagem para nao entregar a resposta.'
        : 'Segurei essa mensagem para nao entregar a resposta.');

    } else if (resposta.veredito === 'repetido') {
      avisoParticular(resposta.motivo === 'referencia'
        ? `"${resposta.item}" e a referencia — diga um vizinho dele.`
        : resposta.motivo === 'dito'
          ? `"${resposta.item}" ja foi dito. Tente outro — nao gastou a vez.`
          : `Voce ja tinha dito "${resposta.item}". Tente outra.`);

    } else if (resposta.veredito === 'errado') {
      // O mais perto: e um palpite por rodada, e esse foi o dele.
      // Carrossel às cegas: errar não elimina, só gasta o relógio.
      avisoParticular(resposta.gastou
        ? 'Nao esta na lista — e era o seu palpite desta rodada.'
        : 'Nao vale. Tente outra — voce ainda tem tempo.');
      if (resposta.gastou) recolherTeclado();

    } else if (resposta.veredito === 'passou') {
      // Pergunta secreta: um palpite por vez, e esse nao era.
      avisoParticular('Nao e isso! A vez passou e abre mais uma palavra.');

    } else if (resposta.veredito === 'eliminado') {
      // Carrossel: saiu da rodada — por errar (visível) ou repetir (às cegas).
      avisoParticular(resposta.motivo === 'letra'
        ? `A letra ${resposta.letra || ''} ja tinha saido. Voce saiu desta rodada.`
        : resposta.motivo === 'repetiu'
        ? 'Essa ja tinha saido. Voce saiu desta rodada.'
        : resposta.repetido
          ? `"${resposta.repetido}" ja tinha sido dito. Voce saiu desta rodada.`
          : 'Errou! Voce saiu desta rodada.');

    } else if (resposta.veredito === 'dica') {
      // Dando dicas: a palavra já foi para a mesa pelo chat; aqui só fica o
      // lembrete de quantas ainda restam.
      inputChat.placeholder = resposta.restam > 0
        ? `Restam ${plural(resposta.restam, 'dica', 'dicas')}…`
        : 'Era a ultima dica. Agora e torcer!';

    } else if (resposta.veredito === 'item') {
      // Um item de lista tem cara propria: azul, e no mesmo formato do acerto
      // — verde continua sendo "fechou a resposta inteira".
      if (!estado.carrossel) registrarItem(resposta.item);
      avisoDeItem(resposta);

    } else if (resposta.veredito === 'palpite') {
      // 1 eh bom 2 ok 3 eh demais: guardado e mudo ate a revelacao. Responder
      // e travar, entao quem responde por ultimo fecha a janela para a mesa:
      // so da para repensar enquanto ainda falta alguem.
      avisoParticular(resposta.trocou
        ? `Troquei seu palpite para "${resposta.texto}".`
        : `Palpite travado: "${resposta.texto}". Da para trocar enquanto a janela estiver aberta.`);

    } else if (resposta.veredito === 'saga') {
      // Filme de saga: acertou a saga, nao o filme. Segue tentando.
      avisoParticular(resposta.repetida
        ? `Voce ja acertou a saga. Agora diga qual filme e este para ganhar +${resposta.bonus}.`
        : `Acertou a saga! +${resposta.pontos} pts. Diga qual filme e este para ganhar +${resposta.bonus}.`);
      inputChat.placeholder = 'Qual filme da saga?';

    } else if (resposta.veredito === 'certo') {
      estado.acertou = true;
      if (resposta.item) registrarItem(resposta.item);
      inputChat.placeholder = 'Acertou! Agora e so papo…';
      recolherTeclado();
    }

    // Modo Tempo e Escalada: o palpite errado (ou o "quase") gastou uma chance.
    if (typeof resposta.chances === 'number') mostrarChances(resposta.chances);
  });
}

/** Quantos palpites errados ainda cabem nesta pergunta, no proprio campo. */
function mostrarChances(restam) {
  if (restam > 0) {
    if (restam === 1) avisoParticular('Ultima chance nesta pergunta!');
    inputChat.placeholder = `Restam ${plural(restam, 'chance', 'chances')}…`;
    return;
  }
  avisoParticular('Acabaram suas chances nesta pergunta.');
  inputChat.placeholder = 'Sem chances nesta pergunta. Agora e so papo…';
  recolherTeclado();
}

socket.on('rodada:acertou', (dados) => {
  $('status-respostas').textContent =
    `${dados.totalAcertos} de ${dados.totalJogadores} ja acertaram`;

  const item = document.querySelector(`.placar__item[data-id="${dados.jogadorId}"]`);
  if (item) {
    item.classList.remove('respondeu');
    void item.offsetWidth; // reinicia a animação
    item.classList.add('respondeu');
  }

  if (dados.placar) renderizarPlacar(dados.placar);
});

/* ------------------------ 4b2. Cante o refrao ------------------------ */

// O navegador transcreve a voz (Chrome, Edge, Safari). Sem ele, quem esta na
// vez escreve a frase no chat: o servidor confere do mesmo jeito.
const Reconhecedor = window.SpeechRecognition || window.webkitSpeechRecognition || null;

// No iPhone e no iPad todo navegador usa o motor do Safari, mas a Apple so
// deixa o proprio Safari transcrever: Chrome, Firefox, Edge... dizem que tem o
// reconhecimento e recusam ao ligar (service-not-allowed). E o Safari so
// transcreve com a Siri/Ditado ligados. (iPad novo se diz Mac: o toque entrega.)
const NO_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const IOS_FORA_DO_SAFARI = NO_IOS && /CriOS|FxiOS|EdgiOS|OPiOS|GSA\/|Instagram|FBAN|FBAV/.test(navigator.userAgent);
const VOZ_SO_NO_SAFARI = 'No iPhone so o Safari transcreve voz: abra o jogo no Safari';
const VOZ_LIGUE_A_SIRI = 'Para transcrever, o iPhone precisa da Siri ligada (Ajustes > Siri) e do Ditado (Ajustes > Geral > Teclado > Ditado)';

/** Por que a voz nao funciona aqui, ou null se deve funcionar. */
function motivoSemVoz() {
  if (IOS_FORA_DO_SAFARI) return VOZ_SO_NO_SAFARI;
  if (!Reconhecedor) return NO_IOS ? VOZ_LIGUE_A_SIRI : 'Este navegador nao transcreve voz';
  return null;
}

/** O motivo de um erro do reconhecimento, com o caminho certo no iPhone. */
function motivoErroVoz(erro) {
  if (NO_IOS && (erro === 'service-not-allowed' || erro === 'not-allowed')) {
    if (IOS_FORA_DO_SAFARI) return VOZ_SO_NO_SAFARI;
    if (erro === 'service-not-allowed') return VOZ_LIGUE_A_SIRI;
    return 'O iPhone nao deixou usar o microfone (Ajustes > Safari > Microfone)';
  }
  return ERROS_VOZ[erro];
}

function mostrarCante(info) {
  pararGravacao();
  // Um microfone por vez: o do Cante o refrao tem a vez.
  if (info) pararDitado();
  const caixa = $('cante');
  estado.cante = info ? { ...info, tentei: false, vez: null } : null;
  caixa.hidden = !info || souTela();
  caixa.classList.remove('cante--gravando');
  if (!info) return;
  $('cante-botao').disabled = false;
  $('cante-pronto').hidden = true;
  $('cante-ouvido').textContent = '';
  $('cante-status').textContent = 'A musica para no refrao. Sabe a primeira frase? Aperte e cante!';
  $('status-respostas').textContent = 'Quem apertar primeiro canta.';
  pararContagem();
  if (info.trechoMs) contarTempo(barraTempo, info.trechoMs, true);
}

/** A musica para onde esta, para todo mundo: o refrao nao pode vazar. */
function congelarMusicaCante() {
  pararAudio();
  if (estado.musica) estado.musica.limite = Math.max(0, musicaDecorrida() - 0.01);
  $('tocador').classList.add('acabou');
  $('tocador-aviso').textContent = 'Parou no refrao';
  pararLetraCante();
}

/*
 * A letra do trecho, linha a linha: cada linha entra inteira quando comeca a
 * ser cantada e empurra as de cima (a letra sobe, animada). A linha da vez
 * fica em negrito. Na pausa entra a frase do refrao em *; no resultado, a
 * frase aparece no lugar. Sem transcricao no servidor (`trecho` null), so a
 * frase em * na pausa.
 */
// A linha entra um pouco antes da primeira palavra, para dar tempo de ler.
const LINHA_ANTES_MS = 150;
// Quantas linhas ficam na caixa; as de cima saem.
const LINHAS_NA_CAIXA = 6;

function montarLetraCante(info) {
  const caixa = $('cante-letra');
  caixa.innerHTML = '';
  estado.letraCante = info
    ? { linhas: info.trecho || [], mascara: info.mascara || '', mostradas: 0, parou: false, refrao: null }
    : null;
  // Com letra, a caixa ja aparece vazia: a primeira linha nao empurra a tela.
  caixa.hidden = !(info && info.trecho && info.trecho.length);
  if (info) desenharLetraCante();
}

/** A musica parou: as linhas que ja comecaram, e a frase do refrao em *. */
function pararLetraCante() {
  const l = estado.letraCante;
  if (!l || l.parou) return;
  desenharLetraCante();
  l.parou = true;
  if (l.mascara) l.refrao = entrarLinha(l.mascara, 'cante-letra__refrao');
}

/** No resultado: a frase do refrao aparece no lugar dos *. */
function revelarLetraCante(frase) {
  const l = estado.letraCante;
  if (!l || !frase) return;
  pararLetraCante();
  if (!l.refrao) l.refrao = entrarLinha(frase, 'cante-letra__refrao');
  l.refrao.textContent = frase;
  l.refrao.classList.add('cante-letra__refrao--aberto');
}

/** Quanto do trecho ja tocou, em ms: o tocador, ou o relogio da sala se ele nao toca. */
function msDaLetra() {
  const m = estado.musica;
  if (!m) return 0;
  const player = $('tocador-audio');
  const s = player && !player.paused ? player.currentTime - m.inicio : musicaDecorrida();
  return Math.max(0, s * 1000);
}

/** Entra cada linha cuja vez chegou. */
function desenharLetraCante() {
  const l = estado.letraCante;
  if (!l || l.parou) return;
  const ms = msDaLetra();
  while (l.mostradas < l.linhas.length && l.linhas[l.mostradas][0].t <= ms + LINHA_ANTES_MS) {
    entrarLinha(l.linhas[l.mostradas].map((w) => w.p).join(' '));
    l.mostradas++;
  }
}

/** Uma linha nova embaixo, em negrito; a letra sobe para abrir lugar. */
function entrarLinha(texto, classe) {
  const caixa = $('cante-letra');
  let rolo = caixa.firstElementChild;
  if (!rolo) { rolo = criar('div', 'cante-letra__rolo'); caixa.appendChild(rolo); }
  caixa.hidden = false;
  const antes = rolo.querySelector('.cante-letra__linha--atual');
  if (antes) antes.classList.remove('cante-letra__linha--atual');
  const div = criar('div', `cante-letra__linha cante-letra__linha--atual${classe ? ` ${classe}` : ''}`);
  div.textContent = texto;
  rolo.appendChild(div);
  // O rolo comeca uma linha abaixo e desliza para o lugar: a letra sobe.
  const altura = div.offsetHeight;
  rolo.style.transition = 'none';
  rolo.style.transform = `translateY(${altura}px)`;
  void rolo.offsetHeight;
  rolo.style.transition = '';
  rolo.style.transform = '';
  while (rolo.children.length > LINHAS_NA_CAIXA) rolo.firstElementChild.remove();
  return div;
}

// Enquanto a musica toca, a letra acompanha.
setInterval(() => {
  const l = estado.letraCante;
  if (l && !l.parou && l.linhas.length && estado.musica) desenharLetraCante();
}, 50);

$('cante-botao').addEventListener('click', () => {
  const c = estado.cante;
  if (!c || c.vez || c.tentei) return;
  // O microfone abre aqui, no clique: fora dele o navegador pode recusar.
  const ouvindo = comecarGravacao(c.lingua);
  $('cante-botao').disabled = true;
  socket.emit('cante:pedir', {}, (r = {}) => {
    if (r.erro) {
      if (ouvindo) pararGravacao();
      $('cante-status').textContent = r.erro;
      $('cante-botao').disabled = Boolean(estado.cante && (estado.cante.tentei || estado.cante.vez));
      return;
    }
    // Ouve a vez inteira: depois dela o servidor ainda espera o texto alguns
    // segundos (MS_ESPERA_TEXTO_CANTE), tempo do navegador transcrever.
    estado.gravacao && (estado.gravacao.ateMs = Date.now() + (r.duracaoMs || 15000) - 500);
  });
});

$('cante-pronto').addEventListener('click', () => enviarCanto());

// Quanto esperar o navegador entregar o fim do canto depois de mandar parar.
// O reconhecimento manda o texto alguns instantes depois da voz, e no celular
// as vezes so quando para: cortar na hora (abort) jogava esse texto fora. O
// Firefox transcreve no proprio computador e leva segundos. Quem entrega antes
// (o onend chega) manda na hora. Fica abaixo da espera do servidor (8s).
const ESPERA_FIM_CANTO = 7000;

// Erros do reconhecimento que nao passam tentando de novo: a pessoa escreve.
const ERROS_VOZ = {
  'not-allowed': 'O navegador nao deixou usar o microfone',
  'service-not-allowed': 'Este navegador nao transcreve voz',
  'audio-capture': 'Nao achei o microfone',
  network: 'O reconhecimento de voz precisa de internet e nao respondeu',
  'language-not-supported': 'Este navegador nao transcreve esta lingua'
};

/**
 * Liga o reconhecimento de voz. Devolve false se o navegador nao ouve; ai a
 * pessoa escreve no chat.
 */
function comecarGravacao(lingua) {
  pararGravacao();
  const semVoz = motivoSemVoz();
  if (semVoz) {
    if (estado.cante) estado.cante.semVoz = semVoz;
    return false;
  }
  const rec = new Reconhecedor();
  rec.lang = lingua || 'pt-BR';
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  // `antes`: o que ja foi ouvido em ligadas anteriores (o Chrome desliga
  // sozinho no silencio e cada ligada recomeca a lista de resultados).
  const g = {
    rec, antes: '', finais: '', parcial: '', enviado: false, fechando: false,
    ligado: false, ateMs: Date.now() + 15000, vivo: true
  };
  estado.gravacao = g;

  rec.onstart = () => { g.ligado = true; };
  rec.onresult = (ev) => {
    let finais = '';
    let parcial = '';
    for (let i = 0; i < ev.results.length; i++) {
      const t = ev.results[i][0].transcript;
      if (ev.results[i].isFinal) finais += ' ' + t;
      else parcial += ' ' + t;
    }
    g.finais = `${g.antes} ${finais}`.trim();
    g.parcial = parcial.trim();
    $('cante-ouvido').textContent = textoOuvido(g) || '…';
  };
  rec.onerror = (ev) => {
    const motivo = motivoErroVoz(ev.error);
    if (!motivo || g.enviado || estado.gravacao !== g) return;
    // Sem gravacao, a vez (cante:vez) ja cai no caminho do chat.
    pararGravacao();
    if (estado.cante) estado.cante.semVoz = motivo;
    $('cante-pronto').hidden = true;
    $('cante-status').textContent = `${motivo}: escreva a frase no chat e aperte Enter.`;
    destrancarChat('Escreva a frase do refrao…');
  };
  rec.onend = () => {
    g.ligado = false;
    if (estado.gravacao !== g || g.enviado || !g.vivo) return;
    // Mandou parar (Pronto ou fim do tempo): agora o texto esta completo.
    if (g.fechando || textoOuvido(g)) return mandarCanto(g);
    // O Chrome encerra sozinho depois de um silencio: se ainda ha tempo e
    // nada foi ouvido, volta a ouvir.
    if (Date.now() < g.ateMs) {
      g.antes = g.finais;
      try { rec.start(); g.ligado = true; } catch (_) { /* ja ligado */ }
    } else {
      mandarCanto(g);
    }
  };
  g.relogio = setInterval(() => {
    if (Date.now() >= g.ateMs) enviarCanto();
  }, 250);
  // Ligado desde o start(): nem todo navegador avisa com onstart.
  try { rec.start(); g.ligado = true; } catch (_) { return false; }
  $('cante').classList.add('cante--gravando');
  return true;
}

const textoOuvido = (g) => `${g.finais} ${g.parcial}`.replace(/\s+/g, ' ').trim();

function pararGravacao() {
  const g = estado.gravacao;
  if (!g) return;
  estado.gravacao = null;
  g.vivo = false;
  clearInterval(g.relogio);
  clearTimeout(g.espera);
  try { g.rec.abort(); } catch (_) { /* ja parado */ }
  $('cante').classList.remove('cante--gravando');
}

/**
 * Pronto ou fim do tempo: para de ouvir e espera o navegador entregar o
 * ultimo pedaco (o onend chama mandarCanto). Se ele nao avisar a tempo, manda
 * o que tiver.
 */
function enviarCanto() {
  const g = estado.gravacao;
  if (!g || g.enviado || g.fechando || !g.vivo) return;
  g.fechando = true;
  clearInterval(g.relogio);
  $('cante-pronto').hidden = true;
  $('cante').classList.remove('cante--gravando');
  $('cante-status').textContent = 'Transcrevendo o que voce cantou…';
  if (!g.ligado) return mandarCanto(g);
  g.espera = setTimeout(() => mandarCanto(g), ESPERA_FIM_CANTO);
  try { g.rec.stop(); } catch (_) { mandarCanto(g); }
}

/** Manda o que o navegador ouviu. Uma vez por vez. */
function mandarCanto(g) {
  if (g.enviado || estado.gravacao !== g) return;
  g.enviado = true;
  const texto = textoOuvido(g);
  pararGravacao();
  $('cante-pronto').hidden = true;
  $('cante-status').textContent = 'Conferindo…';
  socket.emit('cante:resposta', { texto }, (r = {}) => {
    if (r.erro) $('cante-status').textContent = r.erro;
  });
}

/* ------------------------- Responder falando ------------------------- *
 *
 * O botao 🎤 do chat: enquanto ligado, cada frase que o navegador transcreve
 * vai como resposta, do mesmo jeito que se tivesse sido digitada. Nas
 * rodadas de lista da para ir falando uma atras da outra, com uma pausa entre
 * elas. So manda com a pergunta aberta: fora dela o que se fala nao vai para
 * o chat. Navegador que nao transcreve voz nem mostra o botao.
 */

const botaoMic = $('chat-mic');
const ditado = { rec: null, ligado: false, fila: [], enviando: false };
// A pausa anti-spam do chat no servidor e de 350 ms.
const INTERVALO_DITADO = 400;

// No iPhone o botao aparece sempre: se a voz nao funcionar ali, o toque
// explica o que fazer (abrir no Safari, ligar a Siri).
botaoMic.hidden = !Reconhecedor && !NO_IOS;
botaoMic.addEventListener('mousedown', (e) => e.preventDefault());
botaoMic.addEventListener('click', () => (ditado.ligado ? pararDitado() : comecarDitado()));

/** Pode mandar o que foi falado agora? */
const ditadoValendo = () => estado.emRodada && !inputChat.disabled && !estado.cante
  && !document.documentElement.classList.contains('so-alternativas');

// No iPhone o Safari em modo continuo nunca fecha a frase (isFinal) e, se o
// reconhecimento para, so religa com um toque. Entao ali ele fica ligado e a
// frase vai quando a fala da uma pausa: o texto ouvido vem acumulado, e
// `ditado.mandado` marca ate onde ja foi.
const PAUSA_FRASE_IOS = 1100;

function comecarDitado() {
  if (ditado.ligado) return;
  const semVoz = motivoSemVoz();
  if (semVoz) { avisoParticular(`${semVoz}. Ou escreva a resposta no chat.`); return; }
  ditado.ligado = true;
  botaoMic.classList.add('chat__mic--ligado');
  botaoMic.setAttribute('aria-pressed', 'true');
  inputChat.dataset.placeholderAntes = inputChat.placeholder;
  inputChat.placeholder = 'Ouvindo… fale a resposta';
  // O microfone abre aqui, no toque: fora dele o navegador pode recusar.
  ligarDitado(true);
}

/** Um reconhecimento novo a cada ligada: o Safari nao gosta de reusar o velho. */
function ligarDitado(noToque) {
  const rec = new Reconhecedor();
  rec.lang = 'pt-BR';
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  ditado.rec = rec;
  ditado.mandado = 0;
  ditado.ouvido = '';
  clearTimeout(ditado.pausa);
  if (noToque) ditado.vazias = 0;
  const ligouEm = Date.now();
  let ouviuAlgo = false;

  rec.onresult = (ev) => {
    ouviuAlgo = true;
    if (NO_IOS) return ouvirNoIOS(rec, ev);
    let parcial = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const t = ev.results[i][0].transcript.trim();
      if (ev.results[i].isFinal) {
        if (t && ditadoValendo()) ditarResposta(t);
      } else {
        parcial += ' ' + t;
      }
    }
    // O que ainda esta sendo ouvido aparece no campo, sem mandar.
    if (ditadoValendo()) inputChat.value = parcial.trim();
  };
  rec.onerror = (ev) => {
    if (ditado.rec !== rec) return;
    // Religou sozinho e o iPhone recusou: falta um toque, nao e defeito.
    if (!noToque && NO_IOS && ev.error === 'not-allowed') {
      pararDitado();
      avisoParticular('O microfone parou. Toque no 🎤 para falar de novo.');
      return;
    }
    const motivo = motivoErroVoz(ev.error);
    if (!motivo) return; // silencio, cancelado: o onend religa
    pararDitado();
    avisoParticular(`${motivo}. Ou escreva a resposta no chat.`);
    // Fora do iPhone o navegador nao vai transcrever: o botao some. No iPhone
    // ele fica, para o toque explicar de novo (a Siri pode ser ligada).
    if (!NO_IOS && (ev.error === 'service-not-allowed' || ev.error === 'language-not-supported')) botaoMic.hidden = true;
  };
  // O navegador desliga sozinho depois de um silencio (o celular, toda hora):
  // enquanto o botao estiver ligado, volta a ouvir.
  rec.onend = () => {
    if (!ditado.ligado || ditado.rec !== rec) return;
    if (NO_IOS) mandarPedacoIOS(); // o que faltou mandar antes de parar
    // Ligada que acaba logo sem ouvir nada, varias vezes: o navegador nao
    // esta deixando religar sozinho. Para, e pede um toque.
    ditado.vazias = !ouviuAlgo && Date.now() - ligouEm < 2000 ? (ditado.vazias || 0) + 1 : 0;
    if (ditado.vazias >= 3) {
      pararDitado();
      avisoParticular('O microfone parou. Toque no 🎤 para falar de novo.');
      return;
    }
    setTimeout(() => {
      if (!ditado.ligado || ditado.rec !== rec) return;
      try {
        ligarDitado(false);
      } catch (_) {
        pararDitado();
        if (ouviuAlgo) avisoParticular('O microfone parou. Toque no 🎤 para falar de novo.');
      }
    }, 150);
  };
  try {
    rec.start();
  } catch (_) {
    if (!noToque) throw _;
    pararDitado();
    avisoParticular('Nao deu para ligar o microfone. Escreva a resposta no chat.');
  }
}

/** iPhone: junta tudo o que foi ouvido e espera a pausa para mandar o pedaco novo. */
function ouvirNoIOS(rec, ev) {
  let tudo = '';
  for (let i = 0; i < ev.results.length; i++) tudo += ' ' + ev.results[i][0].transcript;
  tudo = tudo.replace(/\s+/g, ' ').trim();
  // O Safari as vezes reescreve o comeco: se encolheu, recomeca a contagem.
  if (tudo.length < ditado.mandado) ditado.mandado = 0;
  ditado.ouvido = tudo;
  const novo = tudo.slice(ditado.mandado).trim();
  if (ditadoValendo()) inputChat.value = novo;
  clearTimeout(ditado.pausa);
  ditado.pausa = setTimeout(() => { if (ditado.rec === rec) mandarPedacoIOS(); }, PAUSA_FRASE_IOS);
}

function mandarPedacoIOS() {
  clearTimeout(ditado.pausa);
  const novo = (ditado.ouvido || '').slice(ditado.mandado).trim();
  ditado.mandado = (ditado.ouvido || '').length;
  if (novo && ditadoValendo()) ditarResposta(novo);
  else if (ditadoValendo()) inputChat.value = '';
}

function pararDitado() {
  const rec = ditado.rec;
  ditado.ligado = false;
  ditado.rec = null;
  ditado.fila = [];
  clearTimeout(ditado.pausa);
  botaoMic.classList.remove('chat__mic--ligado');
  botaoMic.setAttribute('aria-pressed', 'false');
  if (inputChat.dataset.placeholderAntes !== undefined) {
    if (inputChat.placeholder === 'Ouvindo… fale a resposta') inputChat.placeholder = inputChat.dataset.placeholderAntes;
    delete inputChat.dataset.placeholderAntes;
  }
  if (rec) { try { rec.abort(); } catch (_) { /* ja parado */ } }
}

/**
 * Uma frase falada vira resposta. Nas rodadas de lista, "Argentina, Chile e
 * Peru" dito de uma vez vai em pedacos, um item por mensagem. Se nenhum
 * pedaco valer, vai a frase inteira (o item pode ter "e" no nome, como
 * "Trinidad e Tobago"). Fora das listas a frase vai como foi falada: cada
 * palpite errado gasta uma das chances da pergunta.
 */
function ditarResposta(frase) {
  const pedacos = estado.rodadaLista
    ? frase.split(/\s*,\s*|\s+e\s+/i).map((p) => p.trim()).filter(Boolean)
    : [];
  if (pedacos.length > 1) {
    const grupo = { valeu: false };
    pedacos.forEach((texto, i) => ditado.fila.push({ texto, grupo, ultimo: i === pedacos.length - 1, inteira: frase }));
  } else {
    ditado.fila.push({ texto: frase });
  }
  if (!ditado.enviando) proximoDitado();
}

const VALEU = new Set(['certo', 'item', 'saga']);

function proximoDitado() {
  const item = ditado.fila.shift();
  if (!item || !ditadoValendo()) {
    ditado.enviando = false;
    ditado.fila = [];
    return;
  }
  ditado.enviando = true;
  inputChat.value = item.texto;
  enviarDoChat((resposta) => {
    if (item.grupo && resposta && VALEU.has(resposta.veredito)) item.grupo.valeu = true;
    if (item.grupo && item.ultimo && !item.grupo.valeu) ditado.fila.unshift({ texto: item.inteira });
    setTimeout(proximoDitado, INTERVALO_DITADO);
  });
}

// Saiu da partida: o microfone desliga.
socket.on('jogo:fim', () => pararDitado());

socket.on('cante:vez', (dados) => {
  const c = estado.cante;
  if (!c) return;
  c.vez = dados.jogadorId;
  congelarMusicaCante();
  pararContagem();
  contarTempo(barraTempo, dados.duracaoMs, true);
  $('cante-botao').disabled = true;
  if (dados.jogadorId === meuId()) {
    $('cante-pronto').hidden = !estado.gravacao;
    $('cante-status').textContent = estado.gravacao
      ? 'Sua vez! Cante a primeira frase do refrao e aperte Pronto.'
      : `Sua vez! ${c.semVoz ? c.semVoz + '. ' : ''}Escreva a primeira frase do refrao no chat.`;
    if (!estado.gravacao) destrancarChat('Escreva a frase do refrao…');
    $('status-respostas').textContent = 'Voce esta cantando.';
  } else {
    $('cante-pronto').hidden = true;
    $('cante-ouvido').textContent = '';
    $('cante-status').textContent = `🎤 ${dados.nickname} esta cantando…`;
    $('status-respostas').textContent = `${dados.nickname} apertou primeiro.`;
  }
});

socket.on('cante:cantou', (dados) => {
  if (!estado.cante) return;
  const minha = dados.jogadorId === meuId();
  $('cante-ouvido').textContent = dados.texto ? `"${dados.texto}"` : '(nada foi ouvido)';
  $('cante-status').textContent = dados.certo
    ? `✓ ${minha ? 'Voce acertou' : dados.nickname + ' acertou'}!`
    : `✗ ${minha ? 'Nao foi dessa vez' : dados.nickname + ' errou'}.`;
  mensagemSistema(`🎤 ${dados.nickname}: "${dados.texto || '…'}" ${dados.certo ? '✓' : '✗'}`, dados.certo);
});

socket.on('cante:passou', (dados) => {
  const c = estado.cante;
  if (!c) return;
  c.vez = null;
  if (dados.jogadorId === meuId()) {
    c.tentei = true;
    pararGravacao();
    $('cante-pronto').hidden = true;
  }
});

socket.on('cante:janela', (dados) => {
  const c = estado.cante;
  if (!c) return;
  c.vez = null;
  congelarMusicaCante();
  const jaTentei = c.tentei || (dados.tentaram || []).includes(meuId());
  c.tentei = jaTentei;
  $('cante-botao').disabled = jaTentei;
  $('cante-status').textContent = jaTentei
    ? 'Voce ja tentou. Os outros ainda podem cantar…'
    : 'Parou no refrao! Quem sabe a primeira frase? Aperte e cante!';
  $('status-respostas').textContent = 'Valendo: quem apertar primeiro canta.';
  pararContagem();
  contarTempo(barraTempo, dados.duracaoMs, true);
});

/* --------------------------- 4c. Resultado --------------------------- */

socket.on('rodada:resultado', (dados) => {
  pararAnimacao();
  estado.votei = false;
  mostrarVotacao(0, 0);
  barraTempo.style.transform = 'scaleX(0)';
  cronometro.classList.remove('urgente');
  $('mascara').textContent = '';
  pararAudio();
  // A rodada acabou: o botao do tocador deixa de seguir a sala e toca dali.
  estado.musica = null;
  revelarOpcoes(dados.opcoes, dados.detalhes);
  revelarEu(dados.eu, dados.detalhes);
  revelarMaria(dados.maria, dados.detalhes);
  revelarSenso(dados.senso);
  revelarCarta(dados.carta);
  $('escalada').hidden = true;
  mostrarCante(null);
  revelarLetraCante(dados.cante && dados.cante.frase);
  // Fim da rodada do Carrossel: a fila some e o chat volta para todos.
  if (estado.carrossel) {
    $('carrossel').hidden = true;
    estado.carrossel = null;
    destrancarChat('Digite uma mensagem…', false);
  }
  // Fim da Pergunta secreta: a pergunta abre inteira e o chat volta.
  if (estado.secreta) {
    if (dados.secreta) {
      desenharSecreta(estado.secreta.abertas || [], dados.secreta.palavras.length, { inteira: dados.secreta.palavras });
    }
    $('carrossel').hidden = true;
    $('carrossel').classList.remove('carrossel--secreta');
    estado.secreta = null;
    destrancarChat('Digite uma mensagem…', false);
  }
  // Fim do Presente Grego: o painel do leilao sai e o chat volta para todos.
  if (estado.presente) {
    $('presente').hidden = true;
    $('segredo').hidden = true;
    estado.presente = null;
    destrancarChat('Digite uma mensagem…', false);
  }

  // O Presente Grego nao tem "resposta certa": tem uma aposta que saiu ou nao.
  $('resultado-rotulo').textContent = dados.titulo || 'Resposta certa';
  $('resultado-certa').textContent = dados.resposta;

  const selo = $('selo-dificuldade');
  selo.style.setProperty('--cor-dif', dados.dificuldade.cor);
  selo.textContent = `${dados.dificuldade.nivel} · ${dados.dificuldade.valor}`;
  // Eu te conheço nao tem pergunta para medir.
  selo.hidden = Boolean(dados.eu) || Boolean(dados.maria) || Boolean(dados.senso)
    || Boolean(dados.carta);
  selo.title = 'Dificuldade da pergunta: sobe quando pouca gente acerta ou quando demoram muito. '
             + 'Nao altera a pontuacao.';

  // O que ainda cabe contar da rodada: as dicas que foram gastas, uma amostra
  // do repertório aberto ou as outras grafias que valiam.
  const rodape = [];
  // Rodada pulada nao aconteceu: quem tinha pontuado nela perde o que ganhou,
  // e isso precisa aparecer — ninguem devia ver ponto sumir sem explicacao.
  if (dados.devolvidos && dados.devolvidos.length) {
    rodape.push('A rodada nao contou: ' + dados.devolvidos
      .map((d) => `${d.nickname} perdeu ${d.pontos}`).join(', '));
  }
  if (dados.dicasDadas && dados.dicasDadas.length) {
    rodape.push('As dicas foram: ' + dados.dicasDadas.join(' · '));
  }
  if (dados.listaParcial && dados.listaCompleta && dados.listaCompleta.length) {
    rodape.push('Algumas que valiam: ' + dados.listaCompleta.join(', '));
  } else if (dados.aceita && dados.aceita.length) {
    rodape.push('Tambem valia: ' + dados.aceita.join(', '));
  }
  if (dados.cante && dados.cante.cantaram && dados.cante.cantaram.length) {
    rodape.push('Cantaram: ' + dados.cante.cantaram
      .map((c) => `${c.nickname} ${c.certo ? '✓' : '✗'} "${c.texto || '…'}"`).join(' · '));
  }
  $('resultado-aceita').textContent = rodape.join(' — ');

  const lista = $('resultado-lista');
  lista.innerHTML = '';
  // Eu te conheço e Maria tem a lista deles, com o top de cada um lado a lado.
  const listaPropria = Boolean(dados.eu) || Boolean(dados.maria);
  lista.hidden = listaPropria;

  const PAPEIS = {
    apostou: '🔨 apostou', duvidou: '🤨 duvidou', respondeu: '🎁 respondeu',
    passou: '🚪 passou', dicou: '💡 deu as dicas', adivinhou: '🤔 adivinhou'
  };

  for (const detalhe of listaPropria ? [] : dados.detalhes) {
    const item = criar('li', 'resultado__item ' + (detalhe.acertou ? 'acertou' : 'errou'));
    // No Presente Grego quase ninguem responde: o "nao acertou" pelo relogio
    // nao diz nada, e quem conta a historia e o papel na rodada.
    // Qual e a musica: quem errou mostra em que clicou.
    const naoAcertou = dados.opcoes
      ? (detalhe.escolha ? `marcou ${detalhe.escolha}` : 'nao escolheu')
      : detalhe.saga ? 'so a saga' : 'nao acertou';
    // Senso Comum: quantas respostas do quadro a pessoa acertou.
    const papelSenso = detalhe.senso
      && `${detalhe.senso.acertos} ${detalhe.senso.acertos === 1 ? 'acerto' : 'acertos'}`;
    const tempo = papelSenso || (detalhe.carta && textoDaCarta(detalhe.carta)) || (dados.presente
      ? (PAPEIS[detalhe.papel] || '—')
      : (detalhe.ms === null ? naoAcertou : `${(detalhe.ms / 1000).toFixed(1)}s`));

    const pedia = detalhe.necessarias || 1;
    const conseguiu = detalhe.itens || [];
    // "3/7" só faz sentido para quem respondeu; no leilão, os outros três nem
    // podiam escrever.
    const mostraContagem = dados.presente ? detalhe.papel === 'respondeu' : pedia > 1;

    item.innerHTML = `
      <span class="jogador__avatar">${detalhe.avatar}</span>
      <span class="resultado__nome">${escapar(detalhe.nickname)}</span>
      ${detalhe.posicao && !dados.presente && (detalhe.posicao === 1 || detalhe.colocacao)
        ? `<span class="selo-primeiro">${detalhe.colocacao ? `${detalhe.posicao}º lugar` : '1º a acertar'}</span>` : ''}
      ${mostraContagem ? `<span class="resultado__tempo">${dados.livre ? conseguiu.length : `${conseguiu.length}/${pedia}`}</span>` : ''}
      <span class="resultado__tempo">${tempo}</span>
      <span class="resultado__ganho ${detalhe.ganhou > 0 ? 'positivo' : ''}">
        ${detalhe.ganhou > 0 ? '+' + detalhe.ganhou : '0'}
      </span>
      ${pedia > 1 && conseguiu.length
        ? `<p class="resultado__itens">${escapar(conseguiu.join(', '))}</p>`
        : ''}`;
    lista.appendChild(item);
  }

  $('resultado').hidden = false;
  recolherTeclado();
  mostrarResultadoNoCelular();
  $('proxima').hidden = Boolean(dados.acabou);
  if (!dados.acabou) contarSegundos($('resultado-num'), dados.duracaoMs);
  $('status-respostas').textContent = dados.acabou ? 'Alguem bateu a meta!' : '';
  inputChat.placeholder = 'Digite uma mensagem…';

  renderizarPlacar(dados.placar);
});

/* ------------------------------ Atividade ------------------------------ *
 *
 * O que acontece com a aba durante a partida (perdeu o foco, voltou, copiou,
 * colou, menu, selecao) vai para o servidor. Nada e impedido.
 */

const atividade = { fora: null, selecao: '', espera: null };

function enviarAtividade(tipo, extra = {}) {
  if (!estado.sala) return;
  socket.emit('sala:atividade', { tipo, ...extra });
}

function alvoDe(no) {
  const el = no && (no.nodeType === 1 ? no : no.parentElement);
  if (!el || !el.closest) return 'outro';
  if (el.closest('#pergunta-imagem, #pergunta-figura')) return 'imagem';
  if (el.closest('#pergunta-texto, .pergunta__texto, #pergunta-categoria')) return 'pergunta';
  if (el.closest('.opcao, .opcoes, [class*="alternativa"]')) return 'opcoes';
  if (el.closest('.chat')) return 'chat';
  return 'outro';
}

function saiuDaTela(como) {
  if (atividade.fora) return;
  atividade.fora = Date.now();
  enviarAtividade('saiu', { como });
}

function voltouParaTela() {
  if (!atividade.fora) return;
  const duracaoMs = Date.now() - atividade.fora;
  atividade.fora = null;
  enviarAtividade('voltou', { duracaoMs });
}

window.addEventListener('blur', () => saiuDaTela('janela'));
window.addEventListener('focus', voltouParaTela);
document.addEventListener('visibilitychange', () => (document.hidden ? saiuDaTela('aba') : voltouParaTela()));

for (const [evento, tipo] of [['copy', 'copiou'], ['cut', 'recortou']]) {
  document.addEventListener(evento, () => {
    const sel = document.getSelection();
    enviarAtividade(tipo, { alvo: alvoDe(sel && sel.anchorNode), tamanho: sel ? String(sel).length : 0 });
  });
}
document.addEventListener('paste', (e) => {
  const texto = e.clipboardData ? e.clipboardData.getData('text') : '';
  enviarAtividade('colou', { alvo: alvoDe(e.target), tamanho: texto.length });
});
document.addEventListener('contextmenu', (e) => enviarAtividade('menu', { alvo: alvoDe(e.target) }));
document.addEventListener('dragstart', (e) => enviarAtividade('arrastou', { alvo: alvoDe(e.target) }));
document.addEventListener('selectionchange', () => {
  clearTimeout(atividade.espera);
  atividade.espera = setTimeout(() => {
    const sel = document.getSelection();
    const texto = sel ? String(sel).trim() : '';
    if (!texto || texto === atividade.selecao) return;
    atividade.selecao = texto;
    const alvo = alvoDe(sel.anchorNode);
    // Selecionar o que se digita no chat e normal.
    if (alvo !== 'chat' && alvo !== 'outro') enviarAtividade('selecionou', { alvo, tamanho: texto.length });
  }, 700);
});
document.addEventListener('keyup', (e) => {
  if (e.key === 'PrintScreen') enviarAtividade('print');
});
document.addEventListener('keydown', (e) => {
  const k = (e.key || '').toUpperCase();
  const ctrl = e.ctrlKey || e.metaKey;
  let detalhe = null;
  if (k === 'F12') detalhe = 'F12';
  else if (ctrl && e.shiftKey && ['I', 'J', 'C'].includes(k)) detalhe = `Ctrl+Shift+${k}`;
  else if (ctrl && k === 'U') detalhe = 'Ctrl+U';
  else if (e.metaKey && e.shiftKey && k === 'S') detalhe = 'Win+Shift+S';
  if (detalhe) enviarAtividade('tecla', { detalhe });
});

/* ---------------------------- Placar lateral ---------------------------- */

/** Quem perdeu a conexao continua na lista, apagado, ate voltar. */
function marcarForaDoAr(item, jogador) {
  if (jogador.online !== false) return;
  item.classList.add('fora-do-ar');
  item.title = 'Sem conexao: o lugar e os pontos continuam guardados';
}

function renderizarPlacar(placar) {
  // A tela do presencial nao joga, entao nao entra no placar.
  placar = placar.filter((j) => !j.tela);
  // Guardado porque o Carrossel precisa de nome e avatar para montar a fila.
  estado.placar = placar;
  const lista = $('placar-lista');
  // Na tela do presencial a classificacao mexe: guarda onde cada um estava
  // e quantos pontos tinha, para animar a subida e o "+N" de quem pontuou.
  const antes = new Map();
  if (souTela()) {
    for (const li of lista.children) {
      antes.set(li.dataset.id, { topo: li.getBoundingClientRect().top, pontos: Number(li.dataset.pontos) });
    }
  }
  lista.innerHTML = '';

  placar.forEach((jogador, posicao) => {
    const item = criar('li', 'placar__item');
    item.dataset.id = jogador.id;
    item.dataset.pontos = jogador.pontos;
    if (jogador.id === estado.eu?.id) item.classList.add('eu');
    marcarForaDoAr(item, jogador);
    if (posicao === 0 && jogador.pontos > 0) item.classList.add('lider-placar');

    item.innerHTML = `
      <span class="placar__pos">${posicao + 1}º</span>
      <span class="placar__avatar">${jogador.avatar}</span>
      <span class="placar__quem">
        <span class="placar__nome">${escapar(jogador.nickname)}</span>
        ${seloDeInsignias(jogador.insignias, jogador.derrotados)}
      </span>
      ${jogador.equipeIcone
        ? `<span class="placar__equipe" title="${escapar(jogador.equipeNome || '')}">${jogador.equipeIcone}</span>`
        : ''}
      <span class="placar__pontos">${jogador.pontos}</span>`;
    lista.appendChild(item);
  });

  if (antes.size) animarClassificacao(lista, antes);
  mostrarMeuLugar(lista);
}

/** No celular o placar e uma faixa que rola para o lado: ela para em voce. */
function mostrarMeuLugar(lista) {
  const eu = lista.querySelector('.placar__item.eu');
  if (!eu || lista.scrollWidth <= lista.clientWidth) return;
  const [caixa, item] = [lista.getBoundingClientRect(), eu.getBoundingClientRect()];
  lista.scrollLeft += item.left - caixa.left - (caixa.width - item.width) / 2;
}

/** "ja derrotou Ana (3x), Cid (1x)": quem o dono venceu com a insignia desde que ela e dele. */
function textoDerrotados(lista) {
  if (!lista || !lista.length) return 'ainda nao derrotou ninguem com ela';
  return 'ja derrotou ' + lista.map((d) => `${d.nickname} (${d.vezes}x)`).join(', ');
}

/**
 * As insignias de quem esta no placar: o icone de cada categoria em que a
 * pessoa e a melhor. Passar o mouse num icone mostra quem ela ja derrotou com ele.
 * Ficam embaixo do nome, e quem tem muitas mostra as primeiras e "+N": em fila,
 * na mesma linha, elas espremiam o nome ate ele sumir.
 */
const INSIGNIAS_NO_PLACAR = 3;
function seloDeInsignias(ids, derrotados = {}) {
  if (!ids || !ids.length) return '';
  const cats = ids.map(categoriaDe);
  const titulo = `Insignia de ${cats.map((c) => c.nome).join(', ')}`;
  // "+1" ocupa o mesmo que a insignia que ele esconde: so corta a partir de duas.
  const cabem = cats.length > INSIGNIAS_NO_PLACAR + 1 ? INSIGNIAS_NO_PLACAR : cats.length;
  const resto = cats.slice(cabem);
  const icones = cats.slice(0, cabem).map((c) => {
    const dica = `${c.icone} ${c.nome}: ${textoDerrotados(derrotados[c.id])}`;
    return `<span class="placar__insignia" title="${escapar(dica)}">${c.icone}</span>`;
  }).join('');
  return `<span class="placar__insignias" aria-label="${escapar(titulo)}">🏅${icones}${resto.length
    ? `<b class="placar__mais" title="${escapar(resto.map((c) => `${c.icone} ${c.nome}`).join(', '))}">+${resto.length}</b>` : ''}</span>`;
}

/**
 * A classificacao da tela do presencial: quem passou alguem desliza para o
 * lugar novo, e quem pontuou acende, ganha um "+N" e os pontos sobem contando.
 */
function animarClassificacao(lista, antes) {
  for (const item of lista.children) {
    const velho = antes.get(item.dataset.id);
    if (!velho) {
      item.animate([{ opacity: 0, transform: 'translateX(24px)' }, { opacity: 1, transform: 'none' }],
        { duration: 400, easing: 'ease-out' });
      continue;
    }
    const desce = velho.topo - item.getBoundingClientRect().top;
    if (Math.abs(desce) > 1) {
      item.animate([{ transform: `translateY(${desce}px)` }, { transform: 'none' }],
        { duration: 700, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    }
    const ganhou = Number(item.dataset.pontos) - velho.pontos;
    if (!(ganhou > 0)) continue;

    item.classList.add('pontuou');
    setTimeout(() => item.classList.remove('pontuou'), 1400);
    const selo = criar('span', 'placar__ganho');
    selo.textContent = `+${ganhou}`;
    item.appendChild(selo);
    setTimeout(() => selo.remove(), 1600);

    const numero = item.querySelector('.placar__pontos');
    const fim = Number(item.dataset.pontos);
    const comeco = Date.now();
    const contar = () => {
      if (!numero.isConnected) return;
      const fracao = Math.min(1, (Date.now() - comeco) / 800);
      numero.textContent = Math.round(velho.pontos + ganhou * (1 - (1 - fracao) ** 3));
      if (fracao < 1) requestAnimationFrame(contar);
      else numero.textContent = fim;
    };
    requestAnimationFrame(contar);
  }
}

/* =====================================================================
   5. FIM DE JOGO
   ===================================================================== */

socket.on('jogo:fim', (dados) => {
  pararAnimacao();
  estado.emRodada = false;
  if (estado.sala) estado.sala.placarFinal = dados.placar;
  renderizarFim(dados.placar, dados.metaPontos, dados.rodadas);
  $('fim-aviso').hidden = !dados.aviso;
  mostrarTela('tela-fim');
});

function renderizarFim(placar, meta, rodadas) {
  // A tela do presencial nao joga: fora do podio.
  placar = placar.filter((j) => !j.tela);
  const campeao = placar[0];
  // Partida dos modos musicais pode acabar pelo numero de musicas, sem meta.
  const config = estado.sala?.config;
  const porMusicas = Boolean(config && config.fimPor === 'musicas' && modoMusical(config.modo));
  const regra = porMusicas ? `${config.totalMusicas} musicas` : `meta de ${textoMeta(meta, null, 1)}`;
  $('fim-titulo').textContent = campeao ? `${campeao.nickname} venceu!` : 'Fim de jogo!';
  $('fim-sub').textContent = campeao
    ? `${campeao.pontos} pontos · ${regra} · ${plural(rodadas ?? 0, 'rodada', 'rodadas')}`
    : '';

  // Pódio: 2º, 1º, 3º (nessa ordem visual)
  const podio = $('podio');
  podio.innerHTML = '';
  const medalhas = ['🥇', '🥈', '🥉'];
  const ordemVisual = [1, 0, 2];

  for (const posicao of ordemVisual) {
    const jogador = placar[posicao];
    if (!jogador) continue;
    const lugar = criar('div', `podio__lugar podio__lugar--${posicao + 1}`);
    lugar.innerHTML = `
      <span class="podio__medalha">${medalhas[posicao]}</span>
      <span class="podio__avatar">${jogador.avatar}</span>
      <span class="podio__nome">${escapar(jogador.nickname)}</span>
      ${jogador.saiu ? '<span class="saiu-da-sala">saiu da sala</span>' : ''}
      <span class="podio__pontos">${jogador.pontos}</span>`;
    podio.appendChild(lugar);
  }

  // Lista completa (a partir do 4º, se houver)
  const lista = $('fim-lista');
  lista.innerHTML = '';
  placar.slice(3).forEach((jogador, i) => {
    const item = criar('li', 'placar__item');
    if (jogador.id === estado.eu?.id) item.classList.add('eu');
    item.innerHTML = `
      <span class="placar__pos">${i + 4}º</span>
      <span class="placar__avatar">${jogador.avatar}</span>
      <span class="placar__nome">${escapar(jogador.nickname)}${jogador.saiu ? ' <small class="saiu-da-sala">saiu da sala</small>' : ''}</span>
      <span class="placar__pontos">${jogador.pontos}</span>`;
    lista.appendChild(item);
  });

  // A tela do presencial e o lider mas nao joga, entao nao esta no placar:
  // sem olhar o `estado.eu`, ninguem via o "Jogar de novo".
  const souLider = Boolean(estado.eu?.lider) || placar.some((j) => j.id === estado.eu?.id && j.lider);
  $('btn-novo-jogo').hidden = !souLider;
  $('btn-fim-regras').hidden = !souLider;
  $('fim-espera').hidden = souLider;
  // Partida de campeonato: nada de jogar de novo, a chave segue sozinha.
  const competitivo = Boolean(config && config.competitivo);
  $('fim-espera').textContent = competitivo ? 'Voltando para o campeonato…' : 'Aguardando o lider…';
  $('btn-fim-sair').textContent = competitivo ? 'Ver o campeonato' : 'Voltar ao inicio';
}

$('btn-novo-jogo').addEventListener('click', () => {
  socket.emit('sala:novoJogo', {}, (resposta) => {
    if (resposta?.erro) brindar(resposta.erro);
  });
});

/* =====================================================================
   Pausa
   ===================================================================== */

/*
 * So o lider pausa e continua. Pausado, nada cobre a tela: ela fica como
 * estava, para dar para ler o resultado, o placar ou as cartas com calma. Os
 * relogios congelam onde estavam, a musica para, o campo de resposta tranca,
 * um aviso pequeno no topo diz quem pausou, e o botao de pausar vira o de
 * continuar. O servidor e quem manda: ele recusa palpite, voto e lance
 * enquanto a pausa durar, e avisa todo mundo com 'sala:pausa'.
 *
 * A unica pausa que ainda abre uma caixa e a da Bagunca num modo novo: ali a
 * caixa e o conteudo, com a regra do modo para ler.
 */

const souLider = () => Boolean(estado.eu?.lider);

const BOTOES_DE_PAUSA = ['btn-pausar', 'btn-pausar-rev', 'btn-pausar-sorteio'];

function atualizarBotoesDePausa() {
  for (const id of BOTOES_DE_PAUSA) {
    const botao = $(id);
    botao.hidden = !souLider();
    botao.classList.toggle('btn--continuar', estado.pausado);
    botao.title = estado.pausado ? 'Continuar o jogo' : 'Pausar o jogo';
    botao.querySelector('.btn__icone').textContent = estado.pausado ? '▶' : '⏸';
    botao.querySelector('.btn--pausar__rotulo').textContent = estado.pausado ? ' Continuar' : ' Pausar';
  }
  $('btn-continuar').hidden = !souLider();
  $('pausa-espera').hidden = souLider();
}

function aplicarPausa(pausado, por, modo = null) {
  if (pausado && !estado.pausado) {
    pausarRelogios();
    estado.pausado = true;
    estado.chatDaPausa = { disabled: inputChat.disabled, placeholder: inputChat.placeholder };
    inputChat.disabled = true;
    inputChat.placeholder = 'Jogo pausado…';
    const player = $('tocador-audio');
    estado.musicaDaPausa = Boolean(player.src) && !player.paused;
    if (estado.musicaDaPausa) pararAudio();
    // O relogio da musica para junto: na volta ela segue de onde estava.
    if (estado.musica) estado.musica.pausouEm = Date.now();
  } else if (!pausado && estado.pausado) {
    estado.pausado = false;
    const chat = estado.chatDaPausa || { disabled: false, placeholder: 'Escreva sua resposta…' };
    inputChat.disabled = chat.disabled;
    inputChat.placeholder = chat.placeholder;
    if (!chat.disabled && !('ontouchstart' in window)) inputChat.focus();
    retomarRelogios();
    if (estado.musica && estado.musica.pausouEm) {
      estado.musica.paradoMs += Date.now() - estado.musica.pausouEm;
      estado.musica.pausouEm = null;
    }
    if (estado.musicaDaPausa) {
      if (estado.musica) tocarNoPonto();
      else $('tocador-audio').play().then(() => marcarTocando(true)).catch(() => {});
    }
  }
  // A caixa so abre na pausa da Bagunca num modo novo: ela e a regra do modo.
  // Nas outras, so o aviso no topo — a tela continua a vista.
  $('pausa').hidden = !(pausado && modo);
  const aviso = $('pausa-aviso');
  aviso.hidden = !pausado || Boolean(modo);
  aviso.textContent = !pausado ? ''
    : souLider() ? '⏸ Jogo pausado'
      : `⏸ ${por ? `${por} pausou o jogo` : 'Jogo pausado'}`;
  const regra = $('pausa-regra');
  regra.hidden = !(pausado && modo);
  $('pausa-titulo').textContent = pausado && modo ? `${modo.icone} Modo novo: ${modo.nome}` : 'Jogo pausado';
  if (pausado && modo) {
    regra.textContent = modo.descricao || '';
    $('pausa-quem').textContent = 'Primeira vez deste modo na partida. Leia a regra; o jogo segue quando o lider continuar.';
  } else if (pausado) {
    $('pausa-quem').textContent = por ? `${por} pausou o jogo.` : '';
  }
  atualizarBotoesDePausa();
}

/** O mesmo botao pausa e continua: pausado, ele vira o "Continuar". */
function alternarPausa() {
  socket.emit(estado.pausado ? 'sala:continuar' : 'sala:pausar', {}, (resposta) => {
    if (resposta?.erro) brindar(resposta.erro);
  });
}
for (const id of BOTOES_DE_PAUSA) $(id).addEventListener('click', alternarPausa);
$('btn-continuar').addEventListener('click', () => {
  socket.emit('sala:continuar', {}, (resposta) => {
    if (resposta?.erro) brindar(resposta.erro);
  });
});

socket.on('sala:pausa', ({ pausado, por, modo } = {}) => aplicarPausa(Boolean(pausado), por, modo));

/* =====================================================================
   Eventos gerais da sala
   ===================================================================== */

/**
 * Poe a pessoa na tela do momento da sala.
 *
 * Entrando no saguao da sala e simples; entrando com a partida no ar, a tela
 * do jogo abre e a `reprise` refaz a rodada: a pergunta, o relogio e o que ja
 * foi respondido. Sem rodada para mostrar fica um aviso, e o proximo
 * `rodada:categoria` preenche o resto sozinho.
 */
function abrirTelaDaSala(sala, reprise = null) {
  sincronizarPresencial();
  // A sala da partida do campeonato nao tem saguao: comeca sozinha.
  if (sala.estado === 'lobby' && !sala.config.competitivo) {
    renderizarSala();
    return mostrarTela('tela-sala');
  }
  if (sala.estado === 'fim') {
    renderizarFim(sala.placarFinal || sala.jogadores, sala.config.metaPontos, sala.rodada);
    return mostrarTela('tela-fim');
  }

  revelacao.hidden = true;
  esconderSorteio();
  jogo.hidden = false;
  limparTabuleiro();
  $('jogo-codigo').textContent = sala.codigo;
  $('jogo-rodada').textContent = sala.rodada;
  escreverMeta(sala.rodada);
  escreverModo();
  $('pergunta-categoria-icone').textContent = '⏳';
  $('pergunta-categoria-nome').textContent = 'Entrando';
  $('pergunta-texto').textContent = sala.estado === 'lobby'
    ? 'A partida ja vai comecar. Esperando os jogadores entrarem…'
    : estado.assistindo ? 'Assistindo: a proxima rodada aparece aqui.' : 'Voce entra na proxima rodada.';
  $('pergunta-texto').classList.add('pergunta__texto--segredo', 'pergunta__texto--celular');
  $('presente').hidden = true;
  renderizarPlacar(sala.jogadores);
  trancarChat(estado.assistindo ? 'Voce esta assistindo: so os jogadores escrevem.' : 'Esperando a proxima rodada…');
  mostrarTela('tela-jogo');
  if (reprise) refazerRodada(reprise);
}

/**
 * Passa de novo, de uma vez, os eventos da rodada pelos mesmos tratadores que
 * os receberam ao vivo. Depois devolve o que so esta pessoa sabia: a opcao que
 * clicou, os itens que ja disse, o rascunho que deixou.
 */
function refazerRodada({ eventos, minha }) {
  // Se esta pausado, o 'sala:estado' que vem logo atras congela tudo de novo.
  aplicarPausa(false);
  caixaChat.innerHTML = '';
  for (const { evento, dados, haMs } of eventos) {
    haQuantoMs = haMs;
    try {
      for (const tratar of socket.listeners(evento)) tratar(dados);
    } catch (erro) {
      console.error('Reprise:', evento, erro);
    } finally {
      haQuantoMs = 0;
    }
  }
  if (minha) devolverOQueFiz(minha);
}

function devolverOQueFiz(minha) {
  for (const item of minha.itens || []) registrarItem(item);
  if (minha.saga) inputChat.placeholder = 'Qual filme da saga?';
  if (minha.palpite) avisoParticular(`Seu palpite: "${minha.palpite}". Da para trocar enquanto a janela estiver aberta.`);
  if (minha.chances !== undefined) {
    inputChat.placeholder = minha.chances > 0
      ? `Restam ${plural(minha.chances, 'chance', 'chances')}…`
      : 'Sem chances nesta pergunta. Agora e so papo…';
    if (minha.chances <= 0) recolherTeclado();
  }
  if (minha.acertou) {
    estado.acertou = true;
    if (!inputChat.disabled) inputChat.placeholder = 'Acertou! Agora e so papo…';
    recolherTeclado();
  }
  if (minha.opcao !== undefined) {
    estado.minhaOpcao = minha.opcao;
    marcarMinhaOpcao(minha.opcao);
  }

  if (minha.eu && estado.conheco) {
    const c = estado.conheco;
    if (minha.eu.ordem) c.ordem = minha.eu.ordem;
    if (minha.eu.fora) c.mexe = false;
    c.travado = minha.eu.travado;
    desenharFilaEu($('eu-fila'), c.itens, c.ordem, { mexe: c.mexe && !c.travado });
    $('eu-fila').classList.toggle('eu__fila--travada', c.travado);
    $('eu-fila').classList.toggle('eu__fila--espera', !c.mexe);
    $('eu-confirmar').hidden = c.travado || !c.mexe;
    if (c.travado) $('eu-vez').innerHTML = '<b>Confirmado!</b> Esperando o resto da mesa.';
    else if (minha.eu.fora && !souTela()) $('eu-vez').innerHTML = 'A mesa ja esta rankeando. Voce joga a proxima.';
  }

  if (minha.maria && estado.maria && estado.maria.escrevo) {
    camposMaria().forEach((campo, k) => {
      campo.value = (minha.maria.lista && minha.maria.lista[k]) || '';
      campo.disabled = minha.maria.travado;
    });
    if (minha.maria.travado) {
      estado.maria.travado = true;
      $('maria-lista').classList.add('maria__lista--travada');
      $('maria-confirmar').hidden = true;
      $('maria-vez').innerHTML = '<b>Confirmado!</b> Agora e esperar o resto da mesa.';
    }
  }

  if (minha.carta && estado.carta && estado.carta.jogo) {
    Object.assign(estado.carta, {
      carta: minha.carta.carta, escolhida: minha.carta.palavra, travado: minha.carta.travado
    });
    pintarEscolhaDaCarta();
    if (minha.carta.travado) $('carta-vez').innerHTML = '<b>Confirmado!</b> Agora e esperar o resto da mesa.';
  }
}

socket.on('sala:estado', (sala) => {
  const anterior = estado.sala?.estado;
  estado.sala = sala;

  // Mantém o "sou eu" em dia (o líder pode ter mudado).
  const eu = sala.jogadores.find((j) => j.id === estado.eu?.id);
  if (eu) estado.eu = { ...estado.eu, ...eu };
  sincronizarPresencial();

  // Quem entra (ou volta) com o jogo pausado ja abre a tela de pausa; e a
  // partida que acaba ou volta ao saguao leva a pausa junto.
  const emJogo = sala.estado !== 'lobby' && sala.estado !== 'fim';
  aplicarPausa(Boolean(emJogo && sala.pausa), sala.pausa?.por, sala.pausa?.modo);

  // O lider esta mudando as regras: a sala atualiza por baixo, sem tirar ele
  // da tela de configuracao. Se deixou de ser lider, a edicao acaba.
  if (estado.editandoSala && !estado.eu?.lider) {
    modoDaTelaConfig(false);
    return abrirTelaDaSala(sala);
  }
  const editando = estado.editandoSala;

  if (sala.estado === 'lobby' && sala.config.competitivo) {
    renderizarPlacar(sala.jogadores);
  } else if (sala.estado === 'lobby') {
    renderizarSala();
    if (anterior !== 'lobby' && !editando) {
      pararAnimacao();
      mostrarTela('tela-sala');
    }
  } else if (sala.estado === 'fim') {
    renderizarFim(sala.placarFinal || sala.jogadores, sala.config.metaPontos, sala.rodada);
    if (!editando) mostrarTela('tela-fim');
  } else {
    renderizarPlacar(sala.jogadores);
  }
});

socket.on('sala:entrou', ({ nickname, avatar, voltou }) =>
  brindar(`${avatar} ${nickname} ${voltou ? 'voltou' : 'entrou'}`));
socket.on('sala:saiu', ({ nickname, expulso }) =>
  brindar(expulso ? `${nickname} foi expulso da sala` : `${nickname} saiu da sala`));

socket.on('sala:caiu', ({ nickname }) => brindar(`${nickname} perdeu a conexao`));

socket.on('disconnect', () => {
  pararAnimacao();
  brindar('A conexao caiu. Voltando sozinho…');
});

// O celular acordou ou a internet voltou: tenta na hora, sem esperar a
// proxima tentativa do socket.io.
const religarJa = () => {
  if (document.hidden || !socket.active) return;
  const denovo = () => socket.disconnect().connect();
  if (!socket.connected) return denovo();
  // Depois de o celular dormir a conexao pode estar morta sem a aba saber: o
  // socket.io so notaria dezenas de segundos depois.
  socket.timeout(3000).emit('vivo', (erro) => { if (erro && socket.connected) denovo(); });
};
document.addEventListener('visibilitychange', religarJa);
window.addEventListener('online', religarJa);

// O servidor recusou a conexao (abas demais nesta rede). Queda comum o
// socket.io tenta de novo sozinho; recusa nao, entao a aba diz o motivo.
socket.on('connect_error', (erro) => {
  if (socket.active) return;
  pararAnimacao();
  mostrarTela('tela-lobby');
  avisar('aviso-lobby', erro.message);
});

socket.on('connect', () => {
  // Uma reconexao cria um socket NOVO, entao para o servidor somos outra
  // pessoa. O caminho de volta e entrar de novo com o mesmo nickname: e por
  // ele que o servidor devolve os pontos, o icone e a equipe.
  // Quem so assistia volta para a chave (o campeonato.js volta a ouvir ele).
  if (estado.assistindo) {
    estado.assistindo = null;
    document.body.classList.remove('assistindo');
    estado.sala = null;
    pararAnimacao();
    return mostrarTela(estado.campeonato ? 'tela-campeonato' : 'tela-lobby');
  }
  const estavaJogando = estado.sala && !$('tela-lobby').classList.contains('ativa');
  if (!estavaJogando) return voltarDepoisDeRecarregar();

  const codigo = salaLembrada.ler() || estado.sala.codigo;
  const nickname = estado.eu?.nickname || localStorage.getItem('pensarapido:nickname') || '';

  estado.sala = null;
  estado.eu = null;

  if (!codigo || nickname.length < 2) return caiuFora('A conexao caiu. Entre de novo.');

  brindar('Reconectando…');
  socket.emit('sala:entrar', { nickname, codigo, cliente: carteirinha() }, (resposta) => {
    if (resposta?.erro) return caiuFora(`A conexao caiu e nao deu para voltar: ${resposta.erro}`);

    estado.eu = resposta.eu;
    estado.sala = resposta.sala;
    salaLembrada.guardar(resposta.codigo);
    abrirTelaDaSala(resposta.sala, resposta.reprise);
    brindar(resposta.voltou ? 'Voce voltou, com os pontos de antes' : 'Voce voltou para a sala');
  });
});

/**
 * A pagina recarregou (ou o celular descartou a aba) no meio da partida: volta
 * para a sala sem passar pelo saguao. Partida de campeonato quem retoma e o
 * campeonato.js.
 */
async function voltarDepoisDeRecarregar() {
  const codigo = salaLembrada.destaAba();
  const nickname = localStorage.getItem('pensarapido:nickname') || '';
  if (!codigo || nickname.length < 2 || estado.sala || estado.campeonato || campLembrado.ler() || conviteDoCamp.codigo) return;
  // Abriu o link de outra sala: e para la que a pessoa quer ir.
  if (CODIGO_DO_LINK && CODIGO_DO_LINK !== codigo) return;

  // A tela do jogo precisa da configuracao (os modos, as categorias).
  await configPronta;
  if (estado.sala || !socket.connected) return;
  socket.emit('sala:entrar', { nickname, codigo, cliente: carteirinha() }, (resposta) => {
    if (resposta?.erro) return salaLembrada.esquecer();
    estado.eu = resposta.eu;
    estado.sala = resposta.sala;
    salaLembrada.guardar(resposta.codigo);
    window.tirarDestaqueDoQr?.();
    abrirTelaDaSala(resposta.sala, resposta.reprise);
    brindar('Voce voltou para a sala');
  });
}

/** Nao deu para voltar: a aba esquece a sala e volta ao saguao. */
function caiuFora(aviso) {
  salaLembrada.esquecer();
  pararAnimacao();
  // Era partida de campeonato (o servidor reiniciou): a chave continua la, e
  // o campeonato.js volta a ouvir ela.
  if (estado.campeonato) {
    pararAudio();
    return mostrarTela('tela-campeonato');
  }
  mostrarTela('tela-lobby');
  avisar('aviso-lobby', aviso);
}

/* --------------------------------- Início --------------------------------- */

const configPronta = carregarConfig().catch(() => {
  avisar('aviso-lobby', 'Nao consegui carregar as configuracoes. Recarregue a pagina.');
});

// Veio pelo QR code (ou por um link) da sala: abre o "Entrar" com o codigo ja
// preenchido. Falta so o nickname — se ja tem um guardado, e so tocar em Entrar.
(function entrarPeloLink() {
  const codigo = CODIGO_DO_LINK;
  if (!codigo) return;
  history.replaceState(null, '', location.pathname);
  inputCodigo.value = codigo;
  $('painel-entrar').hidden = false;
  const aviso = $('chegou-qr');
  const temNome = inputNickname.value.trim().length >= 2;
  aviso.innerHTML = temNome
    ? `Sala <b>${codigo}</b>: confira seu nome e toque em <b>Entrar</b>.`
    : `Sala <b>${codigo}</b>: digite seu nome para entrar.`;
  aviso.hidden = false;
  $('campo-nickname').classList.add('campo--destaque');
  // Sem "Criar sala" entre o nome e o Entrar: no celular, o Entrar fica
  // logo abaixo do nome, sem rolar a tela.
  const acoes = document.querySelector('.lobby__acoes');
  acoes.hidden = true;
  inputNickname.placeholder = 'Seu nome no jogo';
  if (!temNome) inputNickname.focus();
  else $('btn-entrar').focus();
  // Ja entrou na sala: o saguao volta ao normal.
  const tirar = () => {
    aviso.hidden = true;
    $('campo-nickname').classList.remove('campo--destaque');
    acoes.hidden = false;
  };
  window.tirarDestaqueDoQr = tirar;
})();
