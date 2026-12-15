/** Índices das linhas tocadas pela seleção (ou só a linha do cursor). */
export function linhasDaSelecao(texto: string, inicio: number, fim: number): number[] {
  const linhaEm = (pos: number) => texto.slice(0, pos).split('\n').length - 1;
  const a = linhaEm(inicio);
  // seleção que termina logo no começo de uma linha não inclui essa linha
  let b = linhaEm(fim);
  if (fim > inicio && texto[fim - 1] === '\n') b -= 1;
  return Array.from({ length: Math.max(1, b - a + 1) }, (_, i) => a + i);
}
