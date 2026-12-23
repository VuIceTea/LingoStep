import { describe, expect, it } from 'vitest';
import { allowedWebOrigins, requireJwtSecret } from './http-security.config.js';

describe('HTTP security configuration', () => {
  it('uses local origins only in development by default', () => {
    expect(allowedWebOrigins(undefined, false)).toContain('http://localhost:3001');
    expect(allowedWebOrigins(undefined, true)).toEqual([]);
  });
  it('accepts exact origins and rejects wildcards and paths', () => {
    expect(allowedWebOrigins('https://example.com, https://example.com', true)).toEqual(['https://example.com']);
    for (const value of ['*', 'https://example.com/path', 'file:///tmp', 'https://user@example.com'])
      expect(() => allowedWebOrigins(value, true)).toThrow();
  });
  it('requires a strong production JWT secret', () => {
    expect(() => requireJwtSecret('', false)).toThrow();
    expect(() => requireJwtSecret('short', true)).toThrow();
    expect(requireJwtSecret('x'.repeat(32), true)).toHaveLength(32);
  });
});
