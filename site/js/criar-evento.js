// Serve para CRIAR (criar-evento.html) e para EDITAR (criar-evento.html?id=123).
import { carregarContexto } from './contexto.js';
import {
    listarTipos, listarTurmas, listarEventos, criarEvento, atualizarEvento,
    trocarTurmasDoEvento, dataLocalParaISO, enviarCapa, apagarCapa,
} from './api.js';
import { criar, urlSegura } from './dom-seguro.js';
import { lerImagemComoBlob } from './imagem.js';

const porId = (id) => document.getElementById(id);
const form = porId('form-evento');
const botaoCriar = porId('criar_evento');
const mensagem = porId('mensagem');

// ?id=123 -> edição
const idEdicao = (() => {
    const n = Number(new URLSearchParams(location.search).get('id'));
    return Number.isInteger(n) && n > 0 ? n : null;
})();

// Para onde ir depois de salvar. Criar volta ao painel; editar volta à lista de eventos.
const DESTINO = idEdicao ? 'eventos.html' : 'painel.html';

if (idEdicao) {
    form.querySelector('h1').textContent = 'Editar evento';
    botaoCriar.textContent = 'Salvar alterações';
    document.title = 'Editar evento';
}

function avisar(texto, tipo = '') {
    mensagem.textContent = texto;            // textContent: nada digitado vira HTML
    mensagem.className = `formulario__mensagem ${tipo}`;
    mensagem.hidden = !texto;
}

