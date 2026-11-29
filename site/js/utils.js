// Funções compartilhadas entre as páginas
const $ = id => document.getElementById(id);

const NOME_USUARIO = "Thiago Rafael Fofolindo";

function lerJSON(chave, padrao) {
  try {
    const valor = JSON.parse(localStorage.getItem(chave));
    return valor ?? padrao;
  } catch {
    return padrao;
  }
}

function salvarJSON(chave, valor) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor));
    return true;
  } catch {
    return false;
  }
}

function lerImagem(arquivo, max = 800) {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onerror = reject;
    leitor.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        if (!img.width || !img.height) return reject(new Error("Imagem sem dimensões"));
        const escala = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(img.width * escala));
        canvas.height = Math.max(1, Math.round(img.height * escala));
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL("image/jpeg", 0.8));
      };
      img.src = leitor.result;
    };
    leitor.readAsDataURL(arquivo);
  });
}

function formatarDataHora(valor) {
  if (!valor) return "";
  const d = new Date(valor);
  if (isNaN(d)) return valor;
  return d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

// Foto do usuário na nav bar 
const navFoto = $("navFoto");
if (navFoto && $("menuBotao")) {
  const reserva = "data:image/svg+xml;utf8," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#c8c8d4"/><circle cx="50" cy="38" r="18" fill="#fff"/><ellipse cx="50" cy="95" rx="32" ry="26" fill="#fff"/></svg>');
  navFoto.addEventListener("error", () => { if (navFoto.src !== reserva) navFoto.src = reserva; });
  const foto = lerJSON("perfilUsuario", {}).foto;
  if (foto) navFoto.src = foto;
  else if (navFoto.complete && !navFoto.naturalWidth) navFoto.src = reserva;
}

/* ================= PREFERÊNCIAS (tela de Configurações) ================= */
const PREFERENCIAS_PADRAO = {
  ordem: "proximos",        // proximos | distantes | recentes
  mostrarEncerrados: true,
  lembreteHoras: 0          // 0 = desligado
};

function lerPreferencias() {
  return { ...PREFERENCIAS_PADRAO, ...lerJSON("preferencias", {}) };
}

// estilo do aviso do Início, sem precisar mudar o CSS da página
const estiloLembrete = document.createElement("style");
estiloLembrete.textContent = `
  /* aviso de eventos próximos no Início */
  .lembrete-inicio {
    margin-bottom: 20px;
    padding: 14px 18px;
    background: var(--card);
    border: 1px solid var(--card-border);
    border-left: 4px solid var(--accent);
    border-radius: var(--radius);
    overflow-wrap: anywhere;
  }
  .lembrete-inicio ul { margin-top: 6px; list-style: none; }
`;
document.head.append(estiloLembrete);