'use client';

import { useEffect, useState } from 'react';
import { ScoreStars, Screen, ScreenHeader } from '@/components/shell/chrome';
import type { VetDashboard } from '@/lib/vetDashboard';

type CommunityTab = 'reviews' | 'comments';

export function CommunityScreen({ dashboard }: { dashboard: VetDashboard }) {
  const [tab, setTab] = useState<CommunityTab>('reviews');
  const average =
    dashboard.reviews.length === 0
      ? 0
      : dashboard.reviews.reduce((sum, item) => sum + item.score, 0) / dashboard.reviews.length;

  useEffect(() => {
    if (window.location.hash === '#comments') setTab('comments');
  }, []);

  return (
    <Screen tab="community">
      <ScreenHeader title="커뮤니티" back={false} />
      <div className="flex flex-col px-6 pt-2">
        <div className="flex gap-4 border-b border-[#efe4dc]" role="tablist" aria-label="커뮤니티 구분">
          <TabButton
            selected={tab === 'reviews'}
            onClick={() => {
              setTab('reviews');
              history.replaceState(null, '', '/community');
            }}
          >
            후기
          </TabButton>
          <TabButton
            selected={tab === 'comments'}
            onClick={() => {
              setTab('comments');
              history.replaceState(null, '', '/community#comments');
            }}
          >
            댓글
          </TabButton>
        </div>

        <p className="py-3 text-xs leading-[18px] text-[#7d6969]">
          {tab === 'reviews'
            ? dashboard.reviews.length === 0
              ? '받은 후기가 없습니다.'
              : `평균 ${average.toFixed(1)} · ${dashboard.reviews.length}건`
            : dashboard.commentMessage || `${dashboard.counts.comments}개의 댓글`}
        </p>

        {tab === 'reviews' ? (
          dashboard.reviews.length === 0 ? (
            <Empty>보호자가 남긴 후기가 여기에 모입니다.</Empty>
          ) : (
            <ul>
              {dashboard.reviews.map((item) => (
                <li key={item.id} className="border-b border-[#efe4dc] py-4">
                  <div className="flex items-start gap-2.5">
                    <Mark label={item.petName} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm leading-[22px] font-medium">{item.petName}</p>
                      <p className="text-xs leading-[18px] text-[#8d7266]">{item.when || '방금'}</p>
                    </div>
                    <ScoreStars score={item.score} />
                  </div>
                  <p className="mt-3 text-sm leading-[22px]">{item.note || '평점만 남겼습니다.'}</p>
                </li>
              ))}
            </ul>
          )
        ) : dashboard.commentMessage ? (
          <Empty>{dashboard.commentMessage}</Empty>
        ) : dashboard.comments.length === 0 ? (
          <Empty>커뮤니티에 남긴 댓글이 없습니다.</Empty>
        ) : (
          <ul id="comments">
            {dashboard.comments.map((item) => (
              <li key={item.id} className="border-b border-[#efe4dc] py-4">
                <div className="flex items-start gap-2.5">
                  <Mark label={item.title} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm leading-[22px] font-medium">{item.title}</p>
                    <p className="text-xs leading-[18px] text-[#8d7266]">{item.when || '댓글'}</p>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-[22px]">{item.content}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Screen>
  );
}

function TabButton({
  selected,
  onClick,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      onClick={onClick}
      className={`border-b py-2 text-sm leading-[22px] ${
        selected ? 'border-[#4e3b3d] font-medium text-[#4e3b3d]' : 'border-transparent text-[#8d7266]'
      }`}
    >
      {children}
    </button>
  );
}

function Mark({ label }: { label: string }) {
  return (
    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#e8d6d1] text-sm font-bold text-[#4e3b3d]">
      {label.trim().slice(0, 1) || '후'}
    </span>
  );
}

function Empty({ children }: { children: string }) {
  return <p className="py-8 text-center text-sm leading-6 text-[#8d7266]">{children}</p>;
}
