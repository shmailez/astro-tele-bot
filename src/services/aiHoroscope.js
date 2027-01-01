const PERIOD_LABELS = {
  day: 'на сегодня (день)',
  week: 'на ближайшую неделю',
  month: 'на ближайший месяц',
  year: 'на ближайший год',
};

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 час в оперативной памяти
const MAX_CACHE_ITEMS = 300;
const memoryCache = new Map();

/**
 * Приводит ответ LLM к чистому Telegram HTML (поддерживает только <b>, <i>, <code>).
 */
function sanitizeTelegramHtml(rawText) {
  if (!rawText) return '';

  let text = rawText
    // Убираем markdown-обёртки, если модель их добавила
    .replace(/```html\s*/gi, '')
    .replace(/```\s*/g, '')
    // Преобразуем markdown-жирный **текст** в <b>текст</b>
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    // Меняем заголовки и списки на аккуратные абзацы
    .replace(/<h[1-6][^>]*>(.*?)<\/h[1-6]>/gi, '\n<b>$1</b>\n')
    .replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<\/li>/gi, '')
    .replace(/<\/?(ul|ol|p|div|br\s*\/?)>/gi, '\n');

  // Сохраняем разрешённые теги <b> и <i> через плейсхолдеры перед экранированием
  text = text
    .replace(/<b>/gi, '___B_OPEN___')
    .replace(/<\/b>/gi, '___B_CLOSE___')
    .replace(/<i>/gi, '___I_OPEN___')
    .replace(/<\/i>/gi, '___I_CLOSE___');

  // Экранируем все остальные угловые скобки и амперсанды, чтобы Telegram API не выдал ошибку 400
  text = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  // Возвращаем разрешённые теги и схлопываем лишние пустые строки
  return text
    .replace(/___B_OPEN___/g, '<b>')
    .replace(/___B_CLOSE___/g, '</b>')
    .replace(/___I_OPEN___/g, '<i>')
    .replace(/___I_CLOSE___/g, '</i>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Запасной генератор прогноза из локального словаря движка, если Gemini API недоступен.
 */
function buildFallbackHoroscope(period, transitData) {
  const title = PERIOD_LABELS[period] || 'на выбранный период';
  const lines = [`<b>✨ Астрологический прогноз ${title}</b>`, ''];

  lines.push(`<b>Фон неба:</b> ${transitData.moonPhase}`);
  if (transitData.retrogradePlanets.length > 0) {
    lines.push(`<b>Ретроградны:</b> ${transitData.retrogradePlanets.join(', ')}`);
  }
  lines.push('');

  if (transitData.transits.length === 0) {
    lines.push(
      'Сейчас нет напряжённых или резких транзитов к вашей карте — спокойный период для планомерных дел, отдыха и закрепления результатов.'
    );
  } else {
    lines.push('<b>Ключевые акценты периода:</b>');
    for (const tr of transitData.transits.slice(0, 4)) {
      const retroMark = tr.isRetro ? ' ℞' : '';
      lines.push(
        `• <b>${tr.transitPlanet}${retroMark} ${tr.aspectSymbol} ${tr.natalPlanet}:</b> ${tr.meaning}.`
      );
    }
  }

  return lines.join('\n');
}

/**
 * Вызывает Gemini API с таймаутом.
 */
async function callGeminiModel({ apiKey, model, systemPrompt, userPrompt, timeoutMs = 15000 }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 900,
        },
      }),
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(`Gemini HTTP ${response.status}: ${errBody.slice(0, 200)}`);
    }

    const data = await response.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Пустой ответ от Gemini API');

    return text;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Генерирует краткий персонализированный гороскоп на выбранный период.
 */
export async function generateHoroscopeText({
  compactDate,
  displayDate,
  natalChart,
  transitData,
  apiKey = process.env.GEMINI_API_KEY,
  fetchImpl = null,
}) {
  const period = transitData.period;
  const dayKey = new Date().toISOString().slice(0, 10);
  const cacheKey = `${compactDate}:${period}:${dayKey}`;

  // Проверка in-memory кэша
  const cached = memoryCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.text;
  }

  // Если API-ключ не задан — сразу отдаём локальный расчёт движка
  if (!apiKey) {
    return buildFallbackHoroscope(period, transitData);
  }

  const natalSummary = natalChart
    .map((p) => `${p.meta.name}: ${p.degrees}° ${p.sign.name}${p.retro ? ' (R)' : ''}`)
    .join(', ');

  const transitsSummary =
    transitData.transits.length > 0
      ? transitData.transits
          .map(
            (t) =>
              `- Транзитный ${t.transitPlanet}${t.isRetro ? ' (R)' : ''} в аспекте "${t.aspect}" (орб ${t.orb}°) к натальному ${t.natalPlanet} в знаке ${t.natalSign}. Суть: ${t.meaning}`
          )
          .join('\n')
      : 'Точных мажорных транзитов сейчас нет — фон ровный и стабильный.';

  const systemPrompt = [
    'Ты — опытный, тактичный и современный астролог-консультант.',
    'Напиши краткий, практичный персональный гороскоп на русском языке строго на основе переданных расчётов натальной карты и транзитов.',
    'Правила оформления:',
    '1. Используй ТОЛЬКО HTML-теги <b> и <i> (никакого Markdown, звёздочек **, решёток # и списков <ul>/<li>).',
    '2. Объём: 700–1100 символов (4 коротких блока: Общий настрой, Работа и финансы, Отношения и эмоции, Совет периода).',
    '3. Не выдумывай несуществующие планеты или дома; опирайся на переданные знаки и транзиты.',
    '4. Пиши живым, поддерживающим языком без фатализма и запугивания.',
  ].join('\n');

  const userPrompt = [
    `Дата рождения: ${displayDate}`,
    `Период прогноза: ${PERIOD_LABELS[period] || period}`,
    `Натальная карта: ${natalSummary}`,
    `Фаза Луны: ${transitData.moonPhase}`,
    `Ретроградные планеты сейчас: ${transitData.retrogradePlanets.join(', ') || 'нет'}`,
    `Активные транзиты:\n${transitsSummary}`,
  ].join('\n\n');

  const models = ['gemini-3.5-flash', 'gemini-3.5-flash-lite'];
  let resultText = null;

  for (const model of models) {
    try {
      const raw = fetchImpl
        ? await fetchImpl({ model, systemPrompt, userPrompt })
        : await callGeminiModel({ apiKey, model, systemPrompt, userPrompt });
      resultText = sanitizeTelegramHtml(raw);
      if (resultText) break;
    } catch (err) {
      console.error(`[AI] Ошибка модели ${model}:`, err.message);
    }
  }

  if (!resultText) {
    resultText = buildFallbackHoroscope(period, transitData);
  }

  // Сохраняем в кэш с ограничением размера
  if (memoryCache.size >= MAX_CACHE_ITEMS) {
    const oldestKey = memoryCache.keys().next().value;
    memoryCache.delete(oldestKey);
  }
  memoryCache.set(cacheKey, {
    text: resultText,
    expiresAt: Date.now() + CACHE_TTL_MS,
  });

  return resultText;
}
