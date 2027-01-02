'use strict';

/* ============================================================
   PensaRápido — competitivo (campeonatos)

   Roda depois do app.js e usa o que ele deixa no escopo: o socket, o
   `estado`, as telas e os atalhos ($, criar, avisar, brindar, escapar).

   A partida do campeonato e uma sala como as outras, aberta pelo servidor:
   quando ela comeca chega 'camp:partida' e a tela do jogo assume; quando
   acaba, 'camp:voltar' traz de volta para a chave.
   ============================================================ */

const CAMP_LEMBRADO = 'pensarapido:campeonato';
const campLembrado = {
  guardar: (codigo) => { try { localStorage.setItem(CAMP_LEMBRADO, codigo); } catch { /* sem armazenamento */ } },
  ler: () => { try { return localStorage.getItem(CAMP_LEMBRADO) || ''; } catch { return ''; } },
  esquecer: () => { try { localStorage.removeItem(CAMP_LEMBRADO); } catch { /* sem armazenamento */ } }
};

const METAS_CAMP = [60, 90, 120, 150, 200];
const SEGUNDOS_CAMP = [15, 20, 30];
const TEMAS_CAMP = [
  { id: 'anonovo', icone: '🎆', nome: 'Ano-Novo', campeao: 'Campeao de Ano-Novo' },
  { id: 'verao', icone: '☀️', nome: 'Solstício de verão', campeao: 'Campeao do Solstício de verão' },
  { id: 'natal', icone: '🎄', nome: 'Natal', campeao: 'Campeao de Natal' },
  { id: 'classico', icone: '🏆', nome: 'Classico', campeao: 'Campeao' }
];
const temaDoCamp = (id) => TEMAS_CAMP.find((t) => t.id === id) || TEMAS_CAMP.find((t) => t.id === 'classico');
/**
 * Os temas que da para escolher ao criar (o servidor confere de novo). O Natal
 * e o Solsticio sairam: continuam em TEMAS_CAMP so para desenhar o que ja saiu com eles.
 */
const TEMAS_PARA_CRIAR_CAMP = ['classico', 'anonovo'];
/** O tema que ja vem marcado: o de Ano-Novo de 26/12 a 6/1, o classico no resto do ano. */
function temaDoDia(hoje = new Date()) {
  const [mes, dia] = [hoje.getMonth(), hoje.getDate()];
  return (mes === 11 && dia >= 26) || (mes === 0 && dia <= 6) ? 'anonovo' : 'classico';
}
const NOMES_POSICAO = { 1: 'ouro', 2: 'prata', 3: 'bronze' };
const INTERVALOS_CAMP = [1, 2, 3, 5, 10];
/** A taca e a medalha de cada tema (as imagens moram em /img/copa). */
const imagemDaTaca = (tema) => `/img/copa/taca-${arteDoTema(tema)}.svg`;
const imagemDaMedalha = (tema, posicao) => `/img/copa/medalha-${arteDoTema(tema)}-${posicao}.svg`;
const iconeDoTema = (c) => (c.tipo !== 'copa' ? '👥' : temaDoCamp(c.tema).icone);

const comp = {
  tipo: 'copa',
  meta: 90,
  segundos: 20,
  tema: temaDoDia(),
  // So os modos de tocar numa alternativa, para jogar no celular.
  soAlternativas: false,
  // Presencial: o jogo numa tela so, cada um responde pelo celular.
  presencial: false,
  valendo: true,
  intervalo: 1,
  // O relogio da barra da fase (intervalo ou hora marcada).
  prazoDaFase: null,
  tiqueDaFase: null,
  // O adversario ja buscado, para nao pedir de novo a cada estado.
  chaveDoAdversario: null,
  // O ban sendo montado agora, e de que fase ele e (muda a fase, zera).
  ban: { categorias: [], subs: [], antiban: null },
  // O que o toque numa categoria faz: 'banir' ou 'proteger' (o antiban).
  toqueDoBan: 'banir',
  faseDoBan: null,
  prazoLocal: null,
  relogio: null
};
estado.campeonato = null;

const nicknameDoSaguao = () => {
  const nome = inputNickname.value.trim();
  return nome.length >= 2 ? nome : null;
};

/* ----------------------------- Tela da lista ----------------------------- */

function abrirCompetitivo() {
  mostrarTela('tela-competitivo');
  // A hora de comecar nao pode ser no passado (o servidor confere de novo).
  const agora = new Date(Date.now() - new Date().getTimezoneOffset() * 60000);
  $('camp-inicio').min = agora.toISOString().slice(0, 16);
  avisar('aviso-competitivo', '');
  carregarCampeonatos();
  conferirSePossoCriar();
}

/**
 * So o dono ve o formulario. Quem decide de verdade e o servidor, na criacao.
 * O e-mail do dono so e conferido no login com o Google: quem ligou a conta
 * antes disso (ou nem ligou) ganha aqui o botao para entrar e ser conferido.
 * O app.js chama de novo depois de um login.
 */
function conferirSePossoCriar() {
  socket.emit('camp:possoCriar', { cliente: carteirinha() }, (r) => {
    const pode = Boolean(r && r.pode);
    $('camp-criar').hidden = !pode;
    $('camp-dono').hidden = true;
    if (pode || !estado.config?.googleClientId) return;
    carregarGoogle()
      .then(() => {
        google.accounts.id.renderButton($('camp-dono-google'), {
          theme: 'filled_black', text: 'signin_with', shape: 'pill', locale: 'pt-BR'
        });
        $('camp-dono').hidden = false;
      })
      .catch(() => {});
  });
}

$('btn-abrir-competitivo').addEventListener('click', abrirCompetitivo);
$('btn-voltar-competitivo').addEventListener('click', () => mostrarTela('tela-lobby'));

function montarPilulasCamp(caixa, valores, rotulo, atual, escolher) {
  caixa.innerHTML = '';
  for (const valor of valores) {
    const pilula = criar('button', 'pilula');
    pilula.type = 'button';
    pilula.textContent = rotulo(valor);
    pilula.classList.toggle('escolhida', valor === atual);
    pilula.addEventListener('click', () => {
      escolher(valor);
      caixa.querySelectorAll('.pilula').forEach((p) => p.classList.toggle('escolhida', p === pilula));
    });
    caixa.appendChild(pilula);
  }
}

/** A meta: nas alternativas o acerto vale ate 1000, e ela vai na mesma escala. */
function montarMetasCamp() {
  const escala = comp.soAlternativas ? estado.config?.meta?.escalaQual || 100 : 1;
  montarPilulasCamp($('camp-metas'), METAS_CAMP, (n) => `${(n * escala).toLocaleString('pt-BR')} pts`, comp.meta, (n) => { comp.meta = n; });
}
function escolherRespostaCamp(so) {
  comp.soAlternativas = so;
  $('camp-dica-resposta').textContent = so
    ? 'Bom para o celular: so o Modo Tempo com 4 alternativas e o Qual e a musica. Ninguem digita, e cada acerto vale de 1000 a 100, pelo tempo.'
    : 'Todos os modos do competitivo: a maioria pede para digitar.';
  montarMetasCamp();
}
/** Escolhe Copa ou Tradicional na tela de criar. */
function escolherTipoCamp(tipo) {
  comp.tipo = tipo;
  // O Tradicional e uma partida so: nao tem fases, nem intervalo.
  $('camp-linha-intervalo').hidden = tipo !== 'copa';
  document.querySelectorAll('#camp-tipos .modo').forEach((b) => b.classList.toggle('escolhido', b.dataset.tipo === tipo));
}
/** O presencial e so no Tradicional: a Copa (1 contra 1) fica travada. */
function escolherPresencialCamp(p) {
  comp.presencial = p;
  const copa = document.querySelector('#camp-tipos .modo[data-tipo="copa"]');
  copa.disabled = p;
  copa.title = p ? 'O presencial e so no Tradicional' : '';
  if (p) escolherTipoCamp('tradicional');
}
montarPilulasCamp($('camp-presencial'), [false, true], (p) => (p ? '📺 Presencial, numa tela' : '📱 Cada um no seu'), comp.presencial,
  escolherPresencialCamp);
