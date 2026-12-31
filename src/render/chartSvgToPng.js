import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';
import { ZODIAC_SIGNS } from '../astro/dictionary.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FONT_PATH = path.resolve(__dirname, '../../assets/fonts/DejaVuSans.ttf');

/**
 * Раздвигает визуальные углы планет, если они стоят ближе minSep градусов друг к другу,
 * чтобы символы на картинке не перекрывались при стеллиумах.
 */
function spreadPlanetAngles(planetResults, minSep = 11) {
  const items = planetResults
    .map((p) => ({ ...p, displayAngle: p.raw }))
    .sort((a, b) => a.raw - b.raw);

  // Несколько проходов релаксации для разведения плотных групп
  for (let pass = 0; pass < 6; pass++) {
    for (let i = 0; i < items.length; i++) {
      const nextIdx = (i + 1) % items.length;
      let diff = items[nextIdx].displayAngle - items[i].displayAngle;
      if (nextIdx === 0) diff += 360;

      if (diff < minSep) {
        const push = (minSep - diff) / 2;
        items[i].displayAngle = (items[i].displayAngle - push + 360) % 360;
        items[nextIdx].displayAngle = (items[nextIdx].displayAngle + push) % 360;
      }
    }
  }

  return items;
}

/**
 * Собирает полную SVG-строку натальной карты (440x460 viewBox).
 */
export function buildNatalChartSvg(planetResults, subtitle = '') {
  const cx = 220;
  const cy = 215;
  const rOuter = 185;
  const rInner = 145;
  const rPlanet = 116;

  let svg = '';

  // Фон карточки
  svg += `<rect x="0" y="0" width="440" height="460" rx="20" fill="#0B0F19"/>`;
  svg += `<circle cx="${cx}" cy="${cy}" r="${rOuter + 6}" fill="none" stroke="#1E293B" stroke-width="1"/>`;

  // Внешнее и внутреннее кольца зодиака
  svg += `<circle cx="${cx}" cy="${cy}" r="${rOuter}" fill="#111827" stroke="#3730A3" stroke-width="2"/>`;
  svg += `<circle cx="${cx}" cy="${cy}" r="${rInner}" fill="#0F0C29" stroke="#4338CA" stroke-width="1.5"/>`;

  // 12 секторов знаков зодиака
  ZODIAC_SIGNS.forEach((sign, i) => {
    const startAngle = ((i * 30 - 90) * Math.PI) / 180;
    const midAngle = (((i + 0.5) * 30 - 90) * Math.PI) / 180;

    const x1 = cx + rInner * Math.cos(startAngle);
    const y1 = cy + rInner * Math.sin(startAngle);
    const x2 = cx + rOuter * Math.cos(startAngle);
    const y2 = cy + rOuter * Math.sin(startAngle);
    svg += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="#4338CA" stroke-width="1"/>`;

    const tx = cx + (rInner + 20) * Math.cos(midAngle);
    const ty = cy + (rInner + 20) * Math.sin(midAngle) + 6;
    svg += `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" font-family="DejaVu Sans, Segoe UI Symbol, sans-serif" font-size="16" fill="${sign.color}" text-anchor="middle">${sign.symbol}</text>`;
  });

  // Линии аспектов внутри круга
  for (let i = 0; i < planetResults.length; i++) {
    for (let j = i + 1; j < planetResults.length; j++) {
      const p1 = planetResults[i];
      const p2 = planetResults[j];
      const angle1 = ((p1.raw % 360) + 360) % 360;
      const angle2 = ((p2.raw % 360) + 360) % 360;

      const diff = Math.abs(angle1 - angle2);
      const aspectDiff = Math.min(diff, 360 - diff);

      let aspectColor = null;
      if (aspectDiff >= 115 && aspectDiff <= 125) aspectColor = 'rgba(16, 185, 129, 0.45)'; // Трин (зелёный)
      else if (aspectDiff >= 85 && aspectDiff <= 95) aspectColor = 'rgba(239, 68, 68, 0.45)'; // Квадрат (красный)
      else if (aspectDiff >= 175 && aspectDiff <= 185) aspectColor = 'rgba(245, 158, 11, 0.45)'; // Оппозиция (оранжевый)

      if (aspectColor) {
        const a1 = ((p1.raw - 90) * Math.PI) / 180;
        const a2 = ((p2.raw - 90) * Math.PI) / 180;
        const x1 = cx + (rPlanet - 18) * Math.cos(a1);
        const y1 = cy + (rPlanet - 18) * Math.sin(a1);
        const x2 = cx + (rPlanet - 18) * Math.cos(a2);
        const y2 = cy + (rPlanet - 18) * Math.sin(a2);
        svg += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${aspectColor}" stroke-width="1.3"/>`;
      }
    }
  }

  // Планеты (луч идёт к реальному градусу, символ стоит на разведённом углу)
  const placedPlanets = spreadPlanetAngles(planetResults);
  placedPlanets.forEach((p) => {
    const trueRad = ((p.raw - 90) * Math.PI) / 180;
    const dispRad = ((p.displayAngle - 90) * Math.PI) / 180;

    const ix = cx + rInner * Math.cos(trueRad);
    const iy = cy + rInner * Math.sin(trueRad);
    const px = cx + rPlanet * Math.cos(dispRad);
    const py = cy + rPlanet * Math.sin(dispRad);

    svg += `<line x1="${ix.toFixed(1)}" y1="${iy.toFixed(1)}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="${p.meta.color}" stroke-dasharray="2,2" stroke-width="1" opacity="0.85"/>`;
    svg += `<circle cx="${ix.toFixed(1)}" cy="${iy.toFixed(1)}" r="2.2" fill="${p.meta.color}"/>`;
    svg += `<text x="${px.toFixed(1)}" y="${(py + 6).toFixed(1)}" font-family="DejaVu Sans, Segoe UI Symbol, sans-serif" font-size="18" fill="${p.meta.color}" font-weight="bold" text-anchor="middle">${p.meta.symbol}</text>`;
  });

  // Центральный декоративный круг
  svg += `<circle cx="${cx}" cy="${cy}" r="24" fill="#14122B" stroke="#6366F1" stroke-width="1.2"/>`;
  svg += `<circle cx="${cx}" cy="${cy}" r="3.5" fill="#00E676"/>`;

  // Подпись даты внизу карточки
  if (subtitle) {
    const safeText = subtitle.replace(/[<>&'"]/g, '');
    svg += `<text x="${cx}" y="438" font-family="DejaVu Sans, Segoe UI Symbol, sans-serif" font-size="13" fill="#94A3B8" text-anchor="middle">${safeText}</text>`;
  }

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 460" width="880" height="920">${svg}</svg>`;
}

/**
 * Рендерит натальную карту в PNG-буфер (880x920 px) для отправки в Telegram.
 */
export function renderNatalChartPng(planetResults, subtitle = '') {
  const svgString = buildNatalChartSvg(planetResults, subtitle);
  const hasCustomFont = fs.existsSync(FONT_PATH);

  const resvg = new Resvg(svgString, {
    fitTo: { mode: 'width', value: 880 },
    font: hasCustomFont
      ? { fontFiles: [FONT_PATH], loadSystemFonts: false, defaultFontFamily: 'DejaVu Sans' }
      : { loadSystemFonts: true },
  });

  const pngData = resvg.render();
  return pngData.asPng();
}
