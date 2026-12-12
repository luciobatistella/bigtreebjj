/**
 * Editorial (admin) session tokens. Edge-safe: uses Web Crypto only, so the same
 * code runs in middleware and in Node route handlers.
 *
 * Token format (also verified by apps/api/src/adminAuth.ts — keep in sync):
 *   base64url(JSON {sub: email, exp: unixSeconds}) + "." + base64url(HMAC-SHA256(secret, firstPart))
 */

export const ADMIN_COOKIE = 'tbt_admin_session';
export const ADMIN_SESSION_SECONDS = 12 * 60 * 60;

export type AdminSession = { email: string; exp: number };

const encoder = new TextEncoder();

function base64url(bytes: Uint8Array) {
  let binary = '';
  bytes.forEach((byte) => (binary += String.fromCharCode(byte)));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64url(value: string) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

function sessionSecret() {
  const secret = process.env.ADMIN_SESSION_SECRET ?? '';
  if (secret.length < 32) throw new Error('ADMIN_SESSION_SECRET is missing or shorter than 32 characters.');
  return secret;
}

async function hmac(data: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(sessionSecret()),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(data)));
}

export function allowedAdminEmails() {
  return new Set(
    [process.env.ADMIN_EMAILS, process.env.ADMIN_EMAIL]
      .filter(Boolean)
      .flatMap((value) => String(value).split(','))
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean)
  );
}

export async function signAdminSession(email: string, now = Date.now()) {
  const payload = base64url(
    encoder.encode(JSON.stringify({ sub: email.trim().toLowerCase(), exp: Math.floor(now / 1000) + ADMIN_SESSION_SECONDS }))
  );
  return `${payload}.${base64url(await hmac(payload))}`;
}

/** Returns the session when the token is authentic, unexpired and for an allowed admin. */
export async function verifyAdminSession(token: string | undefined | null, now = Date.now()): Promise<AdminSession | null> {
  if (!token) return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) return null;
  try {
    const expected = await hmac(payload);
    const given = fromBase64url(signature);
    if (given.length !== expected.length) return null;
    let diff = 0;
    for (let i = 0; i < expected.length; i += 1) diff |= expected[i] ^ given[i];
    if (diff !== 0) return null;
    const claims = JSON.parse(new TextDecoder().decode(fromBase64url(payload)));
    const email = String(claims.sub ?? '').toLowerCase();
    const exp = Number(claims.exp);
    if (!email || !Number.isFinite(exp) || exp * 1000 <= now) return null;
    if (!allowedAdminEmails().has(email)) return null;
    return { email, exp };
  } catch {
    return null;
  }
}
