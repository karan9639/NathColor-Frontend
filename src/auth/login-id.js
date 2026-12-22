export const loginIdPattern = /^[a-z0-9][a-z0-9._-]{0,59}$/;
export const loginIdHelp = 'Use 1–60 letters, numbers, periods, underscores or hyphens. Start with a letter or number.';

export function normalizeLoginId(value) {
  if (typeof value !== 'string') return null;
  const id = value.trim();
  return /^[A-Za-z0-9][A-Za-z0-9._-]{0,59}$/.test(id) ? id.toLowerCase() : null;
}
