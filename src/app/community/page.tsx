import { Suspense } from 'react';
import { CommunityScreen } from '@/components/screens/community-screen';
import { emptyDashboard, loadVetDashboard } from '@/lib/vetDashboard';
import { readVetActor } from '@/lib/vetActor';

export default function Page() {
  return (
    <Suspense fallback={<div className="h-full bg-[#faf6f2]" />}>
      <CommunityLoader />
    </Suspense>
  );
}

async function CommunityLoader() {
  const actor = await readVetActor();
  const dashboard = actor
    ? await loadVetDashboard(actor.accountId, actor.name, actor.accessToken)
    : emptyDashboard();
  return <CommunityScreen dashboard={dashboard} />;
}
