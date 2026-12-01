import { carregarContexto } from './contexto.js';
import { listarEventos, listarTurmas, listarTipos, listarMembros, apagarEvento, formatarDataHora } from './api.js';
import { criar, urlSegura } from './dom-seguro.js';
import { montarFiltros } from './filtros.js';
import { confirmar } from './confirmar.js';

const porId = (id) => document.getElementById(id);

/* ================= MENU LATERAL (gaveta) ================= */
// (a gaveta é controlada pelo script que já está dentro do eventos.html)

/* ================= ESTADO ================= */
let eventos = [];
let nomesTurma = new Map();   // id_turma  -> "1º Química"
let nomesTipo = new Map();    // id_tipo   -> "Prova"
let nomesCriador = new Map(); // id_membro -> "Maria Silva"
let filtros = null;
let ctx = null;                // escola atual e nível de acesso de quem está logado
// preferências da tela Configurações (localStorage, só neste aparelho; vêm do js/utils.js)
const preferencias = typeof lerPreferencias === 'function'
    ? lerPreferencias()
    : { ordem: 'proximos', mostrarEncerrados: true };

porId('ordem').value = preferencias.ordem;

/* ================= AUXILIARES ================= */
const eventoJaPassou = (e) => { const d = new Date(e.inicio); return !isNaN(d) && d < new Date(); };

