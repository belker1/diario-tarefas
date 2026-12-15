// Busca sem diferenciar maiúsculas nem acentos ("acao" acha "Ação").

const DIACRITICOS = /[̀-ͯ]/g;

/** Normaliza um caractere: sem acento e minúsculo. Mantém 1 caractere por caractere (para destacar o trecho). */
function normalizarChar(c: string): string {
  const n = c.normalize('NFD').replace(DIACRITICOS, '').toLowerCase();
  return n.length === 1 ? n : c.toLowerCase().slice(0, 1) || c;
}

export function normalizar(texto: string): string {
  return Array.from(texto, normalizarChar).join('');
}

/** Palavras da busca (todas precisam aparecer, em qualquer ordem). */
export function termos(busca: string): string[] {
  return normalizar(busca)
    .split(/\s+/)
    .filter((t) => t.length > 0);
}

export function contemTodos(texto: string, ts: string[]): boolean {
  const n = normalizar(texto);
  return ts.length > 0 && ts.every((t) => n.includes(t));
}

/** Pedaços do texto marcando onde cada termo aparece (para destacar na tela). */
export function destacar(texto: string, ts: string[]): { texto: string; achado: boolean }[] {
  const chars = Array.from(texto);
  const n = chars.map(normalizarChar).join('');
  const marcado = new Array<boolean>(chars.length).fill(false);
  for (const t of ts) {
    let i = n.indexOf(t);
    while (t && i >= 0) {
      for (let k = i; k < i + t.length; k++) marcado[k] = true;
      i = n.indexOf(t, i + t.length);
    }
  }
  const partes: { texto: string; achado: boolean }[] = [];
  chars.forEach((c, i) => {
    const ultima = partes[partes.length - 1];
    if (ultima && ultima.achado === marcado[i]) ultima.texto += c;
    else partes.push({ texto: c, achado: marcado[i] });
  });
  return partes;
}

/** Recorte de um texto longo em volta do primeiro termo encontrado. */
export function trecho(texto: string, ts: string[], raio = 60): string {
  const limpo = texto.replace(/\s+/g, ' ').trim();
  if (limpo.length <= raio * 2) return limpo;
  const n = normalizar(limpo);
  const pos = Math.max(0, Math.min(...ts.map((t) => n.indexOf(t)).filter((i) => i >= 0), limpo.length));
  const ini = Math.max(0, pos - raio);
  const fim = Math.min(limpo.length, pos + raio);
  return `${ini > 0 ? '…' : ''}${limpo.slice(ini, fim)}${fim < limpo.length ? '…' : ''}`;
}
