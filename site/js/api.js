// Acesso aos dados. A segurança de verdade está no banco (RLS e funções SQL);
// aqui só organizamos as chamadas e traduzimos os erros.
import { sb } from './supabase.js';

// ---------------------------------------------------------------------
// Erros
// ---------------------------------------------------------------------

export function traduzirErro(error) {
    if (!error) return '';
    // P0001 = "raise exception" escrita por nós no SQL, já está em português
    if (error.code === 'P0001') return error.message;
    if (error.code === '42501') return 'Você não tem permissão para esta ação.';
    if (error.code === '23505') return 'Já existe um registro igual a este.';
    if (error.code === '23503') return 'Este registro está ligado a outro e não pode ser alterado assim.';
    if (error.code === '23514') return 'Algum valor informado não é válido.';
    if (error.status === 401 || error.code === 'PGRST301') return 'Sua sessão expirou. Entre novamente.';
    return 'Não foi possível concluir. Tente novamente.';
}

// Espera a resposta, devolve os dados ou lança um Error com texto para a tela.
async function exec(promessa) {
    const { data, error } = await promessa;
    if (error) {
        console.error('[supabase]', error.code, error.message); // só para depurar
        throw new Error(traduzirErro(error));
    }
    return data;
}

// Escritas bloqueadas pelo RLS não dão erro: simplesmente afetam 0 linhas.
function exigirLinhas(linhas, mensagem) {
    if (!linhas || linhas.length === 0) throw new Error(mensagem);
    return linhas;
}

// ---------------------------------------------------------------------
// Datas (o banco guarda em UTC; a tela mostra em horário de Brasília)
// ---------------------------------------------------------------------

// valor de <input type="datetime-local"> ("2026-12-01T14:00") -> ISO em UTC
export const dataLocalParaISO = (valor) => (valor ? new Date(valor).toISOString() : null);

export const formatarDataHora = (iso) =>
    new Date(iso).toLocaleString('pt-BR', {
        timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short',
    });

// ---------------------------------------------------------------------
// ALUNOS (sem login): tudo passa pelas funções públicas, pelo código da escola
// ---------------------------------------------------------------------

export const turmasDoCodigo = (codigo) =>
    exec(sb.rpc('turmas_por_codigo', { p_codigo: codigo.trim() }));

export const eventosDoCodigo = (codigo, idTurma = null) =>
    exec(sb.rpc('eventos_por_codigo', { p_codigo: codigo.trim(), p_id_turma: idTurma }));

export async function perfilDoCodigo(codigo, idMembro) {
    const linhas = await exec(sb.rpc('perfil_por_codigo', { p_codigo: codigo.trim(), p_id_membro: idMembro }));
    return linhas[0] ?? null;
}

// Devolve { nome, codigo_instituicao } ou null (código inexistente ou escola inativa).
export async function instituicaoDoCodigo(codigo) {
    const linhas = await exec(sb.rpc('instituicao_por_codigo', { p_codigo: codigo.trim() }));
    return linhas[0] ?? null;
}

export const eventosDoMembro = (codigo, idMembro) =>
    exec(sb.rpc('eventos_do_membro', { p_codigo: codigo.trim(), p_id_membro: idMembro }));

// ---------------------------------------------------------------------
// LOGADOS: leitura
// ---------------------------------------------------------------------

// Escolas em que a pessoa logada é membro, com o cargo e o nível em cada uma.
export async function meusVinculos() {
    const { data: { user } } = await sb.auth.getUser();
    const membros = await exec(
        sb.from('membro').select('id_membro, id_instituicao, id_cargo, id_turma').eq('id_usuario', user.id)
    );
    if (!membros.length) return [];

    const idsInst = [...new Set(membros.map((m) => m.id_instituicao))];
    const idsCargo = [...new Set(membros.map((m) => m.id_cargo))];
    const [insts, cargos] = await Promise.all([
        exec(sb.from('instituicao').select('id_instituicao, nome, codigo_instituicao, ativo').in('id_instituicao', idsInst)),
        exec(sb.from('cargo').select('id_cargo, nome, nivel').in('id_cargo', idsCargo)),
    ]);

    return membros.map((m) => ({
        ...m,
        instituicao: insts.find((i) => i.id_instituicao === m.id_instituicao) ?? null,
        cargo: cargos.find((c) => c.id_cargo === m.id_cargo) ?? null,
    }));
}

