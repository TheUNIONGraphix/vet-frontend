'use client';

import Link from 'next/link';
import { CalendarDays, Stethoscope } from 'lucide-react';
import { LogoutButton, Screen, ScreenHeader, cardClass } from '@/components/shell/chrome';

export function HomeScreen() {
  return (
    <Screen tab="home">
      <ScreenHeader title="수의사 홈" back={false} />
      <div className="flex flex-col gap-4 px-6 py-6">
        <div className="flex justify-end lg:hidden">
          <LogoutButton className="flex min-h-11 items-center justify-center rounded-2xl px-4 text-sm font-bold text-[#8d7266]" />
        </div>
        <h2 className="text-xl leading-7 font-bold">오늘의 상담</h2>
        <Link href="/schedule" className={`flex items-center gap-4 p-5 ${cardClass}`}>
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#f7e7db] text-[#4e3b3d]">
            <CalendarDays size={22} />
          </span>
          <span className="min-w-0">
            <span className="block text-lg leading-7 font-bold">예약일정관리</span>
            <span className="mt-1 block text-sm leading-[22px] text-[#8d7266]">캘린더와 내원 예약 목록</span>
          </span>
        </Link>
        <Link href="/live" className={`flex items-center gap-4 p-5 ${cardClass}`}>
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-[#f7e7db] text-[#4e3b3d]">
            <Stethoscope size={22} />
          </span>
          <span className="min-w-0">
            <span className="block text-lg leading-7 font-bold">실시간상담관리</span>
            <span className="mt-1 block text-sm leading-[22px] text-[#8d7266]">상담 수신, 대기, 진행, 완료</span>
          </span>
        </Link>
      </div>
    </Screen>
  );
}
