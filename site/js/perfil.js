// Perfil: dois modos na mesma página.
//  - logado:  perfil.html            (o seu)   ou  perfil.html?id=<id_membro>  (de outro membro da escola)
//  - aluno:   perfil.html?codigo=XXX&id=<id_membro>  (sem login; só quem já criou evento aparece)
import { carregarContexto } from './contexto.js';
import {
    listarMembros, listarCargos, listarTurmas, listarEventos,
    perfilDoCodigo, eventosDoMembro, atualizarMeuPerfil, enviarAvatar, formatarDataHora,
} from './api.js';
import { criar, urlSegura } from './dom-seguro.js';
import { lerImagemComoBlob } from './imagem.js';

const $ = (id) => document.getElementById(id);
const FOTO_PADRAO = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#c8c8d4"/><circle cx="50" cy="38" r="18" fill="#fff"/><ellipse cx="50" cy="95" rx="32" ry="26" fill="#fff"/></svg>');

const params = new URLSearchParams(location.search);
const codigo = params.get('codigo');
const idParam = Number(params.get('id')) || null;
const modoAluno = !!codigo;

const ROTULO_NIVEL = { administrativo: 'Administrador', geral: 'Usuário' };
// a função pública do banco devolve 'Administrativo' ou 'Geral'
const ROTULO_PUBLICO = { Administrativo: 'Administrador', Geral: 'Usuário' };

// ---------- utilidades ----------
function fecharAoClicarFora(dialogo) {
    let comecouFora = false;
    const fora = (e) => {
        const r = dialogo.getBoundingClientRect();
        return e.target === dialogo && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
    };
    dialogo.addEventListener('pointerdown', (e) => { comecouFora = fora(e); });
    dialogo.addEventListener('click', (e) => { if (comecouFora && fora(e)) dialogo.close(); comecouFora = false; });
}

function foto(img, url) {
    img.addEventListener('error', () => { if (img.src !== FOTO_PADRAO) img.src = FOTO_PADRAO; });
    img.src = (url && urlSegura(url)) || FOTO_PADRAO;
}

function aviso(texto) {
    document.querySelector('.grid')?.remove();
    document.querySelector('.profile-header')?.remove();
    document.querySelector('.events')?.remove();
    document.querySelector('.page').append(criar('p', { classe: 'perfil-aviso', texto }));
}

function preencher(d) {
    $('verEscola').textContent = d.escola;
    $('verNivel').textContent = d.nivel;
    $('verNivel2').textContent = d.nivel;
    $('verNome').textContent = d.nome || '(sem nome)';
    $('verNomeCompleto').textContent = d.nome || '(sem nome)';
    $('verEmail').textContent = d.email || '';
    $('verUnidade').textContent = d.escola;
    document.querySelectorAll('.verCargo').forEach((el) => { el.textContent = d.cargo || ''; });
    foto($('verFoto'), d.avatar);
    document.title = d.nome ? `Perfil de ${d.nome}` : 'Perfil';
    if (d.rm != null) { $('verRm').textContent = d.rm; $('campoRm').hidden = false; }
    if (d.turma) { $('verTurma').textContent = d.turma; $('campoTurma').hidden = false; }
}

function listaDeEventos(itens, podeEditar) {
    const lista = $('listaEventos');
    lista.replaceChildren();
    if (!itens.length) {
        lista.append(criar('li', { classe: 'events__item' }, criar('p', { classe: 'events__vazio', texto: 'Nenhum evento cadastrado.' })));
        return;
    }
    for (const ev of itens) {
        const info = criar('div', { classe: 'events__info' },
            criar('p', { classe: 'events__title', texto: ev.nome }),
            criar('p', { classe: 'events__meta', texto: ev.subtitulo || '' }),
            criar('p', { classe: 'events__dia', texto: formatarDataHora(ev.inicio) }));
        const filhos = [criar('span', { classe: 'events__bar' }), info];
        if (podeEditar(ev)) {
            filhos.push(criar('a', { classe: 'events__edit', texto: 'Editar evento', href: `criar-evento.html?id=${encodeURIComponent(ev.id_evento)}` }));
        }
        lista.append(criar('li', { classe: 'events__item' }, ...filhos));
    }
}

// ---------- modo aluno ----------
async function iniciarAluno() {
    // sem login: só o essencial; esconde o que é de quem tem conta
    $('navPerfil').hidden = true;
    $('escolaBotao').disabled = true;
    document.querySelectorAll('#menuLateral a').forEach((a) => {
        const alvo = a.getAttribute('href');
        if (alvo === 'painel.html') { a.textContent = 'Início'; a.href = `calendario.html?codigo=${encodeURIComponent(codigo)}`; }
        else if (alvo === 'eventos.html') a.href = `eventos-aluno.html?codigo=${encodeURIComponent(codigo)}`;
        else a.closest('li').remove();
    });

    if (!idParam) return aviso('Perfil não encontrado.');
    let p, evs;
    try { [p, evs] = await Promise.all([perfilDoCodigo(codigo, idParam), eventosDoMembro(codigo, idParam)]); }
    catch (e) { return aviso(e.message); }
    $('escolaNome').textContent = p?.unidade ?? 'Enhydra';
    if (!p) return aviso('Perfil não encontrado ou ainda sem eventos.');

    preencher({ escola: p.unidade, nivel: ROTULO_PUBLICO[p.nivel_acesso] ?? p.nivel_acesso, nome: p.nome, email: p.email, cargo: p.cargo, avatar: p.avatar_url });
    listaDeEventos([...evs].sort((a, b) => new Date(b.inicio) - new Date(a.inicio)), () => false);
}

