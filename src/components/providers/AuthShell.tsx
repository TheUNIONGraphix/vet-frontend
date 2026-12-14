import { unstable_rethrow } from 'next/navigation';
import { connection } from 'next/server';
import { getServerSession } from 'next-auth';
import { AuthProvider, type AuthViewer } from '@/components/providers/AuthProvider';
import { authOptions } from '@/lib/authOptions';
import { readServerEnv } from '@/lib/serverEnv';

export default async function AuthShell({ children }: { children: React.ReactNode }) {
  await connection();
  const session = await shellSession();
  return <AuthProvider user={session.user}>{children}</AuthProvider>;
}

async function shellSession() {
  const empty = { user: null };
  if (!readServerEnv('NEXTAUTH_SECRET') && !readServerEnv('AUTH_SECRET')) {
    return empty;
  }
  try {
    const session = await getServerSession(authOptions);
    const account = session?.user;
    const user: AuthViewer | null = account?.id
      ? {
          name: account.name || account.loginId || '수의사',
          loginId: account.loginId ?? '',
          role: account.role ?? '',
        }
      : null;
    return { user };
  } catch (error) {
    unstable_rethrow(error);
    return empty;
  }
}
