import { Suspense } from 'react';
import type { Metadata, Viewport } from 'next';
import { Noto_Sans_KR } from 'next/font/google';
import AuthShell from '@/components/providers/AuthShell';
import { AppFrame } from '@/components/shell/desktop-stage';
import { KeyboardViewport } from '@/components/shell/keyboard-viewport';
import { VetProfileProvider, type VetHeaderProfile } from '@/components/shell/vet-profile';
import { loadVetWorkplace } from '@/lib/clinicProfile';
import { readVetActor } from '@/lib/vetActor';
import './globals.css';

const notoSansKr = Noto_Sans_KR({
  weight: ['400', '500', '700'],
  subsets: ['latin'],
  variable: '--font-noto',
});

export const metadata: Metadata = {
  title: 'PawInTalk 수의사',
  description: '수의사 상담 전용',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  interactiveWidget: 'resizes-content',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={notoSansKr.variable}>
      <body className="min-h-0 font-sans antialiased text-[#4e3b3d]">
        <KeyboardViewport />
        <Suspense fallback={null}>
          <AuthShell>
            <Suspense fallback={<AppFrame>{children}</AppFrame>}>
              <ProfileFrame>{children}</ProfileFrame>
            </Suspense>
          </AuthShell>
        </Suspense>
      </body>
    </html>
  );
}

async function ProfileFrame({ children }: { children: React.ReactNode }) {
  return (
    <VetProfileProvider profile={await loadHeaderProfile()}>
      <AppFrame>{children}</AppFrame>
    </VetProfileProvider>
  );
}

async function loadHeaderProfile(): Promise<VetHeaderProfile | null> {
  const actor = await readVetActor();
  if (!actor) return null;
  const loaded = await loadVetWorkplace(actor.accountId, actor.accessToken);
  if (!loaded.ok || !loaded.profile?.name) return null;
  return {
    name: loaded.profile.name,
    major: loaded.profile.major,
    specialty: loaded.profile.specialty,
    photoUrl: loaded.profile.photoUrl,
    hospitalName: loaded.profile.hospital?.name ?? '',
  };
}
