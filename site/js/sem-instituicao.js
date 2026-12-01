// Aviso mostrado no painel quando a pessoa logada não pertence a nenhuma instituição.
// Uso no painel:
//     const vinculos = await meusVinculos();
//     if (!vinculos.length) { mostrarAvisoSemInstituicao(); return; }
import { criar } from './dom-seguro.js';
import { sair } from './guarda.js';

export function mostrarAvisoSemInstituicao() {
    if (!document.getElementById('aviso-sem-instituicao-css')) {
        document.head.append(criar('link', {
            id: 'aviso-sem-instituicao-css', rel: 'stylesheet', href: 'css/aviso-sem-instituicao.css',
        }));
    }

    const cadastrar = criar('button', { type: 'button', classe: 'principal', texto: 'Cadastrar minha instituição' });
    const voltar = criar('button', { type: 'button', classe: 'secundario', texto: 'Voltar para a tela de login' });

    cadastrar.addEventListener('click', () => { location.href = 'criar-instituicao.html'; });
    voltar.addEventListener('click', () => sair());   // encerra a sessão e vai ao login

    const fundo = criar('div', { classe: 'aviso-fundo' },
        criar('div', { classe: 'aviso-caixa', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'aviso-titulo' },
            criar('h2', { id: 'aviso-titulo', texto: 'Aviso' }),
            criar('p', {
                texto: 'Você não está associado a nenhuma instituição. ' +
                       'Caso isso seja um erro, informe o administrador responsável. Deseja continuar?',
            }),
            criar('div', { classe: 'aviso-botoes' }, cadastrar, voltar)
        )
    );

    document.body.append(fundo);
    document.body.style.overflow = 'hidden';
    cadastrar.focus();
}
