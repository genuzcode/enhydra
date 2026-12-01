import { exigirLogin, sair } from './guarda.js';
import { sb } from './supabase.js';
import { atualizarMeuPerfil, criarInstituicao } from './api.js';

const DESTINO = 'painel.html';

const user = await exigirLogin();

const form = document.getElementById('form-instituicao');
const botao = document.getElementById('criar_instituicao');
const mensagem = document.getElementById('mensagem');

document.getElementById('sair').addEventListener('click', () => sair());
document.getElementById('cancelar').addEventListener('click', () => { location.href = DESTINO; });

// Preenche o nome com o que já está no cadastro (a pessoa pode corrigir).
const { data: perfil } = await sb.from('usuario').select('nome').eq('id_usuario', user.id).maybeSingle();
if (perfil?.nome) form.nomePessoa.value = perfil.nome;

const regras = {
    nomePessoa: (v) => (v.length >= 2 ? '' : 'Digite seu nome'),
    nomeEscola: (v) => (v.length >= 2 ? '' : 'Digite o nome da instituição'),
    codigo: (v) => {
        if (!v) return 'Digite o código oficial da instituição';
        if (!/^[\w-]{1,20}$/.test(v)) return 'Use apenas letras, números e hífen';
        return '';
    },
};

function mostrarErro(campo, texto) {
    document.getElementById(campo + 'Erro').textContent = texto;
    form[campo].classList.toggle('invalido', !!texto);
}

for (const campo of Object.keys(regras)) {
    form[campo].addEventListener('input', () => mostrarErro(campo, ''));
}

function avisar(texto, tipo) {
    mensagem.textContent = texto;          // textContent: nada digitado vira HTML
    mensagem.className = `formulario__mensagem ${tipo}`;
    mensagem.hidden = !texto;
}

form.addEventListener('submit', async (e) => {
    e.preventDefault();
    avisar('', '');

    let valido = true;
    for (const [campo, regra] of Object.entries(regras)) {
        const erro = regra(form[campo].value.trim());
        mostrarErro(campo, erro);
        if (erro) valido = false;
    }
    if (!valido) return;

    botao.disabled = true;
    try {
        await atualizarMeuPerfil({ nome: form.nomePessoa.value });
        await criarInstituicao(form.nomeEscola.value.trim(), form.codigo.value.trim());
        avisar('Instituição cadastrada! O calendário público será liberado após a conferência do cadastro.', 'ok');
        setTimeout(() => { location.href = DESTINO; }, 2500);
    } catch (erro) {
        const jaExiste = /já existe/i.test(erro.message);
        avisar(jaExiste ? 'Já existe uma instituição com esse código.' : erro.message, 'erro-geral');
        botao.disabled = false;
    }
});
