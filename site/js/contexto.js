// Contexto compartilhado pelas páginas logadas: quem está logado, em quais escolas,
// qual é a escola atual (nome no topo + dropdown) e a foto da barra de cima.
// Uso:  const ctx = await carregarContexto();  if (!ctx) return;   // sem escola: o aviso já apareceu
import { exigirLogin } from './guarda.js';
import { sb } from './supabase.js';
import { meusVinculos } from './api.js';
import { criar, urlSegura } from './dom-seguro.js';
import { mostrarAvisoSemInstituicao } from './sem-instituicao.js';

const CHAVE = 'escolaAtual';
const FOTO_PADRAO = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#c8c8d4"/><circle cx="50" cy="38" r="18" fill="#fff"/><ellipse cx="50" cy="95" rx="32" ry="26" fill="#fff"/></svg>');

// localStorage só guarda a última escola escolhida (conveniência; pode vir vazio)
function lerEscolhida() { try { return Number(localStorage.getItem(CHAVE)) || null; } catch { return null; } }
function guardarEscolhida(id) { try { localStorage.setItem(CHAVE, String(id)); } catch { /* sem armazenamento */ } }

async function buscarPerfil(idUsuario) {
    const { data, error } = await sb.from('usuario').select('nome, avatar_url').eq('id_usuario', idUsuario).maybeSingle();
    if (error) console.error('[perfil]', error.code, error.message);
    return data ?? { nome: null, avatar_url: null };
}

function montarFoto(perfil) {
    const img = document.getElementById('navFoto');
    if (!img) return;
    img.addEventListener('error', () => { if (img.src !== FOTO_PADRAO) img.src = FOTO_PADRAO; });
    img.src = (perfil.avatar_url && urlSegura(perfil.avatar_url)) || FOTO_PADRAO;
}

function montarSeletor(vinculos, atual) {
    const nome = document.getElementById('escolaNome');
    const botao = document.getElementById('escolaBotao');
    const seta = document.getElementById('escolaSeta');
    const lista = document.getElementById('escolaLista');
    if (!nome || !botao || !lista) return;

    nome.textContent = atual.instituicao?.nome ?? 'Instituição';

    if (vinculos.length < 2) {            // uma escola só: sem dropdown
        botao.disabled = true;
        if (seta) seta.hidden = true;
        return;
    }

    lista.replaceChildren(...vinculos.map((v) => {
        const opcao = criar('button', {
            type: 'button', classe: 'escola__opcao',
            texto: v.instituicao?.nome ?? 'Instituição',
            'aria-selected': v.id_instituicao === atual.id_instituicao,
        });
        opcao.addEventListener('click', () => {
            guardarEscolhida(v.id_instituicao);
            location.reload();             // simples e seguro: a página recarrega com a nova escola
        });
        return criar('li', {}, opcao);
    }));

    const definir = (aberto) => {
        lista.hidden = !aberto;
        botao.setAttribute('aria-expanded', String(aberto));
    };
    botao.addEventListener('click', () => definir(lista.hidden));
    document.addEventListener('click', (e) => {
        if (!lista.hidden && !lista.contains(e.target) && !botao.contains(e.target)) definir(false);
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !lista.hidden) { definir(false); botao.focus(); } });
}

export async function carregarContexto() {
    const user = await exigirLogin();
    const [vinculos, perfil] = await Promise.all([meusVinculos(), buscarPerfil(user.id)]);
    montarFoto(perfil);

    if (!vinculos.length) {
        const nome = document.getElementById('escolaNome');
        if (nome) nome.textContent = 'Enhydra';
        const botao = document.getElementById('escolaBotao');
        if (botao) botao.disabled = true;
        document.getElementById('escolaSeta')?.setAttribute('hidden', '');
        mostrarAvisoSemInstituicao();
        return null;
    }

    const escolhida = lerEscolhida();
    const atual = vinculos.find((v) => v.id_instituicao === escolhida) ?? vinculos[0];
    guardarEscolhida(atual.id_instituicao);
    montarSeletor(vinculos, atual);

    return {
        user, perfil, vinculos, atual,
        idInstituicao: atual.id_instituicao,
        nivel: atual.cargo?.nivel ?? null,      // 'administrativo' | 'geral'
    };
}
