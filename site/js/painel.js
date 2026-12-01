import { carregarContexto } from './contexto.js';
import { listarEventos, listarTurmas, formatarDataHora } from './api.js';
import { criar } from './dom-seguro.js';

const porId = (id) => document.getElementById(id);

/* ================= MENU LATERAL (celular) ================= */
function definirMenu(aberto) {
    porId('menuLateral').classList.toggle('aberto', aberto);
    porId('alternarMenu').setAttribute('aria-expanded', aberto);
    porId('alternarMenu').setAttribute('aria-label', aberto ? 'Fechar menu' : 'Abrir menu');
}
porId('alternarMenu').addEventListener('click', () => definirMenu(!porId('menuLateral').classList.contains('aberto')));
document.addEventListener('click', (e) => {
    if (!porId('menuLateral').contains(e.target) && !porId('alternarMenu').contains(e.target)) definirMenu(false);
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && porId('menuLateral').classList.contains('aberto')) {
        definirMenu(false);
        porId('alternarMenu').focus();
    }
});

/* ================= DADOS ================= */
let eventos = [];              // eventos da escola atual (com .turmas = ids)
let nomesTurma = new Map();    // id_turma -> "1º Química"
let filtroTurma = null;        // null = todas
let mes = { ano: new Date().getFullYear(), mes: new Date().getMonth() };
let calendario = null;

const visiveis = () => eventos.filter((e) =>
    filtroTurma == null || e.para_toda_escola || e.turmas.includes(filtroTurma));

/* ================= LISTA DO MÊS ================= */
function setaSvg() {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    for (const [k, v] of Object.entries({
        width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        'stroke-width': 2.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
    })) svg.setAttribute(k, v);
    const caminho = document.createElementNS(ns, 'path');
    caminho.setAttribute('d', 'M6 9l6 6 6-6');
    svg.append(caminho);
    return svg;
}

function detalhe(rotulo, texto) {
    return criar('div', { classe: 'detalhe' },
        criar('p', { classe: 'detalhe__rotulo', texto: rotulo }),
        criar('p', { classe: 'detalhe__texto', texto }));
}

function paraQuem(e) {
    if (e.para_toda_escola) return 'Toda a escola';
    return e.turmas.map((id) => nomesTurma.get(id) ?? '?').join(', ');
}

function criarItem(e) {
    const seta = criar('button', {
        type: 'button', classe: 'item__seta',
        'aria-expanded': 'false', 'aria-label': `Mostrar mais sobre ${e.nome}`,
    }, setaSvg());

    const detalhes = criar('div', { classe: 'item__detalhes', hidden: '' });
    if (e.subtitulo) detalhes.append(detalhe('Subtítulo', e.subtitulo));
    detalhes.append(detalhe('Para', paraQuem(e)));
    if (e.descricao) detalhes.append(detalhe('Descrição', e.descricao));
    if (e.lembrete) detalhes.append(detalhe('Lembrete', e.lembrete));

    const alternar = (abrir) => {
        detalhes.hidden = !abrir;
        seta.setAttribute('aria-expanded', String(abrir));
    };
    seta.addEventListener('click', () => alternar(detalhes.hidden));

    const li = criar('li', { classe: 'item', id: `evento-${e.id_evento}` },
        criar('div', { classe: 'item__cabecalho' },
            criar('div', { classe: 'item__info' },
                criar('p', { classe: 'item__titulo', texto: e.nome }),
                criar('p', { classe: 'item__data', texto: formatarDataHora(e.inicio) })),
            seta),
        detalhes);
    li.abrir = () => alternar(true);
    return li;
}

function renderizarLista() {
    porId('mesAtual').textContent = new Date(mes.ano, mes.mes, 1)
        .toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

    const doMes = visiveis()
        .filter((e) => { const d = new Date(e.inicio); return d.getFullYear() === mes.ano && d.getMonth() === mes.mes; })
        .sort((a, b) => new Date(a.inicio) - new Date(b.inicio));

    porId('agenda').replaceChildren(...doMes.map(criarItem));
    porId('vazio').hidden = doMes.length > 0;
}

