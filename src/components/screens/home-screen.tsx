import type { ReactNode } from 'react';
import Link from 'next/link';
import { ScoreStars, Screen, ScreenHeader } from '@/components/shell/chrome';
import type { VetDashboard } from '@/lib/vetDashboard';
import { dayLabels } from '@/lib/vetDashboardView';

const METHOD: Record<string, string> = {
  chat: '채팅',
  voice: '음성',
  call: '음성',
  video: '화상',
};

const STATS = [
  { key: 'today', href: '/live', label: '오늘 상담', tone: 'bg-[#eedfd9] text-[#4e3b3d]' },
  { key: 'open', href: '/live', label: '진행 중', tone: 'bg-[#f5e4d2] text-[#805d3d]' },
  { key: 'done', href: '/live', label: '완료', tone: 'bg-[#e9dfeb] text-[#674b6b]' },
  { key: 'pending', href: '/schedule', label: '예약 대기', tone: 'bg-[#efe7e1] text-[#7d6969]' },
] as const;

export function HomeScreen({ dashboard }: { dashboard: VetDashboard }) {
  const days = dayLabels();
  const upcoming = dashboard.reservations.slice(0, 3);
  const counts = dashboard.counts;
  return (
    <Screen tab="home">
      <ScreenHeader title="수의사 홈" back={false} />
      <div className="flex flex-col gap-8 px-6 pt-5">
        <section className="flex flex-col gap-1">
          <h2 className="text-xl leading-7 font-bold">오늘 상담을 이어서 보세요</h2>
          <p className="text-xs leading-[18px] text-[#7d6969]">
            {dashboard.hospitalName || '상담, 예약, 후기를 한곳에서 살펴보세요.'}
          </p>
        </section>

        <section className="grid grid-cols-2 gap-3" aria-label="오늘 현황">
          {STATS.map((item) => (
            <Link
              key={item.key}
              href={item.href}
              className={`flex h-[72px] min-w-0 flex-col justify-center rounded-[20px] px-4 ${item.tone}`}
            >
              <span className="text-xl leading-7 font-bold">{counts[item.key]}</span>
              <span className="text-sm leading-[1.45] font-medium">{item.label}</span>
            </Link>
          ))}
        </section>

        <section className="flex flex-col gap-4">
          <SectionHead
            title="이번 주 출근"
            description="일정에서 출근과 휴무를 바꿀 수 있어요"
            href="/schedule"
            action="설정"
          />
          <div className="grid grid-cols-7 gap-1.5 rounded-[22px] bg-[#fffcf9] p-3">
            {days.map((day, index) => {
              const working = dashboard.week[index];
              return (
                <div key={day} className="flex min-w-0 flex-col items-center gap-1">
                  <span className="text-xs font-bold">{day}</span>
                  <span
                    className={`flex h-8 w-full items-center justify-center rounded-full text-[10px] leading-4 font-bold ${
                      working ? 'bg-[#e7f0ea] text-[#38684f]' : 'bg-[#f7efe4] text-[#c47b3a]'
                    }`}
                  >
                    {working ? '출근' : '휴무'}
                  </span>
                </div>
              );
            })}
          </div>
          {dashboard.hours.length > 0 ? (
            <p className="text-xs leading-[18px] text-[#7d6969]">
              병원 진료 {dashboard.hours.map((hour) => `${hour.day} ${hour.label}`).join(' · ')}
            </p>
          ) : null}
        </section>

        <section className="flex flex-col gap-4">
          <SectionHead
            title="다가오는 예약"
            description={`대기 ${counts.pending} · 확정 ${counts.confirmed}`}
            href="/schedule"
            action="일정 보기"
          />
          {dashboard.reservationMessage ? (
            <Note tone="danger">{dashboard.reservationMessage}</Note>
          ) : upcoming.length === 0 ? (
            <Note>예정된 내원 예약이 없습니다.</Note>
          ) : (
            <ul className="flex flex-col gap-3">
              {upcoming.map((item) => (
                <li key={item.id}>
                  <Link
                    href="/schedule"
                    className="block rounded-[22px] border border-[#e6d8d2] bg-[#fffcf9] p-4"
                  >
                    <p className="text-base leading-6 font-bold">
                      {item.date.slice(5).replace('-', '.')} {item.time}
                    </p>
                    <p className="mt-1 text-sm leading-6 text-[#4e3b3d]">{item.petName}</p>
                    <p className="mt-1 text-xs leading-[18px] text-[#7d6969]">
                      {statusLabel(item.status)}
                      {item.subject ? ` · ${item.subject}` : ''}
                      {item.memo ? ` · ${item.memo}` : ''}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="flex flex-col gap-4">
          <SectionHead
            title="최근 상담"
            description={`진행 ${counts.open} · 완료 ${counts.done}`}
            href="/live"
            action="상담 관리"
          />
          {dashboard.consults.length === 0 ? (
            <Note>아직 상담 내역이 없습니다.</Note>
          ) : (
            <div className="overflow-hidden rounded-[22px] border border-[#e6d8d2] bg-[#fffcf9]">
              {dashboard.consults.map((item, index) => (
                <Link
                  key={item.id}
                  href="/live"
                  className={`block px-4 py-3.5 ${index > 0 ? 'border-t border-[#efe4dc]' : ''}`}
                >
                  <span className="flex items-center justify-between gap-3">
                    <span className="truncate text-sm font-bold">{item.petName}</span>
                    <span className="shrink-0 text-xs text-[#7d6969]">{item.when}</span>
                  </span>
                  <span className="mt-1 block truncate text-sm leading-6 text-[#7d6969]">
                    {item.status === 'open' ? '진행 중' : '완료'} · {METHOD[item.method] || item.method}
                    {item.preview ? ` · ${item.preview}` : ''}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-4">
          <SectionHead title="받은 후기" description={`${counts.reviews}건`} href="/community" action="후기 보기" />
          {dashboard.reviews.length === 0 ? (
            <Note>받은 후기가 없습니다.</Note>
          ) : (
            <FeedList>
              {dashboard.reviews.slice(0, 3).map((item) => (
                <li key={item.id} className="px-4 py-3.5">
                  <span className="flex items-center justify-between gap-2">
                    <ScoreStars score={item.score} />
                    <span className="text-xs text-[#7d6969]">{item.when}</span>
                  </span>
                  <p className="mt-2 text-sm font-bold">{item.petName}</p>
                  <p className="mt-1 line-clamp-2 text-sm leading-6 text-[#4e3b3d]">
                    {item.note || '평점만 남겼습니다.'}
                  </p>
                </li>
              ))}
            </FeedList>
          )}
        </section>

        <section className="flex flex-col gap-4">
          <SectionHead
            title="내가 쓴 댓글"
            description={`${counts.comments}건`}
            href="/community#comments"
            action="댓글 보기"
          />
          {dashboard.commentMessage ? (
            <Note tone="danger">{dashboard.commentMessage}</Note>
          ) : dashboard.comments.length === 0 ? (
            <Note>남긴 댓글이 없습니다.</Note>
          ) : (
            <FeedList>
              {dashboard.comments.slice(0, 3).map((item) => (
                <li key={item.id} className="px-4 py-3.5">
                  <p className="truncate text-sm font-bold">{item.title}</p>
                  <p className="mt-1 line-clamp-2 text-sm leading-6 text-[#4e3b3d]">{item.content}</p>
                </li>
              ))}
            </FeedList>
          )}
        </section>
      </div>
    </Screen>
  );
}

function SectionHead({
  title,
  description,
  href,
  action,
}: {
  title: string;
  description: string;
  href: string;
  action: string;
}) {
  return (
    <div className="flex items-end justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-xl leading-7 font-bold">{title}</h2>
        <p className="text-xs leading-[18px] text-[#7d6969]">{description}</p>
      </div>
      <Link href={href} className="shrink-0 text-xs font-bold text-[#77565e]">
        {action}
      </Link>
    </div>
  );
}

function FeedList({ children }: { children: ReactNode }) {
  return (
    <ul className="divide-y divide-[#efe4dc] overflow-hidden rounded-[22px] border border-[#e6d8d2] bg-[#fffcf9]">
      {children}
    </ul>
  );
}

function Note({ children, tone = 'muted' }: { children: ReactNode; tone?: 'muted' | 'danger' }) {
  return (
    <p className={`text-xs leading-[18px] ${tone === 'danger' ? 'text-[#c4513a]' : 'text-[#7d6969]'}`}>
      {children}
    </p>
  );
}

function statusLabel(status: string) {
  if (status === 'PENDING') return '대기';
  if (status === 'CONFIRMED') return '확정';
  if (status === 'REJECTED') return '거절';
  if (status === 'CANCELLED') return '취소';
  return status;
}
