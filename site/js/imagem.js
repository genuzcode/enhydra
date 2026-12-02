// Prepara uma imagem escolhida pela pessoa: confere o tipo, reduz e devolve um Blob JPEG.
const TIPOS = ['image/jpeg', 'image/png', 'image/webp'];

export function lerImagemComoBlob(arquivo, max = 400) {
    return new Promise((resolve, reject) => {
        if (!TIPOS.includes(arquivo.type)) {
            return reject(new Error('Use uma imagem JPEG, PNG ou WebP.'));
        }
        const url = URL.createObjectURL(arquivo);
        const img = new Image();
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Não foi possível ler a imagem.')); };
        img.onload = () => {
            URL.revokeObjectURL(url);
            if (!img.width || !img.height) return reject(new Error('Não foi possível ler a imagem.'));
            const escala = Math.min(1, max / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(img.width * escala));
            canvas.height = Math.max(1, Math.round(img.height * escala));
            const c = canvas.getContext('2d');
            c.fillStyle = '#fff';
            c.fillRect(0, 0, canvas.width, canvas.height);
            c.drawImage(img, 0, 0, canvas.width, canvas.height);
            canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Não foi possível processar a imagem.'))),
                'image/jpeg', 0.85);
        };
        img.src = url;
    });
}
