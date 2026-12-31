import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateNatalChart, calculateTransitsForPeriod } from '../src/astro/engine.js';

describe('astroEngine', () => {
  it('рассчитывает 10 небесных тел и корректно определяет знак Солнца', () => {
    // 15 апреля 1995 — Солнце гарантированно в Овне (~25° Овна)
    const chart = calculateNatalChart({ year: 1995, month: 4, day: 15, hour: 12, minute: 0 });
    assert.equal(chart.length, 10);

    const sun = chart.find((p) => p.meta.id === 'sun');
    assert.equal(sun.sign.name, 'Овен');
    assert.ok(sun.degrees >= 24 && sun.degrees <= 26, `Ожидалось ~25° Овна, получено ${sun.degrees}°`);
  });

  it('рассчитывает транзиты для day, week, month и year', () => {
    const chart = calculateNatalChart({ year: 1995, month: 4, day: 15, hour: 12, minute: 0 });
    const fixedNow = new Date('2026-12-31T00:00:00Z');

    for (const period of ['day', 'week', 'month', 'year']) {
      const result = calculateTransitsForPeriod(chart, period, fixedNow);
      assert.equal(result.period, period);
      assert.ok(result.moonPhase.length > 0);
      assert.ok(Array.isArray(result.transits));
    }
  });
});
