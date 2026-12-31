import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { calculateNatalChart } from '../src/astro/engine.js';
import { renderNatalChartPng } from '../src/render/chartSvgToPng.js';

describe('chartSvgToPng', () => {
  it('генерирует валидный PNG-буфер натальной карты', () => {
    const chart = calculateNatalChart({ year: 1995, month: 4, day: 15, hour: 12, minute: 0 });
    const pngBuffer = renderNatalChartPng(chart, '15.04.1995 12:00 UTC');

    assert.ok(Buffer.isBuffer(pngBuffer));
    assert.ok(pngBuffer.length > 5000, 'PNG-файл слишком маленький');
    // Проверяем магические байты заголовка PNG (89 50 4E 47)
    assert.equal(pngBuffer.subarray(0, 4).toString('hex'), '89504e47');

    // Сохраняем превью для визуальной проверки
    fs.writeFileSync('test-chart-preview.png', pngBuffer);
  });
});
