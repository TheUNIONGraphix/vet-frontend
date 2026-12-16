'use client';

import { useMemo, useState, useTransition } from 'react';
import { Briefcase, CalendarOff, ChevronLeft, ChevronRight } from 'lucide-react';
import { saveWeekPlan } from '@/app/schedule/actions';
import { ChoiceTabs, Screen, ScreenHeader, cardClass } from '@/components/shell/chrome';
import { dayLabels, type ReservationItem, type WeekPlan } from '@/lib/vetDashboardView';

function monthCells(year: number, month: number) {
  const first = new Date(year, month, 1);
  const start = (first.getDay() + 6) % 7;
  const days = new Date(year, month + 1, 0).getDate();
  const prevDays = new Date(year, month, 0).getDate();
  const cells: { day: number; outside: boolean }[] = [];
  for (let index = 0; index < start; index += 1) {
    cells.push({ day: prevDays - start + index + 1, outside: true });
  }
  for (let day = 1; day <= days; day += 1) cells.push({ day, outside: false });
  while (cells.length % 7 !== 0) cells.push({ day: cells.length - (start + days) + 1, outside: true });
  return cells;
}

function dateKey(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function ScheduleScreen({
  week,
  hours,
  reservations,
  message = '',
}: {
  week: WeekPlan;
  hours: { day: string; label: string }[];
  reservations: ReservationItem[];
  message?: string;
}) {
  const today = new Date();
  const [tab, setTab] = useState<'calendar' | 'list'>('calendar');
  const [cursor, setCursor] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [selected, setSelected] = useState(today.getDate());
  const [plan, setPlan] = useState(week);
  const [notice, setNotice] = useState(message);
  const [pending, startTransition] = useTransition();
  const days = dayLabels();
  const cells = useMemo(() => monthCells(cursor.getFullYear(), cursor.getMonth()), [cursor]);
  const label = `${cursor.getFullYear()}.${String(cursor.getMonth() + 1).padStart(2, '0')}`;
  const selectedKey = dateKey(cursor.getFullYear(), cursor.getMonth(), selected);
  const selectedItems = reservations.filter((item) => item.date === selectedKey);
  const marked = new Set(
    reservations
      .filter((item) => item.date.startsWith(`${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`))
      .map((item) => Number(item.date.slice(8))),
  );

  function toggleDay(index: number) {
    const previous = plan;
    const next = plan.map((working, day) => (day === index ? !working : working)) as WeekPlan;
    setPlan(next);
    setNotice('');
    startTransition(async () => {
      const result = await saveWeekPlan(next);
      if (!result.ok) {
        setPlan(previous);
        setNotice(result.message);
      }
    });
  }

  return (
    <Screen tab="schedule">
      <ScreenHeader title="출근 · 예약 일정" back={false} />
      <div className="flex flex-col gap-4 px-4 py-4 md:px-6">
        <section className={`p-4 ${cardClass}`}>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold">출근일 · 휴무</h2>
            <p className="text-xs text-[#8d7266]">{pending ? '저장 중' : '요일을 누르면 바뀝니다'}</p>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1.5">
            {days.map((day, index) => {
              const working = plan[index];
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={working}
                  disabled={pending}
                  onClick={() => toggleDay(index)}
                  className={`flex min-w-0 flex-col items-center gap-1 rounded-2xl px-1 py-2 ${
                    working ? 'bg-[#e7f2ea] text-[#38684f]' : 'bg-[#f8efe4] text-[#8a5a32]'
                  }`}
                >
                  <span className="text-xs font-bold">{day}</span>
                  {working ? <Briefcase size={16} aria-hidden /> : <CalendarOff size={16} aria-hidden />}
                  <span className="text-[10px] leading-4 font-bold">{working ? '출근' : '휴무'}</span>
                </button>
              );
            })}
          </div>
          {hours.length > 0 ? (
            <p className="mt-3 text-xs leading-5 text-[#8d7266]">
              병원 진료 {hours.map((hour) => `${hour.day} ${hour.label}`).join(' · ')}
            </p>
          ) : null}
          {notice ? <p className="mt-2 text-sm text-[#c4513a]">{notice}</p> : null}
        </section>

        <ChoiceTabs
          label="일정 보기"
          value={tab}
          options={[
            { id: 'calendar', label: '캘린더' },
            { id: 'list', label: '예약 목록' },
          ]}
          onChange={(id) => setTab(id === 'list' ? 'list' : 'calendar')}
        />

        {tab === 'calendar' ? (
          <div className={`grid gap-4 p-3 md:p-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)] lg:gap-6 ${cardClass}`}>
            <div className="min-w-0">
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  aria-label="이전 달"
                  className="flex size-11 items-center justify-center"
                  onClick={() => {
                    const next = new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1);
                    setCursor(next);
                    setSelected(1);
                  }}
                >
                  <ChevronLeft />
                </button>
                <p className="font-bold">{label}</p>
                <button
                  type="button"
                  aria-label="다음 달"
                  className="flex size-11 items-center justify-center"
                  onClick={() => {
                    const next = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1);
                    setCursor(next);
                    setSelected(1);
                  }}
                >
                  <ChevronRight />
                </button>
              </div>
              <div className="mt-3 grid grid-cols-7 text-center text-xs font-bold">
                {days.map((day, index) => (
                  <span key={day} className={plan[index] ? '' : 'text-[#c47b3a]'}>
                    {day}
                  </span>
                ))}
              </div>
              <div className="mt-2 grid grid-cols-7 gap-y-1 text-center text-sm">
                {cells.map((cell, index) => {
                  const active = !cell.outside && cell.day === selected;
                  const off = !plan[index % 7];
                  return (
                    <button
                      key={`${cell.day}-${index}`}
                      type="button"
                      onClick={() => {
                        if (!cell.outside) setSelected(cell.day);
                      }}
                      className={`mx-auto flex size-10 flex-col items-center justify-center rounded-lg md:size-12 ${
                        active ? 'bg-[#4e3b3d] text-white' : cell.outside ? 'text-[#cbb8ae]' : off ? 'text-[#8a5a32]' : ''
                      }`}
                    >
                      {cell.day}
                      {!cell.outside && marked.has(cell.day) ? (
                        <span className={`mt-0.5 size-1 rounded-full ${active ? 'bg-white' : 'bg-[#3165be]'}`} />
                      ) : (
                        <span className="mt-0.5 size-1" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="min-w-0 lg:border-l lg:border-[#e6d8d2] lg:pl-6">
              <p className="border-t border-[#e6d8d2] bg-[#faf6f2] px-2 py-2 text-center text-sm lg:border-t-0">
                {label}.{String(selected).padStart(2, '0')} · {plan[(new Date(cursor.getFullYear(), cursor.getMonth(), selected).getDay() + 6) % 7] ? '출근' : '휴무'}
                <span className="text-[#2e78e7]"> · 예약 {selectedItems.length}</span>
              </p>
              {selectedItems.length === 0 ? (
                <p className="px-2 py-4 text-sm text-[#8d7266]">이 날 예약이 없습니다.</p>
              ) : (
                selectedItems.map((item) => <ReservationRow key={item.id} item={item} />)
              )}
            </div>
          </div>
        ) : (
          <section>
            <div className="mb-3 flex items-center justify-between">
              <p className="font-bold">예약 목록</p>
              <p className="text-sm text-[#8d7266]">총 {reservations.length}건</p>
            </div>
            {reservations.length === 0 ? (
              <p className={`p-5 text-sm leading-6 text-[#8d7266] ${cardClass}`}>표시할 예약이 없습니다.</p>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {reservations.map((item) => (
                  <article key={item.id} className={`p-4 text-sm leading-6 ${cardClass}`}>
                    <p className="font-bold">
                      {item.petName} · {statusLabel(item.status)}
                    </p>
                    <p>
                      {item.date} {item.time}
                      {item.breed ? ` · ${item.breed}` : ''}
                    </p>
                    {item.subject ? <p>진료 {item.subject}</p> : null}
                    {item.memo ? <p>증상 {item.memo}</p> : null}
                  </article>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </Screen>
  );
}

function ReservationRow({ item }: { item: ReservationItem }) {
  return (
    <div className="border-t border-[#e6d8d2] px-2 py-3 text-sm">
      <p className="font-bold">
        {item.time} · {item.petName} · {statusLabel(item.status)}
      </p>
      <p className="mt-1 text-xs leading-5 text-[#8d7266]">
        {[item.breed, item.subject, item.memo].filter(Boolean).join(' · ') || '내원 예약'}
      </p>
    </div>
  );
}

function statusLabel(status: string) {
  if (status === 'PENDING') return '대기';
  if (status === 'CONFIRMED') return '확정';
  if (status === 'REJECTED') return '거절';
  if (status === 'CANCELLED') return '취소';
  return status;
}
