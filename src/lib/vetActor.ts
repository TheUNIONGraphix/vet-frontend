import { cookies, headers } from 'next/headers';
import { getToken } from 'next-auth/jwt';
import { VET_SESSION_COOKIE } from '@/lib/authOptions';
import { readServerEnv } from '@/lib/serverEnv';

export type VetActor = {
  accountId: string;
  accessToken: string;
  name: string;
};

export async function readVetActor(): Promise<VetActor | null> {
  const secret = readServerEnv('NEXTAUTH_SECRET') || readServerEnv('AUTH_SECRET');
  if (!secret) return null;
  try {
    const token = await getToken({
      req: { cookies: await cookies(), headers: await headers() } as never,
      secret,
      cookieName: VET_SESSION_COOKIE,
    });
    const accessToken = typeof token?.springAccessToken === 'string' ? token.springAccessToken : '';
    const accountId = typeof token?.id === 'string' ? token.id : '';
    const name = typeof token?.name === 'string' ? token.name : '';
    if (!accessToken || !accountId) return null;
    return { accountId, accessToken, name };
  } catch {
    return null;
  }
}
