export const plantTimeZone = 'Asia/Kolkata';
const plantClock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: plantTimeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function nowLocalDateTime(now = new Date()) {
  return plantClock.format(now).replace(' ', 'T');
}

export function todayISO(now = new Date()) {
  return nowLocalDateTime(now).slice(0, 10);
}

export function isCalendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value + 'T');
}
