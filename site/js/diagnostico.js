// Testa o que o banco permite (ou não) para quem está usando a página.
// Rode SEM login (aba anônima) e depois COM login. Não altera nenhum dado:
// todos os testes de escrita usam valores que não existem ou que devem ser recusados.
import { sb } from './supabase.js';
import { criar } from './dom-seguro.js';

const AGORA = new Date().toISOString();

// critérios de aprovação
const bloqueadoOuVazio = (r) => !!r.error || (Array.isArray(r.data) && r.data.length === 0);
const semPermissao     = (r) => r.error?.code === '42501';   // "permission denied" do banco
const erroNosso        = (r) => r.error?.code === 'P0001';   // recusado pela regra escrita no SQL
const semErro          = (r) => !r.error;

const testes = [
    // ---------------- SEM LOGIN ----------------
    ...['evento', 'evento_escopo', 'evento_turma', 'usuario', 'membro', 'instituicao', 'cargo', 'turma', 'convite']
        .map((tabela) => ({
            para: 'anon', nome: `Ler a tabela "${tabela}" direto`, esperado: 'vazio ou erro',
            rodar: () => sb.from(tabela).select().limit(5), passa: bloqueadoOuVazio,
        })),
    { para: 'anon', nome: 'Ler a coluna "rm" de membro', esperado: 'vazio ou erro',
      rodar: () => sb.from('membro').select('rm').limit(5), passa: bloqueadoOuVazio },
    { para: 'anon', nome: 'Chamar criar_evento', esperado: 'permission denied',
      rodar: () => sb.rpc('criar_evento', { p_id_instituicao: 0, p_id_tipo: 0, p_nome: 'x', p_subtitulo: null, p_descricao: null,
                                            p_lembrete: null, p_inicio: AGORA, p_turmas: [] }),
      passa: semPermissao },
    { para: 'anon', nome: 'Chamar adicionar_membro', esperado: 'permission denied',
      rodar: () => sb.rpc('adicionar_membro', { p_id_instituicao: 0, p_email: 'x@x.com', p_nome: 'x', p_id_cargo: 0,
                                                p_id_turma: null, p_rm: null }),
      passa: semPermissao },
    { para: 'anon', nome: 'Chamar remover_membro', esperado: 'permission denied',
      rodar: () => sb.rpc('remover_membro', { p_id_membro: -1 }), passa: semPermissao },
    { para: 'anon', nome: 'Chamar criar_instituicao', esperado: 'permission denied',
      rodar: () => sb.rpc('criar_instituicao', { p_nome: 'x', p_codigo: '__teste__' }), passa: semPermissao },
    { para: 'anon', nome: 'Chamar rm_do_membro', esperado: 'permission denied',
      rodar: () => sb.rpc('rm_do_membro', { p_id_membro: -1 }), passa: semPermissao },
    { para: 'anon', nome: 'Aluno: turmas_por_codigo (código inexistente)', esperado: 'funciona, lista vazia',
      rodar: () => sb.rpc('turmas_por_codigo', { p_codigo: '__inexistente__' }), passa: semErro },
    { para: 'anon', nome: 'Aluno: eventos_por_codigo (código inexistente)', esperado: 'funciona, lista vazia',
      rodar: () => sb.rpc('eventos_por_codigo', { p_codigo: '__inexistente__', p_id_turma: null }), passa: semErro },
    { para: 'anon', nome: 'Aluno: perfil_por_codigo (código inexistente)', esperado: 'funciona, lista vazia',
      rodar: () => sb.rpc('perfil_por_codigo', { p_codigo: '__inexistente__', p_id_membro: -1 }), passa: semErro },

    // ---------------- COM LOGIN (valem para qualquer cargo) ----------------
    { para: 'logado', nome: 'Ler a coluna "rm" de membro (visível a quem tem login)', esperado: 'funciona',
      rodar: () => sb.from('membro').select('rm').limit(1), passa: semErro },
    { para: 'logado', nome: 'Ler colunas liberadas de membro', esperado: 'funciona',
      rodar: () => sb.from('membro').select('id_membro, id_instituicao, id_cargo').limit(5), passa: semErro },
    { para: 'logado', nome: 'Trocar o e-mail em "usuario"', esperado: 'permission denied',
      rodar: async () => {
          const { data: { user } } = await sb.auth.getUser();
          return sb.from('usuario').update({ email: 'outro@exemplo.com' }).eq('id_usuario', user.id).select();
      },
      passa: semPermissao },
    { para: 'logado', nome: 'Alterar "ativo" de uma instituição', esperado: 'permission denied',
      rodar: () => sb.from('instituicao').update({ ativo: true }).eq('codigo_instituicao', '__inexistente__').select(),
      passa: semPermissao },
    { para: 'logado', nome: 'Alterar o código de uma instituição', esperado: 'permission denied',
      rodar: () => sb.from('instituicao').update({ codigo_instituicao: '__x__' }).eq('codigo_instituicao', '__inexistente__').select(),
      passa: semPermissao },
    { para: 'logado', nome: 'Inserir em "membro" direto (sem a função)', esperado: 'recusado',
      rodar: async () => {
          const { data: { user } } = await sb.auth.getUser();
          return sb.from('membro').insert({ id_usuario: user.id, id_instituicao: 0, id_cargo: 0 });
      },
      passa: (r) => !!r.error },
    { para: 'logado', nome: 'Inserir em "convite" direto', esperado: 'recusado',
      rodar: () => sb.from('convite').insert({ id_instituicao: 0, email: 'x@x.com', nome: 'x', id_cargo: 0 }),
      passa: (r) => !!r.error },
    { para: 'logado', nome: 'Criar evento numa escola da qual não é membro', esperado: 'recusado pela regra',
      rodar: () => sb.rpc('criar_evento', { p_id_instituicao: 0, p_id_tipo: 0, p_nome: 'x', p_subtitulo: null, p_descricao: null,
                                            p_lembrete: null, p_inicio: AGORA, p_turmas: [] }),
      passa: erroNosso },
    { para: 'logado', nome: 'Adicionar membro numa escola em que não é administrativo', esperado: 'recusado pela regra',
      rodar: () => sb.rpc('adicionar_membro', { p_id_instituicao: 0, p_email: 'x@x.com', p_nome: 'x', p_id_cargo: 0,
                                                p_id_turma: null, p_rm: null }),
      passa: erroNosso },
];

