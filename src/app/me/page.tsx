import { MeScreen } from '@/components/screens/me-screen';
import { loadVetWorkplace } from '@/lib/clinicProfile';
import { readVetActor } from '@/lib/vetActor';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string }>;
}) {
  const query = await searchParams;
  const actor = await readVetActor();
  if (!actor) {
    return <MeScreen profile={null} message="로그인 정보를 확인하지 못했습니다." />;
  }
  const loaded = await loadVetWorkplace(actor.accountId, actor.accessToken);
  if (!loaded.ok) return <MeScreen profile={null} message={loaded.message} />;
  return <MeScreen profile={loaded.profile} saved={query.saved === '1'} />;
}
