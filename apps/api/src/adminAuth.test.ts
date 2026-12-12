import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { AdminAuthError, verifyAdminToken } from './adminAuth.js';

const secret = 'test-secret-that-is-at-least-32-characters-long';
const emails = new Set(['curator@example.com']);
const now = Date.UTC(2026, 11, 12);

function token(claims: object, signWith = secret) {
  const payload = Buffer.from(JSON.stringify(claims)).toString('base64url');
  return `${payload}.${createHmac('sha256', signWith).update(payload).digest('base64url')}`;
}

function statusOf(run: () => unknown) {
  try {
    run();
    return 200;
  } catch (error) {
    return (error as AdminAuthError).statusCode;
  }
}

describe('editorial session tokens', () => {
  const valid = { sub: 'curator@example.com', exp: now / 1000 + 60 };

  it('accepts an authentic, unexpired token for an allowed email', () => {
    expect(verifyAdminToken(token(valid), { secret, emails, now }).email).toBe('curator@example.com');
  });

  it('rejects a token signed with another secret', () => {
    expect(statusOf(() => verifyAdminToken(token(valid, 'x'.repeat(40)), { secret, emails, now }))).toBe(401);
  });

  it('rejects an expired token', () => {
    expect(statusOf(() => verifyAdminToken(token({ ...valid, exp: now / 1000 - 1 }), { secret, emails, now }))).toBe(401);
  });

  it('rejects a tampered payload', () => {
    const [, signature] = token(valid).split('.');
    const forged = Buffer.from(JSON.stringify({ ...valid, exp: valid.exp + 9999 })).toString('base64url');
    expect(statusOf(() => verifyAdminToken(`${forged}.${signature}`, { secret, emails, now }))).toBe(401);
  });

  it('forbids a valid token for an email that is no longer allowed', () => {
    expect(statusOf(() => verifyAdminToken(token({ ...valid, sub: 'old@example.com' }), { secret, emails, now }))).toBe(403);
  });

  it('refuses to run without a strong secret', () => {
    expect(statusOf(() => verifyAdminToken(token(valid), { secret: 'short', emails, now }))).toBe(503);
  });
});
