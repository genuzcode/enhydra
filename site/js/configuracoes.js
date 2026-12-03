import { carregarContexto } from './contexto.js';
import { sair } from './guarda.js';
import { confirmar } from './confirmar.js';
import { urlSegura } from './dom-seguro.js';
import { listarMembros, listarCargos, listarEventos, alterarMinhaSenha } from './api.js';

const $ = (id) => document.getElementById(id);   // utils.js (classe global) também define $; aqui é local
const FOTO_PADRAO = 'data:image/svg+xml;utf8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#c8c8d4"/><circle cx="50" cy="38" r="18" fill="#fff"/><ellipse cx="50" cy="95" rx="32" ry="26" fill="#fff"/></svg>');

/* ================= MENU LATERAL ================= */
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

/* ================= POP-UP DE SENHA ================= */
function fecharAoClicarFora(dialogo) {
    let comecouFora = false;
    const fora = (e) => {
        const r = dialogo.getBoundingClientRect();
        return e.target === dialogo && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
    };
    dialogo.addEventListener('pointerdown', (e) => { comecouFora = fora(e); });
    dialogo.addEventListener('click', (e) => { if (comecouFora && fora(e)) dialogo.close(); comecouFora = false; });
}

fecharAoClicarFora($('modalSenha'));
$('modalSenha').querySelector('[data-fechar]').addEventListener('click', () => $('modalSenha').close());
// limpa os campos ao fechar, para a senha não ficar na página
$('modalSenha').addEventListener('close', () => { $('formSenha').reset(); $('erroSenha').textContent = ''; });

$('abrirSenha').addEventListener('click', () => { $('aviso').textContent = ''; $('modalSenha').showModal(); });

$('formSenha').addEventListener('submit', async (e) => {
    e.preventDefault();
    const botao = $('formSenha').querySelector('[type=submit]');
    if (botao.disabled) return;                      // evita envio duplo
    const senhaAtual = $('senhaAtual').value, novaSenha = $('novaSenha').value;
    const erro = (t) => { $('erroSenha').textContent = t; };

    if (!novaSenha.trim()) return erro('A senha não pode ter só espaços.');
    if (novaSenha !== $('repetirSenha').value) return erro('As senhas novas não são iguais.');
    if (novaSenha === senhaAtual) return erro('A nova senha precisa ser diferente da atual.');

    botao.disabled = true; erro('');
    try {
        await alterarMinhaSenha(senhaAtual, novaSenha);   // a senha nunca é guardada no navegador
        $('modalSenha').close();
        $('aviso').textContent = 'Senha alterada.';
    } catch (falha) {
        erro(falha.message);
    } finally {
        botao.disabled = false;
    }
});

/* ================= SAIR DA CONTA ================= */
$('sair').addEventListener('click', async () => {
    const ok = await confirmar({
        titulo: 'Sair da conta', texto: 'Você precisará entrar novamente para acessar o painel.',
        rotuloConfirmar: 'Sair',
    });
    if (ok) await sair();
});

/* ================= PREFERÊNCIAS (só neste aparelho; utils.js) ================= */
const CAMPOS = [['prefLembrete', 'lembreteHoras'], ['prefOrdem', 'ordem'], ['prefEncerrados', 'mostrarEncerrados']];

function preencherPreferencias() {
    const p = lerPreferencias();
    CAMPOS.forEach(([id, chave]) => {
        const campo = $(id);
        if (campo.type === 'checkbox') campo.checked = p[chave]; else campo.value = String(p[chave]);
    });
}
CAMPOS.forEach(([id, chave]) => {
    $(id).addEventListener('change', (e) => {
        const campo = e.target;
        let valor = campo.type === 'checkbox' ? campo.checked : campo.value;
        if (chave === 'lembreteHoras') valor = Number(valor);
        if (salvarJSON('preferencias', { ...lerPreferencias(), [chave]: valor })) {
            $('avisoPreferencias').textContent = 'Preferência salva.';
        } else {
            preencherPreferencias();
            $('avisoPreferencias').textContent = 'Não foi possível salvar a preferência.';
        }
    });
});
preencherPreferencias();
window.addEventListener('pageshow', preencherPreferencias);