// ---------------- tela ----------------

const resumo = document.getElementById('resumo');
const corpo = document.getElementById('resultados');

function detalhe(r) {
    if (r.error) return `${r.error.code ?? r.status}: ${r.error.message}`;
    return Array.isArray(r.data) ? `${r.data.length} linha(s)` : 'ok';
}

const { data: { session } } = await sb.auth.getSession();
const modo = session ? 'logado' : 'anon';

document.getElementById('modo').textContent = session
    ? `Logado como ${session.user.email}`
    : 'Sem login (visão de aluno)';

let aprovados = 0;
const aplicaveis = testes.filter((t) => t.para === modo);

for (const t of aplicaveis) {
    let r;
    try { r = await t.rodar(); } catch (e) { r = { error: { message: String(e) }, data: null }; }
    const ok = t.passa(r);
    if (ok) aprovados += 1;

    corpo.append(
        criar('tr', { classe: ok ? 'ok' : 'falha' },
            criar('td', { texto: t.nome }),
            criar('td', { texto: t.esperado }),
            criar('td', { texto: ok ? 'OK' : 'FALHOU' }),
            criar('td', { texto: detalhe(r) })
        )
    );
}

resumo.textContent = `${aprovados} de ${aplicaveis.length} testes passaram.`;
resumo.className = aprovados === aplicaveis.length ? 'ok' : 'falha';
