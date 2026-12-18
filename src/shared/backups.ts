// Regras de backup comuns ao app desktop e ao web (sem dependência de Node ou do navegador).

export const MANTER_AUTOMATICOS = 10;
export const PREFIXO_AUTO = 'auto-';

/** 2026-12-09T18:05:03 → "2026-12-09_18-05-03" (hora local) */
export function carimbo(data = new Date()): string {
  const d2 = (n: number) => String(n).padStart(2, '0');
  return (
    `${data.getFullYear()}-${d2(data.getMonth() + 1)}-${d2(data.getDate())}_` +
    `${d2(data.getHours())}-${d2(data.getMinutes())}-${d2(data.getSeconds())}`
  );
}

/** Quais backups automáticos apagar para manter só os mais recentes (nomes com carimbo ordenam por data). */
export function backupsParaPodar(nomes: string[], manter = MANTER_AUTOMATICOS): string[] {
  const auto = nomes.filter((n) => n.startsWith(PREFIXO_AUTO) && n.endsWith('.db')).sort();
  return auto.slice(0, Math.max(0, auto.length - manter));
}
