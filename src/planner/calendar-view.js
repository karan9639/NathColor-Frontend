// One safe shape for the calendar answer. Values that the server does not send (an older server, or a plan saved by an
// older version) become null, and the screen shows "Not available". They are never shown as 0.
const number = value => typeof value === 'number' && Number.isFinite(value) ? value : null;
const list = value => Array.isArray(value) ? value : [];

export function calendarView(data) {
  const plan = data?.calendar;
  if (!plan) return null;
  const days = list(plan.days).filter(day => number(day?.date)).map(day => ({ ...day, open: true, mix: list(day.mix),
    freeMc: Array.isArray(day.freeMc) ? day.freeMc : null, down: list(day.down) }));
  const sum = name => days.every(day => number(day[name]) !== null) ? days.reduce((total, day) => total + day[name], 0) : null;
  const value = (from, name, other = null) => number(from?.[name]) ?? other;
  const fields = (from, names) => Object.fromEntries(names.map(name => [name, value(from, name)]));
  const custs = list(plan.custs).map(row => ({ ...row, days: list(row.days) })), other = plan.other?.tot > 0 ? [{ ...plan.other, days: list(plan.other.days) }] : [];
  return {
    days, customers: [...custs, ...other], heat: Math.max(1, ...custs.flatMap(row => row.days.map(n => number(n) ?? 0))),
    dates: [...days, ...list(data.off).filter(day => number(day?.date))].sort((a, b) => a.date - b.date),
    totals: fields(plan.totals, ['lots', 'scheduled', 'unscheduled', 'scheduledKg', 'unscheduledKg', 'horizonEnd', 'horizonDays', 'minLoad']),
    range: Object.fromEntries(['lots', 'cap', 'slots', 'free', 'kg', 'kgCap', 'small', 'ded'].map(name => [name, value(data.range, name, sum(name))])),
    waiting: Array.isArray(plan.waiting) ? plan.waiting : null, workDays: number(plan.workDays),
    approved: list(data.approvedWorkingDays),
    from: value(data.horizon, 'from', days[0]?.date), to: value(data.horizon, 'to', days.at(-1)?.date), available: value(data.horizon, 'available'),
  };
}
