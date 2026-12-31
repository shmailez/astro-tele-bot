import { Bot, InlineKeyboard, InputFile } from 'grammy';
import {
  parseUserBirthInput,
  encodeCompactDate,
  decodeCompactDate,
  formatDisplayDate,
} from './utils/dateParser.js';
import { calculateNatalChart, calculateTransitsForPeriod } from './astro/engine.js';
import { renderNatalChartPng } from './render/chartSvgToPng.js';
import { generateHoroscopeText } from './services/aiHoroscope.js';

const VALID_PERIODS = new Set(['day', 'week', 'month', 'year']);

/**
 * Создаёт inline-клавиатуру с 4 периодами, хранящую дату внутри callback_data.
 */
function buildHoroscopeKeyboard(compactDate) {
  return new InlineKeyboard()
    .text('📅 На день', `h:day:${compactDate}`)
    .text('🗓 На неделю', `h:week:${compactDate}`)
    .row()
    .text('🌙 На месяц', `h:month:${compactDate}`)
    .text('✨ На год', `h:year:${compactDate}`);
}

/**
 * Формирует компактную сводку по планетам для подписи к фото (лимит Telegram — 1024 символа).
 */
function formatChartCaption(natalChart, parsedDate) {
  const displayDate = formatDisplayDate(parsedDate);
  const planetLines = natalChart.map((p) => {
    const retroMark = p.retro ? ' ℞' : '';
    return `${p.meta.symbol} <b>${p.meta.name}:</b> ${p.degrees}° ${p.sign.symbol} ${p.sign.name}${retroMark}`;
  });

  const disclaimer = parsedDate.hasTime
    ? ''
    : '\n\n<i>ℹ️ Время не указано — расчёт выполнен на 12:00 UTC. Для точного градуса Луны отправьте дату в формате ДД.ММ.ГГГГ ЧЧ:ММ.</i>';

  return (
    `🌌 <b>Натальная карта</b>\n` +
    `Дата: <code>${displayDate}</code>\n\n` +
    planetLines.join('\n') +
    disclaimer +
    `\n\n👇 Выберите период для персонального ИИ-гороскопа:`
  );
}

export function createAstroBot(token) {
  const bot = new Bot(token);
  const inFlightUsers = new Set(); // Защита от одновременных повторных кликов

  bot.command(['start', 'help'], async (ctx) => {
    await ctx.reply(
      '👋 <b>Привет! Я построю вашу натальную карту и составлю персональный прогноз.</b>\n\n' +
        'Отправьте мне дату рождения в одном из форматов:\n' +
        '• <code>15.04.1995</code>\n' +
        '• <code>15.04.1995 14:30</code> (время в UTC для точной позиции Луны)\n\n' +
        'В ответ вы получите визуальную карту планеты и 4 кнопки прогноза: <b>на день, неделю, месяц и год</b>.',
      { parse_mode: 'HTML' }
    );
  });

  bot.on('message:text', async (ctx) => {
    const parsed = parseUserBirthInput(ctx.message.text);
    if (!parsed) {
      await ctx.reply(
        '⚠️ Не удалось распознать дату.\n' +
          'Пожалуйста, введите дату в диапазоне 1800–2050 гг. в формате <code>ДД.ММ.ГГГГ</code> или <code>ДД.ММ.ГГГГ ЧЧ:ММ</code> (например, <code>24.08.1992 09:15</code>).',
        { parse_mode: 'HTML' }
      );
      return;
    }

    const userId = ctx.from?.id;
    if (userId && inFlightUsers.has(userId)) {
      await ctx.reply('⏳ Уже рассчитываю вашу карту, подождите пару секунд...');
      return;
    }

    if (userId) inFlightUsers.add(userId);
    try {
      await ctx.replyWithChatAction('upload_photo');

      const displayDate = formatDisplayDate(parsed);
      const compactDate = encodeCompactDate(parsed);
      const natalChart = calculateNatalChart(parsed);
      const pngBuffer = renderNatalChartPng(natalChart, displayDate);

      await ctx.replyWithPhoto(new InputFile(pngBuffer, `natal-${compactDate}.png`), {
        caption: formatChartCaption(natalChart, parsed),
        parse_mode: 'HTML',
        reply_markup: buildHoroscopeKeyboard(compactDate),
      });
    } catch (err) {
      console.error('[Bot] Ошибка при построении карты:', err);
      await ctx.reply('❌ Произошла ошибка при расчёте карты. Попробуйте повторить запрос чуть позже.');
    } finally {
      if (userId) inFlightUsers.delete(userId);
    }
  });

  bot.callbackQuery(/^h:(day|week|month|year):(\d{12})$/, async (ctx) => {
    const period = ctx.match[1];
    const compactDate = ctx.match[2];

    if (!VALID_PERIODS.has(period)) {
      await ctx.answerCallbackQuery({ text: 'Неизвестный период', show_alert: true });
      return;
    }

    const parsedDate = decodeCompactDate(compactDate);
    if (!parsedDate) {
      await ctx.answerCallbackQuery({ text: 'Некорректные данные даты в кнопке', show_alert: true });
      return;
    }

    const userId = ctx.from?.id;
    if (userId && inFlightUsers.has(userId)) {
      await ctx.answerCallbackQuery({ text: '⏳ Прогноз уже генерируется, подождите...' });
      return;
    }

    await ctx.answerCallbackQuery({ text: '🔮 Анализирую транзиты...' });

    if (userId) inFlightUsers.add(userId);
    try {
      await ctx.replyWithChatAction('typing');

      const displayDate = formatDisplayDate(parsedDate);
      const natalChart = calculateNatalChart(parsedDate);
      const transitData = calculateTransitsForPeriod(natalChart, period);

      const horoscopeHtml = await generateHoroscopeText({
        compactDate,
        displayDate,
        natalChart,
        transitData,
      });

      await ctx.reply(horoscopeHtml, {
        parse_mode: 'HTML',
        reply_markup: buildHoroscopeKeyboard(compactDate),
      });
    } catch (err) {
      console.error('[Bot] Ошибка генерации гороскопа:', err);
      await ctx.reply('❌ Не удалось сформировать прогноз. Попробуйте нажать кнопку ещё раз.');
    } finally {
      if (userId) inFlightUsers.delete(userId);
    }
  });

  // Глобальный перехватчик ошибок grammY, чтобы процесс не падал при сетевых сбоях
  bot.catch((err) => {
    console.error('[Grammy Error]', err.error);
  });

  return bot;
}
