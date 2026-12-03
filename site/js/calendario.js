// Calendário do ALUNO: sem login, pelo código da escola (calendario.html?codigo=XXX).
// Só usa as funções públicas do banco; nada aqui dá acesso a dados privados.
import { instituicaoDoCodigo, eventosDoCodigo, turmasDoCodigo, formatarDataHora } from './api.js';
import { criar, urlSegura } from './dom-seguro.js';

const porId = (id) => document.getElementById(id);
const codigo = (new URLSearchParams(location.search).get('codigo') ?? '').trim();

if (!/^[\w-]{1,20}$/.test(codigo)) {
    location.replace('aluno.html');
    throw new Error('Sem código');
}
const q = encodeURIComponent(codigo);
porId('linkInicio').href = `calendario.html?codigo=${q}`;
porId('linkEventos').href = `eventos-aluno.html?codigo=${q}`;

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
    if (e.key === 'Escape' && porId('menuLateral').classList.contains('aberto')) { definirMenu(false); porId('alternarMenu').focus(); }
});

/* ================= DADOS ================= */
let todos = [];                 // eventos vindos do banco (já filtrados pela turma escolhida)
let tipoSel = '';               // '' = todos os tipos (comparado pelo nome do tipo)
let turmaSel = null;            // id_turma ou null (a escola inteira)
let nomesTurma = new Map();
let mes = { ano: new Date().getFullYear(), mes: new Date().getMonth() };
let calendario = null;

const CHAVE_TURMA = `turmaAluno:${codigo}`;       // só uma conveniência deste aparelho
const lerTurma = () => { try { return Number(localStorage.getItem(CHAVE_TURMA)) || null; } catch { return null; } };
const guardarTurma = (id) => { try { id ? localStorage.setItem(CHAVE_TURMA, String(id)) : localStorage.removeItem(CHAVE_TURMA); } catch { /* sem armazenamento */ } };

const visiveis = () => todos.filter((e) => !tipoSel || e.tipo === tipoSel);

function mostrarErro(texto, comLink = false) {
    const caixa = porId('erroPainel');
    caixa.replaceChildren(texto);
    if (comLink) caixa.append(' ', criar('a', { href: 'aluno.html', texto: 'Digitar outro código' }));
    caixa.hidden = false;
}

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

const detalhe = (rotulo, conteudo) => criar('div', { classe: 'detalhe' },
    criar('p', { classe: 'detalhe__rotulo', texto: rotulo }),
    typeof conteudo === 'string' ? criar('p', { classe: 'detalhe__texto', texto: conteudo })
        : criar('p', { classe: 'detalhe__texto' }, conteudo));

function paraQuem(e) {
    if (e.para_toda_escola) return 'Toda a escola';
    return turmaSel ? (nomesTurma.get(turmaSel) ?? 'Turma específica') : 'Turmas específicas';
}