/* ================= AVISO DE EVENTOS PRÓXIMOS (preferência da tela Configurações) ================= */
function mostrarLembrete() {
    // lerPreferencias vem do js/utils.js (localStorage, só neste aparelho)
    const horas = typeof lerPreferencias === 'function' ? Number(lerPreferencias().lembreteHoras) : 0;
    if (!horas) return;

    const agora = Date.now();
    const proximos = eventos
        .filter((e) => { const falta = new Date(e.inicio).getTime() - agora; return falta > 0 && falta <= horas * 3600000; })
        .sort((a, b) => new Date(a.inicio) - new Date(b.inicio));
    if (!proximos.length) return;

    porId('agenda').before(criar('section', { classe: 'lembrete-inicio', 'aria-label': 'Eventos próximos' },
        criar('strong', { texto: 'Eventos próximos' }),
        criar('ul', {}, ...proximos.map((e) => criar('li', { texto: `${e.nome} – ${formatarDataHora(e.inicio)}` })))));
}

/* ================= CALENDÁRIO (FullCalendar) ================= */
function montarCalendario() {
    const alvo = porId('calendario');
    if (typeof FullCalendar === 'undefined') {      // CDN fora do ar: só a lista do mês atual
        alvo.hidden = true;
        return;
    }
    calendario = new FullCalendar.Calendar(alvo, {
        locale: 'pt-br',
        initialView: 'dayGridMonth',
        height: 'auto',
        dayMaxEvents: true,
        headerToolbar: { left: 'prev,next today', center: 'title', right: '' },
        buttonText: { today: 'Hoje' },
        eventTimeFormat: { hour: '2-digit', minute: '2-digit', hour12: false },
        events: (_info, ok) => ok(visiveis().map((e) => ({ id: String(e.id_evento), title: e.nome, start: e.inicio }))),
        datesSet: (info) => {                         // a lista acompanha o mês mostrado
            const d = info.view.currentStart;
            mes = { ano: d.getFullYear(), mes: d.getMonth() };
            renderizarLista();
        },
        eventClick: (info) => {                       // abre o evento na lista
            const item = porId(`evento-${info.event.id}`);
            if (!item) return;
            item.abrir();
            item.scrollIntoView({ behavior: 'smooth', block: 'center' });
        },
    });
    calendario.render();
}

/* ================= FILTRO POR TURMA ================= */
function montarFiltro(turmas) {
    const anoAtual = new Date().getFullYear();
    let lista = turmas.filter((t) => t.ano_letivo === anoAtual);
    if (!lista.length) lista = turmas;
    if (!lista.length) return;

    const select = porId('filtroTurma');
    select.append(criar('option', { value: '', texto: 'Todas as turmas' }),
        ...lista.map((t) => criar('option', { value: String(t.id_turma), texto: t.nome })));
    porId('filtro').hidden = false;

    select.addEventListener('change', () => {
        filtroTurma = select.value ? Number(select.value) : null;
        renderizarLista();
        calendario?.refetchEvents();
    });
}

/* ================= INÍCIO ================= */
try {
    const ctx = await carregarContexto();
    if (ctx) {
        const [lista, turmas] = await Promise.all([
            listarEventos(ctx.idInstituicao),
            listarTurmas(ctx.idInstituicao),
        ]);
        eventos = lista;
        nomesTurma = new Map(turmas.map((t) => [t.id_turma, t.nome]));

        porId('avisoInativa').hidden = ctx.atual.instituicao?.ativo !== false || ctx.nivel !== 'administrativo';

        montarFiltro(turmas);
        montarCalendario();
        if (!calendario) renderizarLista();          // sem FullCalendar, o datesSet não roda
        mostrarLembrete();
    }
} catch (erro) {
    const caixa = porId('erroPainel');
    caixa.textContent = erro.message;
    caixa.hidden = false;
}
