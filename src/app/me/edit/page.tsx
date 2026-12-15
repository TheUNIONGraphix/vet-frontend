import Link from 'next/link';
import { MeEditForm } from '@/components/screens/me-edit-form';
import { Screen, ScreenHeader, cardClass } from '@/components/shell/chrome';
import { loadVetWorkplace } from '@/lib/clinicProfile';
import { readVetActor } from '@/lib/vetActor';

export default async function Page() {
  const actor = await readVetActor();
  const loaded = actor ? await loadVetWorkplace(actor.accountId, actor.accessToken) : null;
  if (!actor || !loaded || !loaded.ok || !loaded.profile) {
    return (
      <Screen tab="me">
        <ScreenHeader title="정보 수정" />
        <div className="px-6 py-6">
          <section className={`p-6 ${cardClass}`}>
            <p className="text-sm leading-6 text-[#8d7266]">
              {loaded && !loaded.ok ? loaded.message : '수정할 수의사 정보가 없습니다.'}
            </p>
            <Link href="/me" className="mt-4 inline-flex text-sm font-bold">
              마이페이지로
            </Link>
          </section>
        </div>
      </Screen>
    );
  }
  return <MeEditForm profile={loaded.profile} />;
}