function criarItem(e) {
    const seta = criar('button', {
        type: 'button', classe: 'item__seta', 'aria-expanded': 'false', 'aria-label': `Mostrar mais sobre ${e.nome}`,
    }, setaSvg());

    const detalhes = criar('div', { classe: 'item__detalhes', hidden: '' });
    const capa = e.capa_url && urlSegura(e.capa_url);
    if (capa) detalhes.append(criar('img', { classe: 'item__capa', src: capa, alt: `Capa do evento ${e.nome}`, loading: 'lazy' }));
    if (e.subtitulo) detalhes.append(detalhe('Subtítulo', e.subtitulo));
    detalhes.append(detalhe('Tipo', e.tipo ?? '—'), detalhe('Para', paraQuem(e)));
    if (e.descricao) detalhes.append(detalhe('Descrição', e.descricao));
    if (e.lembrete) detalhes.append(detalhe('Lembrete', e.lembrete));
    if (e.criador_nome) {
        detalhes.append(detalhe('Criado por', e.criador_id_membro
            ? criar('a', { texto: e.criador_nome, href: `perfil.html?codigo=${q}&id=${encodeURIComponent(e.criador_id_membro)}` })
            : e.criador_nome));
    }

    const alternar = (abrir) => { detalhes.hidden = !abrir; seta.setAttribute('aria-expanded', String(abrir)); };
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
    porId('mesAtual').textContent = new Date(mes.ano, mes.mes, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
    const doMes = visiveis()
        .filter((e) => { const d = new Date(e.inicio); return d.getFullYear() === mes.ano && d.getMonth() === mes.mes; })
        .sort((a, b) => new Date(a.inicio) - new Date(b.inicio));
    porId('agenda').replaceChildren(...doMes.map(criarItem));
    porId('vazio').hidden = doMes.length > 0;
}

/* ================= AVISO DE EVENTOS PRÓXIMOS (preferência de Configurações; vem do utils.js) ================= */
function mostrarLembrete() {
    const horas = typeof lerPreferencias === 'function' ? Number(lerPreferencias().lembreteHoras) : 0;
    if (!horas) return;
    const agora = Date.now();
    const proximos = todos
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
    if (typeof FullCalendar === 'undefined') { alvo.hidden = true; return; }   // CDN fora: só a lista
    calendario = new FullCalendar.Calendar(alvo, {
        locale: 'pt-br', initialView: 'dayGridMonth', height: 'auto', dayMaxEvents: true,
        headerToolbar: { left: 'prev,next today', center: 'title', right: '' },
        buttonText: { today: 'Hoje' },
        eventTimeFormat: { hour: '2-digit', minute: '2-digit', hour12: false },
        events: (_info, ok) => ok(visiveis().map((e) => ({ id: String(e.id_evento), title: e.nome, start: e.inicio }))),
        datesSet: (info) => {
            const d = info.view.currentStart;
            mes = { ano: d.getFullYear(), mes: d.getMonth() };
            renderizarLista();
        },
        eventDidMount: (info) => { info.el.title = info.event.title; },
        eventClick: (info) => {
            const item = porId(`evento-${info.event.id}`);
            if (!item) return;
            item.abrir();
            item.scrollIntoView({ behavior: 'smooth', block: 'center' });
        },
    });
    calendario.render();
}

function redesenhar() { renderizarLista(); calendario?.refetchEvents(); }

function montarSelectTipo() {
    const nomes = [...new Set(todos.map((e) => e.tipo).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const sel = porId('filtroTipo');
    sel.replaceChildren(criar('option', { value: '', texto: 'Todos os tipos' }),
        ...nomes.map((n) => criar('option', { value: n, texto: n })));
    sel.value = nomes.includes(tipoSel) ? tipoSel : '';
    tipoSel = sel.value;
}

/* ================= INÍCIO ================= */
try {
    const escola = await instituicaoDoCodigo(codigo);
    if (!escola) {
        porId('escolaNome').textContent = 'Enhydra';
        mostrarErro('Código não encontrado, ou a escola ainda não foi liberada.', true);
    } else {
        porId('escolaNome').textContent = escola.nome;
        document.title = `Calendário – ${escola.nome}`;

        const turmas = await turmasDoCodigo(codigo);
        nomesTurma = new Map(turmas.map((t) => [t.id_turma, `${t.serie} ${t.curso}`]));
        turmaSel = nomesTurma.has(lerTurma()) ? lerTurma() : null;

        const selTurma = porId('filtroTurma');
        selTurma.replaceChildren(criar('option', { value: '', texto: 'Toda a escola' }),
            ...turmas.map((t) => criar('option', { value: String(t.id_turma), texto: `${t.serie} ${t.curso}` })));
        selTurma.value = turmaSel ? String(turmaSel) : '';

        todos = await eventosDoCodigo(codigo, turmaSel);
        montarSelectTipo();
        porId('filtro').hidden = false;

        porId('filtroTipo').addEventListener('change', (e) => { tipoSel = e.target.value; redesenhar(); });
        selTurma.addEventListener('change', async (e) => {
            const anterior = turmaSel;
            turmaSel = e.target.value ? Number(e.target.value) : null;
            try {
                todos = await eventosDoCodigo(codigo, turmaSel);
                guardarTurma(turmaSel);
                montarSelectTipo();
                redesenhar();
            } catch (erro) {
                turmaSel = anterior; e.target.value = anterior ? String(anterior) : '';
                mostrarErro(erro.message);
            }
        });

        montarCalendario();
        if (!calendario) renderizarLista();
        mostrarLembrete();
    }
} catch (erro) {
    mostrarErro(erro.message);
}
