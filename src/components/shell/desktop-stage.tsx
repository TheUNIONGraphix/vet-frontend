'use client';

import type { ReactNode } from 'react';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { SideNav } from '@/components/shell/chrome';
import { ConsultAlerts } from '@/components/shell/consult-alert';

const WORKSPACE = ['/home', '/schedule', '/live', '/community', '/me'];

function isWorkspace(pathname: string) {
  return WORKSPACE.some((path) => pathname === path || pathname.startsWith(`${path}/`));
}

export function AppFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (isWorkspace(pathname)) {
    return (
      <ConsultAlerts>
        <div className="flex h-full min-h-0 w-full overflow-hidden bg-[#faf6f2]">
          <SideNav />
          <div className="relative min-h-0 min-w-0 flex-1">{children}</div>
        </div>
      </ConsultAlerts>
    );
  }

  return (
    <div className="flex h-full min-h-0 w-full overflow-hidden bg-[#faf6f2] lg:gap-6 lg:bg-[#f6d1ab] lg:p-4 xl:p-6">
      <aside className="scrollbar-none hidden h-full min-h-0 w-[min(42%,520px)] shrink-0 flex-col gap-6 overflow-y-auto rounded-3xl bg-[#f7e7db] p-8 lg:flex">
        <p className="text-xs font-bold text-[#4e3b3d]">SMALL PAWS. BIG LOVE.</p>
        <h2 className="text-[28px] leading-normal font-bold text-[#4e3b3d]">
          수의사 상담을
          <br />
          이어서 진행하세요.
        </h2>
        <p className="text-[15px] leading-[22px] text-[#8d7266]">
          예약 일정과 실시간 상담을 한 화면에서 받습니다.
        </p>
        <Image
          src="/desktop/vet-consult.jpg"
          alt="수의사와 강아지, 고양이"
          width={500}
          height={342}
          priority
          draggable={false}
          className="h-auto max-h-[320px] w-full rounded-2xl object-cover"
        />
        <div className="flex flex-col gap-2">
          <p className="text-[17px] leading-normal font-bold text-[#4e3b3d]">작은 걱정도, 함께 돌봐요.</p>
          <p className="text-sm leading-normal text-[#8d7266]">일정, 상담, 기록을 넓은 화면에서 이어서 봅니다.</p>
        </div>
      </aside>
      <div className="flex min-h-0 min-w-0 flex-1 lg:overflow-hidden lg:rounded-[28px] lg:bg-[#faf6f2] lg:shadow-[0_18px_40px_rgba(78,59,61,0.12)]">
        <div className="h-full min-h-0 w-full">{children}</div>
      </div>
    </div>
  );
}
