'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { Bell, CalendarDays, Check, ChevronLeft, Home, LogOut, MessageCircle, Star, Stethoscope, UserRound } from 'lucide-react';
import { useConsultAlerts } from '@/components/shell/consult-alert';
import { profileCaption, useWorkspaceProfile } from '@/components/shell/vet-profile';

export type VetTab = 'home' | 'schedule' | 'live' | 'community' | 'me';

const TABS: { id: VetTab; href: string; label: string; short: string; icon: typeof Home }[] = [
  { id: 'home', href: '/home', label: '홈', short: '홈', icon: Home },
  { id: 'schedule', href: '/schedule', label: '예약 일정', short: '일정', icon: CalendarDays },
  { id: 'live', href: '/live', label: '실시간 상담', short: '상담', icon: Stethoscope },
  { id: 'community', href: '/community', label: '커뮤니티', short: '커뮤니티', icon: MessageCircle },
  { id: 'me', href: '/me', label: '마이페이지', short: '마이', icon: UserRound },
];

export const cardClass = 'rounded-[22px] border border-[#e6d8d2] bg-[#fffcf9]';

export function ScoreStars({ score }: { score: number }) {
  const filled = Math.max(0, Math.min(5, Math.round(score)));
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`평점 ${score}`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          size={14}
          aria-hidden
          className={value <= filled ? 'fill-[#c47b3a] text-[#c47b3a]' : 'text-[#e6d8d2]'}
        />
      ))}
    </span>
  );
}

export const authFieldClass =
  'h-14 w-full rounded-xl border border-[#e6d8d2] bg-white px-3.5 text-[16px] leading-6 text-[#4e3b3d] outline-none placeholder:text-[#8d7266] focus-visible:border-[#e6d8d2] focus-visible:shadow-[0_0_0_3px_#f7e7db]';

export function Screen({
  children,
  tab,
  overlay,
  fit = false,
  fluid = false,
}: {
  children: ReactNode;
  tab?: VetTab;
  overlay?: ReactNode;
  fit?: boolean;
  fluid?: boolean;
}) {
  return (
    <div className="relative flex h-full min-h-0 w-full flex-col bg-[#faf6f2] text-[#4e3b3d]">
      {fit ? (
        <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden">
          {children}
        </div>
      ) : (
        <div className="scrollbar-none min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
          <div
            className={`mx-auto flex min-h-full w-full min-w-0 flex-col ${
              fluid ? '' : 'md:max-w-[880px] lg:max-w-6xl'
            } ${tab ? 'pb-28 lg:pb-8' : ''}`}
          >
            {children}
          </div>
        </div>
      )}
      {tab ? <TabBar active={tab} /> : null}
      {overlay}
    </div>
  );
}

export function ScreenHeader({
  title,
  back = true,
  wide = false,
}: {
  title: string;
  back?: boolean;
  wide?: boolean;
}) {
  const router = useRouter();
  const alerts = useConsultAlerts();
  const profile = useWorkspaceProfile();
  const count = alerts?.count ?? 0;
  const caption = profile ? profileCaption(profile) : '';
  return (
    <header
      className={`sticky top-0 z-20 shrink-0 bg-[#faf6f2] ${wide ? 'px-6 lg:px-10' : 'px-4 md:px-6'}`}
    >
      <div className="flex min-h-12 items-center gap-2">
        {back ? (
          <button
            type="button"
            aria-label="뒤로가기"
            onClick={() => router.back()}
            className="flex size-11 shrink-0 items-center justify-center"
          >
            <ChevronLeft size={24} />
          </button>
        ) : profile ? null : (
          <span className="size-11 shrink-0" />
        )}
        {profile ? (
          <Link href="/me" className="flex min-w-0 flex-1 items-center gap-2.5 py-2 text-left">
            <HeaderAvatar name={profile.name} photoUrl={profile.photoUrl} />
            <span className="min-w-0">
              <span className="block truncate text-sm leading-5 font-bold text-[#4e3b3d]">{profile.name}</span>
              {caption ? (
                <span className="block truncate text-xs leading-4 text-[#8d7266]">{caption}</span>
              ) : null}
            </span>
          </Link>
        ) : (
          <h1 className="min-w-0 flex-1 text-center text-sm leading-[22px] font-medium text-[#4e3b3d]">
            {title}
          </h1>
        )}
        {alerts ? (
          <button
            type="button"
            aria-label={count > 0 ? `알림 ${count}건` : '알림'}
            onClick={alerts.open}
            className="relative flex size-11 shrink-0 items-center justify-center"
          >
            <Bell size={22} />
            {count > 0 ? (
              <span className="absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-[#c4513a] px-1 text-[10px] leading-4 font-bold text-white">
                {count > 9 ? '9+' : count}
              </span>
            ) : null}
          </button>
        ) : (
          <p className="shrink-0 text-[22px] leading-none font-bold text-[#4e3b3d]">PawInTalk</p>
        )}
      </div>
      {profile ? (
        <h1 className={back ? 'pb-2 text-center text-sm leading-[22px] font-medium text-[#4e3b3d]' : 'sr-only'}>
          {title}
        </h1>
      ) : null}
    </header>
  );
}

