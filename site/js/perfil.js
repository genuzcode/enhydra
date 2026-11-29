const FOTO_PADRAO = "data:image/svg+xml;utf8," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#c8c8d4"/><circle cx="50" cy="38" r="18" fill="#fff"/><ellipse cx="50" cy="95" rx="32" ry="26" fill="#fff"/></svg>');

/* ================= PERFIL ================= */
let fotoNova = null;
let leituraFoto = 0; //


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

let perfil = {
  cargo: "Coordenador",
  email: "miserinha@gmail.com",
  foto: "outras/foto-teste.jpg",
  ...lerJSON("perfilUsuario", {})
};

function renderizarPerfil() {
  document.querySelectorAll(".verCargo").forEach(el => el.textContent = perfil.cargo);
  $("verEmail").textContent = perfil.email;
  $("verFoto").src = perfil.foto;
  $("navFoto").src = perfil.foto;
}

$("verFoto").addEventListener("error", () => { $("verFoto").src = FOTO_PADRAO; });
$("previaFoto").addEventListener("error", () => { $("previaFoto").src = FOTO_PADRAO; });

$("abrir").addEventListener("click", () => {
  $("cargo").value = perfil.cargo;
  $("email").value = perfil.email;
  $("previaFoto").src = perfil.foto;
  $("foto").value = "";
  fotoNova = null;
  leituraFoto++;
  $("form").querySelector("[type=submit]").disabled = false;
  $("modal").showModal();
});

$("cancelar").addEventListener("click", () => $("modal").close());

fecharAoClicarFora($("modal"));

$("foto").addEventListener("change", async e => {
  const arquivo = e.target.files[0];
  if (!arquivo) return;
  const leitura = ++leituraFoto;
  const salvar = $("form").querySelector("[type=submit]");
  salvar.disabled = true;
  try {
    const imagem = await lerImagem(arquivo, 400);
    if (leitura !== leituraFoto) return;
    fotoNova = imagem;
    $("previaFoto").src = fotoNova;
  } catch {
    if (leitura !== leituraFoto) return;
    alert("Não foi possível ler a imagem selecionada.");
    e.target.value = "";
  } finally {
    if (leitura === leituraFoto) salvar.disabled = false;
  }
});

$("form").addEventListener("submit", e => {
  e.preventDefault();
  const novo = {
    ...lerJSON("perfilUsuario", {}), // mantém os outros dados já salvos no perfil
    cargo: $("cargo").value.trim(),
    email: $("email").value.trim(),
    foto: fotoNova || perfil.foto
  };
  if (novo.cargo.length < 2) {
    alert("Informe o cargo.");
    return;
  }
  if (!salvarJSON("perfilUsuario", novo)) {
    alert("Foto muito grande para salvar. Tente uma menor.");
    return;
  }
  perfil = novo;
  renderizarPerfil();
  $("modal").close();
});

/* ================= EVENTOS ================= */
let eventos = lerJSON("eventos", []);
let eventoEditandoId = null;
let capaNovaEvento = null;
let leituraCapa = 0;

function criarElemento(tag, classe, texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

function renderizarEventos() {
  const lista = $("listaEventos");
  lista.replaceChildren();

  if (eventos.length === 0) {
    const vazio = criarElemento("li", "events__item");
    vazio.append(criarElemento("p", "events__meta", "Nenhum evento cadastrado."));
    lista.append(vazio);
    return;
  }

  eventos.forEach(ev => {
    const li = criarElemento("li", "events__item");
    li.dataset.id = ev.id;

    const info = criarElemento("div", "events__info");
    info.append(
      criarElemento("p", "events__title", ev.titulo),
      criarElemento("p", "events__meta", ev.criador || NOME_USUARIO),
      criarElemento("p", "events__dia", formatarDataHora(ev.inicio))
    );

    const botao = criarElemento("button", "events__edit", "Editar evento");
    botao.type = "button";
    botao.addEventListener("click", () => abrirEdicaoEvento(ev.id));

    li.append(criarElemento("span", "events__bar"), info, botao);
    lista.append(li);
  });
}

function abrirEdicaoEvento(id) {
  const ev = eventos.find(x => x.id === id);
  if (!ev) return;

  eventoEditandoId = id;
  capaNovaEvento = null;
  leituraCapa++;
  $("formEvento").querySelector("[type=submit]").disabled = false;

  $("eventoTitulo").value = ev.titulo || "";
  $("eventoSubtitulo").value = ev.subtitulo || "";
  $("eventoInicio").value = ev.inicio || "";
  $("eventoDescricao").value = ev.descricao || "";
  $("eventoLembrete").value = ev.lembrete || "";
  $("eventoCapa").value = "";

  const previa = $("previaCapaEvento");
  if (ev.capa) {
    previa.src = ev.capa;
    previa.hidden = false;
  } else {
    previa.hidden = true;
    previa.removeAttribute("src");
  }

  $("modalEvento").showModal();
}

$("eventoCapa").addEventListener("change", async e => {
  const arquivo = e.target.files[0];
  if (!arquivo) return;
  const leitura = ++leituraCapa;
  const salvar = $("formEvento").querySelector("[type=submit]");
  salvar.disabled = true;
  try {
    const imagem = await lerImagem(arquivo);
    if (leitura !== leituraCapa) return;
    capaNovaEvento = imagem;
    $("previaCapaEvento").src = capaNovaEvento;
    $("previaCapaEvento").hidden = false;
  } catch {
    if (leitura !== leituraCapa) return;
    alert("Não foi possível ler a imagem selecionada.");
    e.target.value = "";
  } finally {
    if (leitura === leituraCapa) salvar.disabled = false;
  }
});

$("cancelarEvento").addEventListener("click", () => $("modalEvento").close());

fecharAoClicarFora($("modalEvento"));

$("formEvento").addEventListener("submit", e => {
  e.preventDefault();
  const indice = eventos.findIndex(x => x.id === eventoEditandoId);
  if (indice === -1) return;

  const atualizado = {
    ...eventos[indice],
    titulo: $("eventoTitulo").value.trim(),
    subtitulo: $("eventoSubtitulo").value.trim(),
    inicio: $("eventoInicio").value,
    descricao: $("eventoDescricao").value.trim(),
    lembrete: $("eventoLembrete").value.trim(),
    capa: capaNovaEvento || eventos[indice].capa
  };

  if (atualizado.titulo.length < 2 || !atualizado.descricao) {
    alert("Preencha o título (mínimo de 2 caracteres) e a descrição.");
    return;
  }

  const copia = [...eventos];
  copia[indice] = atualizado;

  if (!salvarJSON("eventos", copia)) {
    alert("Imagem muito grande para salvar. Tente uma menor.");
    return;
  }

  eventos = copia;
  renderizarEventos();
  $("modalEvento").close();
});

/* ================= INICIO ================= */
renderizarPerfil();
renderizarEventos();