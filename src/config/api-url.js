/**
 * A leading slash is essential: "/api/v1" is anchored at the site origin.
 * A relative "api/v1" would be relative to a route such as /orders/.
 * Production must use the same-origin /api/v1 Vercel rewrite.
 */
export function normalizeApiBaseUrl(rawValue, name = 'VITE_API_BASE_URL') {
  const raw = String(rawValue ?? '').trim();
  if (raw === '/api/v1' || raw === '/api/v1/') return '/api/v1';
  if (!raw) throw new Error(`${name} is missing. Use /api/v1.`);

  // Parse legacy absolute URLs for validation; routing policy is enforced below.
  let parsed;
  try { parsed = new URL(raw); }
  catch { throw new Error(`${name} must be /api/v1 or an absolute http(s) URL ending in /api/v1.`); }
  if (!['http:', 'https:'].includes(parsed.protocol) || !parsed.hostname ||
      parsed.username || parsed.password || parsed.search || parsed.hash ||
      parsed.pathname.replace(/\/+$/, '') !== '/api/v1') {
    throw new Error(`${name} must be /api/v1 or an absolute http(s) URL ending in /api/v1.`);
  }
  return `${parsed.origin}/api/v1`;
}

/** Resolve API paths consistently for Vite and its browser bundle. */
export function resolveApiRouting({ isDevServer = false, apiBase, legacyBase } = {}) {
  if (isDevServer) return { apiBase: '/api/v1', legacyBase: '/api/v1' };
  const primary = normalizeApiBaseUrl(apiBase ?? '/api/v1');
  const legacy = normalizeApiBaseUrl(legacyBase ?? primary, 'VITE_LEGACY_API_BASE_URL');
  if (primary !== '/api/v1' || legacy !== '/api/v1') {
    throw new Error('NathColor+ requires same-origin /api/v1. Set VITE_API_BASE_URL=/api/v1 and VITE_LEGACY_API_BASE_URL=/api/v1.');
  }
  return { apiBase: primary, legacyBase: legacy };
}