function HeaderAvatar({ name, photoUrl }: { name: string; photoUrl: string }) {
  if (photoUrl) {
    return (
      // Profile photos come from the media service.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={photoUrl} alt="" className="size-9 shrink-0 rounded-full object-cover" />
    );
  }
  return (
    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#77565e] text-sm font-bold text-white">
      {name.slice(0, 1) || '수'}
    </span>
  );
}

export function TabBar({ active }: { active: VetTab }) {
  return (
    <nav
      aria-label="하단 메뉴"
      className="pointer-events-none absolute inset-x-0 bottom-4 z-30 flex justify-center px-4 lg:hidden"
    >
      <div className="pointer-events-auto grid h-[68px] w-full max-w-[420px] grid-cols-5 overflow-hidden rounded-[28px] bg-white/95 shadow-[0_12px_28px_rgba(42,36,34,0.2)] backdrop-blur-md">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const on = tab.id === active;
          return (
            <Link
              key={tab.id}
              href={tab.href}
              aria-current={on ? 'page' : undefined}
              className={`flex min-w-0 flex-col items-center justify-center gap-1 px-0.5 text-center text-[11px] leading-4 font-bold ${
                on ? 'text-[#4e3b3d]' : 'text-[#8d7266]'
              }`}
            >
              <Icon size={22} strokeWidth={on ? 2.4 : 1.8} className="shrink-0" />
              <span className="truncate">{tab.short}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function SideNav() {
  const pathname = usePathname();
  return (
    <aside className="hidden h-full w-[272px] shrink-0 flex-col border-r border-[#e6d8d2] bg-[#fffcf9] lg:flex">
      <div className="px-6 pt-8 pb-4">
        <p className="text-[27px] leading-[1.45] font-bold text-[#4e3b3d]">PawInTalk</p>
        <p className="mt-1 text-sm leading-[22px] text-[#8d7266]">수의사 상담</p>
      </div>
      <nav aria-label="주요 메뉴" className="scrollbar-none flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const on =
            tab.href === '/home'
              ? pathname === '/home'
              : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.id}
              href={tab.href}
              aria-current={on ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-2xl px-4 py-3 text-sm leading-5 font-bold ${
                on ? 'bg-[#e8d6d1] text-[#4e3b3d]' : 'text-[#8d7266] hover:bg-[#f7e7db]'
              }`}
            >
              <Icon size={20} strokeWidth={on ? 2.4 : 1.8} />
              <span>{tab.label}</span>
            </Link>
          );
        })}
      </nav>
      <div className="px-3 pt-2 pb-2">
        <LogoutButton className="flex min-h-11 w-full items-center justify-center rounded-2xl px-4 text-sm font-bold text-[#8d7266] hover:bg-[#f7e7db]" />
      </div>
      <p className="px-6 py-4 text-xs font-bold text-[#8d7266]">SMALL PAWS. BIG LOVE.</p>
    </aside>
  );
}

export function LogoutButton({ className }: { className?: string }) {
  const [pending, setPending] = useState(false);
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        setPending(true);
        void signOut({ callbackUrl: '/' });
      }}
      className={className}
    >
      <span className="inline-flex items-center justify-center gap-2">
        <LogOut size={16} aria-hidden />
        {pending ? '로그아웃 중' : '로그아웃'}
      </span>
    </button>
  );
}

export function ChoiceTabs({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { id: string; label: string }[];
  onChange: (id: string) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="grid gap-1 rounded-[18px] bg-white p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((option) => {
        const on = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            role="tab"
            aria-selected={on}
            onClick={() => onChange(option.id)}
            className={`flex min-h-11 items-center justify-center rounded-[14px] px-2 text-center text-sm leading-5 font-bold ${
              on ? 'bg-[#4e3b3d] text-white' : 'text-[#8d7266]'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function BrandMark() {
  return <p className="text-[22px] leading-none font-bold text-[#4e3b3d]">쌔드특</p>;
}

export function SoftCheck({
  checked,
  onChange,
  label,
  size = 'md',
  strong = false,
  block = false,
}: {
  checked: boolean;
  onChange: () => void;
  label: ReactNode;
  size?: 'sm' | 'md';
  strong?: boolean;
  block?: boolean;
}) {
  const box = size === 'sm' ? 'size-4 rounded-[4px]' : 'size-5 rounded-md';
  return (
    <label
      className={`${block ? 'flex min-w-0 flex-1' : 'inline-flex'} cursor-pointer items-center gap-2 text-left text-[#4e3b3d] ${
        strong ? 'text-base leading-6 font-bold' : 'text-sm leading-[22px]'
      }`}
    >
      <span className={`relative inline-flex shrink-0 ${size === 'sm' ? 'size-4' : 'size-5'}`}>
        <input
          type="checkbox"
          checked={checked}
          onChange={onChange}
          className={`absolute inset-0 cursor-pointer appearance-none border border-[#e6d8d2] bg-white peer checked:border-transparent checked:bg-[#4e3b3d] ${box}`}
        />
        <Check
          aria-hidden
          strokeWidth={3}
          className={`pointer-events-none absolute inset-0 m-auto text-white opacity-0 peer-checked:opacity-100 ${
            size === 'sm' ? 'size-3' : 'size-3.5'
          }`}
        />
      </span>
      <span className="min-w-0 flex-1">{label}</span>
    </label>
  );
}

export function Field({
  label,
  ...props
}: { label?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="flex min-w-0 flex-col gap-2">
      {label ? <span className="text-sm leading-[22px] font-medium text-[#4e3b3d]">{label}</span> : null}
      <input {...props} className={authFieldClass} />
    </label>
  );
}

export function PrimaryButton({
  children,
  enabled = true,
  ...props
}: { enabled?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      disabled={!enabled || props.disabled}
      className={`flex h-12 w-full items-center justify-center rounded-xl border-0 text-[15px] leading-[22px] font-bold shadow-none outline-none disabled:opacity-100 ${
        enabled ? 'bg-[#4e3b3d] text-white' : 'bg-[#efe4dc] text-[#8d7266]'
      }`}
    >
      {children}
    </button>
  );
}

export function PetFacts({
  name = '',
  symptoms = '',
  method = '',
}: {
  name?: string;
  symptoms?: string;
  method?: string;
}) {
  const pet = name.trim() || '반려동물';
  const symptom = symptoms.trim();
  const channel = method === 'video' ? '화상' : method === 'voice' ? '음성' : method === 'chat' ? '채팅' : method.trim();
  return (
    <p className="text-sm leading-6 text-[#4e3b3d]">
      이름: {pet}
      {symptom ? (
        <>
          <br />
          증상: {symptom}
        </>
      ) : null}
      {channel ? (
        <>
          <br />
          상담 방식: {channel}
        </>
      ) : null}
    </p>
  );
}
