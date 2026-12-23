export function allowedWebOrigins(value: string | undefined, production: boolean): string[] {
  if (!value?.trim()) return production ? [] : [
    'http://localhost:3000', 'http://localhost:3001', 'http://localhost:5173', 'http://localhost:8081',
    'http://127.0.0.1:3000', 'http://127.0.0.1:3001', 'http://127.0.0.1:5173', 'http://127.0.0.1:8081',
  ];
  return [...new Set(value.split(',').map(entry => {
    const origin = entry.trim();
    let url: URL;
    try { url = new URL(origin); } catch { throw new Error('Invalid WEB_ALLOWED_ORIGINS'); }
    if (!['http:', 'https:'].includes(url.protocol) || url.origin !== origin || url.username || url.password)
      throw new Error('WEB_ALLOWED_ORIGINS must contain exact HTTP origins');
    return origin;
  }))];
}

export function requireJwtSecret(value: string | undefined, production: boolean): string {
  if (!value?.trim()) throw new Error('JWT_SECRET is required');
  if (production && Buffer.byteLength(value, 'utf8') < 32)
    throw new Error('JWT_SECRET must contain at least 32 bytes in production');
  return value;
}
