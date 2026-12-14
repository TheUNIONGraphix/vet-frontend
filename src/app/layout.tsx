import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Noto_Sans_KR } from 'next/font/google';
import AuthShell from '@/components/providers/AuthShell';
import { AppFrame } from '@/components/shell/desktop-stage';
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

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={`${notoSansKr.variable} h-dvh`}>
      <body className="h-dvh min-h-0 font-sans antialiased text-[#4e3b3d]">
        <Suspense fallback={null}>
          <AuthShell>
            <AppFrame>{children}</AppFrame>
          </AuthShell>
        </Suspense>
      </body>
    </html>
  );
}
