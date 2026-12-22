export function normalizeEmail(value) {
  if (typeof value !== 'string') return null;
  const input = value.trim().toLowerCase();
  const [local, domain, extra] = input.split('@');
  if (input.length > 254 || !domain || extra !== undefined || local.length > 64 ||
      !/^[a-z0-9!#$%&'*+\/=?^_`{|}~.-]+$/.test(local) || /(^\.|\.\.|\.$)/.test(local) ||
      /[\s%:/\\?#]/.test(domain)) return null;
  try {
    const ascii = new URL('https://'+domain).hostname;
    const labels = ascii.split('.');
    if (labels.length < 2 || !labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label)) ||
        !/[a-z]/.test(labels.at(-1)) || local.length + ascii.length >= 254) return null;
    return local+'@'+ascii;
  } catch {
    return null;
  }
}