/* ================= ARQUIVOS PARA BAIXAR ================= */
function baixarArquivo(nome, conteudo, tipo) {
    const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
    const link = document.createElement('a');
    link.href = url; link.download = nome;
    document.body.append(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const doisDigitos = (n) => String(n).padStart(2, '0');
function textoICS(texto) {
    return String(texto || '')
        .replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r\n|\r|\n/g, '\\n');
}
// linhas de no máximo 75 bytes; a continuação começa com espaço
function quebrarLinha(linha) {
    const cod = new TextEncoder();
    let saida = '', tamanho = 0;
    for (const letra of linha) {
        const bytes = cod.encode(letra).length;
        if (tamanho + bytes > 75) { saida += '\r\n '; tamanho = 1; }
        saida += letra; tamanho += bytes;
    }
    return saida;
}
const dataLocalICS = (d) => `${d.getFullYear()}${doisDigitos(d.getMonth() + 1)}${doisDigitos(d.getDate())}T${doisDigitos(d.getHours())}${doisDigitos(d.getMinutes())}00`;

/* ================= INÍCIO ================= */
const ctx = await carregarContexto();
if (ctx) {
    let membros = [], cargos = [], eventos = [];
    try {
        [membros, cargos, eventos] = await Promise.all([
            listarMembros(ctx.idInstituicao), listarCargos(ctx.idInstituicao), listarEventos(ctx.idInstituicao),
        ]);
    } catch (e) { $('aviso').textContent = e.message; }

    const eu = membros.find((m) => m.id_membro === ctx.atual.id_membro);
    const cargo = cargos.find((c) => c.id_cargo === ctx.atual.id_cargo) ?? ctx.atual.cargo;
    const admin = ctx.nivel === 'administrativo';          // só visual; quem protege é o banco

    $('verNome').textContent = eu?.usuario?.nome || ctx.perfil.nome || '';
    $('verRegistro').textContent = eu?.rm || '';
    $('separadorRm').hidden = !eu?.rm;
    $('verCargo').textContent = cargo?.nome || '';
    $('verEmail').textContent = eu?.usuario?.email || ctx.user.email || '';
    $('seloAdm').hidden = !admin;
    $('blocoAdm').hidden = !admin;
    const foto = $('verFoto');
    foto.addEventListener('error', () => { if (foto.src !== FOTO_PADRAO) foto.src = FOTO_PADRAO; });
    foto.src = (ctx.perfil.avatar_url && urlSegura(ctx.perfil.avatar_url)) || FOTO_PADRAO;

    $('exportarCalendario').addEventListener('click', () => {
        const validos = eventos.filter((ev) => !isNaN(new Date(ev.inicio)));
        if (!validos.length) { $('avisoCalendario').textContent = 'Não há eventos para exportar.'; return; }
        const carimbo = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
        const linhas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Enhydra//PT-BR'];
        validos.forEach((ev) => linhas.push(
            'BEGIN:VEVENT', `UID:${ev.id_evento}@enhydra`, `DTSTAMP:${carimbo}`,
            `DTSTART:${dataLocalICS(new Date(ev.inicio))}`,
            `SUMMARY:${textoICS(ev.nome)}`, `DESCRIPTION:${textoICS(ev.descricao)}`, 'END:VEVENT'));
        linhas.push('END:VCALENDAR');
        baixarArquivo('eventos.ics', linhas.map(quebrarLinha).join('\r\n') + '\r\n', 'text/calendar;charset=utf-8');
        $('avisoCalendario').textContent = validos.length + (validos.length === 1 ? ' evento no arquivo.' : ' eventos no arquivo.');
    });

    $('baixarDados').addEventListener('click', () => {
        // só os dados da própria pessoa (os de outros usuários ficam de fora)
        const dados = {
            perfil: {
                nome: eu?.usuario?.nome ?? null, email: eu?.usuario?.email ?? null, registro: eu?.rm ?? null,
                cargo: cargo?.nome ?? null, instituicao: ctx.atual.instituicao?.nome ?? null,
            },
            eventos_criados: eventos.filter((e) => e.id_criador === ctx.atual.id_membro).map((e) => ({
                titulo: e.nome, subtitulo: e.subtitulo, descricao: e.descricao, lembrete: e.lembrete, inicio: e.inicio,
            })),
            preferencias_deste_aparelho: lerPreferencias(),
        };
        baixarArquivo('meus-dados.json', JSON.stringify(dados, null, 2), 'application/json');
        $('avisoPrivacidade').textContent = 'Arquivo gerado.';
    });
}
