'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { ChoiceTabs, Screen, ScreenHeader, cardClass } from '@/components/shell/chrome';

const APPOINTMENTS = [
  { name: '초코', time: '13:00', method: '화상+채팅', symptom: '호흡기', day: 6 },
  { name: '콘', time: '14:00', method: '채팅', symptom: '호흡기', day: 11 },
  { name: '감자', time: '17:00', method: '화상+채팅', symptom: '호흡기', day: 19 },
  { name: '초코', time: '13:00', method: '화상+채팅', symptom: '호흡기', day: 27 },
  { name: '콘', time: '14:00', method: '채팅', symptom: '호흡기', day: 27 },
  { name: '감자', time: '17:00', method: '화상+채팅', symptom: '호흡기', day: 27 },
];

const REQUESTS = [
  { name: '감자', kind: '강아지', breed: '말티즈', age: '5세', gender: '여아 (중성화x)', weight: '3kg', when: '2026.10.03 13:00', method: '화상+채팅', symptom: '호흡기' },
  { name: '초코', kind: '강아지', breed: '말티즈', age: '5세', gender: '여아 (중성화x)', weight: '3kg', when: '2026.10.03 15:00', method: '채팅', symptom: '호흡기' },
];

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

export function ScheduleScreen({ initialTab = 'calendar' }: { initialTab?: 'calendar' | 'list' }) {
  const [tab, setTab] = useState(initialTab);
  const [cursor, setCursor] = useState(new Date(2027, 9, 1));
  const [selected, setSelected] = useState(27);
  const cells = useMemo(() => monthCells(cursor.getFullYear(), cursor.getMonth()), [cursor]);
  const marked = new Set(APPOINTMENTS.map((item) => item.day));
  const selectedItems = APPOINTMENTS.filter((item) => item.day === selected);
  const label = `${cursor.getFullYear()}.${String(cursor.getMonth() + 1).padStart(2, '0')}`;

  return (
    <Screen tab="schedule">
      <ScreenHeader title="내원 예약·일정 관리" />
      <div className="px-4 pt-4 md:px-6">
        <ChoiceTabs
          label="일정 보기"
          value={tab}
          options={[
            { id: 'calendar', label: '캘린더' },
            { id: 'list', label: '내원예약일정' },
          ]}
          onChange={(id) => setTab(id === 'list' ? 'list' : 'calendar')}
        />
      </div>
      {tab === 'calendar' ? (
        <div className="px-4 py-4 md:px-6">
          <div className={`grid gap-4 p-3 md:p-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(280px,0.85fr)] lg:gap-6 ${cardClass}`}>
            <div className="min-w-0">
              <div className="flex items-center justify-between px-1">
                <button
                  type="button"
                  aria-label="이전 달"
                  className="flex size-11 items-center justify-center"
                  onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1))}
                >
                  <ChevronLeft />
                </button>
                <p className="font-bold">{label}</p>
                <button
                  type="button"
                  aria-label="다음 달"
                  className="flex size-11 items-center justify-center"
                  onClick={() => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1))}
                >
                  <ChevronRight />
                </button>
              </div>
              <div className="mt-3 grid grid-cols-7 text-center text-xs font-bold">
                {['월', '화', '수', '목', '금', '토', '일'].map((day) => (
                  <span key={day}>{day}</span>
                ))}
              </div>
              <div className="mt-2 grid grid-cols-7 gap-y-1 text-center text-sm">
                {cells.map((cell, index) => {
                  const active = !cell.outside && cell.day === selected;
                  return (
                    <button
                      key={`${cell.day}-${index}`}
                      type="button"
                      onClick={() => {
                        if (!cell.outside) setSelected(cell.day);
                      }}
                      className={`mx-auto flex size-10 flex-col items-center justify-center rounded-lg md:size-12 ${
                        active ? 'bg-[#4e3b3d] text-white' : cell.outside ? 'text-[#cbb8ae]' : ''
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
              <div className="border-t border-[#e6d8d2] bg-[#faf6f2] px-2 py-2 text-center text-sm lg:border-t-0">
                일정 <span className="text-[#2e78e7]">({selectedItems.length})</span>
              </div>
              {selectedItems.map((item) => (
                <div key={`${item.name}-${item.time}`} className="border-t border-[#e6d8d2] px-2 py-3 text-sm">
                  <p>
                    {label}.{String(selected).padStart(2, '0')} / {item.time}
                  </p>
                  <p className="mt-1 text-xs leading-5">
                    이름 {item.name} · 증상 {item.symptom} · 상담방식 {item.method}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <div className="px-4 py-4 md:px-6">
          <div className="mb-3 flex items-center justify-between">
            <p className="font-bold">상담예약 목록</p>
            <p className="text-sm text-[#8d7266]">총 {REQUESTS.length}건</p>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {REQUESTS.map((item) => (
              <article key={item.when} className={`min-w-0 p-4 text-sm leading-6 ${cardClass}`}>
                <p className="font-bold">{item.name}</p>
                <p>
                  분류: {item.kind} · 종류: {item.breed}
                </p>
                <p>
                  나이: {item.age} · 체중: {item.weight} · 성별: {item.gender}
                </p>
                <p>증상: {item.symptom}</p>
                <p>상담일자: {item.when}</p>
                <p>상담방식: {item.method}</p>
              </article>
            ))}
          </div>
        </div>
      )}
    </Screen>
  );
}
