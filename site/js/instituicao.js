// Tela "Instituição": usuários, convites pendentes e turmas.
// Todos os usuários logados VEEM; só administrativos adicionam, editam e removem (o banco confere).
import { carregarContexto } from './contexto.js';
import {
    listarMembros, listarCargos, listarTurmas, listarSeries, listarCursos, listarConvites,
    adicionarMembro, alterarMembro, removerMembro, cancelarConvite,
    criarTurma, apagarTurma, eventosDaTurma,
} from './api.js';
import { criar } from './dom-seguro.js';

const porId = (id) => document.getElementById(id);
const anoAtual = new Date().getFullYear();

/* ================= ESTADO ================= */
let ctx = null;
let ehAdmin = false;
let membros = [];     // com .usuario { nome, email }
let cargos = [];
let turmas = [];
let convites = [];
let series = [];
let cursos = [];
let anoFiltro = null; // null = todos os anos
let editando = null;  // membro em edição (null = adicionando)
let ocupado = false;  // há uma gravação em andamento

const nomeCargo = (id) => cargos.find((c) => c.id_cargo === id)?.nome ?? '—';
const nomeTurma = (id) => turmas.find((t) => t.id_turma === id)?.nome ?? null;
const porTexto = (a, b) => String(a).localeCompare(String(b), 'pt-BR');

/* ================= AVISOS ================= */
function mostrarErro(texto) {
    const caixa = porId('erroPagina');
    caixa.textContent = texto;
    caixa.hidden = !texto;
}
function avisar(texto) {
    const caixa = porId('avisoPagina');
    caixa.textContent = texto;
    caixa.hidden = !texto;
}
function erroDe(id, texto) {
    const caixa = porId(id);
    caixa.textContent = texto;
    caixa.hidden = !texto;
}

/* ================= ÍCONES ================= */
function icone(tamanho, largura, ...caminhos) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    for (const [k, v] of Object.entries({
        width: tamanho, height: tamanho, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        'stroke-width': largura, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true',
    })) svg.setAttribute(k, v);
    for (const d of caminhos) {
        const p = document.createElementNS(ns, 'path');
        p.setAttribute('d', d);
        svg.append(p);
    }
    return svg;
}
const iconeX = () => icone(14, 3, 'M6 6l12 12M18 6L6 18');
const iconeLapis = () => icone(14, 2.5, 'M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z');

function botaoAcao(rotulo, icone, classeExtra, aoClicar) {
    const b = criar('button', {
        type: 'button', classe: `admins__x ${classeExtra}`.trim(), title: rotulo, 'aria-label': rotulo,
    }, icone);
    b.addEventListener('click', aoClicar);
    return b;
}

/* ================= TABELAS ================= */
function cabecalho(idLinha, colunas, comAcoes) {
    porId(idLinha).replaceChildren(
        ...colunas.map((c) => criar('th', { scope: 'col', texto: c })),
        ...(comAcoes ? [criar('td', { classe: 'admins__excluir' })] : [])
    );
}

function celulaAcoes(...botoes) {
    return criar('td', { classe: 'admins__excluir' }, criar('div', { classe: 'admins__botoes' }, ...botoes));
}

function linhaVazia(texto, colunas, comAcoes) {
    return criar('tr', {},
        criar('td', { classe: 'admins__aviso', colSpan: colunas, texto }),
        ...(comAcoes ? [criar('td', { classe: 'admins__excluir' })] : []));
}

function desenharUsuarios() {
    const colunas = ['Nome', 'E-mail', 'Cargo', 'Registro'];
    cabecalho('cabUsuarios', colunas, ehAdmin);

    const ordenados = [...membros].sort((a, b) => porTexto(a.usuario?.nome ?? '', b.usuario?.nome ?? ''));
    const linhas = ordenados.map((m) => {
        const turma = m.id_turma ? nomeTurma(m.id_turma) : null;
        const cargo = nomeCargo(m.id_cargo) + (turma ? ` · ${turma}` : '');
        const nome = m.usuario?.nome ?? '—';
        return criar('tr', {},
            criar('td', { texto: nome }),
            criar('td', { texto: m.usuario?.email ?? '' }),
            criar('td', { texto: cargo }),
            criar('td', { texto: m.rm ?? '' }),
            ...(ehAdmin ? [celulaAcoes(
                botaoAcao(`Editar ${nome}`, iconeLapis(), 'admins__x--editar', () => abrirUsuario(m)),
                botaoAcao(`Remover ${nome}`, iconeX(), '', () => pedirRemocaoUsuario(m, nome, cargo))
            )] : []));
    });
    porId('listaUsuarios').replaceChildren(...(linhas.length ? linhas : [linhaVazia('Nenhum usuário cadastrado.', colunas.length, ehAdmin)]));
}

