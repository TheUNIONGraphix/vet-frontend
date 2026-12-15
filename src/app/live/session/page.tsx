'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { SessionScreen } from '@/components/screens/live-screen';

function SessionBody() {
  const params = useSearchParams();
  const mode = params.get('mode');
  const allowed = mode === 'video' || mode === 'chat' || mode === 'voice' || mode === 'both' || mode === 'thread' ? mode : 'both';
  return <SessionScreen mode={allowed} roomId={params.get('room') ?? ''} name={params.get('name') ?? '반려동물'} />;
}

export default function Page() {
  return (
    <Suspense fallback={<div className="h-full bg-[#faf6f2]" />}>
      <SessionBody />
    </Suspense>
  );
}