montarPilulasCamp($('camp-respostas'), [false, true], (so) => (so ? '📱 So alternativas' : '⌨️ Todos os modos'), comp.soAlternativas, escolherRespostaCamp);
escolherRespostaCamp(comp.soAlternativas);
montarPilulasCamp($('camp-segundos'), SEGUNDOS_CAMP, (n) => `${n}s`, comp.segundos, (n) => { comp.segundos = n; });
montarPilulasCamp($('camp-valendo'), [true, false], (v) => (v ? '🏅 Valendo' : '🧪 Teste'), comp.valendo, (v) => { comp.valendo = v; });
montarPilulasCamp($('camp-intervalos'), INTERVALOS_CAMP, (n) => `${n} min`, comp.intervalo, (n) => { comp.intervalo = n; });
montarPilulasCamp($('camp-temas'), TEMAS_PARA_CRIAR_CAMP, (id) => `${temaDoCamp(id).icone} ${temaDoCamp(id).nome}`,
  comp.tema, (id) => { comp.tema = id; });
document.querySelectorAll('#camp-tipos .modo').forEach((botao) => {
  botao.addEventListener('click', () => escolherTipoCamp(botao.dataset.tipo));
});

$('btn-camp-criar').addEventListener('click', () => {
  const joga = $('camp-joga').checked;
  const nickname = nicknameDoSaguao();
  if (joga && !nickname) return avisar('aviso-competitivo', 'Escreva seu nickname no inicio antes de criar (ou desmarque "Eu tambem jogo").');
  socket.emit('camp:criar', {
    cliente: carteirinha(),
    nickname: nickname || '',
    joga,
    nome: $('camp-nome').value,
    tipo: comp.tipo,
    metaPontos: comp.meta,
    segundosPorPergunta: comp.segundos,
    tema: comp.tema,
    soAlternativas: comp.soAlternativas,
    presencial: comp.presencial,
    valendo: comp.valendo,
    intervaloMin: comp.intervalo,
    // O campo e no horario do navegador: vira o instante certo aqui mesmo.
    inicioEm: $('camp-inicio').value ? new Date($('camp-inicio').value).getTime() : null
  }, (r) => {
    if (r?.erro) return avisar('aviso-competitivo', r.erro);
    $('camp-nome').value = '';
    $('camp-inicio').value = '';
    abrirCampeonato(r);
  });
});

const NOMES_ESTADO_CAMP = {
  inscricao: 'inscricoes abertas',
  andamento: 'em andamento',
  fim: 'encerrado',
  cancelado: 'cancelado'
};

/** "hoje 20:00", "amanha 19:30" ou "24/12 20:00". */
function quandoCurto(ms) {
  const d = new Date(ms);
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const hoje = new Date();
  const amanha = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate() + 1);
  if (d.toDateString() === hoje.toDateString()) return `hoje ${hora}`;
  if (d.toDateString() === amanha.toDateString()) return `amanha ${hora}`;
  return `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} ${hora}`;
}

