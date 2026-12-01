import { FormUtils } from './form-utils.js';
import { instituicaoDoCodigo } from './api.js';

// Página do calendário que o aluno vê. O código vai na URL (?codigo=...),
// assim o link pode ser guardado ou compartilhado.
const DESTINO = 'calendario.html';

// Só letras, números, hífen e sublinhado (evita colar texto estranho).
function validarCodigo(valor) {
    if (!valor) return { isValid: false, message: 'Digite o código da instituição' };
    if (!/^[\w-]{1,20}$/.test(valor)) {
        return { isValid: false, message: 'Use apenas letras, números e hífen' };
    }
    return { isValid: true };
}

class AlunoForm extends FormUtils.LoginFormBase {
    constructor() {
        super({ redirectDelay: 0, validators: { codigo: validarCodigo } });
    }

    decorate() {
        FormUtils.addEntranceAnimation(this.form.closest('.login-card'), 100);
    }

    // "Autenticar" aqui é só conferir se o código existe e a escola está liberada.
    async authenticate() {
        const codigo = document.getElementById('codigo').value.trim();
        const instituicao = await instituicaoDoCodigo(codigo);
        if (!instituicao) {
            throw new Error('Código não encontrado, ou a escola ainda não foi liberada.');
        }
        this.redirectTo = `${DESTINO}?codigo=${encodeURIComponent(codigo)}`;
    }
}

new AlunoForm();
