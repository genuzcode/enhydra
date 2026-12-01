// Janela de confirmação no estilo do site (no lugar do confirm() do navegador).
//   if (await confirmar({ titulo: 'Apagar evento', texto: '...', rotuloConfirmar: 'Apagar', perigo: true })) { ... }
import { criar } from './dom-seguro.js';

function garantirCss() {
    if (document.getElementById('confirmar-css')) return;
    document.head.append(criar('link', { id: 'confirmar-css', rel: 'stylesheet', href: 'css/confirmar.css' }));
}

export function confirmar({ titulo, texto, rotuloConfirmar = 'Confirmar', rotuloCancelar = 'Cancelar', perigo = false }) {
    garantirCss();
    return new Promise((resolve) => {
        const ok = criar('button', {
            type: 'button', classe: perigo ? 'confirmar__ok confirmar__ok--perigo' : 'confirmar__ok', texto: rotuloConfirmar,
        });
        const nao = criar('button', { type: 'button', classe: 'confirmar__cancelar', texto: rotuloCancelar });

        const fundo = criar('div', { classe: 'confirmar-fundo' },
            criar('div', { classe: 'confirmar-caixa', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'confirmar-titulo' },
                criar('h2', { id: 'confirmar-titulo', texto: titulo }),
                criar('p', { texto }),
                criar('div', { classe: 'confirmar-botoes' }, nao, ok)
            )
        );

        const teclas = (e) => { if (e.key === 'Escape') fechar(false); };
        const fechar = (resposta) => {
            document.removeEventListener('keydown', teclas);
            fundo.remove();
            document.body.style.overflow = '';
            resolve(resposta);
        };

        ok.addEventListener('click', () => fechar(true));
        nao.addEventListener('click', () => fechar(false));
        fundo.addEventListener('click', (e) => { if (e.target === fundo) fechar(false); });
        document.addEventListener('keydown', teclas);

        document.body.append(fundo);
        document.body.style.overflow = 'hidden';
        nao.focus();            // o foco começa no "Cancelar": Enter sem querer não apaga nada
    });
}