// ISO (UTC) -> valor de <input type="datetime-local"> no horário do navegador
function paraCampoData(iso) {
    const d = new Date(iso);
    const dois = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}T${dois(d.getHours())}:${dois(d.getMinutes())}`;
}

function montarTipos(tipos) {
    porId('tipo').append(
        criar('option', { value: '', texto: 'Escolha...' }),
        ...tipos.map((t) => criar('option', { value: String(t.id_tipo), texto: t.nome }))
    );
}

// "Toda a escola" marcado = evento sem turmas. Desmarcando, aparecem as turmas do ano.
// Na edição, as turmas do evento aparecem marcadas (mesmo as de anos anteriores).
function montarTurmas(turmas, idsDoEvento = []) {
    const anoAtual = new Date().getFullYear();
    let lista = turmas.filter((t) => t.ano_letivo === anoAtual || idsDoEvento.includes(t.id_turma));
    if (!lista.length) lista = turmas;
    if (!lista.length) { porId('blocoTurmas').hidden = true; return; }   // escola sem turmas cadastradas

    const todas = porId('todaEscola');
    const caixa = porId('listaTurmas');
    caixa.replaceChildren(...lista.map((t) => criar('label', { classe: 'turma-opcao' },
        criar('input', { type: 'checkbox', name: 'turma', value: String(t.id_turma) }),
        criar('span', { texto: t.nome })
    )));

    if (idsDoEvento.length) {
        todas.checked = false;
        caixa.querySelectorAll('input[name="turma"]').forEach((i) => { i.checked = idsDoEvento.includes(Number(i.value)); });
    }

    const sincronizar = () => { caixa.hidden = todas.checked; };
    todas.addEventListener('change', sincronizar);
    if (!idEdicao) form.addEventListener('reset', () => setTimeout(sincronizar, 0));   // o reset acontece depois do evento
    sincronizar();
}

function turmasEscolhidas() {
    if (porId('todaEscola').checked) return [];
    return [...form.querySelectorAll('input[name="turma"]:checked')].map((i) => Number(i.value));
}

// Impede o uso do formulário (evento inexistente ou sem permissão), deixando só o "Cancelar"
function bloquear(texto) {
    avisar(texto, 'erro');
    [...form.elements].forEach((el) => { el.disabled = true; });
    porId('cancelar').disabled = false;
}

async function iniciar(ctx) {
    const [tipos, turmas, eventos] = await Promise.all([
        listarTipos(),
        listarTurmas(ctx.idInstituicao),
        idEdicao ? listarEventos(ctx.idInstituicao) : Promise.resolve([]),
    ]);

    let evento = null;
    if (idEdicao) {
        evento = eventos.find((e) => Number(e.id_evento) === idEdicao) ?? null;
        // (o banco também confere: criador ou administrativo)
        if (!evento) return bloquear('Evento não encontrado nesta instituição.');
        if (ctx.nivel !== 'administrativo' && evento.id_criador !== ctx.atual.id_membro) {
            return bloquear('Você só pode editar os eventos que criou.');
        }
    }

    montarTipos(tipos);
    montarTurmas(turmas, evento?.turmas ?? []);

    if (evento) {
        const campos = form.elements;
        campos['titulo'].value = evento.nome;
        campos['subtitulo'].value = evento.subtitulo ?? '';
        campos['tipo'].value = String(evento.id_tipo);
        campos['inicio'].value = paraCampoData(evento.inicio);
        campos['descricao'].value = evento.descricao ?? '';
        campos['lembrete'].value = evento.lembrete ?? '';
    }

    // ----- capa -----
    let capaBlob = null;                          // imagem nova escolhida
    let capaRemovida = false;                     // pediu para tirar a capa atual
    const capaAtual = evento?.capa_url ?? null;
    const previa = porId('capaPrevia'), remover = porId('capaRemover'), rotulo = porId('capaRotulo');
    const mostrarCapa = (url) => {
        const ok = url && urlSegura(url);
        previa.hidden = !ok; remover.hidden = !ok;
        if (ok) previa.src = ok; else previa.removeAttribute('src');
        rotulo.querySelector('span').childNodes[0].textContent = ok ? 'Trocar imagem de capa' : 'Imagem de capa';
    };
    mostrarCapa(capaAtual);
    porId('capa').addEventListener('change', async (ev) => {
        const arquivo = ev.target.files[0];
        if (!arquivo) return;
        try {
            capaBlob = await lerImagemComoBlob(arquivo, 1200);
            capaRemovida = false;
            if (previa.dataset.url) URL.revokeObjectURL(previa.dataset.url);
            previa.dataset.url = URL.createObjectURL(capaBlob);
            previa.src = previa.dataset.url; previa.hidden = false; remover.hidden = false;
            rotulo.querySelector('span').childNodes[0].textContent = 'Trocar imagem de capa';
            avisar('');
        } catch (erro) {
            ev.target.value = ''; avisar(erro.message, 'erro');
        }
    });
    remover.addEventListener('click', () => {
        capaBlob = null; capaRemovida = true; porId('capa').value = '';
        mostrarCapa(null);
    });

    form.addEventListener('reset', (e) => {
        if (idEdicao) { e.preventDefault(); location.href = DESTINO; return; }   // "Cancelar" na edição = voltar
        avisar('');
        capaBlob = null; capaRemovida = false; mostrarCapa(null);
    });

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        avisar('');

        const dados = new FormData(form);
        const nome = dados.get('titulo').trim();
        const subtitulo = dados.get('subtitulo').trim();
        const descricao = dados.get('descricao').trim();
        const lembrete = dados.get('lembrete').trim();
        const idTipo = Number(dados.get('tipo'));
        const inicio = dados.get('inicio');
        const idsTurmas = turmasEscolhidas();

        // "required" aceita só espaços, então confere depois do trim
        if (!nome || !descricao) return avisar('Preencha o título e a descrição.', 'erro');
        if (!idTipo) return avisar('Escolha o tipo do evento.', 'erro');
        if (!inicio) return avisar('Informe a data de início.', 'erro');
        if (!porId('todaEscola').checked && idsTurmas.length === 0) {
            return avisar('Escolha ao menos uma turma ou marque "Toda a escola".', 'erro');
        }

        botaoCriar.disabled = true;
        try {
            if (idEdicao) {
                await atualizarEvento(idEdicao, {
                    nome, subtitulo: subtitulo || null, descricao, lembrete: lembrete || null,
                    id_tipo: idTipo, inicio: dataLocalParaISO(inicio),
                });
                await trocarTurmasDoEvento(idEdicao, ctx.idInstituicao, idsTurmas);
                if (capaBlob || capaRemovida) {
                    const nova = capaBlob ? await enviarCapa(ctx.idInstituicao, capaBlob) : null;
                    await atualizarEvento(idEdicao, { capa_url: nova });
                    await apagarCapa(capaAtual);          // só depois de gravar a nova
                }
                avisar('Alterações salvas!', 'ok');
            } else {
                const idNovo = await criarEvento({
                    idInstituicao: ctx.idInstituicao, idTipo, nome, subtitulo, descricao, lembrete,
                    inicio: dataLocalParaISO(inicio), turmas: idsTurmas,
                });
                let espera = 800;
                if (capaBlob) {
                    try {
                        await atualizarEvento(idNovo, { capa_url: await enviarCapa(ctx.idInstituicao, capaBlob) });
                        avisar('Evento criado!', 'ok');
                    } catch (erro) {
                        avisar('Evento criado, mas a capa não foi enviada. Edite o evento para tentar de novo.', 'erro');
                        espera = 3000;
                    }
                } else avisar('Evento criado!', 'ok');
                setTimeout(() => { location.href = DESTINO; }, espera);
                return;
            }
            setTimeout(() => { location.href = DESTINO; }, 800);
        } catch (erro) {
            avisar(erro.message, 'erro');
            botaoCriar.disabled = false;
        }
    });
}

try {
    const ctx = await carregarContexto();   // sem escola: o aviso já aparece e retorna null
    if (ctx) await iniciar(ctx);
} catch (erro) {
    avisar(erro.message, 'erro');
}
