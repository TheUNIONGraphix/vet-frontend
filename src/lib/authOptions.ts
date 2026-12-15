import type { NextAuthOptions } from 'next-auth';
import CredentialsProvider from 'next-auth/providers/credentials';
import { loginWithGateway } from '@/lib/gatewayLogin';
import { readServerEnv } from '@/lib/serverEnv';

const SESSION_MAX_AGE = 60 * 60 * 24 * 7;
const SECURE_COOKIE = process.env.NODE_ENV === 'production';

export const VET_SESSION_COOKIE = `${SECURE_COOKIE ? '__Secure-' : ''}vet-auth.session-token`;

function authSecret() {
  return readServerEnv('NEXTAUTH_SECRET') || readServerEnv('AUTH_SECRET') || undefined;
}

export const authOptions: NextAuthOptions = {
  get secret() {
    return authSecret();
  },
  session: { strategy: 'jwt', maxAge: SESSION_MAX_AGE },
  pages: { signIn: '/' },
  cookies: {
    sessionToken: {
      name: VET_SESSION_COOKIE,
      options: { httpOnly: true, sameSite: 'lax', path: '/', secure: SECURE_COOKIE },
    },
    callbackUrl: {
      name: `${SECURE_COOKIE ? '__Secure-' : ''}vet-auth.callback-url`,
      options: { httpOnly: true, sameSite: 'lax', path: '/', secure: SECURE_COOKIE },
    },
    csrfToken: {
      name: `${SECURE_COOKIE ? '__Host-' : ''}vet-auth.csrf-token`,
      options: { httpOnly: true, sameSite: 'lax', path: '/', secure: SECURE_COOKIE },
    },
  },
  providers: [
    CredentialsProvider({
      name: 'Credentials',
      credentials: {
        loginId: { label: 'Login ID', type: 'text' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(credentials) {
        const loginId = typeof credentials?.loginId === 'string' ? credentials.loginId : '';
        const password = typeof credentials?.password === 'string' ? credentials.password : '';
        const result = await loginWithGateway(loginId, password);
        if (!result.ok) return null;
        return {
          id: result.user.id,
          name: result.user.name,
          email: result.user.loginId,
          loginId: result.user.loginId,
          accessToken: result.user.accessToken,
          refreshToken: result.user.refreshToken,
          role: result.user.role,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.springAccessToken = user.accessToken;
        token.refreshToken = user.refreshToken;
        token.loginId = user.loginId;
        token.role = user.role;
        token.id = user.id;
        token.name = user.name ?? token.loginId;
      }
      return token;
    },
    async session({ session, token }) {
      session.user = {
        id: token.id ?? '',
        name: token.name ?? token.loginId ?? '',
        email: token.loginId ?? '',
        loginId: token.loginId ?? '',
        role: token.role ?? '',
      };
      session.accessToken = typeof token.springAccessToken === 'string' ? token.springAccessToken : '';
      return session;
    },
  },
};
