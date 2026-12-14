import { Suspense } from 'react';
import { HomeScreen } from '@/components/screens/home-screen';

export default function Page() {
  return (
    <Suspense fallback={<div className="h-full bg-[#faf6f2]" />}>
      <HomeScreen />
    </Suspense>
  );
}
