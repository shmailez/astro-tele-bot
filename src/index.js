import { createAstroBot } from './bot.js';

const botToken = process.env.TELEGRAM_BOT_TOKEN;
const geminiKey = process.env.GEMINI_API_KEY;

if (!botToken) {
  console.error('❌ Не задана переменная окружения TELEGRAM_BOT_TOKEN в файле .env');
  process.exit(1);
}

if (!geminiKey) {
  console.warn('⚠️ GEMINI_API_KEY не задан — бот будет использовать встроенный словарь трактовок (fallback).');
}

const bot = createAstroBot(botToken);

// Корректное завершение работы при остановке процесса (Ctrl+C / systemd)
process.once('SIGINT', () => bot.stop());
process.once('SIGTERM', () => bot.stop());

console.log('🚀 Запуск Astro Telegram Bot...');
bot.start({
  drop_pending_updates: true,
  onStart: (botInfo) => {
    console.log(`✅ Бот @${botInfo.username} успешно запущен и ждёт сообщения!`);
  },
});
