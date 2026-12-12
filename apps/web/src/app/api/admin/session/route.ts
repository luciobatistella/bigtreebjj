import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminPassword } from '../../../../lib/adminPassword';
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_SECONDS,
  allowedAdminEmails,
  signAdminSession,
  verifyAdminSession
} from '../../../../lib/adminSession';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// Small in-memory throttle: 8 failed attempts per IP per 15 minutes.
const failures = new Map<string, { count: number; resetAt: number }>();
const MAX_FAILURES = 8;
const WINDOW_MS = 15 * 60 * 1000;

function clientKey(request: NextRequest) {
  return request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.ip || 'unknown';
}

function isThrottled(key: string, now = Date.now()) {
  const entry = failures.get(key);
  if (!entry || entry.resetAt <= now) return false;
  return entry.count >= MAX_FAILURES;
}

function recordFailure(key: string, now = Date.now()) {
  const entry = failures.get(key);
  if (!entry || entry.resetAt <= now) failures.set(key, { count: 1, resetAt: now + WINDOW_MS });
  else entry.count += 1;
}

export async function GET(request: NextRequest) {
  try {
    const session = await verifyAdminSession(request.cookies.get(ADMIN_COOKIE)?.value);
    if (!session) return NextResponse.json({ authenticated: false }, { status: 401 });
    return NextResponse.json({ authenticated: true, authorized: true, user: { email: session.email } });
  } catch (error) {
    return NextResponse.json({ authenticated: false, error: (error as Error).message }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const key = clientKey(request);
  if (isThrottled(key)) {
    return NextResponse.json({ error: 'Muitas tentativas. Aguarde alguns minutos.' }, { status: 429 });
  }
  let body: { email?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Requisição inválida.' }, { status: 400 });
  }
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');

  try {
    const valid =
      allowedAdminEmails().has(email) && password.length > 0 && (await verifyAdminPassword(password));
    if (!valid) {
      recordFailure(key);
      return NextResponse.json({ error: 'E-mail ou senha inválidos.' }, { status: 401 });
    }
    failures.delete(key);
    const response = NextResponse.json({ authenticated: true, user: { email } });
    response.cookies.set(ADMIN_COOKIE, await signAdminSession(email), {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: ADMIN_SESSION_SECONDS
    });
    response.headers.set('Cache-Control', 'private, no-store');
    return response;
  } catch (error) {
    return NextResponse.json(
      { error: 'O login editorial não está configurado neste servidor.', detail: (error as Error).message },
      { status: 503 }
    );
  }
}

export async function DELETE() {
  const response = NextResponse.json({ signedOut: true });
  response.cookies.set(ADMIN_COOKIE, '', { httpOnly: true, path: '/', maxAge: 0 });
  return response;
}
