// Gera build/icon.ico (16 a 256 px) e build/icon.png (512 px) sem dependências:
// quadrado azul com cantos arredondados e um mini quadro kanban (três colunas de cartões brancos).
// Uso: node scripts/gerar-icone.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const AZUL = [14, 165, 233]; // sky-500
const AZUL_ESCURO = [3, 105, 161]; // sky-700 (degradê de baixo)
const BRANCO = [255, 255, 255];
const VERDE = [167, 243, 208]; // emerald-200: o cartão "feito"

/** dentro de um retângulo com cantos arredondados (coordenadas de 0 a 1) */
function dentroRet(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.min(Math.max(x, x0 + r), x1 - r);
  const cy = Math.min(Math.max(y, y0 + r), y1 - r);
  return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
}

// cartões: [x0, x1, y0, y1, cor]
const CARTOES = [
  [0.17, 0.37, 0.2, 0.38, BRANCO],
  [0.17, 0.37, 0.44, 0.62, BRANCO],
  [0.17, 0.37, 0.68, 0.82, BRANCO],
  [0.4, 0.6, 0.2, 0.38, BRANCO],
  [0.4, 0.6, 0.44, 0.58, BRANCO],
  [0.63, 0.83, 0.2, 0.38, VERDE],
];

function cor(x, y) {
  if (!dentroRet(x, y, 0.03, 0.03, 0.97, 0.97, 0.2)) return null;
  for (const [x0, x1, y0, y1, c] of CARTOES) if (dentroRet(x, y, x0, y0, x1, y1, 0.035)) return c;
  const t = y; // degradê vertical
  return AZUL.map((c, i) => Math.round(c * (1 - t) + AZUL_ESCURO[i] * t));
}
function desenhar(n) {
  const px = Buffer.alloc(n * n * 4);
  const ss = 4; // supersampling para bordas suaves
  for (let py = 0; py < n; py++) {
    for (let pxl = 0; pxl < n; pxl++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < ss; sy++) {
        for (let sx = 0; sx < ss; sx++) {
          const c = cor((pxl + (sx + 0.5) / ss) / n, (py + (sy + 0.5) / ss) / n);
          if (c) {
            r += c[0];
            g += c[1];
            b += c[2];
            a++;
          }
        }
      }
      const i = (py * n + pxl) * 4;
      if (a) {
        px[i] = Math.round(r / a);
        px[i + 1] = Math.round(g / a);
        px[i + 2] = Math.round(b / a);
        px[i + 3] = Math.round((a / (ss * ss)) * 255);
      }
    }
  }
  return px;
}

const TABELA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = TABELA_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function bloco(tipo, dados) {
  const tam = Buffer.alloc(4);
  tam.writeUInt32BE(dados.length);
  const td = Buffer.concat([Buffer.from(tipo, 'ascii'), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td));
  return Buffer.concat([tam, td, crc]);
}

function png(n) {
  const rgba = desenhar(n);
  const linhas = Buffer.alloc(n * (n * 4 + 1));
  for (let y = 0; y < n; y++) rgba.copy(linhas, y * (n * 4 + 1) + 1, y * n * 4, (y + 1) * n * 4);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(n, 0);
  ihdr.writeUInt32BE(n, 4);
  ihdr[8] = 8; // bits
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco('IHDR', ihdr),
    bloco('IDAT', deflateSync(linhas, { level: 9 })),
    bloco('IEND', Buffer.alloc(0)),
  ]);
}

function ico(tamanhos) {
  const imagens = tamanhos.map(png);
  const cab = Buffer.alloc(6);
  cab.writeUInt16LE(0, 0);
  cab.writeUInt16LE(1, 2); // ícone
  cab.writeUInt16LE(imagens.length, 4);
  let deslocamento = 6 + 16 * imagens.length;
  const entradas = imagens.map((img, i) => {
    const e = Buffer.alloc(16);
    const n = tamanhos[i];
    e[0] = n >= 256 ? 0 : n;
    e[1] = n >= 256 ? 0 : n;
    e.writeUInt16LE(1, 4); // planos
    e.writeUInt16LE(32, 6); // bits por pixel
    e.writeUInt32LE(img.length, 8);
    e.writeUInt32LE(deslocamento, 12);
    deslocamento += img.length;
    return e;
  });
  return Buffer.concat([cab, ...entradas, ...imagens]);
}

mkdirSync('build', { recursive: true });
writeFileSync('build/icon.ico', ico([16, 24, 32, 48, 64, 128, 256]));
writeFileSync('build/icon.png', png(512));
console.log('build/icon.ico e build/icon.png gerados');