function desenharConvites() {
    porId('secConvites').hidden = !ehAdmin || convites.length === 0;
    if (!ehAdmin) return;
    const colunas = ['E-mail', 'Nome', 'Cargo'];
    cabecalho('cabConvites', colunas, true);
    porId('listaConvites').replaceChildren(...convites.map((c) => criar('tr', {},
        criar('td', { texto: c.email }),
        criar('td', { texto: c.nome }),
        criar('td', { texto: nomeCargo(c.id_cargo) }),
        celulaAcoes(botaoAcao(`Cancelar convite de ${c.email}`, iconeX(), '', () => pedirCancelarConvite(c)))
    )));
}

function desenharTurmas() {
    // filtro de ano (mantém a escolha atual)
    const anos = [...new Set(turmas.map((t) => t.ano_letivo))].sort((a, b) => b - a);
    const filtro = porId('filtroAno');
    filtro.replaceChildren(
        criar('option', { value: '', texto: 'Todos' }),
        ...anos.map((a) => criar('option', { value: String(a), texto: String(a) }))
    );
    if (anoFiltro != null && !anos.includes(anoFiltro)) anoFiltro = null;
    filtro.value = anoFiltro == null ? '' : String(anoFiltro);

    const colunas = ['Turma', 'Ano letivo'];
    cabecalho('cabTurmas', colunas, ehAdmin);

    const lista = turmas.filter((t) => anoFiltro == null || t.ano_letivo === anoFiltro);
    const linhas = lista.map((t) => criar('tr', {},
        criar('td', { texto: t.nome }),
        criar('td', { texto: String(t.ano_letivo) }),
        ...(ehAdmin ? [celulaAcoes(botaoAcao(`Apagar a turma ${t.nome} de ${t.ano_letivo}`, iconeX(), '', () => pedirApagarTurma(t)))] : [])
    ));
    porId('listaTurmas').replaceChildren(...(linhas.length ? linhas : [linhaVazia('Nenhuma turma cadastrada.', colunas.length, ehAdmin)]));
}

function desenharTudo() {
    desenharUsuarios();
    desenharConvites();
    desenharTurmas();
}

porId('filtroAno').addEventListener('change', (e) => {
    anoFiltro = e.target.value ? Number(e.target.value) : null;
    desenharTurmas();
});

async function recarregar() {
    const id = ctx.idInstituicao;
    const [m, t, c] = await Promise.all([listarMembros(id), listarTurmas(id), ehAdmin ? listarConvites(id) : []]);
    membros = m; turmas = t; convites = c;
    desenharTudo();
}

/* ================= POP-UPS ================= */
const modalUsuario = porId('modalUsuario');
const modalTurma = porId('modalTurma');
const modalExcluir = porId('modalExcluir');

// fecha só se o clique começar E terminar fora da caixa
function fecharAoClicarFora(dialogo) {
    let comecouFora = false;
    const fora = (e) => {
        const r = dialogo.getBoundingClientRect();
        return e.target === dialogo && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
    };
    dialogo.addEventListener('pointerdown', (e) => { comecouFora = fora(e); });
    dialogo.addEventListener('click', (e) => {
        if (comecouFora && fora(e)) dialogo.close();
        comecouFora = false;
    });
}
[modalUsuario, modalTurma, modalExcluir].forEach(fecharAoClicarFora);

function preencher(select, opcoes, vazio) {
    select.replaceChildren(
        ...(vazio != null ? [criar('option', { value: '', texto: vazio })] : []),
        ...opcoes.map(([valor, texto]) => criar('option', { value: String(valor), texto }))
    );
}

