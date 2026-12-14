import { NextRequest, NextResponse } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { VET_SESSION_COOKIE } from '@/lib/authOptions';
import { readServerEnv } from '@/lib/serverEnv';

const PUBLIC_PREFIXES = ['/signup', '/find-id', '/find-password'];

function isPublicPath(pathname: string) {
  if (pathname === '/' || pathname === '/password') return true;
  return PUBLIC_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

async function hasSession(request: NextRequest) {
  const secret = readServerEnv('NEXTAUTH_SECRET') || readServerEnv('AUTH_SECRET');
  if (!secret) return false;
  try {
    const token = await getToken({ req: request, secret, cookieName: VET_SESSION_COOKIE });
    return typeof token?.springAccessToken === 'string' && token.springAccessToken.length > 0;
  } catch {
    return false;
  }
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const loggedIn = await hasSession(request);

  if (pathname === '/' && loggedIn) {
    return NextResponse.redirect(new URL('/home', request.url));
  }
  if (isPublicPath(pathname) || loggedIn) {
    return NextResponse.next();
  }
  return NextResponse.redirect(new URL('/', request.url));
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)'],
};