export const listarCargos = (idInstituicao) =>
    exec(sb.from('cargo').select('id_cargo, nome, nivel').eq('id_instituicao', idInstituicao).order('nome'));

export const listarTipos = () =>
    exec(sb.from('tipo').select('id_tipo, nome').order('nome'));

// Turmas com o nome pronto ("1º Química"). Sem `ano`, traz todos os anos.
export async function listarTurmas(idInstituicao, ano = null) {
    let consulta = sb.from('turma').select('id_turma, id_serie, id_curso, ano_letivo').eq('id_instituicao', idInstituicao);
    if (ano) consulta = consulta.eq('ano_letivo', ano);

    const [turmas, series, cursos] = await Promise.all([
        exec(consulta),
        exec(sb.from('serie').select('id_serie, nome')),
        exec(sb.from('curso').select('id_curso, nome')),
    ]);

    return turmas
        .map((t) => {
            const serie = series.find((s) => s.id_serie === t.id_serie)?.nome ?? '?';
            const curso = cursos.find((c) => c.id_curso === t.id_curso)?.nome ?? '?';
            return { ...t, serie, curso, nome: `${serie} ${curso}` };
        })
        .sort((a, b) => b.ano_letivo - a.ano_letivo || a.nome.localeCompare(b.nome, 'pt-BR'));
}

// Lista de usuários da escola (todos os membros veem, inclusive o RM).
export async function listarMembros(idInstituicao) {
    const membros = await exec(
        sb.from('membro').select('id_membro, id_usuario, id_cargo, id_turma, rm').eq('id_instituicao', idInstituicao)
    );
    if (!membros.length) return [];

    const usuarios = await exec(
        sb.from('usuario').select('id_usuario, nome, email, avatar_url').in('id_usuario', membros.map((m) => m.id_usuario))
    );
    return membros.map((m) => ({ ...m, usuario: usuarios.find((u) => u.id_usuario === m.id_usuario) ?? null }));
}

// Eventos da escola, cada um com a lista de turmas (vazia = escola toda).
export async function listarEventos(idInstituicao) {
    const [eventos, vinculos] = await Promise.all([
        exec(
            sb.from('evento_escopo')
              .select('id_evento, nome, subtitulo, descricao, lembrete, id_tipo, inicio, id_criador, para_toda_escola, capa_url')
              .eq('id_instituicao', idInstituicao)
              .order('inicio')
        ),
        exec(sb.from('evento_turma').select('id_evento, id_turma').eq('id_instituicao', idInstituicao)),
    ]);
    return eventos.map((e) => ({
        ...e,
        turmas: vinculos.filter((v) => v.id_evento === e.id_evento).map((v) => v.id_turma),
    }));
}

// ---------------------------------------------------------------------
// LOGADOS: eventos
// ---------------------------------------------------------------------

// e = { idInstituicao, idTipo, nome, subtitulo, descricao, lembrete, inicio, turmas: [ids] }
// inicio já em ISO (use dataLocalParaISO). Sem turmas = evento da escola toda.
export const criarEvento = (e) =>
    exec(sb.rpc('criar_evento', {
        p_id_instituicao: e.idInstituicao,
        p_id_tipo: e.idTipo,
        p_nome: e.nome.trim(),
        p_subtitulo: e.subtitulo?.trim() || null,
        p_descricao: e.descricao?.trim() || null,
        p_lembrete: e.lembrete?.trim() || null,
        p_inicio: e.inicio,
        p_turmas: e.turmas ?? [],
    }));

// campos permitidos: nome, subtitulo, descricao, lembrete, id_tipo, inicio, capa_url
export async function atualizarEvento(idEvento, campos) {
    const linhas = await exec(sb.from('evento').update(campos).eq('id_evento', idEvento).select('id_evento'));
    return exigirLinhas(linhas, 'Você só pode editar os eventos que criou.');
}

