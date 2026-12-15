import type { Cartao, Coluna, Posicao } from '@shared/tipos';

/** Ids dos cartões por coluna, na ordem em que aparecem. */
export type Listas = Record<number, number[]>;

export function listasDe(colunas: Coluna[], cartoes: Cartao[]): Listas {
  const listas: Listas = Object.fromEntries(colunas.map((c) => [c.id, [] as number[]]));
  const ordenados = [...cartoes].sort((a, b) => a.ordem - b.ordem || a.id - b.id);
  for (const c of ordenados) (listas[c.colunaId] ??= []).push(c.id);
  return listas;
}

export function colunaDoCartao(listas: Listas, id: number): number | undefined {
  for (const [col, ids] of Object.entries(listas)) if (ids.includes(id)) return Number(col);
  return undefined;
}

/**
 * Compara as listas novas com a posição atual de cada cartão e devolve só o que mudou,
 * junto com as posições antigas desses mesmos cartões (para desfazer).
 */
export function diferencas(
  cartoes: Map<number, Cartao>,
  listas: Listas,
  colunasAfetadas: number[],
): { novas: Posicao[]; antigas: Posicao[] } {
  const novas: Posicao[] = [];
  const antigas: Posicao[] = [];
  for (const col of new Set(colunasAfetadas)) {
    (listas[col] ?? []).forEach((id, i) => {
      const c = cartoes.get(id);
      if (!c) return;
      if (c.colunaId !== col || c.ordem !== i + 1) {
        novas.push({ id, colunaId: col, ordem: i + 1 });
        antigas.push({ id, colunaId: c.colunaId, ordem: c.ordem });
      }
    });
  }
  return { novas, antigas };
}
