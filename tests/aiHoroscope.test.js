import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { calculateNatalChart, calculateTransitsForPeriod } from '../src/astro/engine.js';
import { generateHoroscopeText } from '../src/services/aiHoroscope.js';

describe('aiHoroscope', () => {
  const birth = { year: 1995, month: 4, day: 15, hour: 12, minute: 0 };
  const chart = calculateNatalChart(birth);
  const transits = calculateTransitsForPeriod(chart, 'week', new Date('2026-12-31T00:00:00Z'));

  it('возвращает корректный локальный прогноз (fallback), если API-ключ отсутствует', async () => {
    const text = await generateHoroscopeText({
      compactDate: '199504151200',
      displayDate: '15.04.1995 (12:00 UTC)',
      natalChart: chart,
      transitData: transits,
      apiKey: '',
    });

    assert.ok(text.includes('<b>✨ Астрологический прогноз'));
    assert.ok(!text.includes('<script>'));
  });

  it('санитизирует Markdown/HTML из ответа модели и кэширует результат', async () => {
    let callsCount = 0;
    const mockFetch = async () => {
      callsCount += 1;
      return '**Настрой недели:** <h3>Фокус</h3> на делах & <планах>.';
    };

    const params = {
      compactDate: '199504151201',
      displayDate: '15.04.1995 12:01 UTC',
      natalChart: chart,
      transitData: transits,
      apiKey: 'test-key',
      fetchImpl: mockFetch,
    };

    const first = await generateHoroscopeText(params);
    const second = await generateHoroscopeText(params);

    assert.equal(callsCount, 1, 'Повторный запрос должен браться из кэша');
    assert.equal(first, second);
    assert.ok(first.includes('<b>Настрой недели:</b>'));
    assert.ok(first.includes('&amp; &lt;планах&gt;'));
  });
});
