#!/usr/bin/env node
/**
 * Prints an ADMIN_PASSWORD_HASH line for the private production env.
 * Reads the password from stdin so it never lands in shell history:
 *
 *   node scripts/hash-admin-password.mjs
 *   (type the password, press Enter)
 *
 * Also prints a fresh ADMIN_SESSION_SECRET when called with --with-secret.
 */
import { randomBytes, scrypt } from 'node:crypto';
import { createInterface } from 'node:readline';

const N = 2 ** 15;
const r = 8;
const p = 1;

const rl = createInterface({ input: process.stdin, output: process.stderr, terminal: false });
process.stderr.write('Admin password: ');
const password = await new Promise((resolve) => rl.once('line', resolve));
rl.close();
if (!password || password.length < 12) {
  console.error('\nUse at least 12 characters.');
  process.exit(1);
}

const salt = randomBytes(16);
const hash = await new Promise((resolve, reject) =>
  scrypt(password, salt, 32, { N, r, p, maxmem: 256 * 1024 * 1024 }, (error, key) =>
    error ? reject(error) : resolve(key)
  )
);
console.log(`ADMIN_PASSWORD_HASH=scrypt$${N}$${r}$${p}$${salt.toString('base64')}$${hash.toString('base64')}`);
if (process.argv.includes('--with-secret')) {
  console.log(`ADMIN_SESSION_SECRET=${randomBytes(48).toString('base64url')}`);
}
