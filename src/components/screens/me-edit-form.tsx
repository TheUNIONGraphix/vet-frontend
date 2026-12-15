'use client';

import { useActionState, useState } from 'react';
import Link from 'next/link';
import { saveVetProfile } from '@/app/me/actions';
import { Screen, ScreenHeader, authFieldClass, cardClass } from '@/components/shell/chrome';
import type { VetWorkplace } from '@/lib/clinicProfile';

export function MeEditForm({ profile }: { profile: VetWorkplace }) {
  const [state, action, pending] = useActionState(saveVetProfile, null);
  const [preview, setPreview] = useState('');

  return (
    <Screen tab="me">
      <ScreenHeader title="정보 수정" />
      <form action={action} className="flex flex-col gap-4 px-6 py-6">
        <section className={`flex flex-col items-center gap-3 px-5 py-6 ${cardClass}`}>
          <label className="flex cursor-pointer flex-col items-center gap-3">
            {preview || profile.photoUrl ? (
              // The preview is the file the user just picked.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={preview || profile.photoUrl}
                alt="프로필 사진 미리보기"
                className="size-24 rounded-full object-cover ring-4 ring-[#f7e7db]"
              />
            ) : (
              <span className="flex size-24 items-center justify-center rounded-full bg-[#77565e] text-2xl font-bold text-white ring-4 ring-[#f7e7db]">
                {profile.name.slice(0, 1) || '수'}
              </span>
            )}
            <span className="rounded-full bg-[#f7e7db] px-3 py-1.5 text-xs font-bold text-[#77565e]">
              사진 변경
            </span>
            <input
              type="file"
              name="photo"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              onChange={(event) => {
                const file = event.target.files?.[0];
                setPreview(file ? URL.createObjectURL(file) : '');
              }}
            />
          </label>
          <p className="text-xs leading-5 text-[#8d7266]">JPG, PNG, WEBP · 10MB 이하</p>
        </section>
        <section className={`flex flex-col gap-4 p-5 ${cardClass}`}>
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">성명</span>
            <input name="name" defaultValue={profile.name} required maxLength={50} className={authFieldClass} />
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">전공</span>
            <input name="major" defaultValue={profile.major} required maxLength={100} className={authFieldClass} />
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">진료분야</span>
            <input
              name="specialty"
              defaultValue={profile.specialty}
              required
              maxLength={100}
              className={authFieldClass}
            />
          </label>
          <label className="flex flex-col gap-2">
            <span className="text-sm font-medium">면허번호</span>
            <input value={profile.licenseNo} readOnly aria-readonly className={`${authFieldClass} bg-[#f7e7db]`} />
          </label>
        </section>
        {state?.message ? <p className="text-sm leading-6 text-[#c4513a]">{state.message}</p> : null}
        <button
          type="submit"
          disabled={pending}
          className="flex h-12 items-center justify-center rounded-xl bg-[#4e3b3d] text-[15px] font-bold text-white disabled:bg-[#efe4dc] disabled:text-[#8d7266]"
        >
          {pending ? '저장 중…' : '저장'}
        </button>
        <Link
          href="/me"
          className="flex h-12 items-center justify-center rounded-xl border border-[#e6d8d2] bg-white text-[15px] font-bold"
        >
          취소
        </Link>
      </form>
    </Screen>
  );
}
