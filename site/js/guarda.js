// Páginas que exigem login.
// Uso no topo do script da página:
//     import { exigirLogin } from './guarda.js';
//     const user = await exigirLogin();
//
// ATENÇÃO: isso só decide o que MOSTRAR. Quem protege os dados é o RLS no banco.
import { sb } from './supabase.js';

export async function exigirLogin(paginaDeLogin = 'login.html') {
    // getUser() confirma a sessão com o servidor (getSession só lê o navegador)
    const { data: { user }, error } = await sb.auth.getUser();
    if (error || !user) {
        location.replace(paginaDeLogin);
        throw new Error('Sem login'); // interrompe o resto do script
    }

    // se a sessão acabar em outra aba (ou a pessoa sair), volta para o login
    sb.auth.onAuthStateChange((evento) => {
        if (evento === 'SIGNED_OUT') location.replace(paginaDeLogin);
    });
    return user;
}

export async function sair(paginaDeLogin = 'login.html') {
    await sb.auth.signOut();
    location.href = paginaDeLogin;
}
