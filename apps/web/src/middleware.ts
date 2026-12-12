import { NextResponse, type NextRequest } from 'next/server';
import { ADMIN_COOKIE, verifyAdminSession } from './lib/adminSession';

export async function middleware(request: NextRequest) {
  const isLogin = request.nextUrl.pathname === '/admin/login';
  let session = null;
  try {
    session = await verifyAdminSession(request.cookies.get(ADMIN_COOKIE)?.value);
  } catch {
    // Missing ADMIN_SESSION_SECRET: nobody is signed in; the login page explains it.
    if (!isLogin) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = '/admin/login';
      loginUrl.search = '';
      loginUrl.searchParams.set('error', 'configuration');
      return NextResponse.redirect(loginUrl);
    }
  }

  if (!isLogin && !session) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/admin/login';
    loginUrl.search = '';
    loginUrl.searchParams.set('next', `${request.nextUrl.pathname}${request.nextUrl.search}`);
    return NextResponse.redirect(loginUrl);
  }
  if (isLogin && session) {
    const adminUrl = request.nextUrl.clone();
    adminUrl.pathname = '/admin';
    adminUrl.search = '';
    return NextResponse.redirect(adminUrl);
  }
  const response = NextResponse.next();
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}

export const config = {
  matcher: ['/admin/:path*']
};
