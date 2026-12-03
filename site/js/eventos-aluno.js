import { formatarDataHora, instituicaoDoCodigo, turmasDoCodigo, eventosDoCodigo } from './api.js';
import { criar, urlSegura } from './dom-seguro.js';

const porId = (id) => document.getElementById(id);

/* ================= MENU LATERAL (gaveta) ================= */
// (a gaveta é controlada pelo script que já está dentro do eventos-aluno.html)

/* ================= ALUNO (sem login): eventos-aluno.html?codigo=XXX ================= */
const codigo = (new URLSearchParams(location.search).get('codigo') ?? '').trim();
if (!/^[\w-]{1,20}$/.test(codigo)) {
    location.replace('aluno.html');
    throw new Error('Código inválido');
}
const q = encodeURIComponent(codigo);

/* ================= ESTADO ================= */
let eventos = [];
let nomesTurma = new Map();   // id_turma  -> "1º Química"
let filtros = null;
let turmaAluno = null;          // modo aluno: turma escolhida (o banco filtra)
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
    return turmaAluno ? (nomesTurma.get(turmaAluno) ?? 'Turma específica') : 'Turmas específicas';
}

function ordenar(lista, criterio) {
    const copia = [...lista];
    const tempo = (e) => { const t = new Date(e.inicio).getTime(); return isNaN(t) ? 0 : t; };
    if (criterio === 'distantes') copia.sort((a, b) => tempo(b) - tempo(a));
    else if (criterio === 'recentes') copia.sort((a, b) => Number(b.id_evento) - Number(a.id_evento));
    else copia.sort((a, b) => tempo(a) - tempo(b));
    return copia;
}

function mostrarErro(texto) {
    const caixa = porId('erroPagina');
    caixa.textContent = texto;
    caixa.hidden = !texto;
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
    const tipo = e.tipo;     // aluno: o banco já devolve o nome do tipo
    if (tipo) capa.append(criar('span', { classe: 'evento__tipo', texto: tipo }));
    if (passou) capa.append(criar('span', { classe: 'evento__selo', texto: 'Encerrado' }));

    const corpo = criar('div', { classe: 'evento__corpo' },
        criar('h2', { classe: 'evento__titulo', texto: e.nome }),
        e.subtitulo ? criar('p', { classe: 'evento__subtitulo', texto: e.subtitulo }) : null,
        criar('p', { classe: 'evento__data', texto: formatarDataHora(e.inicio) }),
        criar('p', { classe: 'evento__para', texto: `Para: ${paraQuem(e)}` }),
        e.descricao ? criar('p', { classe: 'evento__descricao', texto: e.descricao }) : null,
        e.lembrete
            ? criar('p', { classe: 'evento__lembrete' }, criar('strong', { texto: 'Lembrete: ' }), document.createTextNode(e.lembrete))
            : null,
        e.criador_nome
            ? criar('p', { classe: 'evento__criador' }, document.createTextNode('Criado por '),
                e.criador_id_membro
                    ? criar('a', { texto: e.criador_nome, href: `perfil.html?codigo=${q}&id=${encodeURIComponent(e.criador_id_membro)}` })
                    : document.createTextNode(e.criador_nome))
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
    porId('vazio').querySelector('a').hidden = true;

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

/* ================= INÍCIO (aluno) ================= */
async function iniciarAluno() {
    // barra e menu de quem não tem login
    porId('escolaBotao').disabled = true;
    porId('escolaSeta')?.setAttribute('hidden', '');
    document.querySelector('.navbar__perfil')?.replaceWith(criar('a', { classe: 'navbar__entrar', href: 'login.html', texto: 'Entrar' }));
    document.querySelector('.menu-gaveta__lista').replaceChildren(
        criar('li', {}, criar('a', { classe: 'menu-gaveta__link', href: `calendario.html?codigo=${q}`, texto: 'Início' })),
        criar('li', {}, criar('a', { classe: 'menu-gaveta__link menu-gaveta__link--ativo', href: `eventos-aluno.html?codigo=${q}`, texto: 'Eventos' }))
    );
    document.querySelector('.page-header__acoes')?.remove();   // (hidden perde para o display do CSS)

    const escola = await instituicaoDoCodigo(codigo);
    if (!escola) {
        porId('escolaNome').textContent = 'Enhydra';
        const caixa = porId('erroPagina');
        caixa.replaceChildren('Código não encontrado, ou a escola ainda não foi liberada. ',
            criar('a', { href: 'aluno.html', texto: 'Digitar outro código' }));
        caixa.hidden = false;
        return;
    }
    porId('escolaNome').textContent = escola.nome;
    document.title = `Eventos – ${escola.nome}`;

    const chave = `turmaAluno:${codigo}`;            // mesma escolha do calendário (só neste aparelho)
    const lerTurma = () => { try { return Number(localStorage.getItem(chave)) || null; } catch { return null; } };
    const guardar = (id) => { try { id ? localStorage.setItem(chave, String(id)) : localStorage.removeItem(chave); } catch { /* sem armazenamento */ } };

    const turmas = await turmasDoCodigo(codigo);
    nomesTurma = new Map(turmas.map((t) => [t.id_turma, `${t.serie} ${t.curso}`]));
    turmaAluno = nomesTurma.has(lerTurma()) ? lerTurma() : null;
    eventos = await eventosDoCodigo(codigo, turmaAluno);

    // filtros simples: tipo (pelo nome) e "minha turma" (o banco devolve os da turma + os da escola toda)
    let tipoSel = '';
    const selTipo = criar('select', { id: 'filtroTipo' });
    const selTurma = criar('select', { id: 'filtroTurma' },
        criar('option', { value: '', texto: 'Toda a escola' }),
        ...turmas.map((t) => criar('option', { value: String(t.id_turma), texto: `${t.serie} ${t.curso}` })));
    selTurma.value = turmaAluno ? String(turmaAluno) : '';

    const montarTipos = () => {
        const nomes = [...new Set(eventos.map((e) => e.tipo).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
        selTipo.replaceChildren(criar('option', { value: '', texto: 'Todos os tipos' }),
            ...nomes.map((n) => criar('option', { value: n, texto: n })));
        selTipo.value = nomes.includes(tipoSel) ? tipoSel : '';
        tipoSel = selTipo.value;
    };
    montarTipos();
    filtros = { passa: (e) => !tipoSel || e.tipo === tipoSel };

    selTipo.addEventListener('change', () => { tipoSel = selTipo.value; renderizar(); });
    selTurma.addEventListener('change', async () => {
        const anterior = turmaAluno;
        turmaAluno = selTurma.value ? Number(selTurma.value) : null;
        try {
            eventos = await eventosDoCodigo(codigo, turmaAluno);
            guardar(turmaAluno);
            montarTipos();
            renderizar();
        } catch (erro) {
            turmaAluno = anterior; selTurma.value = anterior ? String(anterior) : '';
            mostrarErro(erro.message);
        }
    });

    const bloco = porId('filtro');
    bloco.replaceChildren(
        criar('label', { classe: 'filtros-evento__campo', texto: 'Tipo' }, selTipo),
        criar('label', { classe: 'filtros-evento__campo', texto: 'Minha turma' }, selTurma));
    bloco.hidden = false;
}

try {
    await iniciarAluno();
} catch (erro) {
    const caixa = porId('erroPagina');
    caixa.textContent = erro.message;
    caixa.hidden = false;
}
renderizar();