/* ----- Adicionar / editar usuário ----- */
function abrirUsuario(membro = null) {
    editando = membro;
    erroDe('usuErro', '');
    porId('tituloModalUsuario').textContent = membro ? 'Editar usuário' : 'Adicionar usuário';
    porId('salvarUsuario').textContent = membro ? 'Salvar' : 'Adicionar';
    porId('usuAviso').hidden = !!membro;

    preencher(porId('usuCargo'), cargos.map((c) => [c.id_cargo, c.nome]));
    // turmas do ano atual (+ a que o usuário já tem, se for de outro ano)
    const lista = turmas.filter((t) => t.ano_letivo === anoAtual || t.id_turma === membro?.id_turma);
    preencher(porId('usuTurma'), lista.map((t) => [t.id_turma, t.ano_letivo === anoAtual ? t.nome : `${t.nome} (${t.ano_letivo})`]), 'Nenhuma');

    // nome e e-mail só pelo próprio usuário (e pelo cadastro); aqui só se vê
    porId('usuNome').value = membro?.usuario?.nome ?? '';
    porId('usuEmail').value = membro?.usuario?.email ?? '';
    porId('usuNome').disabled = !!membro;
    porId('usuEmail').disabled = !!membro;
    if (membro) {
        porId('usuCargo').value = String(membro.id_cargo);
        porId('usuTurma').value = membro.id_turma ? String(membro.id_turma) : '';
    }
    porId('usuRm').value = membro?.rm ?? '';
    modalUsuario.showModal();
}

porId('abrirUsuario').addEventListener('click', () => abrirUsuario());
porId('cancelarUsuario').addEventListener('click', () => modalUsuario.close());

porId('formUsuario').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (ocupado) return;

    const nome = porId('usuNome').value.trim();
    const email = porId('usuEmail').value.trim().toLowerCase();
    const idCargo = Number(porId('usuCargo').value);
    const idTurma = porId('usuTurma').value ? Number(porId('usuTurma').value) : null;
    const rm = porId('usuRm').value.trim();

    if (!editando) {
        if (nome.length < 2) return erroDe('usuErro', 'Digite o nome (mínimo de 2 caracteres).');
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return erroDe('usuErro', 'Digite um e-mail válido.');
    }
    if (!idCargo) return erroDe('usuErro', 'Escolha o cargo.');

    ocupado = true;
    porId('salvarUsuario').disabled = true;
    erroDe('usuErro', '');
    try {
        if (editando) {
            await alterarMembro(editando.id_membro, { idCargo, idTurma, rm });
            avisar('Alterações salvas.');
        } else {
            const resultado = await adicionarMembro({ idInstituicao: ctx.idInstituicao, email, nome, idCargo, idTurma, rm });
            avisar(resultado === 'adicionado'
                ? `${nome} já tinha conta e foi adicionado(a) à instituição.`
                : `Convite criado para ${email}. A pessoa entra na instituição ao fazer o “primeiro acesso” com este e-mail.`);
        }
        modalUsuario.close();
        await recarregar();
    } catch (erro) {
        erroDe('usuErro', erro.message);
    } finally {
        ocupado = false;
        porId('salvarUsuario').disabled = false;
    }
});

/* ----- Adicionar turma ----- */
porId('abrirTurma').addEventListener('click', () => {
    erroDe('turmaErro', '');
    preencher(porId('turmaSerie'), series.map((s) => [s.id_serie, s.nome]));
    preencher(porId('turmaCurso'), cursos.map((c) => [c.id_curso, c.nome]));
    porId('turmaAno').value = anoFiltro ?? anoAtual;
    modalTurma.showModal();
});
porId('cancelarTurma').addEventListener('click', () => modalTurma.close());

porId('formTurma').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (ocupado) return;

    const idSerie = Number(porId('turmaSerie').value);
    const idCurso = Number(porId('turmaCurso').value);
    const ano = Number(porId('turmaAno').value);
    if (!idSerie || !idCurso) return erroDe('turmaErro', 'Escolha a série e o curso.');
    if (!Number.isInteger(ano) || ano < 2000 || ano > 2100) return erroDe('turmaErro', 'Informe um ano letivo válido.');

    ocupado = true;
    porId('salvarTurma').disabled = true;
    erroDe('turmaErro', '');
    try {
        await criarTurma(ctx.idInstituicao, idSerie, idCurso, ano);
        anoFiltro = ano;                       // mostra o ano em que a pessoa acabou de cadastrar
        avisar('Turma adicionada.');
        modalTurma.close();
        await recarregar();
    } catch (erro) {
        erroDe('turmaErro', /já existe/i.test(erro.message) ? 'Essa turma já existe neste ano letivo.' : erro.message);
    } finally {
        ocupado = false;
        porId('salvarTurma').disabled = false;
    }
});

/* ----- Confirmação de exclusão (usuário, convite e turma usam o mesmo pop-up) ----- */
let acaoExcluir = null;

