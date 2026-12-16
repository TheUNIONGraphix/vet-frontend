import { Suspense } from 'react';
import { cookies } from 'next/headers';
import { ScheduleScreen } from '@/components/screens/schedule-screen';
import { emptyDashboard, loadVetDashboard } from '@/lib/vetDashboard';
import { readVetActor } from '@/lib/vetActor';
import { readWeekCookie } from '@/lib/vetDashboardView';

export default function Page() {
  return (
    <Suspense fallback={<div className="h-full bg-[#faf6f2]" />}>
      <ScheduleLoader />
    </Suspense>
  );
}

async function ScheduleLoader() {
  const actor = await readVetActor();
  const savedWeek = readWeekCookie((await cookies()).get('vet-week')?.value);
  const dashboard = actor
    ? await loadVetDashboard(actor.accountId, actor.name, actor.accessToken, savedWeek, false)
    : emptyDashboard();
  return (
    <ScheduleScreen
      week={dashboard.week}
      hours={dashboard.hours}
      reservations={dashboard.reservations}
      message={dashboard.reservationMessage}
    />
  );
}