/** Quanto falta, curto: "45s", "3:05", "1h 20min", "2 dias". */
function faltaCurto(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}min`;
  const dias = Math.round(s / 86400);
  return `${dias} ${dias === 1 ? 'dia' : 'dias'}`;
}

async function carregarCampeonatos() {
  const noInicio = $('tela-lobby').classList.contains('ativa');
  if (!noInicio && !$('tela-competitivo').classList.contains('ativa')) return;
  let lista;
  try {
    lista = await (await fetch('/api/campeonatos')).json();
  } catch {
    return;
  }
  desenharDestaque(lista);
  if (noInicio) return;
  const ul = $('camp-lista');
  ul.innerHTML = '';
  for (const c of lista) {
    const item = criar('li', 'sala-aberta');
    item.innerHTML = `
      <span class="sala-aberta__lider">${iconeDoTema(c)} ${escapar(c.nome)}</span>
      <span class="sala-aberta__modo">${c.valendo ? '' : '🧪 Teste · '}${c.tipo === 'copa' ? 'Copa' : 'Tradicional'}${c.soAlternativas ? ' · 📱 Alternativas' : ''} · ${
        c.estado === 'inscricao' && c.inicioEm ? `comeca ${quandoCurto(c.inicioEm)}` : NOMES_ESTADO_CAMP[c.estado] || c.estado} · por ${escapar(c.donoNome)}</span>
      <span class="sala-aberta__gente">${c.inscritos}</span>
      <button class="btn btn--secundario sala-aberta__entrar" type="button">${c.estado === 'inscricao' ? 'Entrar' : 'Ver'}</button>`;
    item.querySelector('button').addEventListener('click', () => entrarNoCampeonato(c.codigo));
    ul.appendChild(item);
  }
  $('camp-vazio').hidden = lista.length > 0;
  $('camp-contagem').textContent = lista.length ? String(lista.length) : '';
}
setInterval(carregarCampeonatos, 4000);
carregarCampeonatos();

/* ------------------------- O destaque no inicio ------------------------- */

let destaque = null;
const inscritoNo = (codigo) => Boolean(estado.campeonato && estado.campeonato.codigo === codigo && estado.campeonato.eu);

/**
 * O campeonato que vai para o topo do inicio: so os valendo e ainda abertos.
 * Primeiro o que eu jogo; depois os com inscricao aberta, o que comeca antes na
 * frente (sem hora marcada vai depois); por ultimo os que ja estao rolando.
 */
function campeonatosDoInicio(lista) {
  const ordem = (c) => (inscritoNo(c.codigo) ? 0 : c.estado === 'inscricao' ? 1 : 2);
  return lista
    .filter((c) => c.valendo && ['inscricao', 'andamento'].includes(c.estado))
    .sort((a, b) => ordem(a) - ordem(b) || (a.inicioEm || Infinity) - (b.inicioEm || Infinity) || 0);
}

/** "sexta-feira, 08/01, as 20:00", com "Hoje" e "Amanha" quando for o caso. */
function dataDoDestaque(ms) {
  const curto = quandoCurto(ms);
  const d = new Date(ms);
  const dia = d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const hora = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const nome = curto.startsWith('hoje') ? 'Hoje' : curto.startsWith('amanha') ? 'Amanha'
    : d.toLocaleDateString('pt-BR', { weekday: 'long' }).replace(/^./, (l) => l.toUpperCase());
  return `${nome}, ${dia}, as ${hora}`;
}

function desenharDestaque(lista) {
  const abertos = campeonatosDoInicio(lista);
  const c = abertos[0] || null;
  destaque = c;
  $('camp-destaque').hidden = !c;
  // Com campeonato no topo, o botao que chama atencao e o dele.
  $('btn-abrir-criar').classList.toggle('btn--primario', !c);
  $('btn-abrir-criar').classList.toggle('btn--secundario', Boolean(c));
  if (!c) return;
  const inscrito = inscritoNo(c.codigo);
  const inscricao = c.estado === 'inscricao';
  for (const t of TEMAS_CAMP) $('camp-destaque').classList.toggle(`camp-destaque--${t.id}`, c.tema === t.id);
  $('camp-destaque-selo').textContent = `${temaDoCamp(c.tema).icone} ${inscricao ? 'Campeonato · inscricoes abertas' : 'Campeonato acontecendo agora'}`;
  $('camp-destaque-nome').textContent = c.nome;
  $('camp-destaque-info').textContent = [
    c.tipo === 'copa' ? 'Copa, 1 contra 1' : 'Todos na mesma partida',
    c.presencial ? 'presencial' : '',
    c.soAlternativas ? 'so alternativas' : '',
    c.inscritos ? plural(c.inscritos, 'inscrito', 'inscritos') : ''
  ].filter(Boolean).join(' · ');
  $('btn-camp-destaque').textContent = inscrito
    ? (inscricao ? '✅ Voce esta inscrito: abrir' : '🎮 Voltar para o campeonato')
    : inscricao ? '✍️ Inscreva-se' : '👀 Acompanhar';
  const outros = abertos.length - 1;
  $('btn-camp-destaque-outros').hidden = !outros;
  $('btn-camp-destaque-outros').textContent = outros === 1 ? 'Ver mais 1 campeonato' : `Ver mais ${outros} campeonatos`;
  contarDestaque();
}

/** A data e quanto falta: anda sozinho, entre uma busca e outra. */
function contarDestaque() {
  const c = destaque;
  if (!c) return;
  const falta = c.estado === 'inscricao' && c.inicioEm ? c.inicioEm - Date.now() : 0;
  $('camp-destaque-quando').textContent = c.estado !== 'inscricao' ? 'As partidas ja comecaram.'
    : falta > 0 ? `📅 ${dataDoDestaque(c.inicioEm)}` : '📅 Comeca quando quem organiza sortear';
  $('camp-destaque-falta').textContent = falta > 0 ? `${faltaCurto(falta) === '1 dia' ? 'Falta' : 'Faltam'} ${faltaCurto(falta)}` : '';
}
setInterval(contarDestaque, 1000);

// Sem nickname ainda, abre a pagina do campeonato, que tem o campo do nome.
$('btn-camp-destaque').addEventListener('click', () => {
  if (!destaque) return;
  avisar('aviso-lobby', '');
  const inscrever = destaque.estado === 'inscricao' && !inscritoNo(destaque.codigo) && Boolean(nicknameDoSaguao());
  entrarNoCampeonato(destaque.codigo, { inscrever });
});
$('btn-camp-destaque-outros').addEventListener('click', abrirCompetitivo);

function entrarNoCampeonato(codigo, { inscrever = false, quieto = false } = {}) {
  socket.emit('camp:entrar', {
    codigo, cliente: carteirinha(), nickname: nicknameDoSaguao() || '', inscrever
  }, (r) => {
    if (r?.erro) {
      if (quieto) return campLembrado.esquecer();
      const tela = ['campeonato', 'lobby'].find((t) => $(`tela-${t}`).classList.contains('ativa'));
      return avisar(`aviso-${tela || 'competitivo'}`, r.erro);
    }
    // Voltando sozinho (pagina recarregada): so se eu jogo e o campeonato segue.
    if (quieto && (!r.campeonato.eu || ['fim', 'cancelado'].includes(r.campeonato.estado))) {
      socket.emit('camp:sair', {});
      return campLembrado.esquecer();
    }
    abrirCampeonato(r);
  });
}

function abrirCampeonato(r) {
  estado.campeonato = r.campeonato;
  campLembrado.guardar(r.campeonato.codigo);
  avisar('aviso-campeonato', r.aviso || '');
  renderizarCampeonato();
  // Com partida rolando (voltei depois de cair ou recarregar), direto para ela.
  if (r.salaAtiva && !estado.sala) return voltarParaPartida(r.salaAtiva);
  mostrarTela('tela-campeonato');
}

$('btn-voltar-campeonato').addEventListener('click', () => {
  conviteDoCamp.esquecer();
  const c = estado.campeonato;
  // Quem joga continua ouvindo o campeonato: a partida dele chega mesmo com
  // a pessoa olhando outra tela. Quem so assistia sai.
  const jogoAinda = c && c.eu && (c.estado === 'inscricao' || c.estado === 'andamento');
  if (!jogoAinda) {
    socket.emit('camp:sair', {});
    estado.campeonato = null;
    campLembrado.esquecer();
  }
  abrirCompetitivo();
});

/* ------------------------------ Acoes ------------------------------ */

function emitirCamp(evento, dados = {}, aoDarCerto = null) {
  socket.emit(evento, dados, (r) => {
    if (r?.erro) return avisar('aviso-campeonato', r.erro);
    avisar('aviso-campeonato', '');
    if (aoDarCerto) aoDarCerto(r);
  });
}

$('camp-inscricao').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!estado.campeonato) return;
  // O nome e um so no jogo inteiro: o do inicio acompanha o daqui.
  inputNickname.value = $('camp-nickname').value.trim();
  const nome = nicknameDoSaguao();
  if (!nome) {
    avisar('aviso-campeonato', 'Digite um nickname com pelo menos 2 caracteres.');
    return $('camp-nickname').focus();
  }
  try { localStorage.setItem('pensarapido:nickname', nome); } catch { /* sem armazenamento */ }
  $('camp-nickname').blur(); // no celular, fecha o teclado
  entrarNoCampeonato(estado.campeonato.codigo, { inscrever: true });
});

/** O link que abre direto a tela deste campeonato. */
const linkDoCampeonato = (codigo) => `${location.origin}/?campeonato=${encodeURIComponent(codigo)}`;

// No celular abre o "compartilhar" do aparelho; no computador, copia o link.
$('btn-camp-convidar').addEventListener('click', async () => {
  const c = estado.campeonato;
  if (!c) return;
  const url = linkDoCampeonato(c.codigo);
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try {
      return await navigator.share({ title: c.nome, text: `Vem jogar o campeonato ${c.nome} no PensaRapido!`, url });
    } catch (erro) {
      if (erro.name === 'AbortError') return; // a pessoa fechou sem mandar
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    brindar('🔗 Link copiado: e so colar para quem voce quer convidar.');
  } catch {
    prompt('Copie o link do campeonato:', url);
  }
});
$('btn-camp-desinscrever').addEventListener('click', () => emitirCamp('camp:desinscrever'));
$('btn-camp-iniciar').addEventListener('click', () => emitirCamp('camp:iniciar'));
$('btn-camp-pular-intervalo').addEventListener('click', () => emitirCamp('camp:pularIntervalo'));
$('btn-camp-cancelar').addEventListener('click', () => {
  if (confirm('Cancelar o campeonato? As partidas rolando param.')) emitirCamp('camp:cancelar');
});
$('btn-camp-voltar-partida').addEventListener('click', () => {
  const sala = minhaSalaAtiva();
  if (sala) voltarParaPartida(sala);
});

/**
 * Assistir uma partida: a tela do jogo, sem jogar. O servidor poe esta aba so
 * para ouvir a sala; responder, escrever e banir continuam so dos jogadores.
 */
function assistirPartida(partida) {
  emitirCamp('camp:assistir', { partida }, (r) => {
    estado.assistindo = r.codigo;
    document.body.classList.add('assistindo');
    estado.eu = null;
    estado.sala = r.sala;
    abrirTelaDaSala(r.sala, r.reprise);
    brindar('👀 Assistindo: voce ve tudo, mas nao joga.');
  });
}

/** Volta da partida que estava assistindo para a chave. */
function pararDeAssistir() {
  socket.emit('camp:pararDeAssistir', {});
  estado.telaDoCampeonato = false;
  estado.assistindo = null;
  document.body.classList.remove('assistindo');
  estado.sala = null;
  pararAnimacao();
  pararAudio();
  if (estado.campeonato) renderizarCampeonato();
  mostrarTela(estado.campeonato ? 'tela-campeonato' : 'tela-lobby');
}

/** Botao "Assistir" de uma partida rolando em que eu nao jogo. */
function botaoAssistir(partida) {
  const b = criar('button', 'btn btn--fantasma camp-assistir');
  b.type = 'button';
  b.textContent = '👀 Assistir';
  b.addEventListener('click', () => assistirPartida(partida));
  return b;
}

function voltarParaPartida(codigo) {
  const eu = estado.campeonato && estado.campeonato.participantes.find((p) => p.id === estado.campeonato.eu);
  socket.emit('sala:entrar', { nickname: eu ? eu.nickname : nicknameDoSaguao() || 'Jogador', codigo, cliente: carteirinha() }, (r) => {
    if (r?.erro) {
      mostrarTela('tela-campeonato');
      return avisar('aviso-campeonato', r.erro);
    }
    estado.eu = r.eu;
    estado.sala = r.sala;
    salaLembrada.guardar(r.codigo);
    abrirTelaDaSala(r.sala, r.reprise);
  });
}

/* --------------------------- O servidor fala --------------------------- */

socket.on('camp:estado', (c) => {
  if (!estado.campeonato || estado.campeonato.codigo !== c.codigo) return;
  const antes = estado.campeonato;
  estado.campeonato = c;
  renderizarCampeonato();
  if (antes.estado !== 'fim' && c.estado === 'fim') {
    const campeao = (c.classificacao || []).find((l) => l.posicao === 1);
    const nome = campeao && c.participantes.find((p) => p.id === campeao.id);
    if (nome) brindar(`${iconeDoTema(c)} ${nome.nickname} e o campeao de ${c.nome}!`);
    // Subi no podio: a medalha ja esta no perfil (o de teste nao da).
    const minha = c.valendo && c.eu && (c.classificacao || []).find((l) => l.id === c.eu && l.posicao <= 3);
    if (minha) setTimeout(() => brindar(`🏅 Medalha de ${NOMES_POSICAO[minha.posicao]} no seu perfil!`), 1800);
  }
});

// A sala da minha partida abriu: a tela do jogo assume.
socket.on('camp:partida', ({ codigo, eu, sala } = {}) => {
  estado.eu = eu;
  estado.sala = sala;
  salaLembrada.guardar(codigo);
  pararRelogioDosBans();
  abrirTelaDaSala(sala);
  brindar('Sua partida vai comecar!');
});

// Campeonato presencial: sou a tela, e a partida da vez comecou. Mostra sem jogar.
socket.on('camp:tela', ({ codigo, sala, reprise } = {}) => {
  estado.assistindo = codigo;
  estado.telaDoCampeonato = true;
  document.body.classList.add('assistindo');
  estado.eu = null;
  estado.sala = sala;
  pararRelogioDosBans();
  abrirTelaDaSala(sala, reprise);
});

// A partida acabou e o podio ja ficou na tela: de volta para a chave.
socket.on('camp:voltar', () => {
  salaLembrada.esquecer();
  estado.telaDoCampeonato = false;
  estado.assistindo = null;
  document.body.classList.remove('assistindo');
  estado.sala = null;
  estado.eu = null;
  pararAnimacao();
  pararAudio();
  if (estado.campeonato) {
    renderizarCampeonato();
    mostrarTela('tela-campeonato');
  } else {
    mostrarTela('tela-lobby');
  }
});

// Reconexao (ou pagina recarregada): volta a ouvir o campeonato.
socket.on('connect', () => {
  if (!estado.campeonato && conviteDoCamp.codigo) return abrirPeloConvite();
  const codigo = (estado.campeonato && estado.campeonato.codigo) || campLembrado.ler();
  if (!codigo) return;
  const recarregou = !estado.campeonato;
  // Anotado antes de perguntar: o estado novo chega antes da resposta.
  const inscrito = recarregou ? null : participanteCamp(estado.campeonato.eu);
  socket.emit('camp:entrar', { codigo, cliente: carteirinha(), nickname: nicknameDoSaguao() || '', inscrever: false }, (r) => {
    if (r?.erro) {
      estado.campeonato = null;
      return campLembrado.esquecer();
    }
    if (recarregou) {
      if (!r.campeonato.eu || ['fim', 'cancelado'].includes(r.campeonato.estado)) {
        socket.emit('camp:sair', {});
        return campLembrado.esquecer();
      }
      return abrirCampeonato(r);
    }
    // O servidor trocou bem na hora da minha inscricao e ela nao chegou a ser
    // guardada: inscreve de novo, sem a pessoa precisar notar.
    estado.campeonato = r.campeonato;
    renderizarCampeonato();
    if (inscrito && !r.campeonato.eu && r.campeonato.estado === 'inscricao') {
      return socket.emit('camp:entrar', { codigo, cliente: carteirinha(), nickname: inscrito.nickname, inscrever: true }, (de) => {
        if (de?.erro || !estado.campeonato) return;
        estado.campeonato = de.campeonato;
        renderizarCampeonato();
      });
    }
    // O app.js ja esta voltando para a sala que lembrava; so entro se for outra.
    if (r.salaAtiva && !estado.sala && salaLembrada.ler() !== r.salaAtiva) voltarParaPartida(r.salaAtiva);
  });
});

/**
 * Chegou pelo link de convite: a tela do campeonato, com as regras e a
 * inscricao, sem passar pelo inicio. Se ele ja sumiu, a lista dos que ha.
 */
async function abrirPeloConvite() {
  const { codigo } = conviteDoCamp;
  await configPronta; // os bans e a chave usam os nomes de modos e categorias
  if (conviteDoCamp.codigo !== codigo || estado.campeonato) return;
  socket.emit('camp:entrar', { codigo, cliente: carteirinha(), nickname: nicknameDoSaguao() || '', inscrever: false }, (r) => {
    if (conviteDoCamp.codigo !== codigo) return; // voltou antes de abrir
    if (!r?.erro) return abrirCampeonato(r);
    conviteDoCamp.esquecer();
    abrirCompetitivo();
    avisar('aviso-competitivo', 'O campeonato deste link nao esta mais aberto. Peca um link novo a quem convidou.');
  });
}
// Enquanto a conexao abre, ja a tela certa em vez do inicio piscando.
if (conviteDoCamp.codigo) {
  $('camp-status').textContent = 'Abrindo o campeonato…';
  mostrarTela('tela-campeonato');
}

/* ------------------------------- Desenho ------------------------------- */

const participanteCamp = (id) => (estado.campeonato?.participantes || []).find((p) => p.id === id) || null;
const nomeCamp = (id) => (participanteCamp(id) || {}).nickname || '?';

/** A partida (ou a fase do Tradicional) em que eu estou agora. */
function minhaFase() {
  const c = estado.campeonato;
  if (!c || !c.eu) return null;
  if (c.geral && c.geral.jogadores.includes(c.eu) && ['bans', 'jogando'].includes(c.geral.estado)) {
    return { id: 'geral', ...c.geral };
  }
  return c.partidas.find((p) => (p.a === c.eu || p.b === c.eu) && ['bans', 'jogando'].includes(p.estado)) || null;
}

function minhaSalaAtiva() {
  const fase = minhaFase();
  return fase && fase.estado === 'jogando' ? fase.sala : null;
}

/** A minha proxima partida da Copa que ja tem os dois lados (a da vez ou a que vem). */
function minhaProximaPartida(c) {
  if (!c || !c.eu || c.tipo !== 'copa') return null;
  return c.partidas
    .filter((p) => (p.a === c.eu || p.b === c.eu) && p.a && p.b && p.estado !== 'fim')
    .sort((x, y) => x.fase - y.fase)[0] || null;
}

function textoDoStatus(c) {
  if (c.estado === 'cancelado') return 'Este campeonato foi cancelado.';
  if (c.estado === 'inscricao') {
    if (c.horaPassou) {
      return `Passou da hora marcada e ainda falta gente: com ${plural(c.participantes.length, 'inscrito', 'inscritos')}, quem organiza sorteia quando der.`;
    }
    const quem = `Inscricoes abertas: ${plural(c.participantes.length, 'inscrito', 'inscritos')}.`;
    if (c.inicioEm) return `${quem} O sorteio sai sozinho ${quandoCurto(c.inicioEm)}.`;
    return `${quem} Quem organiza sorteia ${c.tipo === 'copa' ? 'a chave' : 'o comeco'} quando todo mundo estiver dentro.`;
  }
  if (c.estado === 'fim') {
    const campeao = (c.classificacao || []).find((l) => l.posicao === 1);
    return campeao ? `🏆 Campeao: ${nomeCamp(campeao.id)}` : 'Campeonato encerrado.';
  }
  const fase = minhaFase();
  if (fase && c.tipo === 'copa') {
    const outro = nomeCamp(fase.a === c.eu ? fase.b : fase.a);
    return fase.estado === 'bans' ? `Sua partida contra ${outro}: hora dos bans!` : `Sua partida contra ${outro} esta rolando.`;
  }
  if (fase) return fase.estado === 'bans' ? 'Hora dos bans! Todo mundo bane junto.' : 'A partida esta rolando.';
  const eu = participanteCamp(c.eu);
  if (c.tipo === 'copa' && eu && eu.vidas === 0) return 'Voce esta fora. Acompanhe a chave ate o fim.';
  const proxima = minhaProximaPartida(c);
  if (proxima && c.fase && proxima.fase === c.fase.numero && c.fase.estado === 'intervalo') {
    return `Sua proxima partida e contra ${nomeCamp(proxima.a === c.eu ? proxima.b : proxima.a)}. Aproveite o intervalo para ver como ele joga.`;
  }
  if (proxima) return `Sua proxima partida e contra ${nomeCamp(proxima.a === c.eu ? proxima.b : proxima.a)}, numa fase mais para frente.`;
  if (c.tipo === 'copa' && eu) return 'Esperando sua proxima partida: ela comeca na proxima fase em que voce tiver adversario.';
  return 'Campeonato em andamento.';
}

function renderizarCampeonato() {
  const c = estado.campeonato;
  if (!c) return;
  $('camp-titulo').textContent = `${iconeDoTema(c)} ${c.nome}`;
  for (const t of TEMAS_CAMP) $('tela-campeonato').classList.toggle(`camp--${t.id}`, c.tema === t.id);
  $('camp-sub').textContent = [
    c.tipo === 'copa' ? 'Copa' : 'Tradicional',
    c.valendo ? 'valendo' : '🧪 de teste',
    c.presencial ? '📺 presencial' : null,
    c.soAlternativas ? '📱 so alternativas' : null,
    `meta de ${c.metaPontos.toLocaleString('pt-BR')} pts`,
    `${c.segundosPorPergunta}s por pergunta`,
    c.tipo === 'copa' ? `${c.intervaloMin} min entre as fases` : null,
    `organizado por ${c.donoNome}`
  ].filter(Boolean).join(' · ');
  $('camp-status').textContent = textoDoStatus(c);
  // Com o podio na tela, a faixa do campeao so repetiria o que ele ja mostra.
  $('camp-status').hidden = c.estado === 'fim' && Boolean((c.classificacao || []).length);

  const inscricao = c.estado === 'inscricao';
  const podeInscrever = inscricao && !c.eu && !c.souTela;
  // O campo aparece com o nome que a pessoa ja usa, sem apagar o que ela digita depois.
  if (podeInscrever && $('camp-inscricao').hidden) $('camp-nickname').value = inputNickname.value.trim();
  $('camp-inscricao').hidden = !podeInscrever;
  $('btn-camp-convidar').hidden = !inscricao;
  $('btn-camp-desinscrever').hidden = !inscricao || !c.eu;
  $('btn-camp-iniciar').hidden = !(c.souDono && inscricao);
  $('btn-camp-cancelar').hidden = !(c.souDono && (inscricao || c.estado === 'andamento'));
  $('btn-camp-voltar-partida').hidden = !minhaSalaAtiva() || Boolean(estado.sala);
  $('btn-camp-pular-intervalo').hidden = !(c.souDono && c.fase && c.fase.estado === 'intervalo');

  desenharRegras(c);
  desenharFase(c);
  desenharAdversario(c);
  desenharBans(c);
  desenharPodio(c);
  desenharClassificacao(c);
  desenharChave(c);
  desenharInscritos(c);
  desenharTela(c);
}

/** Como funciona este campeonato, com os numeros dele. */
function regrasDoCampeonato(c) {
  const copa = c.tipo === 'copa';
  const meta = `${c.metaPontos.toLocaleString('pt-BR')} pontos`;
  return [
    ['Inscricao', c.inicioEm && !c.horaPassou
      ? `Escreva seu nome e toque em Inscrever-me. O sorteio sai sozinho ${quandoCurto(c.inicioEm)}: esteja com esta pagina aberta.`
      : 'Escreva seu nome, toque em Inscrever-me e deixe esta pagina aberta. O campeonato comeca quando quem organiza sortear.'],
    copa
      ? ['Chave', 'As partidas sao 1 contra 1, com a chave sorteada. Quem perde uma vez vai para a repescagem; perdeu de novo, esta fora.']
      : ['Partida unica', 'Todo mundo joga junto, na mesma partida.'],
    ['Bans', `Antes ${copa ? 'de cada partida' : 'da partida'} voce tem 1 minuto para tirar ate ${c.maxCategorias} categorias e ate ${c.maxPartes} partes de categorias, e 1 antiban: a categoria que voce proteger fica na partida, mesmo que ${copa ? 'o outro a tenha banido' : 'alguem a tenha banido'}.`],
    ['Respostas', `${c.soAlternativas ? 'So alternativas: e tocar na resposta certa, sem digitar.' : 'Os modos vao mudando, e na maioria deles voce digita a resposta.'} Sao ${c.segundosPorPergunta} segundos por pergunta, e quase sempre quem acerta mais rapido ganha mais pontos.`],
    ['Vitoria', copa
      ? `Vence a partida quem chegar primeiro a ${meta}. Entre as fases ha ${c.intervaloMin} min de intervalo.`
      : `A partida acaba quando alguem chega a ${meta}, e a classificacao sai dos pontos.`],
    c.presencial ? ['Presencial', 'Todo mundo no mesmo lugar: as perguntas aparecem na TV e cada um responde pelo seu celular.'] : null,
    ['Premio', c.valendo
      ? 'O 1o, o 2o e o 3o lugar ganham medalha no perfil.'
      : 'Este e um campeonato de teste: joga igual, mas nao da medalha.']
  ].filter(Boolean);
}

function desenharRegras(c) {
  const caixa = $('camp-regras');
  caixa.hidden = c.estado === 'fim' || c.estado === 'cancelado';
  $('camp-regras-lista').innerHTML = regrasDoCampeonato(c)
    .map(([titulo, texto]) => `<li><b>${titulo}.</b> ${escapar(texto)}</li>`).join('');
  // Aberta na inscricao e fechada depois. So quando muda, para respeitar quem abriu ou fechou.
  const momento = `${c.codigo}:${c.estado}`;
  if (comp.momentoDasRegras !== momento) {
    comp.momentoDasRegras = momento;
    caixa.open = c.estado === 'inscricao';
  }
}

/**
 * Campeonato presencial: o dono ve os aparelhos abertos no campeonato (sem
 * inscricao) e escolhe qual e a tela. Os outros so veem quem e a tela.
 */
function desenharTela(c) {
  const bloco = $('camp-tela-bloco');
  bloco.hidden = !c.presencial || c.estado === 'fim';
  if (bloco.hidden) return;
  const ul = $('camp-aparelhos');
  ul.innerHTML = '';
  if (c.souTela) {
    $('camp-tela-dica').textContent = '📺 Este aparelho e a tela: cada partida aparece aqui sozinha. Deixe esta pagina aberta.';
    return;
  }
  if (!c.souDono || !c.aparelhos) {
    $('camp-tela-dica').textContent = c.telaNome ? `📺 A tela e ${c.telaNome}. Jogue pelo celular.` : 'A tela ainda nao foi escolhida.';
    return;
  }
  $('camp-tela-dica').textContent = c.aparelhos.length
    ? 'Escolha qual aparelho e a tela. Ela mostra cada partida e nao joga.'
    : 'Abra este campeonato na TV (pelo codigo, sem se inscrever) e ela aparece aqui para voce escolher.';
  for (const a of c.aparelhos) {
    const li = criar('li', 'jogador');
    li.innerHTML = `<span class="jogador__nome">${escapar(a.nome)}</span>
      ${a.tela ? '<span class="coroa">📺 Tela</span>' : '<button class="btn btn--secundario" type="button">📺 Usar como tela</button>'}`;
    const botao = li.querySelector('button');
    if (botao) {
      botao.addEventListener('click', () => emitirCamp('camp:tela', { cliente: a.cliente }, () => brindar(`📺 ${a.nome} e a tela.`)));
    }
    ul.appendChild(li);
  }
}

/** O numero da fase como as pessoas contam: so as fases com partida de verdade. */
function numeroDaFase(c, fase) {
  const reais = [...new Set(c.partidas.filter((p) => !p.bye).map((p) => p.fase))].sort((a, b) => a - b);
  return reais.indexOf(fase) + 1;
}

/**
 * A barra com relogio: a hora marcada (na inscricao) ou a fase da vez da
 * Copa — o intervalo contando para os bans, ou as partidas rolando.
 */
function desenharFase(c) {
  let texto = '';
  let prazo = null;
  if (c.estado === 'inscricao' && c.inicioEm && !c.horaPassou) {
    texto = `⏰ Sorteio ${quandoCurto(c.inicioEm)}`;
    prazo = Date.now() + (c.inicioRestaMs || 0);
  } else if (c.estado === 'andamento' && c.fase) {
    const qual = `Fase ${c.fase.atual} de ${c.fase.total}`;
    if (c.fase.estado === 'intervalo') {
      texto = `☕ ${qual} · intervalo: os bans abrem em`;
      prazo = Date.now() + (c.fase.restaMs || 0);
    } else {
      texto = `🎮 ${qual} · partidas rolando`;
    }
  }
  $('camp-fase').hidden = !texto;
  $('camp-fase-texto').textContent = texto;
  comp.prazoDaFase = prazo;
  $('camp-fase-relogio').hidden = !prazo;
  if (prazo && !comp.tiqueDaFase) {
    const tique = () => {
      if (!comp.prazoDaFase) return;
      $('camp-fase-relogio').textContent = faltaCurto(comp.prazoDaFase - Date.now());
    };
    tique();
    comp.tiqueDaFase = setInterval(tique, 500);
  } else if (!prazo && comp.tiqueDaFase) {
    clearInterval(comp.tiqueDaFase);
    comp.tiqueDaFase = null;
  }
  if (prazo) $('camp-fase-relogio').textContent = faltaCurto(prazo - Date.now());
}

/**
 * O proximo adversario, enquanto a minha partida nao comeca: os numeros do
 * perfil dele, as categorias em que ele e forte e o que ele ja baniu aqui.
 */
function desenharAdversario(c) {
  const proxima = c.estado === 'andamento' ? minhaProximaPartida(c) : null;
  const mostra = proxima && proxima.estado !== 'jogando';
  $('camp-adversario').hidden = !mostra;
  if (!mostra) {
    comp.chaveDoAdversario = null;
    return;
  }
  // Pede de novo quando muda a partida ou a fase (o historico dele cresce).
  const chaveAgora = `${c.codigo}:${proxima.id}:${c.fase ? c.fase.numero : ''}`;
  if (comp.chaveDoAdversario === chaveAgora) return;
  comp.chaveDoAdversario = chaveAgora;
  $('camp-adv-corpo').innerHTML = '<p class="bloco__dica">Carregando…</p>';
  socket.emit('camp:adversario', {}, (r) => {
    if (comp.chaveDoAdversario !== chaveAgora) return;
    const a = r && r.adversario;
    if (!a) {
      $('camp-adversario').hidden = true;
      return;
    }
    $('camp-adv-corpo').innerHTML = htmlDoAdversario(a);
  });
}

function htmlDoAdversario(a) {
  const numeros = a.partidas
    ? `${plural(a.partidas, 'partida', 'partidas')} · ${plural(a.vitorias, 'vitoria', 'vitorias')} · nota geral ${a.geral.nota}${
      a.geral.provisoria ? ' (ainda provisoria)' : ` (${escapar(a.geral.nivel)})`}${a.medalhas ? ` · 🏅 ${a.medalhas}` : ''}`
    : 'Ainda sem partidas no perfil: ninguem sabe como ele joga.';
  const linhaCat = (d) => `
    <li class="camp-adv__cat">
      <span class="camp-adv__cat-nome">${escapar(iconeDaCategoria(d.id))}</span>
      <span class="camp-adv__barra"><span style="width:${Math.max(4, Math.min(100, d.nota))}%"></span></span>
      <b>${d.nota}</b>
      <small>${d.aproveitamento === null ? '' : `${d.aproveitamento}% de acerto`}${d.provisoria ? ' · poucas rodadas' : ''}</small>
    </li>`;
  const firmes = a.categorias.filter((d) => !d.provisoria);
  const fortes = (firmes.length ? firmes : a.categorias).slice(0, 5);
  const fracas = firmes.length > 5 ? firmes.slice(-3).reverse() : [];
  const historico = a.historico.length
    ? a.historico.map((h) => {
      const baniu = h.baniu
        ? coisasDoBan(h.baniu).join(', ')
        : '';
      const placar = h.wo ? 'W.O.' : h.placar ? `${h.placar[0]} x ${h.placar[1]}` : '';
      return `<li>${h.venceu ? '✅ Venceu' : '❌ Perdeu de'} ${escapar(h.contra || '?')}${placar ? ` · ${placar}` : ''}${
        baniu ? ` · baniu ${escapar(baniu)}` : ''}${
        h.baniu && h.baniu.antiban ? ` · protegeu ${escapar(iconeDaCategoria(h.baniu.antiban))}` : ''}</li>`;
    }).join('')
    : '<li>Ainda nao jogou neste campeonato.</li>';
  return `
    <div class="camp-adv__topo">
      <span class="camp-adv__icone" aria-hidden="true">${a.avatar || '👤'}</span>
      <div><b class="camp-adv__nome">${escapar(a.nickname)}</b><small>${numeros}</small></div>
    </div>
    ${fortes.length ? `<h4 class="camp-subtitulo">Onde ele e mais forte</h4><ul class="camp-adv__cats">${fortes.map(linhaCat).join('')}</ul>` : ''}
    ${fracas.length ? `<h4 class="camp-subtitulo">Onde ele e mais fraco</h4><ul class="camp-adv__cats">${fracas.map(linhaCat).join('')}</ul>` : ''}
    <h4 class="camp-subtitulo">Neste campeonato</h4>
    <ul class="camp-adv__historico">${historico}</ul>`;
}

function desenharInscritos(c) {
  const ul = $('camp-inscritos');
  ul.innerHTML = '';
  for (const p of c.participantes) {
    const li = criar('li', 'jogador camp-inscrito');
    if (!p.online) li.classList.add('camp-inscrito--fora');
    const vidas = c.tipo === 'copa' && c.estado !== 'inscricao'
      ? `<span class="camp-vidas" title="Vidas">${p.vidas === 0 ? '💀' : '❤️'.repeat(p.vidas)}</span>` : '';
    li.innerHTML = `
      <span class="camp-ponto ${p.online ? 'camp-ponto--on' : ''}" title="${p.online ? 'Online' : 'Fora'}"></span>
      <span class="camp-inscrito__avatar" aria-hidden="true">${p.avatar || '👤'}</span>
      <span class="jogador__nome">${escapar(p.nickname)}${p.id === c.eu ? ' <small>(voce)</small>' : ''}</span>
      ${vidas}`;
    ul.appendChild(li);
  }
  $('camp-contador').textContent = String(c.participantes.length);
}

/** Quantos do comeco da classificacao sobem no podio (os 3 primeiros lugares). */
const NO_PODIO = 3;

/**
 * O fim do campeonato: a taca do tema, o campeao com o icone que usou o
 * campeonato inteiro e os degraus do 1o ao 3o, com a medalha de cada um.
 */
function desenharPodio(c) {
  const caixa = $('camp-podio');
  const linhas = c.estado === 'fim' ? (c.classificacao || []).slice(0, NO_PODIO) : [];
  caixa.hidden = !linhas.length;
  if (!linhas.length) return;
  for (const t of TEMAS_CAMP) caixa.classList.toggle(`camp-podio--${t.id}`, c.tema === t.id);

  const campeoes = linhas.filter((l) => l.posicao === 1).map((l) => participanteCamp(l.id)).filter(Boolean);
  // O de teste nao tem taca nem medalha: so o podio.
  $('camp-podio-taca').hidden = !c.valendo;
  if (c.valendo) {
    $('camp-podio-taca').src = imagemDaTaca(c.tema);
    $('camp-podio-taca').alt = `Taca: ${temaDoCamp(c.tema).nome}`;
  }
  $('camp-podio-rotulo').textContent = !c.valendo ? 'Venceu o teste'
    : campeoes.length > 1 ? 'Campeoes' : temaDoCamp(c.tema).campeao;
  $('camp-podio-campeao').innerHTML = campeoes.map((p) => `
    <span class="camp-podio__quem"><span class="camp-podio__icone">${p.avatar || '👤'}</span>${escapar(p.nickname)}</span>`).join('');

  // No meio o 1o, a esquerda o 2o, a direita o 3o (como no podio de verdade).
  const ordem = [linhas[1], linhas[0], linhas[2]].filter(Boolean);
  const ol = $('camp-podio-degraus');
  ol.innerHTML = '';
  for (const linha of ordem) {
    const p = participanteCamp(linha.id) || { nickname: '?', avatar: '👤' };
    const li = criar('li', `camp-degrau camp-degrau--${linha.posicao}`);
    if (linha.id === c.eu) li.classList.add('camp-degrau--eu');
    const pontos = linha.pontos === null || linha.pontos === undefined ? '' : `<span class="camp-degrau__pontos">${linha.pontos} pts</span>`;
    li.innerHTML = `
      ${c.valendo ? `<img class="camp-degrau__medalha" src="${imagemDaMedalha(c.tema, linha.posicao)}" alt="Medalha de ${NOMES_POSICAO[linha.posicao]}" />` : ''}
      <span class="camp-degrau__icone" aria-hidden="true">${p.avatar || '👤'}</span>
      <span class="camp-degrau__nome">${escapar(p.nickname)}</span>
      ${pontos}
      <span class="camp-degrau__bloco"><span class="camp-degrau__lugar">${linha.posicao}º</span></span>`;
    ol.appendChild(li);
  }
  const subiu = c.eu && linhas.some((l) => l.id === c.eu);
  $('camp-podio-nota').textContent = !c.valendo
    ? 'Campeonato de teste: sem taca e sem medalha no perfil.'
    : subiu
    ? 'Sua medalha ja esta no seu perfil.'
    : 'Do 1º ao 3º, a medalha vai para o perfil.';
}

function desenharClassificacao(c) {
  const bloco = $('camp-classificacao-bloco');
  // Com o podio na tela, a lista fica com quem nao subiu nele.
  const resto = c.estado === 'fim' ? (c.classificacao || []).slice(NO_PODIO) : (c.classificacao || []);
  bloco.hidden = !c.classificacao || !resto.length;
  if (bloco.hidden) return;
  $('camp-classificacao-titulo').textContent = c.estado === 'fim' ? 'Demais colocados' : 'Classificacao';
  const medalhas = { 1: '🥇', 2: '🥈', 3: '🥉' };
  const ol = $('camp-classificacao');
  ol.innerHTML = '';
  for (const linha of resto) {
    const li = criar('li', 'placar__item');
    if (linha.id === c.eu) li.classList.add('eu');
    li.innerHTML = `
      <span class="placar__pos">${medalhas[linha.posicao] || `${linha.posicao}º`}</span>
      <span class="placar__nome">${(participanteCamp(linha.id) || {}).avatar || ''} ${escapar(nomeCamp(linha.id))}</span>
      <span class="placar__pontos">${linha.pontos === null || linha.pontos === undefined ? '' : linha.pontos}</span>`;
    ol.appendChild(li);
  }
}

/* --------------------------------- Bans --------------------------------- */

/** So para o historico: o ban de modo acabou, mas as partidas de antes ainda o mostram. */
function iconeDoModo(id) {
  const m = (estado.config?.modos || []).find((x) => x.id === id);
  return m ? `${m.icone} ${m.nome}` : id;
}
function iconeDaCategoria(id) {
  const [cat, sub] = String(id).split(':');
  const c = (estado.config?.categorias || []).find((x) => x.id === cat);
  if (!c) return id;
  if (!sub) return `${c.icone} ${c.nome}`;
  const s = (c.subs || []).find((x) => x.id === sub);
  return `${c.icone} ${s ? s.nome : sub}`;
}

/** As categorias inteiras de um ban (os antigos tinham uma so, em `categoria`). */
const categoriasDoBan = (b) => (Array.isArray(b.categorias) ? b.categorias : b.categoria ? [b.categoria] : []);

/** Tudo o que um ban tirou, com icone e nome (sem o antiban, que nao tira nada). */
const coisasDoBan = (b) => [b.modo && iconeDoModo(b.modo), ...categoriasDoBan(b).map(iconeDaCategoria),
  ...(b.subs || []).map(iconeDaCategoria)].filter(Boolean);

/** Os bans revelados de uma partida, em texto curto. */
function textoDosBans(bans) {
  if (!bans || !bans.length) return '';
  return bans.map((b) => {
    const coisas = coisasDoBan(b);
    if (b.antiban) coisas.push(`🛡️ protegeu ${iconeDaCategoria(b.antiban)}`);
    return `${escapar(nomeCamp(b.id))}: ${coisas.length ? escapar(coisas.join(', ')) : 'nada'}`;
  }).join(' · ');
}

function pararRelogioDosBans() {
  clearInterval(comp.relogio);
  comp.relogio = null;
}

function desenharBans(c) {
  const fase = minhaFase();
  const banindo = fase && fase.estado === 'bans';
  $('camp-bans').hidden = !banindo;
  if (!banindo) {
    comp.faseDoBan = null;
    return pararRelogioDosBans();
  }

  // As categorias vem do /api/config: se ele ainda nao chegou, tenta de novo ja ja.
  if (!estado.config) {
    setTimeout(renderizarCampeonato, 400);
    return;
  }
  const chaveDaFase = `${c.codigo}:${fase.id}`;
  if (comp.faseDoBan !== chaveDaFase) {
    comp.faseDoBan = chaveDaFase;
    comp.ban = { categorias: [], subs: [], antiban: null };
    comp.toqueDoBan = 'banir';
    montarBans(c);
  }
  const jaBani = fase.baniram.includes(c.eu);
  $('camp-bans-titulo').textContent = jaBani ? 'Seus bans (enviados — ainda da para trocar)' : 'Seus bans';
  $('btn-camp-banir').textContent = jaBani ? 'Trocar bans' : 'Confirmar bans';

  comp.prazoLocal = Date.now() + (fase.restaMs || 0);
  if (!comp.relogio) {
    const tique = () => {
      const s = Math.max(0, Math.ceil((comp.prazoLocal - Date.now()) / 1000));
      $('camp-bans-relogio').textContent = `${s}s`;
      $('camp-bans-relogio').classList.toggle('camp-relogio--urgente', s <= 10);
    };
    tique();
    comp.relogio = setInterval(tique, 250);
  }
  sincronizarBans();
}

function montarBans(c) {
  $('camp-bans-dica').textContent = `Bana ate ${c.maxCategorias || 3} categorias e ate ${c.maxPartes || 2} partes de categorias. Com o antiban voce protege 1 categoria: ela fica na partida, mesmo que ${
    c.tipo === 'copa' ? 'o outro lado a bana. O outro lado' : 'alguem a bana. Quem joga com voce'} so ve suas escolhas quando a partida comecar.`;
  montarPilulasCamp($('camp-bans-toque'), ['banir', 'proteger'], (t) => (t === 'banir' ? '🚫 Banir' : '🛡️ Antiban'), comp.toqueDoBan,
    (t) => { comp.toqueDoBan = t; });

  desenharGrupos($('camp-bans-categorias'), (categoria) => {
    const item = criar('button', 'categoria');
    item.type = 'button';
    item.dataset.id = categoria.id;
    item.style.setProperty('--cor', categoria.cor);
    item.innerHTML = `
      <span class="categoria__icone">${categoria.icone}</span>
      <span class="categoria__nome">${categoria.nome}</span>
      <span class="categoria__check">🚫</span>`;
    item.addEventListener('click', () => {
      if (comp.toqueDoBan === 'proteger') return protegerCategoria(categoria.id);
      if (comp.ban.antiban === categoria.id) comp.ban.antiban = null;
      // Passou do limite: a nova toma o lugar da mais antiga.
      const ja = comp.ban.categorias;
      comp.ban.categorias = ja.includes(categoria.id)
        ? ja.filter((x) => x !== categoria.id)
        : [...ja, categoria.id].slice(-(c.maxCategorias || 3));
      sincronizarBans();
    });

    let caixa = null;
    if (categoria.subs && categoria.subs.length) {
      caixa = criar('div', 'subcategorias');
      for (const sub of categoria.subs) {
        const id = `${categoria.id}:${sub.id}`;
        const chip = criar('button', 'subchip');
        chip.type = 'button';
        chip.dataset.id = id;
        chip.innerHTML = `${sub.icone} ${sub.nome}`;
        chip.addEventListener('click', () => {
          // O antiban e da categoria inteira: tocar numa parte protege ela toda.
          if (comp.toqueDoBan === 'proteger') return protegerCategoria(categoria.id);
          if (comp.ban.antiban === categoria.id) comp.ban.antiban = null;
          if (comp.ban.subs.includes(id)) comp.ban.subs = comp.ban.subs.filter((s) => s !== id);
          else comp.ban.subs = [...comp.ban.subs, id].slice(-(c.maxPartes || 2));
          sincronizarBans();
        });
        caixa.appendChild(chip);
      }
    }
    return [item, caixa];
  });
}

/** O antiban: uma categoria so. Tocar na protegida solta, e proteger tira o ban que eu tinha nela. */
function protegerCategoria(id) {
  const ban = comp.ban;
  ban.antiban = ban.antiban === id ? null : id;
  if (ban.antiban) {
    ban.categorias = ban.categorias.filter((x) => x !== id);
    ban.subs = ban.subs.filter((s) => s.split(':')[0] !== id);
  }
  sincronizarBans();
}

function sincronizarBans() {
  document.querySelectorAll('#camp-bans-categorias .categoria').forEach((b) => {
    const protegida = b.dataset.id === comp.ban.antiban;
    b.classList.toggle('marcada', protegida || comp.ban.categorias.includes(b.dataset.id));
    b.classList.toggle('protegida', protegida);
    b.querySelector('.categoria__check').textContent = protegida ? '🛡️' : '🚫';
  });
  document.querySelectorAll('#camp-bans-categorias .subchip').forEach((b) => {
    b.classList.toggle('marcada', comp.ban.subs.includes(b.dataset.id));
  });
  const coisas = coisasDoBan(comp.ban);
  const { antiban } = comp.ban;
  $('camp-bans-resumo').textContent = [
    coisas.length ? `Banindo: ${coisas.join(' · ')}` : 'Nada banido ainda.',
    antiban ? `🛡️ Protegendo: ${iconeDaCategoria(antiban)}` : ''
  ].filter(Boolean).join(' ');
}

$('btn-camp-banir').addEventListener('click', () => {
  emitirCamp('camp:banir', { ban: { ...comp.ban } }, () => brindar('Bans enviados'));
});

/* --------------------------------- Chave --------------------------------- */

function tituloDaColuna(chave, rodada, ultimaW) {
  if (chave === 'W') return rodada === ultimaW ? 'Final dos vencedores' : `Vencedores · rodada ${rodada}`;
  if (chave === 'L') return `Repescagem · rodada ${rodada}`;
  return 'Grande final';
}

function desenharChave(c) {
  const bloco = $('camp-chave-bloco');
  const area = $('camp-chave');
  area.innerHTML = '';

  // Tradicional: uma partida so — mostra os bans dela quando abrirem.
  if (c.tipo !== 'copa') {
    const bans = c.geral && textoDosBans(c.geral.bans);
    // Quem nao joga (o organizador, ou quem so veio olhar) pode assistir.
    const daPraAssistir = Boolean(c.geral && c.geral.estado === 'jogando' && c.geral.sala && !c.geral.jogadores.includes(c.eu));
    const aoVivo = c.geral && c.geral.estado === 'jogando' ? c.geral.aoVivo : null;
    bloco.hidden = !bans && !daPraAssistir && !aoVivo;
    if (bans) area.innerHTML = `<p class="camp-bans-revelados">Bans: ${bans}</p>`;
    if (aoVivo && aoVivo.length) {
      const lista = criar('ol', 'camp-placar-vivo');
      lista.innerHTML = `<li class="camp-placar-vivo__titulo"><span class="camp-ao-vivo">Ao vivo</span></li>` +
        aoVivo.map((l, i) => {
          const p = participanteCamp(l.id) || {};
          return `<li${l.id === c.eu ? ' class="camp-placar-vivo__eu"' : ''}><span>${i + 1}º</span><span>${p.avatar || ''} ${escapar(p.nickname || '?')}</span><b>${l.pontos}</b></li>`;
        }).join('');
      area.appendChild(lista);
    }
    if (daPraAssistir) area.appendChild(botaoAssistir('geral'));
    return;
  }
  bloco.hidden = !c.partidas.length;
  if (!c.partidas.length) return;

  const ultimaW = Math.max(...c.partidas.filter((p) => p.chave === 'W').map((p) => p.rodada));
  for (const chave of ['W', 'L', 'F']) {
    const daChave = c.partidas.filter((p) => p.chave === chave);
    if (!daChave.length) continue;
    const linha = criar('div', 'camp-chave__linha');
    const rodadas = [...new Set(daChave.map((p) => p.rodada))].sort((a, b) => a - b);
    for (const rodada of rodadas) {
      // Vaga vazia contra vaga vazia nao aparece.
      const partidas = daChave.filter((p) => p.rodada === rodada && !(p.bye && !p.vencedor));
      if (!partidas.length) continue;
      const coluna = criar('div', 'camp-chave__coluna');
      coluna.innerHTML = `<span class="camp-chave__titulo">${tituloDaColuna(chave, rodada, ultimaW)}</span>`;
      for (const p of partidas) coluna.appendChild(cartaoDaPartida(c, p));
      linha.appendChild(coluna);
    }
    if (!linha.children.length) continue;
    const titulo = criar('h4', 'camp-subtitulo');
    titulo.textContent = { W: 'Chave dos vencedores', L: 'Repescagem (vida extra)', F: 'Final' }[chave];
    const secao = criar('div', 'camp-chave__secao');
    secao.appendChild(titulo);
    secao.appendChild(linha);
    area.appendChild(secao);
  }
}

const ESTADOS_DA_PARTIDA = {
  espera: 'A definir',
  pronta: 'Vai comecar',
  bans: 'Banindo…',
  jogando: 'Jogando',
  fim: 'Fim'
};

function cartaoDaPartida(c, p) {
  const cartao = criar('div', `camp-partida camp-partida--${p.estado}`);
  if (p.a === c.eu || p.b === c.eu) cartao.classList.add('camp-partida--minha');
  const daVez = c.fase && p.fase === c.fase.numero && p.estado !== 'fim';
  if (daVez) cartao.classList.add('camp-partida--da-vez');

  const lado = (id, pontos) => {
    const nome = id ? escapar(nomeCamp(id)) : (p.estado === 'espera' ? '<i>a definir</i>' : '<i>vaga vazia</i>');
    const venceu = p.estado === 'fim' && id && p.vencedor === id;
    const perdeu = p.estado === 'fim' && id && p.vencedor && p.vencedor !== id;
    return `<div class="camp-partida__lado${venceu ? ' venceu' : ''}${perdeu ? ' perdeu' : ''}">
      <span>${nome}</span><b>${pontos === null || pontos === undefined ? '' : pontos}</b></div>`;
  };
  const rotulo = p.bye ? 'Passou direto' : p.wo ? 'W.O.'
    : p.estado === 'pronta' ? (daVez ? 'Intervalo' : 'Esperando a fase')
      : p.estado === 'jogando' && p.aoVivo ? '<span class="camp-ao-vivo">Ao vivo</span>'
        : ESTADOS_DA_PARTIDA[p.estado] || p.estado;
  // Rolando: os pontos de agora; acabada: os do fim.
  const pontos = p.estado === 'jogando' && p.aoVivo ? p.aoVivo : p.pontos;
  cartao.innerHTML = `
    ${lado(p.a, pontos && pontos.a)}
    ${lado(p.b, pontos && pontos.b)}
    <div class="camp-partida__estado">${rotulo}${p.bye ? '' : `<span class="camp-partida__fase">fase ${numeroDaFase(c, p.fase)}</span>`}</div>
    ${p.bans ? `<div class="camp-partida__bans">${textoDosBans(p.bans)}</div>` : ''}`;

  // Partida rolando em que eu nao jogo: da para assistir.
  if (p.estado === 'jogando' && p.sala && p.a !== c.eu && p.b !== c.eu) cartao.appendChild(botaoAssistir(p.id));

  // Quem organiza decide a partida que travou ou o W.O. de quem nao veio.
  if (c.souDono && (p.estado === 'bans' || p.estado === 'jogando' || (p.estado === 'pronta' && daVez)) && p.a && p.b) {
    const acoes = criar('div', 'camp-partida__acoes');
    for (const id of [p.a, p.b]) {
      const b = criar('button', 'link');
      b.type = 'button';
      b.textContent = `Vitoria de ${nomeCamp(id)}`;
      b.addEventListener('click', () => {
        if (confirm(`Dar a vitoria desta partida para ${nomeCamp(id)}? (W.O.)`)) {
          emitirCamp('camp:vitoria', { partida: p.id, jogador: id });
        }
      });
      acoes.appendChild(b);
    }
    cartao.appendChild(acoes);
  }
  return cartao;
}

/* ------------------------------- Inicio ------------------------------- */

// Pagina recarregada no meio do campeonato: o 'connect' acima volta para ele.
// Se o socket ja conectou antes deste script rodar, tenta agora.
if (socket.connected && campLembrado.ler() && !estado.campeonato) {
  entrarNoCampeonato(campLembrado.ler(), { quieto: true });
}
