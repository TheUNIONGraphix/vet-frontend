import Link from 'next/link';
import { Building2, Clock3, MapPin, Pencil, Phone, Stethoscope } from 'lucide-react';
import { LogoutButton, Screen, ScreenHeader, cardClass } from '@/components/shell/chrome';
import type { VetWorkplace } from '@/lib/clinicProfile';

const STATUS: Record<string, string> = {
  ACTIVE: '활동',
  SUSPENDED: '정지',
  RESTRICTED: '제한',
};

export function MeScreen({
  profile,
  message = '',
  saved = false,
}: {
  profile: VetWorkplace | null;
  message?: string;
  saved?: boolean;
}) {
  return (
    <Screen tab="me">
      <ScreenHeader title="마이페이지" back={false} />
      <div className="flex flex-col gap-4 px-6 py-6">
        <div className="flex justify-end lg:hidden">
          <LogoutButton className="flex min-h-11 items-center justify-center rounded-2xl px-4 text-sm font-bold text-[#8d7266]" />
        </div>
        {saved ? (
          <p className="rounded-2xl bg-[#f7e7db] px-4 py-3 text-sm font-bold text-[#4e3b3d]">
            수의사 정보를 저장했습니다.
          </p>
        ) : null}
        {message ? <p className="text-sm leading-6 text-[#c4513a]">{message}</p> : null}
        {profile ? <ProfileBody profile={profile} /> : <EmptyProfile />}
      </div>
    </Screen>
  );
}

function ProfileBody({ profile }: { profile: VetWorkplace }) {
  return (
    <>
      <section className={`flex flex-col items-center gap-3 px-5 py-6 text-center ${cardClass}`}>
        <Avatar name={profile.name} photoUrl={profile.photoUrl} />
        <div>
          <p className="text-xl leading-7 font-bold">{profile.name}</p>
          <p className="mt-1 text-sm leading-[22px] text-[#8d7266]">
            {profile.major} · {profile.specialty}
          </p>
        </div>
        <Link
          href="/me/edit"
          className="flex h-11 items-center gap-2 rounded-xl bg-[#4e3b3d] px-5 text-sm font-bold text-white"
        >
          <Pencil size={16} aria-hidden />
          정보 수정
        </Link>
      </section>
      <section className={cardClass}>
        <h2 className="flex items-center gap-2 border-b border-[#f3ebe7] px-4 py-3.5 text-sm font-bold">
          <Stethoscope size={16} aria-hidden />
          수의사 정보
        </h2>
        <Row label="성명" value={profile.name} />
        <Row label="전공" value={profile.major} />
        <Row label="진료분야" value={profile.specialty} />
        <Row label="면허번호" value={profile.licenseNo || '미등록'} />
        <Row label="상태" value={STATUS[profile.status] || profile.status || '미확인'} />
        <Row label="상담" value={profile.available ? '가능' : '불가'} />
      </section>
      <HospitalCard profile={profile} />
    </>
  );
}

function HospitalCard({ profile }: { profile: VetWorkplace }) {
  const hospital = profile.hospital;
  return (
    <section className={cardClass}>
      <h2 className="flex items-center gap-2 border-b border-[#f3ebe7] px-4 py-3.5 text-sm font-bold">
        <Building2 size={16} aria-hidden />
        소속 병원
      </h2>
      {hospital ? (
        <>
          <div className="flex items-center gap-3 px-4 py-3.5">
            {hospital.logoUrl ? (
              // Hospital logos are stored as remote URLs.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={hospital.logoUrl} alt="" className="size-12 rounded-2xl object-cover" />
            ) : (
              <span className="flex size-12 items-center justify-center rounded-2xl bg-[#f7e7db] text-sm font-bold">
                {hospital.name.slice(0, 1)}
              </span>
            )}
            <span className="min-w-0">
              <span className="block truncate text-base font-bold">{hospital.name}</span>
              {hospital.area ? (
                <span className="mt-0.5 block text-xs leading-5 text-[#8d7266]">{hospital.area}</span>
              ) : null}
            </span>
          </div>
          <Row label="주소" value={hospital.address || '미등록'} icon={MapPin} />
          <Row label="전화" value={hospital.tel || '미등록'} icon={Phone} />
          {hospital.hours.length > 0 ? (
            <div className="border-t border-[#f3ebe7] px-4 py-3.5">
              <p className="flex items-center gap-1.5 text-sm text-[#8d7266]">
                <Clock3 size={14} aria-hidden />
                진료시간
              </p>
              <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1">
                {hospital.hours.map((hour) => (
                  <li key={hour.day} className="flex justify-between text-sm">
                    <span className="text-[#8d7266]">{hour.day}</span>
                    <span className="font-medium">{hour.label}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </>
      ) : (
        <p className="px-4 py-4 text-sm leading-6 text-[#8d7266]">소속된 병원이 없습니다.</p>
      )}
    </section>
  );
}

function EmptyProfile() {
  return (
    <section className={`p-6 ${cardClass}`}>
      <p className="text-lg font-bold">등록된 수의사 정보가 없습니다.</p>
      <p className="mt-2 text-sm leading-6 text-[#8d7266]">
        로그인한 계정에 연결된 수의사와 병원 정보를 찾지 못했습니다.
      </p>
    </section>
  );
}

function Avatar({ name, photoUrl }: { name: string; photoUrl: string }) {
  if (photoUrl) {
    return (
      // Profile photos come from the media service.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={photoUrl} alt="" className="size-24 rounded-full object-cover ring-4 ring-[#f7e7db]" />
    );
  }
  return (
    <span className="flex size-24 items-center justify-center rounded-full bg-[#77565e] text-2xl font-bold text-white ring-4 ring-[#f7e7db]">
      {name.slice(0, 1) || '수'}
    </span>
  );
}

function Row({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon?: typeof MapPin;
}) {
  return (
    <div className="flex items-start justify-between gap-4 border-t border-[#f3ebe7] px-4 py-3.5 first:border-t-0">
      <span className="flex shrink-0 items-center gap-1.5 text-sm text-[#8d7266]">
        {Icon ? <Icon size={14} aria-hidden /> : null}
        {label}
      </span>
      <span className="text-right text-sm font-medium">{value}</span>
    </div>
  );
}
