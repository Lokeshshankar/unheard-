const RAW_API_BASE = (import.meta.env.VITE_API_BASE_URL || '').trim();

function normalizeApiBase(raw: string): string {
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

const RESOLVED_API_BASE = normalizeApiBase(RAW_API_BASE);

/**
 * Resolves a backend API path.
 * Defaults to same-origin relative paths (e.g. `/api/companion/chat`) so
 * Cloudflare Workers with Static Assets, local Vite+Express dev, and Cloud Run
 * work with zero extra config; optionally routes to a separate Worker URL if
 * `VITE_API_BASE_URL` is configured at build time.
 */
export function resolveApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return RESOLVED_API_BASE ? `${RESOLVED_API_BASE}${normalizedPath}` : normalizedPath;
}
