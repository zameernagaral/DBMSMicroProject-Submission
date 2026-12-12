/** @param {{ development?: boolean, apiUrl?: string, sentryDsn?: string }} [options] */
export function securityHeaders({ development = false, apiUrl = '', sentryDsn = '' } = {}) {
  const connect = ["'self'"];
  if (apiUrl && !apiUrl.startsWith('/')) {
    const url = new URL(apiUrl);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
      throw new Error('VITE_API_URL must be a relative path or an HTTP(S) URL without credentials.');
    }
    connect.push(url.origin);
  }
  if (sentryDsn) {
    try {
      const dsnUrl = new URL(sentryDsn);
      if (dsnUrl.protocol === 'https:' && !connect.includes(dsnUrl.origin)) {
        connect.push(dsnUrl.origin);
      }
    } catch {
      /* Ignore malformed optional DSN in CSP connect-src */
    }
  }
  const images = [...connect, 'data:'];
  if (development) connect.push('ws://localhost:*', 'ws://127.0.0.1:*');

  const policy = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    development ? "script-src 'self' 'unsafe-inline'" : "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self'",
    `img-src ${images.join(' ')}`,
    `connect-src ${connect.join(' ')}`,
  ].join('; ');

  const headers = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    [development ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy']: policy,
  };
  if (!development) {
    return { ...headers, 'Strict-Transport-Security': 'max-age=31536000' };
  }
  return headers;
}
