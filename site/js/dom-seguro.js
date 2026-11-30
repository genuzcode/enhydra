// Monta elementos da página SEM innerHTML.
// Nome, descrição e lembrete dos eventos são digitados por usuários: se forem
// colocados com innerHTML, alguém pode gravar um <script> num evento e ele rodaria
// no navegador de quem abrir o calendário. Com textContent, o texto é só texto.
//
// Exemplo:
//   lista.append(
//     criar('article', { classe: 'evento' },
//       criar('h3', { texto: evento.nome }),
//       criar('p',  { texto: evento.descricao }),
//       criar('a',  { texto: evento.criador_email, href: 'mailto:' + evento.criador_email })
//     )
//   );

// Só aceita endereços https, mailto ou do próprio site (bloqueia javascript:, data:...).
export function urlSegura(valor) {
    try {
        const u = new URL(valor, location.href);
        if (u.protocol === 'https:' || u.protocol === 'mailto:') return u.href;
        if (u.origin === location.origin) return u.href;
    } catch { /* endereço inválido */ }
    return null;
}

const ATRIBUTOS_DE_URL = new Set(['href', 'src']);

export function criar(tag, opcoes = {}, ...filhos) {
    const el = document.createElement(tag);
    const { classe, texto, ...atributos } = opcoes;

    if (classe) el.className = classe;
    if (texto != null) el.textContent = String(texto);

    for (const [nome, valor] of Object.entries(atributos)) {
        if (valor == null) continue;
        if (/^on/i.test(nome)) continue;                 // nunca aceita onclick= e semelhantes
        if (ATRIBUTOS_DE_URL.has(nome)) {
            const segura = urlSegura(valor);
            if (segura) el.setAttribute(nome, segura);   // URL perigosa é descartada
            continue;
        }
        el.setAttribute(nome, valor);
    }

    el.append(...filhos.filter((f) => f != null));
    return el;
}
