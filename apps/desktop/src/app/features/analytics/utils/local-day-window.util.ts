import type { LearningDayWindow } from '../models/analytics.model';

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function localDateKey(formatter: Intl.DateTimeFormat, epochMilliseconds: number): string {
  const parts = formatter.formatToParts(new Date(epochMilliseconds));
  const values = new Map(parts.map((part) => [part.type, part.value]));
  const year = values.get('year');
  const month = values.get('month');
  const day = values.get('day');
  if (!year || !month || !day) throw new RangeError('Não foi possível resolver a data local.');
  return `${year}-${month}-${day}`;
}

function startOfLocalDate(
  formatter: Intl.DateTimeFormat,
  year: number,
  month: number,
  day: number,
): number {
  const target = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const approximateUtc = Date.UTC(year, month - 1, day);
  let lower = approximateUtc - 36 * HOUR_MS;
  let upper = approximateUtc + 36 * HOUR_MS;
  while (lower < upper) {
    const midpoint = Math.floor((lower + upper) / 2);
    if (localDateKey(formatter, midpoint) >= target) upper = midpoint;
    else lower = midpoint + 1;
  }
  return lower;
}

export function createLocalDayWindows(
  days: number,
  timezone: string,
  nowMilliseconds: number,
): LearningDayWindow[] {
  if (!Number.isSafeInteger(days) || days < 1 || days > 365) {
    throw new RangeError('O período deve ficar entre 1 e 365 dias.');
  }
  if (!Number.isFinite(nowMilliseconds) || nowMilliseconds < 0) {
    throw new RangeError('O instante atual é inválido.');
  }
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const today = localDateKey(formatter, nowMilliseconds);
  const [yearText, monthText, dayText] = today.split('-');
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const todayUtc = Date.UTC(year, month - 1, day);
  const nowSeconds = Math.floor(nowMilliseconds / 1000);
  const windows: LearningDayWindow[] = [];

  for (let offset = days - 1; offset >= 0; offset -= 1) {
    const calendarDate = new Date(todayUtc - offset * DAY_MS);
    const dateYear = calendarDate.getUTCFullYear();
    const dateMonth = calendarDate.getUTCMonth() + 1;
    const dateDay = calendarDate.getUTCDate();
    const localDay = `${dateYear}-${String(dateMonth).padStart(2, '0')}-${String(dateDay).padStart(2, '0')}`;
    const startMilliseconds = startOfLocalDate(formatter, dateYear, dateMonth, dateDay);
    const nextDate = new Date(Date.UTC(dateYear, dateMonth - 1, dateDay + 1));
    const endMilliseconds = startOfLocalDate(
      formatter,
      nextDate.getUTCFullYear(),
      nextDate.getUTCMonth() + 1,
      nextDate.getUTCDate(),
    );
    if (localDateKey(formatter, startMilliseconds) !== localDay) continue;
    const startAt = Math.floor(startMilliseconds / 1000);
    const naturalEndAt = Math.floor(endMilliseconds / 1000);
    const endAt = Math.min(naturalEndAt, nowSeconds + 1);
    if (endAt > startAt) windows.push({ localDay, startAt, endAt });
  }
  return windows;
}
