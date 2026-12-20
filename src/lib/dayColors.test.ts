import { describe, expect, it } from 'vitest';
import { dayColorSlots } from './dayColors';

describe('dayColorSlots', () => {
  it('gives plans on the same day the same colour', () => {
    const slots = dayColorSlots(['2026-12-20', '2026-12-26', '2026-12-26'], 4);
    expect(slots).toEqual({ '2026-12-20': 0, '2026-12-26': 1 });
  });
  it('gives different days different colours', () => {
    const slots = dayColorSlots(['2026-12-20', '2026-12-26', '2026-12-27'], 4);
    expect(new Set(Object.values(slots)).size).toBe(3);
  });
});
