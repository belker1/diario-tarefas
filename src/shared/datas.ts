export const FUSO = 'America/Sao_Paulo';

/** Data (AAAA-MM-DD) e hora local em São Paulo de um instante. */
function partesSaoPaulo(instante: Date): { data: string; hora: number } {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    hourCycle: 'h23',
  });
  const p = Object.fromEntries(f.formatToParts(instante).map((x) => [x.type, x.value]));
  return { data: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour) };
}

/** Soma dias a uma data AAAA-MM-DD (sem depender do fuso da máquina). */
export function somarDias(data: string, dias: number): string {
  const [a, m, d] = data.split('-').map(Number);
  const t = new Date(Date.UTC(a, m - 1, d + dias));
  return t.toISOString().slice(0, 10);
}

/**
 * O "dia lógico" do app: a data em São Paulo, mas antes de `inicioDiaHora`
 * ainda conta como o dia anterior (ex.: 4 = 02h30 da madrugada ainda é ontem).
 */
export function diaLogico(instante: Date, inicioDiaHora = 0): string {
  const { data, hora } = partesSaoPaulo(instante);
  return hora < inicioDiaHora ? somarDias(data, -1) : data;
}

/** Segunda-feira da semana que contém a data. */
export function inicioDaSemana(data: string): string {
  const [a, m, d] = data.split('-').map(Number);
  const diaSemana = new Date(Date.UTC(a, m - 1, d)).getUTCDay(); // 0 = domingo
  return somarDias(data, -((diaSemana + 6) % 7));
}

/** AAAA-MM-DD → dd/mm */
export function ddmm(data: string): string {
  const [, m, d] = data.split('-');
  return `${d}/${m}`;
}

/** AAAA-MM-DD → "terça-feira, 9 de dezembro de 2026" */
export function dataPorExtenso(data: string): string {
  const [a, m, d] = data.split('-').map(Number);
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(Date.UTC(a, m - 1, d)));
}