// Troca as turmas do evento por `novas` (lista de ids; vazia = escola toda).
// Primeiro ADICIONA as que faltam e só depois REMOVE as que sobram: se algo falhar no meio,
// o evento fica com turmas a mais, nunca com turmas a menos (sem turma = visível para a escola toda).
export async function trocarTurmasDoEvento(idEvento, idInstituicao, novas) {
    const linhas = await exec(sb.from('evento_turma').select('id_turma').eq('id_evento', idEvento));
    const atuais = new Set(linhas.map((l) => l.id_turma));
    const alvo = new Set(novas);
    const adicionar = [...alvo].filter((id) => !atuais.has(id));
    const remover = [...atuais].filter((id) => !alvo.has(id));

    if (adicionar.length) {
        await exec(sb.from('evento_turma').insert(
            adicionar.map((id_turma) => ({ id_evento: idEvento, id_turma, id_instituicao: idInstituicao }))
        ));
    }
    if (remover.length) {
        const apagadas = await exec(
            sb.from('evento_turma').delete().eq('id_evento', idEvento).in('id_turma', remover).select('id_turma')
        );
        if (apagadas.length < remover.length) throw new Error('Não foi possível atualizar as turmas do evento.');
    }
}

export async function apagarEvento(idEvento) {
    const antes = await exec(sb.from('evento').select('capa_url').eq('id_evento', idEvento));
    const linhas = await exec(sb.from('evento').delete().eq('id_evento', idEvento).select('id_evento'));
    exigirLinhas(linhas, 'Você só pode apagar os eventos que criou.');
    await apagarCapa(antes[0]?.capa_url);      // evento já apagado: o arquivo não pode ficar órfão
    return linhas;
}