// ---------- modo logado ----------
async function iniciarLogado() {
    const ctx = await carregarContexto();
    if (!ctx) return;

    let membros, cargos, turmas, eventos;
    try {
        [membros, cargos, turmas, eventos] = await Promise.all([
            listarMembros(ctx.idInstituicao), listarCargos(ctx.idInstituicao),
            listarTurmas(ctx.idInstituicao), listarEventos(ctx.idInstituicao),
        ]);
    } catch (e) { return aviso(e.message); }

    const idAlvo = idParam ?? ctx.atual.id_membro;
    const m = membros.find((x) => x.id_membro === idAlvo);
    if (!m) return aviso('Perfil não encontrado nesta instituição.');

    const cargo = cargos.find((c) => c.id_cargo === m.id_cargo);
    const turma = turmas.find((t) => t.id_turma === m.id_turma);
    const ehEu = m.id_usuario === ctx.user.id;
    let dados = {
        escola: ctx.atual.instituicao?.nome ?? 'Instituição',
        nivel: ROTULO_NIVEL[cargo?.nivel] ?? 'Usuário',
        nome: m.usuario?.nome, email: m.usuario?.email, cargo: cargo?.nome,
        avatar: m.usuario?.avatar_url, rm: m.rm, turma: turma?.nome,
    };
    preencher(dados);

    const meusEventos = eventos.filter((e) => e.id_criador === m.id_membro)
        .sort((a, b) => new Date(b.inicio) - new Date(a.inicio));
    listaDeEventos(meusEventos, (e) => ctx.nivel === 'administrativo' || e.id_criador === ctx.atual.id_membro);

    if (!ehEu) return;               // só o próprio usuário edita o próprio perfil

    // ----- edição (nome + foto) -----
    let blobNovo = null;
    let leitura = 0;
    const salvar = $('form').querySelector('[type=submit]');
    const msg = (t) => { $('msg').textContent = t || ''; };

    $('abrir').hidden = false;
    $('abrir').addEventListener('click', () => {
        $('nome').value = dados.nome ?? '';
        foto($('previaFoto'), dados.avatar);
        $('foto').value = '';
        blobNovo = null; leitura++; msg('');
        salvar.disabled = false;
        $('modal').showModal();
    });
    $('cancelar').addEventListener('click', () => $('modal').close());
    fecharAoClicarFora($('modal'));

    $('foto').addEventListener('change', async (e) => {
        const arquivo = e.target.files[0];
        if (!arquivo) return;
        const minha = ++leitura;
        salvar.disabled = true; msg('');
        try {
            const blob = await lerImagemComoBlob(arquivo, 400);
            if (minha !== leitura) return;
            blobNovo = blob;
            const url = URL.createObjectURL(blob);
            $('previaFoto').src = url;
        } catch (err) {
            if (minha !== leitura) return;
            blobNovo = null; e.target.value = ''; msg(err.message);
        } finally {
            if (minha === leitura) salvar.disabled = false;
        }
    });

    $('form').addEventListener('submit', async (e) => {
        e.preventDefault();
        const nome = $('nome').value.trim();
        if (nome.length < 2) return msg('Informe o nome (mínimo de 2 caracteres).');
        salvar.disabled = true; msg('');
        try {
            const campos = { nome };
            if (blobNovo) campos.avatarUrl = await enviarAvatar(blobNovo);
            await atualizarMeuPerfil(campos);
            dados = { ...dados, nome, avatar: campos.avatarUrl ?? dados.avatar };
            preencher(dados);
            foto($('navFoto'), dados.avatar);
            $('modal').close();
        } catch (err) {
            msg(err.message);
        } finally {
            salvar.disabled = false;
        }
    });
}

// ---------- menu lateral (gaveta) ----------
(function () {
    const botao = $('menuBotao'), fundo = $('menuFundo'), gaveta = $('menuLateral'), fechar = $('menuFechar');
    function definir(aberto) {
        gaveta.classList.toggle('aberto', aberto);
        fundo.classList.toggle('aberto', aberto);
        botao.setAttribute('aria-expanded', aberto);
        document.body.style.overflow = aberto ? 'hidden' : '';
        (aberto ? fechar : botao).focus();
    }
    botao.addEventListener('click', () => definir(true));
    fechar.addEventListener('click', () => definir(false));
    fundo.addEventListener('click', () => definir(false));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && gaveta.classList.contains('aberto')) definir(false); });
})();

if (modoAluno) await iniciarAluno(); else await iniciarLogado();
