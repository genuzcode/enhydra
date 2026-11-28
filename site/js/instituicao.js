// Mostra o nome da instituição e a lista de administradores.
// admins: [{ nome, cargo, registro }]
let adminsAtuais = []; 

function mostrarInstituicao(nome, admins = []) {
  adminsAtuais = [...admins];
  $("nomeInstituicao").textContent = nome || "Instituição não encontrada";

  desenharTabela();
}

function desenharTabela() {
  const linhas = adminsAtuais.map(admin => {
    const tr = document.createElement("tr");
    [admin.nome, admin.cargo, admin.registro].forEach(valor => {
      const td = document.createElement("td");
      td.textContent = valor ?? ""; // textContent: dados do banco nunca viram HTML
      tr.append(td);
    });
    tr.append(criarCelulaExcluir(admin));
    return tr;
  });

  if (!linhas.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 3;
    td.className = "admins__aviso";
    td.textContent = "Nenhum administrador cadastrado.";
    const vazia = document.createElement("td");
    vazia.className = "admins__excluir";
    tr.append(td, vazia);
    linhas.push(tr);
  }

  $("listaAdmins").replaceChildren(...linhas);
}

function criarCelulaExcluir(admin) {
  const td = document.createElement("td");
  td.className = "admins__excluir";

  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = "admins__x";
  botao.setAttribute("aria-label", "Excluir administrador " + admin.nome);
  botao.title = "Excluir";
  botao.innerHTML =
    '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  botao.addEventListener("click", () => pedirConfirmacao(admin));

  td.append(botao);
  return td;
}

/* ================= POP-UPS ================= */
const modalAdmin = $("modalAdmin");
const formAdmin = $("formAdmin");
const modalExcluir = $("modalExcluir");
let ocupado = false;       // há uma gravação ou exclusão em andamento
let adminParaExcluir = null;

// fecha só se o clique começar E terminar fora da caixa (igual ao perfil)
function fecharAoClicarFora(dialogo) {
  let comecouFora = false;
  const fora = e => {
    const r = dialogo.getBoundingClientRect();
    return e.target === dialogo &&
      (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
  };
  dialogo.addEventListener("pointerdown", e => { comecouFora = fora(e); });
  dialogo.addEventListener("click", e => {
    if (comecouFora && fora(e)) dialogo.close();
    comecouFora = false;
  });
}
fecharAoClicarFora(modalAdmin);
fecharAoClicarFora(modalExcluir);

// com o back-end ligado, nada é gravado no localStorage
function usandoBanco() {
  return Boolean(window.salvarAdminNoBanco || window.excluirAdminNoBanco);
}

/* ----- Adicionar ----- */
$("abrirAdmin").addEventListener("click", () => modalAdmin.showModal());
$("cancelarAdmin").addEventListener("click", () => modalAdmin.close());
modalAdmin.addEventListener("close", () => formAdmin.reset()); // não deixa a senha no campo

formAdmin.addEventListener("submit", async e => {
  e.preventDefault();
  if (ocupado) return;

  const admin = {
    nome: $("adminNome").value.trim(),
    cargo: $("adminCargo").value.trim(),
    registro: $("adminRegistro").value.trim()
  };
  const login = $("adminLogin").value.trim();
  const senha = $("adminSenha").value; // senha não leva trim

  // "required" aceita só espaços, então confere depois do trim
  if (admin.nome.length < 2 || admin.cargo.length < 2 || !admin.registro ||
      login.length < 3 || !senha.trim()) {
    alert("Preencha todos os campos. Nome e cargo: mínimo de 2 caracteres; login: mínimo de 3.");
    return;
  }

  ocupado = true;
  $("salvarAdmin").disabled = true;
  try {
    if (usandoBanco()) {
      if (!window.salvarAdminNoBanco) throw new Error("salvarAdminNoBanco não definida");
      const criado = await window.salvarAdminNoBanco({ ...admin, login, senha });
      if (criado?.id !== undefined) admin.id = criado.id;
    } else if (!salvarJSON("admins", [...adminsAtuais, admin])) {
      // modo local: login e senha são descartados de propósito
      throw new Error("Falha ao gravar no localStorage");
    }
    adminsAtuais.push(admin);
    desenharTabela();
    modalAdmin.close();
  } catch (erro) {
    console.error(erro);
    alert("Não foi possível adicionar o administrador. Tente novamente.");
  } finally {
    ocupado = false;
    $("salvarAdmin").disabled = false;
  }
});

/* ----- Excluir ----- */
function pedirConfirmacao(admin) {
  if (ocupado) return;
  adminParaExcluir = admin;
  $("textoExcluir").textContent =
    admin.nome + " (" + admin.cargo + ", registro " + admin.registro + ") será removido da lista de administradores.";
  modalExcluir.showModal();
}

$("cancelarExcluir").addEventListener("click", () => modalExcluir.close());

$("confirmarExcluir").addEventListener("click", async () => {
  const alvo = adminParaExcluir;
  if (ocupado || !alvo) return;

  ocupado = true;
  $("confirmarExcluir").disabled = true;
  $("cancelarExcluir").disabled = true; 
  try {
    if (usandoBanco()) {
      if (!window.excluirAdminNoBanco) throw new Error("excluirAdminNoBanco não definida");
      await window.excluirAdminNoBanco(alvo);
    } else if (!salvarJSON("admins", adminsAtuais.filter(a => a !== alvo))) {
      throw new Error("Falha ao gravar no localStorage");
    }
    adminsAtuais = adminsAtuais.filter(a => a !== alvo);
    desenharTabela();
    modalExcluir.close();
  } catch (erro) {
    console.error(erro);
    alert("Não foi possível excluir o administrador. Tente novamente.");
  } finally {
    ocupado = false;
    $("confirmarExcluir").disabled = false;
    $("cancelarExcluir").disabled = false;
  }
});

/* ===== DADOS DE EXEMPLO (do protótipo) =====
   Enquanto não há banco, os admins adicionados ficam no localStorage.
   APAGAR este bloco quando o back-end chamar mostrarInstituicao()
   com os dados do banco. */
mostrarInstituicao("Etec de Mauá", lerJSON("admins", [
  { nome: "Thiago Nogueira", cargo: "Representante", registro: "XXXXX" },
  { nome: "Chuu Pereira",    cargo: "Grêmio",        registro: "XXXXX" },
  { nome: "Geraldo Caminho", cargo: "Docente",       registro: "XXXXX" },
  { nome: "Adriana Barboza", cargo: "Docente",       registro: "XXXXX" },
  { nome: "Luana Silva",     cargo: "Coordenador",   registro: "XXXXX" }
]));