// ---------------------------------------------------------------------
// Capa do evento (Supabase Storage, bucket "capas", pasta <id_instituicao>/)
// ---------------------------------------------------------------------
export async function enviarCapa(idInstituicao, blob) {
    const caminho = `${idInstituicao}/${crypto.randomUUID()}.jpg`;
    const { error } = await sb.storage.from('capas').upload(caminho, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
    if (error) {
        console.error('[storage]', error.message);
        throw new Error('Não foi possível enviar a imagem de capa. Tente novamente.');
    }
    return sb.storage.from('capas').getPublicUrl(caminho).data.publicUrl;
}

// Melhor esforço: se falhar, só sobra um arquivo solto (não quebra nada na tela).
export async function apagarCapa(url) {
    if (!url) return;
    const marca = '/capas/';
    const i = url.indexOf(marca);
    if (i < 0) return;
    const caminho = decodeURIComponent(url.slice(i + marca.length).split('?')[0]);
    const { error } = await sb.storage.from('capas').remove([caminho]);
    if (error) console.error('[storage]', error.message);
}

// ---------------------------------------------------------------------
// LOGADOS: administração (só administrativos; o banco confere)
// ---------------------------------------------------------------------

// Devolve 'adicionado' (já tinha conta) ou 'convidado' (vira membro no primeiro acesso).
export const adicionarMembro = ({ idInstituicao, email, nome, idCargo, idTurma = null, rm = null }) =>
    exec(sb.rpc('adicionar_membro', {
        p_id_instituicao: idInstituicao,
        p_email: email,
        p_nome: nome,
        p_id_cargo: idCargo,
        p_id_turma: idTurma,
        p_rm: rm?.toString().trim() || null,   // RM em branco vira null (o RM é único por escola)
    }));

export const removerMembro = (idMembro) => exec(sb.rpc('remover_membro', { p_id_membro: idMembro }));

// Só estas três colunas de "membro" podem ser alteradas.
export async function alterarMembro(idMembro, { idCargo, idTurma, rm }) {
    const campos = {};
    if (idCargo !== undefined) campos.id_cargo = idCargo;
    if (idTurma !== undefined) campos.id_turma = idTurma;
    if (rm !== undefined) campos.rm = rm?.toString().trim() || null;
    const linhas = await exec(sb.from('membro').update(campos).eq('id_membro', idMembro).select('id_membro'));
    return exigirLinhas(linhas, 'Apenas administrativos podem alterar membros.');
}

export const listarSeries = () => exec(sb.from('serie').select('id_serie, nome').order('nome'));
export const listarCursos = () => exec(sb.from('curso').select('id_curso, nome').order('nome'));

// Convites pendentes (só administrativos enxergam; o banco confere)
export const listarConvites = (idInstituicao) =>
    exec(sb.from('convite')
        .select('id_convite, email, nome, id_cargo, id_turma, rm, created_at')
        .eq('id_instituicao', idInstituicao)
        .order('created_at', { ascending: false }));

export async function cancelarConvite(idConvite) {
    const linhas = await exec(sb.from('convite').delete().eq('id_convite', idConvite).select('id_convite'));
    return exigirLinhas(linhas, 'Não foi possível cancelar o convite.');
}

// Quantos eventos estão ligados a uma turma (para avisar antes de apagá-la)
export async function eventosDaTurma(idTurma) {
    const { count, error } = await sb.from('evento_turma')
        .select('id_evento', { count: 'exact', head: true }).eq('id_turma', idTurma);
    if (error) {
        console.error('[supabase]', error.code, error.message);
        throw new Error(traduzirErro(error));
    }
    return count ?? 0;
}

export async function apagarTurma(idTurma) {
    const linhas = await exec(sb.from('turma').delete().eq('id_turma', idTurma).select('id_turma'));
    return exigirLinhas(linhas, 'Apenas administrativos podem apagar turmas.');
}

export const criarInstituicao = (nome, codigo) =>
    exec(sb.rpc('criar_instituicao', { p_nome: nome, p_codigo: codigo }));

export async function criarTurma(idInstituicao, idSerie, idCurso, anoLetivo) {
    await exec(sb.from('turma').insert({
        id_instituicao: idInstituicao, id_serie: idSerie, id_curso: idCurso, ano_letivo: anoLetivo,
    }));
}

export async function criarCargo(idInstituicao, nome, nivel) {
    await exec(sb.from('cargo').insert({ id_instituicao: idInstituicao, nome: nome.trim(), nivel }));
}

// O próprio usuário edita nome e foto (e-mail só pelo Auth).
export async function atualizarMeuPerfil({ nome, avatarUrl }) {
    const { data: { user } } = await sb.auth.getUser();
    const campos = {};
    if (nome !== undefined) campos.nome = nome.trim();
    if (avatarUrl !== undefined) campos.avatar_url = avatarUrl;
    const linhas = await exec(sb.from('usuario').update(campos).eq('id_usuario', user.id).select('id_usuario'));
    return exigirLinhas(linhas, 'Não foi possível salvar o perfil.');
}

// ---------------------------------------------------------------------
// Foto de perfil (Supabase Storage, bucket "avatares")
// Cada pessoa só mexe na própria pasta: avatares/<id_usuario>/avatar.jpg
// Devolve a URL pública (com ?v= para o navegador não mostrar a foto antiga).
// ---------------------------------------------------------------------
export async function enviarAvatar(blob) {
    const { data: { user } } = await sb.auth.getUser();
    const caminho = `${user.id}/avatar.jpg`;
    const { error } = await sb.storage.from('avatares').upload(caminho, blob, {
        upsert: true, contentType: 'image/jpeg', cacheControl: '3600',
    });
    if (error) {
        console.error('[storage]', error.message);
        throw new Error('Não foi possível enviar a foto. Tente novamente.');
    }
    const { data } = sb.storage.from('avatares').getPublicUrl(caminho);
    return `${data.publicUrl}?v=${Date.now()}`;
}

// ---------------------------------------------------------------------
// Senha: confere a atual (entrando de novo) e só então grava a nova.
// ---------------------------------------------------------------------
export async function alterarMinhaSenha(senhaAtual, novaSenha) {
    const { data: { user } } = await sb.auth.getUser();
    const { error: erroAtual } = await sb.auth.signInWithPassword({ email: user.email, password: senhaAtual });
    if (erroAtual) {
        if (erroAtual.status === 429) throw new Error('Muitas tentativas. Aguarde alguns minutos e tente de novo.');
        throw new Error('Senha atual incorreta.');
    }
    const { error } = await sb.auth.updateUser({ password: novaSenha });
    if (error) {
        console.error('[auth]', error.code, error.message);
        if (error.code === 'same_password') throw new Error('A nova senha precisa ser diferente da atual.');
        if (error.code === 'weak_password') throw new Error('Senha fraca. Use uma senha mais forte.');
        throw new Error('Não foi possível alterar a senha. Tente novamente.');
    }
}
