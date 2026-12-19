export function machineCount(counts, total, state) {
  if (!total || !counts) return '—';
  return counts?.[state] ?? (counts?.Unknown ? 'Unconfirmed' : 0);
}

export const machineStatusMetrics = (counts, total) => [
  ['Recorded running', total && counts ? counts?.Running ?? 0 : '—'],
  ['Recorded available', total && counts ? counts?.Available ?? 0 : '—'],
  ['Not recorded', total && counts ? counts?.Unknown ?? 0 : '—'],
  ['Machines in maintenance', total && counts ? counts?.Maintenance ?? 0 : '—'],
  ['Cleaning due', total && counts ? counts?.['Cleaning due'] ?? 0 : '—'],
];