function perguntar({ titulo, texto, rotulo = 'Excluir', aoConfirmar }) {
    porId('tituloExcluir').textContent = titulo;
    porId('textoExcluir').textContent = texto;
    porId('confirmarExcluir').textContent = rotulo;
    erroDe('erroExcluir', '');
    acaoExcluir = aoConfirmar;
    modalExcluir.showModal();
}

porId('cancelarExcluir').addEventListener('click', () => modalExcluir.close());

porId('confirmarExcluir').addEventListener('click', async () => {
    if (ocupado || !acaoExcluir) return;
    ocupado = true;
    porId('confirmarExcluir').disabled = true;
    porId('cancelarExcluir').disabled = true;
    try {
        await acaoExcluir();
        modalExcluir.close();
        await recarregar();
    } catch (erro) {
        erroDe('erroExcluir', erro.message);
    } finally {
        ocupado = false;
        porId('confirmarExcluir').disabled = false;
        porId('cancelarExcluir').disabled = false;
    }
});

function pedirRemocaoUsuario(membro, nome, cargo) {
    if (ocupado) return;
    perguntar({
        titulo: 'Remover usuário?',
        texto: `${nome} (${cargo}) será removido(a) desta instituição. Se a pessoa não pertencer a nenhuma outra, a conta dela também será excluída.`,
        rotulo: 'Remover',
        aoConfirmar: async () => { await removerMembro(membro.id_membro); avisar(`${nome} foi removido(a).`); },
    });
}

function pedirCancelarConvite(convite) {
    if (ocupado) return;
    perguntar({
        titulo: 'Cancelar convite?',
        texto: `O convite para ${convite.email} (${convite.nome}) será apagado. A pessoa não entrará na instituição pelo primeiro acesso.`,
        rotulo: 'Cancelar convite',
        aoConfirmar: async () => { await cancelarConvite(convite.id_convite); avisar('Convite cancelado.'); },
    });
}

// Antes de apagar uma turma, confere se há eventos, usuários ou convites ligados a ela.
async function pedirApagarTurma(turma) {
    if (ocupado) return;
    mostrarErro('');
    try {
        const eventos = await eventosDaTurma(turma.id_turma);
        const usuarios = membros.filter((m) => m.id_turma === turma.id_turma).length;
        const pendentes = convites.filter((c) => c.id_turma === turma.id_turma).length;
        if (eventos || usuarios || pendentes) {
            const partes = [];
            if (eventos) partes.push(`${eventos} evento(s)`);
            if (usuarios) partes.push(`${usuarios} usuário(s)`);
            if (pendentes) partes.push(`${pendentes} convite(s)`);
            return mostrarErro(`A turma ${turma.nome} (${turma.ano_letivo}) não pode ser apagada: há ${partes.join(', ')} ligado(s) a ela. Mude ou remova esses itens antes.`);
        }
    } catch (erro) {
        return mostrarErro(erro.message);
    }
    perguntar({
        titulo: 'Apagar turma?',
        texto: `A turma ${turma.nome} de ${turma.ano_letivo} será apagada.`,
        rotulo: 'Apagar',
        aoConfirmar: async () => { await apagarTurma(turma.id_turma); avisar('Turma apagada.'); },
    });
}

/* ================= INÍCIO ================= */
try {
    ctx = await carregarContexto();
    if (!ctx) {
        porId('nomeInstituicao').textContent = 'Instituição';
    } else {
        ehAdmin = ctx.nivel === 'administrativo';
        porId('nomeInstituicao').textContent = ctx.atual.instituicao?.nome ?? 'Instituição';

        // quem só consulta não vê botões nem colunas de ação
        for (const id of ['secUsuarios', 'secConvites', 'secTurmas']) {
            porId(id).classList.add(ehAdmin ? 'admins--editavel' : 'admins--leitura');
        }
        porId('acoesUsuarios').hidden = !ehAdmin;
        porId('acoesTurmas').hidden = !ehAdmin;

        const id = ctx.idInstituicao;
        const [m, c, t, conv, s, cu] = await Promise.all([
            listarMembros(id), listarCargos(id), listarTurmas(id),
            ehAdmin ? listarConvites(id) : [],
            ehAdmin ? listarSeries() : [],
            ehAdmin ? listarCursos() : [],
        ]);
        membros = m; cargos = c; turmas = t; convites = conv; series = s; cursos = cu;
        anoFiltro = turmas.some((x) => x.ano_letivo === anoAtual) ? anoAtual : null;
        desenharTudo();
    }
} catch (erro) {
    mostrarErro(erro.message);
}
