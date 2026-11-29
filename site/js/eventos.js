const eventos = lerJSON("eventos", []);

function criarElemento(tag, classe, texto) {
  const el = document.createElement(tag);
  if (classe) el.className = classe;
  if (texto !== undefined) el.textContent = texto;
  return el;
}

function eventoJaPassou(ev) {
  const d = new Date(ev.inicio);
  return !isNaN(d) && d < new Date();
}

function criarCard(ev) {
  const card = criarElemento("article", "evento");
  if (eventoJaPassou(ev)) card.classList.add("evento--passado");

  // Capa
  const capa = criarElemento("div", "evento__capa");
  if (ev.capa) {
    const img = document.createElement("img");
    img.src = ev.capa;
    img.alt = "Capa do evento " + ev.titulo;
    img.loading = "lazy";
    capa.append(img);
  } else {
    capa.classList.add("evento__capa--vazia");
    capa.append(criarElemento("span", "", "Sem imagem"));
  }
  if (eventoJaPassou(ev)) {
    capa.append(criarElemento("span", "evento__selo", "Encerrado"));
  }

  // Corpo
  const corpo = criarElemento("div", "evento__corpo");
  corpo.append(criarElemento("h2", "evento__titulo", ev.titulo));
  if (ev.subtitulo) corpo.append(criarElemento("p", "evento__subtitulo", ev.subtitulo));

  corpo.append(criarElemento("p", "evento__data", formatarDataHora(ev.inicio)));
  corpo.append(criarElemento("p", "evento__descricao", ev.descricao));

  if (ev.lembrete) {
    const lembrete = criarElemento("p", "evento__lembrete");
    lembrete.append(criarElemento("strong", "", "Lembrete: "), document.createTextNode(ev.lembrete));
    corpo.append(lembrete);
  }

  corpo.append(criarElemento("p", "evento__criador", "Criado por " + (ev.criador || NOME_USUARIO)));

  card.append(capa, corpo);
  return card;
}

function ordenar(lista, criterio) {
  const copia = [...lista];
  const tempo = ev => {
    const t = new Date(ev.inicio).getTime();
    return isNaN(t) ? 0 : t;
  };
  if (criterio === "distantes") copia.sort((a, b) => tempo(b) - tempo(a));
  else if (criterio === "recentes") copia.sort((a, b) => Number(b.id) - Number(a.id));
  else copia.sort((a, b) => tempo(a) - tempo(b));
  return copia;
}

// minúsculas e sem acentos: "reuniao" encontra "Reunião"
function normalizar(texto) {
  return (texto || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

const preferencias = lerPreferencias();
$("ordem").value = preferencias.ordem;

function renderizar() {
  // preferência "mostrar eventos encerrados"
  const disponiveis = preferencias.mostrarEncerrados
    ? eventos
    : eventos.filter(ev => !eventoJaPassou(ev));
  const ocultos = eventos.length - disponiveis.length;

  const termo = normalizar($("busca").value.trim());
  const filtrados = disponiveis.filter(ev =>
    normalizar(ev.titulo).includes(termo) ||
    normalizar(ev.descricao).includes(termo)
  );
  const lista = ordenar(filtrados, $("ordem").value);

  const container = $("listaEventos");
  container.replaceChildren(...lista.map(criarCard));

  $("vazio").hidden = lista.length > 0;
  // "Criar o primeiro evento" só faz sentido se não houver nenhum
  $("vazio").querySelector("a").hidden = eventos.length > 0;
  const contagem =
    eventos.length === 0 ? "" :
    lista.length === disponiveis.length
      ? lista.length + (lista.length === 1 ? " evento" : " eventos") + (ocultos ? "" : lista.length === 1 ? " cadastrado" : " cadastrados")
      : lista.length + " de " + disponiveis.length + " eventos";
  $("contador").textContent = contagem +
    (ocultos ? " · " + ocultos + (ocultos === 1 ? " encerrado oculto" : " encerrados ocultos") : "");
}

$("busca").addEventListener("input", renderizar);
$("ordem").addEventListener("change", renderizar);

renderizar();