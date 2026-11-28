let capaBase64 = "";
let leituraAtual = 0; // descarta leituras de imagem que ficaram antigas

const form = $("form-evento");
const previa = $("previaCapa");
const botaoCriar = $("criar_evento");

// Prévia da imagem de capa
$("capa").addEventListener("change", async e => {
  const arquivo = e.target.files[0];
  if (!arquivo) return;
  const leitura = ++leituraAtual;
  botaoCriar.disabled = true; // evita salvar antes de a imagem ficar pronta
  try {
    const imagem = await lerImagem(arquivo);
    if (leitura !== leituraAtual) return;
    capaBase64 = imagem;
    previa.src = capaBase64;
    previa.hidden = false;
  } catch {
    if (leitura !== leituraAtual) return;
    alert("Não foi possível ler a imagem selecionada.");
    e.target.value = "";
  } finally {
    if (leitura === leituraAtual) botaoCriar.disabled = false;
  }
});

// Salvar evento
form.addEventListener("submit", e => {
  e.preventDefault();

  const dados = new FormData(form);
  const evento = {
    id: Date.now().toString(),
    titulo: dados.get("titulo").trim(),
    subtitulo: dados.get("subtitulo").trim(),
    inicio: dados.get("inicio"),
    descricao: dados.get("descricao").trim(),
    lembrete: dados.get("lembrete").trim(),
    capa: capaBase64,
    criador: NOME_USUARIO
  };

  // "required" aceita só espaços, então confere depois do trim
  if (!evento.titulo || !evento.descricao) {
    alert("Preencha o título e a descrição.");
    return;
  }

  const eventos = lerJSON("eventos", []);
  eventos.push(evento);

  if (!salvarJSON("eventos", eventos)) {
    alert("Não foi possível salvar: a imagem de capa é muito grande. Tente uma menor.");
    return;
  }

  window.location.href = "eventos.html";
});

// Cancelar: limpa a prévia
form.addEventListener("reset", () => {
  leituraAtual++;
  botaoCriar.disabled = false;
  capaBase64 = "";
  previa.hidden = true;
  previa.removeAttribute("src");
});2