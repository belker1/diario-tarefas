import { describe, expect, it } from 'vitest';
import { dataPorExtenso, ddmm, diaLogico, somarDias } from '@shared/datas';

describe('datas', () => {
  it('usa o fuso de São Paulo (UTC−3)', () => {
    // 02:30 UTC do dia 10 = 23:30 do dia 9 em São Paulo
    expect(diaLogico(new Date('2026-12-10T02:30:00Z'))).toBe('2026-12-09');
    expect(diaLogico(new Date('2026-12-10T03:30:00Z'))).toBe('2026-12-10');
  });

  it('respeita o horário de início do dia', () => {
    // 02:00 em São Paulo com o dia virando às 4h ainda é ontem
    expect(diaLogico(new Date('2026-12-10T05:00:00Z'), 4)).toBe('2026-12-09');
    expect(diaLogico(new Date('2026-12-10T07:00:00Z'), 4)).toBe('2026-12-10');
  });

  it('soma dias atravessando mês e ano', () => {
    expect(somarDias('2026-12-31', 1)).toBe('2027-01-01');
    expect(somarDias('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('formata', () => {
    expect(ddmm('2026-12-09')).toBe('09/12');
    expect(dataPorExtenso('2026-12-09')).toBe('quarta-feira, 9 de dezembro de 2026');
  });
});
