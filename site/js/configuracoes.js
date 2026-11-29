const FOTO_PADRAO = "data:image/svg+xml;utf8," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#c8c8d4"/><circle cx="50" cy="38" r="18" fill="#fff"/><ellipse cx="50" cy="95" rx="32" ry="26" fill="#fff"/></svg>');

/* ================= DADOS DO USUÁRIO ================= */
let usuario = {};

function mostrarUsuario(dados) {
  usuario = { ...usuario, ...dados };
  $("verNome").textContent = usuario.nome || "";
  $("verRegistro").textContent = usuario.registro || "";
  $("verCargo").textContent = usuario.cargo || "";
  $("verEmail").textContent = usuario.email || "";
  $("seloAdm").hidden = !usuario.admin; // só visual: não dá permissão
  $("blocoAdm").hidden = !usuario.admin;
  $("verFoto").src = usuario.foto || FOTO_PADRAO;
  $("navFoto").src = usuario.foto || FOTO_PADRAO;
}

$("verFoto").addEventListener("error", () => { $("verFoto").src = FOTO_PADRAO; });

// Cargo, e-mail e foto são os mesmos salvos pela página de perfil.
// registro e admin são EXEMPLOS até o back-end chamar mostrarUsuario().
mostrarUsuario({
  nome: NOME_USUARIO,
  registro: "XXXXX",
  admin: true,
  cargo: "Coordenador",
  email: "miserinha@gmail.com",
  foto: "outras/foto-teste.jpg",
  ...lerJSON("perfilUsuario", {})
});

/* ================= POP-UPS ================= */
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

[["modalSenha", "formSenha", "erroSenha"], ["modalEmail", "formEmail", "erroEmail"]]
  .forEach(([modal, form, erro]) => {
    fecharAoClicarFora($(modal));
    $(modal).querySelector("[data-fechar]").addEventListener("click", () => $(modal).close());
    // limpa os campos ao fechar, para a senha não ficar na página
    $(modal).addEventListener("close", () => { $(form).reset(); $(erro).textContent = ""; });
  });

$("abrirSenha").addEventListener("click", () => {
  $("aviso").textContent = "";
  $("modalSenha").showModal();
});

$("abrirEmail").addEventListener("click", () => {
  $("aviso").textContent = "";
  $("novoEmail").value = usuario.email || "";
  $("modalEmail").showModal();
});

// evita envio duplo enquanto espera o servidor
async function enviar(form, erro, mensagemFalha, acao) {
  const botao = $(form).querySelector("[type=submit]");
  if (botao.disabled) return;
  botao.disabled = true;
  $(erro).textContent = "";
  try {
    await acao();
  } catch (falha) {
    console.error(falha);
    $(erro).textContent = mensagemFalha;
  } finally {
    botao.disabled = false;
  }
}

/* ----- Senha: NUNCA é salva no navegador ----- */
$("formSenha").addEventListener("submit", e => {
  e.preventDefault();
  const senhaAtual = $("senhaAtual").value;
  const novaSenha = $("novaSenha").value;

  if (!novaSenha.trim()) {
    $("erroSenha").textContent = "A senha não pode ter só espaços.";
    return;
  }
  if (novaSenha !== $("repetirSenha").value) {
    $("erroSenha").textContent = "As senhas novas não são iguais.";
    return;
  }
  if (!window.alterarSenhaNoBanco) {
    $("erroSenha").textContent = "A senha não foi alterada: o login ainda não está conectado.";
    return;
  }

  enviar("formSenha", "erroSenha", "Não foi possível alterar a senha.", async () => {
    await window.alterarSenhaNoBanco({ senhaAtual, novaSenha });
    $("modalSenha").close();
    $("aviso").textContent = "Senha alterada.";
  });
});

/* ----- E-mail ----- */
$("formEmail").addEventListener("submit", e => {
  e.preventDefault();
  const email = $("novoEmail").value.trim();

  enviar("formEmail", "erroEmail", "Não foi possível alterar o e-mail.", async () => {
    let resposta;
    if (window.alterarEmailNoBanco) {
      resposta = await window.alterarEmailNoBanco({ email });
    } else if (!salvarJSON("perfilUsuario", { ...lerJSON("perfilUsuario", {}), email })) {
      throw new Error("Falha ao gravar no localStorage");
    }
    $("modalEmail").close();
    if (resposta?.pendente) {
      $("aviso").textContent = "Confirme o novo e-mail para concluir a alteração.";
    } else {
      mostrarUsuario({ email });
      $("aviso").textContent = "E-mail alterado.";
    }
  });
});

