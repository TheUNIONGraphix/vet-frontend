import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { HomeScreen } from '@/components/screens/home-screen';
import { emptyDashboard, loadVetDashboard } from '@/lib/vetDashboard';
import { readVetActor } from '@/lib/vetActor';
import { readWeekCookie } from '@/lib/vetDashboardView';

export default function Page() {
  return (
    <Suspense fallback={<div className="h-full bg-[#faf6f2]" />}>
      <HomeLoader />
    </Suspense>
  );
}

async function HomeLoader() {
  const actor = await readVetActor();
  const savedWeek = readWeekCookie((await cookies()).get('vet-week')?.value);
  const dashboard = actor
    ? await loadVetDashboard(actor.accountId, actor.name, actor.accessToken, savedWeek)
    : emptyDashboard();
  return <HomeScreen dashboard={dashboard} />;
}
