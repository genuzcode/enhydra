// Filtros por tipo e por turmas (com atalhos de série e curso), usados no painel e na lista de eventos.
// O HTML dos filtros fica na própria página (ids: filtro, filtroTipo, filtroTurmasBloco, turmasBotao,
// turmasPainel, turmasResumo, atalhosSerie, atalhosCurso, turmasLista, incluirEscola, turmasLimpar).
//
//   const filtros = montarFiltros({ tipos, turmas, nomesTurma, aoMudar: () => redesenhar() });
//   lista = eventos.filter((e) => filtros.passa(e));
import { criar } from './dom-seguro.js';

const porId = (id) => document.getElementById(id);

export function montarFiltros({ tipos, turmas, nomesTurma, aoMudar }) {
    let tipoSel = null;            // null = todos os tipos
    const turmasSel = new Set();   // vazio = sem filtro de turma
    let incluirEscola = true;      // com filtro de turma: mostrar também os eventos da escola toda?

    const passa = (e) => {
        if (tipoSel != null && e.id_tipo !== tipoSel) return false;
        if (turmasSel.size === 0) return true;
        if (e.para_toda_escola) return incluirEscola;
        return e.turmas.some((id) => turmasSel.has(id));
    };

    // ---- tipo
    const selectTipo = porId('filtroTipo');
    selectTipo.append(
        criar('option', { value: '', texto: 'Todos os tipos' }),
        ...tipos.map((t) => criar('option', { value: String(t.id_tipo), texto: t.nome }))
    );
    selectTipo.addEventListener('change', () => {
        tipoSel = selectTipo.value ? Number(selectTipo.value) : null;
        aoMudar();
    });
    porId('filtro').hidden = false;

    // ---- turmas (as do ano atual; se não houver, todas)
    const anoAtual = new Date().getFullYear();
    let lista = turmas.filter((t) => t.ano_letivo === anoAtual);
    if (!lista.length) lista = turmas;
    if (!lista.length) return { passa };
    porId('filtroTurmasBloco').hidden = false;

    const botao = porId('turmasBotao');
    const painel = porId('turmasPainel');
    const resumo = porId('turmasResumo');
    const caixas = new Map();   // id_turma -> checkbox
    const grupos = [];          // { botao, ids } dos atalhos

    const sincronizar = () => {
        caixas.forEach((cb, id) => { cb.checked = turmasSel.has(id); });
        grupos.forEach(({ botao: b, ids }) => b.setAttribute('aria-pressed', String(ids.every((id) => turmasSel.has(id)))));
        resumo.textContent = turmasSel.size === 0 ? 'Todas as turmas'
            : turmasSel.size === 1 ? nomesTurma.get([...turmasSel][0]) ?? '1 turma'
            : `${turmasSel.size} turmas`;
        aoMudar();
    };

    // atalho: marca/desmarca um grupo inteiro (todos os 1º, todos de Química...)
    const atalho = (texto, ids) => {
        const b = criar('button', { type: 'button', classe: 'chip', texto, 'aria-pressed': 'false' });
        b.addEventListener('click', () => {
            const todos = ids.every((id) => turmasSel.has(id));
            ids.forEach((id) => (todos ? turmasSel.delete(id) : turmasSel.add(id)));
            sincronizar();
        });
        grupos.push({ botao: b, ids });
        return b;
    };

    const porNome = (a, b) => String(a[1]).localeCompare(String(b[1]), 'pt-BR');
    const series = [...new Map(lista.map((t) => [t.id_serie, t.serie])).entries()].sort(porNome);
    const cursos = [...new Map(lista.map((t) => [t.id_curso, t.curso])).entries()].sort(porNome);

    porId('atalhosSerie').append(...series.map(([id, nome]) =>
        atalho(nome, lista.filter((t) => t.id_serie === id).map((t) => t.id_turma))));
    porId('atalhosCurso').append(...cursos.map(([id, nome]) =>
        atalho(nome, lista.filter((t) => t.id_curso === id).map((t) => t.id_turma))));

    porId('turmasLista').append(...lista.map((t) => {
        const cb = criar('input', { type: 'checkbox', value: String(t.id_turma) });
        cb.addEventListener('change', () => {
            if (cb.checked) turmasSel.add(t.id_turma); else turmasSel.delete(t.id_turma);
            sincronizar();
        });
        caixas.set(t.id_turma, cb);
        return criar('label', { classe: 'turma-opcao' }, cb, criar('span', { texto: t.nome }));
    }));

    porId('incluirEscola').addEventListener('change', (e) => { incluirEscola = e.target.checked; aoMudar(); });
    porId('turmasLimpar').addEventListener('click', () => { turmasSel.clear(); sincronizar(); });

    // abrir/fechar o painel
    const definir = (aberto) => { painel.hidden = !aberto; botao.setAttribute('aria-expanded', String(aberto)); };
    botao.addEventListener('click', () => definir(painel.hidden));
    document.addEventListener('click', (e) => {
        if (!painel.hidden && !painel.contains(e.target) && !botao.contains(e.target)) definir(false);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !painel.hidden) { definir(false); botao.focus(); } });

    return { passa };
}