/* ================= PREFERÊNCIAS ================= */
// [id do campo, nome da preferência]
const CAMPOS = [
  ["prefLembrete", "lembreteHoras"],
  ["prefOrdem", "ordem"],
  ["prefEncerrados", "mostrarEncerrados"]
];

function preencherPreferencias() {
  const p = lerPreferencias();
  CAMPOS.forEach(([id, chave]) => {
    const campo = $(id);
    if (campo.type === "checkbox") campo.checked = p[chave];
    else campo.value = String(p[chave]);
  });
}

CAMPOS.forEach(([id, chave]) => {
  $(id).addEventListener("change", e => {
    const campo = e.target;
    let valor = campo.type === "checkbox" ? campo.checked : campo.value;
    if (chave === "lembreteHoras") valor = Number(valor);

    if (salvarJSON("preferencias", { ...lerPreferencias(), [chave]: valor })) {
      $("avisoPreferencias").textContent = "Preferência salva.";
    } else {
      preencherPreferencias(); // volta ao que está salvo de verdade
      $("avisoPreferencias").textContent = "Não foi possível salvar a preferência.";
    }
  });
});

preencherPreferencias();
window.addEventListener("pageshow", preencherPreferencias);

/* ================= ARQUIVOS PARA BAIXAR ================= */
function baixarArquivo(nome, conteudo, tipo) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ----- Calendário (.ics) ----- */
const doisDigitos = n => String(n).padStart(2, "0");

function textoICS(texto) {
  return String(texto || "")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n");
}

// o formato pede linhas de no máximo 75 bytes; a continuação começa com espaço
function quebrarLinha(linha) {
  const codificador = new TextEncoder();
  let saida = "", tamanho = 0;
  for (const letra of linha) {
    const bytes = codificador.encode(letra).length;
    if (tamanho + bytes > 75) {
      saida += "\r\n ";
      tamanho = 1;
    }
    saida += letra;
    tamanho += bytes;
  }
  return saida;
}

function dataLocalICS(d) {
  return "" + d.getFullYear() + doisDigitos(d.getMonth() + 1) + doisDigitos(d.getDate()) +
    "T" + doisDigitos(d.getHours()) + doisDigitos(d.getMinutes()) + "00";
}

$("exportarCalendario").addEventListener("click", () => {
  const validos = lerJSON("eventos", []).filter(ev => !isNaN(new Date(ev.inicio)));
  if (!validos.length) {
    $("avisoCalendario").textContent = "Não há eventos para exportar.";
    return;
  }

  const carimbo = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  const linhas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Site de eventos//PT-BR"];
  validos.forEach(ev => {
    linhas.push(
      "BEGIN:VEVENT",
      "UID:" + ev.id + "@eventos.local",
      "DTSTAMP:" + carimbo,
      "DTSTART:" + dataLocalICS(new Date(ev.inicio)),
      "SUMMARY:" + textoICS(ev.titulo),
      "DESCRIPTION:" + textoICS(ev.descricao),
      "END:VEVENT"
    );
  });
  linhas.push("END:VCALENDAR");

  baixarArquivo("eventos.ics", linhas.map(quebrarLinha).join("\r\n") + "\r\n", "text/calendar;charset=utf-8");
  $("avisoCalendario").textContent =
    validos.length + (validos.length === 1 ? " evento no arquivo." : " eventos no arquivo.");
});

/* ----- Meus dados ----- */
$("baixarDados").addEventListener("click", () => {
  // a lista de administradores fica de fora: são dados de outras pessoas
  const dados = {
    perfil: lerJSON("perfilUsuario", {}),
    eventos: lerJSON("eventos", []),
    preferencias: lerPreferencias()
  };
  baixarArquivo("meus-dados.json", JSON.stringify(dados, null, 2), "application/json");
  $("avisoPrivacidade").textContent = "Arquivo gerado.";
});