// minúsculas e sem acentos: "reuniao" encontra "Reunião"
const normalizar = (texto) => (texto || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function paraQuem(e) {
    if (e.para_toda_escola) return 'Toda a escola';
    return e.turmas.map((id) => nomesTurma.get(id) ?? '?').join(', ');
}

function ordenar(lista, criterio) {
    const copia = [...lista];
    const tempo = (e) => { const t = new Date(e.inicio).getTime(); return isNaN(t) ? 0 : t; };
    if (criterio === 'distantes') copia.sort((a, b) => tempo(b) - tempo(a));
    else if (criterio === 'recentes') copia.sort((a, b) => Number(b.id_evento) - Number(a.id_evento));
    else copia.sort((a, b) => tempo(a) - tempo(b));
    return copia;
}

/* ================= EDITAR / APAGAR ================= */
// Administrativo mexe em qualquer evento; os demais, só nos que criaram (o banco confere de novo).
const podeMexer = (e) => !!ctx && (ctx.nivel === 'administrativo' || e.id_criador === ctx.atual.id_membro);

function icone(...caminhos) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    for (const [k, v] of Object.entries({
        viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 2,
        'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
    })) svg.setAttribute(k, v);
    for (const d of caminhos) {
        const p = document.createElementNS(ns, 'path');
        p.setAttribute('d', d);
        svg.append(p);
    }
    return svg;
}
const iconeLapis = () => icone('M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z');
const iconeLixeira = () => icone('M3 6h18', 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6', 'M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2', 'M10 11v6', 'M14 11v6');

function mostrarErro(texto) {
    const caixa = porId('erroPagina');
    caixa.textContent = texto;
    caixa.hidden = !texto;
}

async function apagar(e) {
    const ok = await confirmar({
        titulo: 'Apagar evento',
        texto: `Apagar "${e.nome}"? Essa ação não pode ser desfeita.`,
        rotuloConfirmar: 'Apagar',
        perigo: true,
    });
    if (!ok) return;
    try {
        await apagarEvento(e.id_evento);
        eventos = eventos.filter((x) => x.id_evento !== e.id_evento);
        mostrarErro('');
        renderizar();
    } catch (erro) {
        mostrarErro(erro.message);
    }
}

/* ================= CARTÃO ================= */
function criarCard(e) {
    const passou = eventoJaPassou(e);

    // Capa: quando o banco passar a guardar imagens, vem em e.capa_url (por ora, sempre "Sem imagem")
    const capa = criar('div', { classe: 'evento__capa' });
    const urlCapa = e.capa_url && urlSegura(e.capa_url);
    if (urlCapa) {
        capa.append(criar('img', { src: urlCapa, alt: `Capa do evento ${e.nome}`, loading: 'lazy' }));
    } else {
        capa.classList.add('evento__capa--vazia');
        capa.append(criar('span', { texto: 'Sem imagem' }));
    }
    const tipo = nomesTipo.get(e.id_tipo);
    if (tipo) capa.append(criar('span', { classe: 'evento__tipo', texto: tipo }));
    if (passou) capa.append(criar('span', { classe: 'evento__selo', texto: 'Encerrado' }));

    if (podeMexer(e)) {
        const botaoApagar = criar('button', {
            type: 'button', classe: 'evento__acao evento__acao--perigo', title: 'Apagar', 'aria-label': `Apagar ${e.nome}`,
        }, iconeLixeira());
        botaoApagar.addEventListener('click', () => apagar(e));
        capa.append(criar('div', { classe: 'evento__acoes' },
            criar('a', {
                classe: 'evento__acao', href: `criar-evento.html?id=${e.id_evento}`, title: 'Editar', 'aria-label': `Editar ${e.nome}`,
            }, iconeLapis()),
            botaoApagar
        ));
    }

    const corpo = criar('div', { classe: 'evento__corpo' },
        criar('h2', { classe: 'evento__titulo', texto: e.nome }),
        e.subtitulo ? criar('p', { classe: 'evento__subtitulo', texto: e.subtitulo }) : null,
        criar('p', { classe: 'evento__data', texto: formatarDataHora(e.inicio) }),
        criar('p', { classe: 'evento__para', texto: `Para: ${paraQuem(e)}` }),
        e.descricao ? criar('p', { classe: 'evento__descricao', texto: e.descricao }) : null,
        e.lembrete
            ? criar('p', { classe: 'evento__lembrete' }, criar('strong', { texto: 'Lembrete: ' }), document.createTextNode(e.lembrete))
            : null,
        nomesCriador.get(e.id_criador)
            ? criar('p', { classe: 'evento__criador', texto: `Criado por ${nomesCriador.get(e.id_criador)}` })
            : null
    );

    return criar('article', { classe: passou ? 'evento evento--passado' : 'evento' }, capa, corpo);
}

/* ================= LISTA ================= */
function renderizar() {
    // preferência "mostrar eventos encerrados"
    const disponiveis = preferencias.mostrarEncerrados ? eventos : eventos.filter((e) => !eventoJaPassou(e));
    const ocultos = eventos.length - disponiveis.length;

    const termo = normalizar(porId('busca').value.trim());
    const filtrados = disponiveis.filter((e) =>
        (filtros?.passa(e) ?? true) &&
        (normalizar(e.nome).includes(termo) ||
         normalizar(e.subtitulo).includes(termo) ||
         normalizar(e.descricao).includes(termo)));
    const lista = ordenar(filtrados, porId('ordem').value);

    porId('listaEventos').replaceChildren(...lista.map(criarCard));

    porId('vazio').hidden = lista.length > 0;
    // "Criar o primeiro evento" só faz sentido se não houver nenhum
    porId('vazio').querySelector('a').hidden = eventos.length > 0;

    const contagem =
        eventos.length === 0 ? '' :
        lista.length === disponiveis.length
            ? lista.length + (lista.length === 1 ? ' evento' : ' eventos') + (ocultos ? '' : lista.length === 1 ? ' cadastrado' : ' cadastrados')
            : `${lista.length} de ${disponiveis.length} eventos`;
    porId('contador').textContent = contagem +
        (ocultos ? ` · ${ocultos}${ocultos === 1 ? ' encerrado oculto' : ' encerrados ocultos'}` : '');
}

porId('busca').addEventListener('input', renderizar);
porId('ordem').addEventListener('change', renderizar);

/* ================= INÍCIO ================= */
try {
    ctx = await carregarContexto();
    if (ctx) {
        const [lista, turmas, tipos, membros] = await Promise.all([
            listarEventos(ctx.idInstituicao),
            listarTurmas(ctx.idInstituicao),
            listarTipos(),
            listarMembros(ctx.idInstituicao),
        ]);
        eventos = lista;
        nomesTurma = new Map(turmas.map((t) => [t.id_turma, t.nome]));
        nomesTipo = new Map(tipos.map((t) => [t.id_tipo, t.nome]));
        nomesCriador = new Map(membros.map((m) => [m.id_membro, m.usuario?.nome ?? m.usuario?.email]).filter(([, nome]) => nome));

        filtros = montarFiltros({ tipos, turmas, nomesTurma, aoMudar: renderizar });
    }
} catch (erro) {
    const caixa = porId('erroPagina');
    caixa.textContent = erro.message;
    caixa.hidden = false;
}
renderizar();
