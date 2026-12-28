import { describe, expect, it } from 'vitest';
import { parsePrice, priceText, wholeNumber } from '@/app/(studio)/admin/form-values';

describe('parsePrice', () => {
  it('reads lira written the English or the Turkish way', () => {
    for (const value of ['1850', '1.850', '1,850', '₺ 1.850,00', '1,850.00']) expect(parsePrice(value), value).toBe(185000);
    expect(parsePrice('950,5')).toBe(95050);
    expect(parsePrice('1.234.567')).toBe(123456700);
    expect(parsePrice('0')).toBe(0);
  });

  it('refuses what is not a price', () => {
    for (const value of ['', 'abc', '-5', '1.850,500', '12.5.5', '1e3']) expect(parsePrice(value), value).toBeNull();
  });

  it('reads back what the field shows', () => {
    for (const kurus of [0, 5, 95050, 185000]) expect(parsePrice(priceText(kurus))).toBe(kurus);
  });
});

describe('wholeNumber', () => {
  it('takes whole numbers from the smallest allowed', () => {
    expect(wholeNumber('60', 1)).toBe(60);
    for (const value of ['', '0', '1.5', '-1', 'x']) expect(wholeNumber(value, 1), value).toBeNull();
  });
});
