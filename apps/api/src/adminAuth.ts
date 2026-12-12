import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Verifies the editorial session token that the web app issues at /api/admin/session
 * and forwards as a Bearer token. Format is defined in apps/web/src/lib/adminSession.ts:
 *   base64url(JSON {sub, exp}) + "." + base64url(HMAC-SHA256(ADMIN_SESSION_SECRET, firstPart))
 */

export type AdminIdentity = {
  id: string;
  email: string;
  role: 'admin';
};

export class AdminAuthError extends Error {
  statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = 'AdminAuthError';
    this.statusCode = statusCode;
  }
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

export function verifyAdminToken(
  token: string | undefined,
  { secret = process.env.ADMIN_SESSION_SECRET ?? '', emails = allowedAdminEmails(), now = Date.now() } = {}
): AdminIdentity {
  if (secret.length < 32) {
    throw new AdminAuthError('O login editorial não está configurado no servidor.', 503);
  }
  if (!token) throw new AdminAuthError('Sessão editorial ausente.', 401);

  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) {
    throw new AdminAuthError('Sessão editorial inválida ou expirada.', 401);
  }
  const expected = createHmac('sha256', secret).update(payload).digest();
  const given = Buffer.from(signature, 'base64url');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw new AdminAuthError('Sessão editorial inválida ou expirada.', 401);
  }

  let claims: { sub?: unknown; exp?: unknown };
  try {
    claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
  } catch {
    throw new AdminAuthError('Sessão editorial inválida ou expirada.', 401);
  }
  const email = String(claims.sub ?? '').toLowerCase();
  const exp = Number(claims.exp);
  if (!email || !Number.isFinite(exp) || exp * 1000 <= now) {
    throw new AdminAuthError('Sessão editorial inválida ou expirada.', 401);
  }
  if (!emails.has(email)) {
    throw new AdminAuthError('Este usuário não possui acesso editorial.', 403);
  }
  return { id: email, email, role: 'admin' };
}
