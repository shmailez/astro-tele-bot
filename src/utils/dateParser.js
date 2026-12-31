const MIN_YEAR = 1800;
const MAX_YEAR = 2050;

/**
 * Разбирает пользовательский ввод даты и опционального времени.
 * Поддерживает: "15.04.1995", "15/04/1995", "1995-04-15", а также с временем "15.04.1995 14:30".
 */
export function parseUserBirthInput(input) {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();

  // Ищем дату (ДД.ММ.ГГГГ или ГГГГ-ММ-ДД) и опционально время (ЧЧ:ММ)
  const dmyMatch = trimmed.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/);
  const ymdMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:\s+(\d{1,2}):(\d{2}))?$/);

  let year, month, day, hour, minute, hasTime;

  if (dmyMatch) {
    day = Number(dmyMatch[1]);
    month = Number(dmyMatch[2]);
    year = Number(dmyMatch[3]);
    hasTime = dmyMatch[4] !== undefined;
    hour = hasTime ? Number(dmyMatch[4]) : 12;
    minute = hasTime ? Number(dmyMatch[5]) : 0;
  } else if (ymdMatch) {
    year = Number(ymdMatch[1]);
    month = Number(ymdMatch[2]);
    day = Number(ymdMatch[3]);
    hasTime = ymdMatch[4] !== undefined;
    hour = hasTime ? Number(ymdMatch[4]) : 12;
    minute = hasTime ? Number(ymdMatch[5]) : 0;
  } else {
    return null;
  }

  if (!isValidDateTime({ year, month, day, hour, minute })) {
    return null;
  }

  return { year, month, day, hour, minute, hasTime };
}

function isValidDateTime({ year, month, day, hour, minute }) {
  if (year < MIN_YEAR || year > MAX_YEAR) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  if (hour < 0 || hour > 23) return false;
  if (minute < 0 || minute > 59) return false;

  // Проверка реального количества дней в месяце (учитывает високосные годы)
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/**
 * Кодирует дату в 12-значную строку YYYYMMDDHHMM для callback_data кнопки.
 */
export function encodeCompactDate({ year, month, day, hour, minute }) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${year}${pad(month)}${pad(day)}${pad(hour)}${pad(minute)}`;
}

/**
 * Декодирует 12-значную строку YYYYMMDDHHMM обратно в объект даты.
 */
export function decodeCompactDate(compact) {
  if (typeof compact !== 'string' || !/^\d{12}$/.test(compact)) return null;

  const year = Number(compact.slice(0, 4));
  const month = Number(compact.slice(4, 6));
  const day = Number(compact.slice(6, 8));
  const hour = Number(compact.slice(8, 10));
  const minute = Number(compact.slice(10, 12));

  if (!isValidDateTime({ year, month, day, hour, minute })) return null;
  return { year, month, day, hour, minute, hasTime: true };
}

/**
 * Красивое форматирование даты для вывода пользователю.
 */
export function formatDisplayDate({ year, month, day, hour, minute, hasTime }) {
  const pad = (n) => String(n).padStart(2, '0');
  const datePart = `${pad(day)}.${pad(month)}.${year}`;
  return hasTime ? `${datePart} ${pad(hour)}:${pad(minute)} UTC` : `${datePart} (12:00 UTC)`;
}
