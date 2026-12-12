import { scrypt, timingSafeEqual } from 'node:crypto';

/**
 * Verifies a password against ADMIN_PASSWORD_HASH, produced by
 * `node scripts/hash-admin-password.mjs`. Format: scrypt$N$r$p$saltBase64$hashBase64
 */
export async function verifyAdminPassword(password: string, stored = process.env.ADMIN_PASSWORD_HASH ?? '') {
  const [scheme, n, r, p, salt, hash] = stored.split('$');
  if (scheme !== 'scrypt' || !salt || !hash) return false;
  const expected = Buffer.from(hash, 'base64');
  const derived = await new Promise<Buffer>((resolve, reject) =>
    scrypt(
      password,
      Buffer.from(salt, 'base64'),
      expected.length,
      { N: Number(n), r: Number(r), p: Number(p), maxmem: 256 * 1024 * 1024 },
      (error, key) => (error ? reject(error) : resolve(key))
    )
  );
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}
