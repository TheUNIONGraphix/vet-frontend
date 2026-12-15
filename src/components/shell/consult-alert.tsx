'use client';

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { acceptWaitingConsult, rejectWaitingConsult } from '@/lib/liveActions';

export type ConsultAlertApi = {
  count: number;
  open: () => void;
};

export const ConsultAlertContext = createContext<ConsultAlertApi | null>(null);

export function useConsultAlerts() {
  return useContext(ConsultAlertContext);
}

type IncomingConsult = {
  requestUuid: string;
  offerId?: string;
  roomId: string;
  petName: string;
  symptoms: string;
  department: string;
  method: string;
  hospitalName: string;
};

const SESSION_MODE = new Set(['video', 'chat', 'voice', 'both']);

function methodLabel(method: string) {
  if (method === 'video') return '화상';
  if (method === 'voice') return '음성';
  if (method === 'both') return '화상+채팅';
  return '채팅';
}

export function ConsultAlerts({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [items, setItems] = useState<IncomingConsult[]>([]);
  const [visible, setVisible] = useState(false);
  const [peek, setPeek] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const handled = useRef(new Set<string>());
  const hold = useRef(false);
  const inSessionRef = useRef(false);
  inSessionRef.current = pathname.startsWith('/live/session');

  useEffect(() => {
    if (!inSessionRef.current) hold.current = false;
  }, [pathname]);

  useEffect(() => {
    let cancelled = false;
    let ticket = 0;
    let latestApplied = 0;
    let inflight = false;
    const apply = (rows: IncomingConsult[]) => {
      const seen = new Set<string>();
      const next = rows.filter((row) => {
        if (!row.requestUuid || handled.current.has(row.requestUuid) || seen.has(row.requestUuid)) return false;
        seen.add(row.requestUuid);
        return true;
      });
      if (hold.current || inSessionRef.current) {
        setItems([]);
        setVisible(false);
        return;
      }
      setItems(next);
      if (next.length > 0) {
        setPeek(false);
        setVisible(true);
      } else {
        setVisible(false);
      }
    };
    const pull = () => {
      if (inflight) return;
      inflight = true;
      const mine = ++ticket;
      void fetch('/api/consult/incoming/snapshot', { cache: 'no-store' })
        .then(async (response) => {
          if (!response.ok) return null;
          return (await response.json()) as { items?: IncomingConsult[] };
        })
        .then((body) => {
          if (cancelled || mine < latestApplied || !body) return;
          latestApplied = mine;
          apply(Array.isArray(body.items) ? body.items : []);
        })
        .catch(() => undefined)
        .finally(() => {
          inflight = false;
        });
    };
    const source = new EventSource('/api/consult/incoming');
    source.onmessage = () => pull();
    pull();
    const timer = window.setInterval(pull, 1000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      source.close();
    };
  }, []);

  const current = items[0] ?? null;
  const currentId = current?.requestUuid ?? '';

  useEffect(() => {
    setNote('');
  }, [currentId]);

  async function accept() {
    if (!current || busy) return;
    setBusy(true);
    setNote('');
    const body = await acceptWaitingConsult(current.requestUuid, current.offerId ?? '');
    setBusy(false);
    if (!body.ok) {
      const duplicate = body.message.includes('이미 수락');
      if (duplicate) {
        handled.current.add(current.requestUuid);
        setItems((list) => list.filter((item) => item.requestUuid !== current.requestUuid));
        setVisible(false);
      }
      setNote(duplicate ? '' : body.message || '이미 처리된 상담 요청입니다.');
      return;
    }
    handled.current.add(current.requestUuid);
    hold.current = true;
    setItems((list) => list.filter((item) => item.requestUuid !== current.requestUuid));
    setVisible(false);
    const mode = SESSION_MODE.has(current.method) ? current.method : 'chat';
    router.push(
      `/live/session?room=${encodeURIComponent(body.roomId)}&mode=${mode}&name=${encodeURIComponent(body.petName || current.petName)}`,
    );
  }

  async function reject() {
    if (!current || busy) return;
    setBusy(true);
    setNote('');
    const body = await rejectWaitingConsult(current.requestUuid, current.offerId ?? '');
    setBusy(false);
    if (!body.ok) {
      setNote(body.message || '상담 요청을 거절하지 못했습니다.');
      return;
    }
    handled.current.add(current.requestUuid);
    setItems((list) => list.filter((item) => item.requestUuid !== current.requestUuid));
    setVisible(false);
  }

  return (
    <ConsultAlertContext.Provider
      value={{
        count: hold.current || pathname.startsWith('/live/session') ? 0 : items.length,
        open: () => {
          if (hold.current || inSessionRef.current) return;
          if (items.length > 0) setVisible(true);
          else setPeek(true);
        },
      }}
    >
      <div className="relative flex h-full min-h-0 w-full">
        {children}
      {visible && current ? (
        <div className="absolute inset-0 z-40 flex items-end justify-center bg-[#1c1416]/55 p-4 sm:items-center">
          <section
            key={current.requestUuid}
            role="dialog"
            aria-modal="true"
            aria-labelledby="consult-request-title"
            className="w-full max-w-md rounded-[28px] bg-[#fffdfa] p-5 shadow-[0_18px_40px_rgba(78,59,61,0.18)]"
          >
            <p className="text-xs font-bold text-[#c4513a]">상담 요청</p>
            <h2 id="consult-request-title" className="mt-1 text-xl leading-7 font-bold text-[#4e3b3d]">
              {current.petName} 보호자가 상담을 요청했습니다
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#8d7266]">
              수락하거나 거절하기 전에는 다른 상담으로 넘어가지 않습니다.
            </p>
            <dl className="mt-4 grid gap-2 rounded-2xl bg-[#faf6f2] px-4 py-3 text-sm leading-6 text-[#4e3b3d]">
              <div className="flex justify-between gap-3">
                <dt className="text-[#8d7266]">진료과</dt>
                <dd className="font-bold">{current.department || '미지정'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#8d7266]">상담 방식</dt>
                <dd className="font-bold">{methodLabel(current.method)}</dd>
              </div>
              {current.hospitalName ? (
                <div className="flex justify-between gap-3">
                  <dt className="text-[#8d7266]">병원</dt>
                  <dd className="font-bold">{current.hospitalName}</dd>
                </div>
              ) : null}
              {current.symptoms ? (
                <div>
                  <dt className="text-[#8d7266]">증상</dt>
                  <dd className="mt-1 font-medium">{current.symptoms}</dd>
                </div>
              ) : null}
            </dl>
            {note ? <p className="mt-3 text-sm font-bold text-[#c4513a]">{note}</p> : null}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void reject()}
                className="flex h-12 items-center justify-center rounded-xl border border-[#e6d8d2] bg-white text-[15px] font-bold text-[#4e3b3d] disabled:opacity-60"
              >
                거절
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void accept()}
                className="flex h-12 items-center justify-center rounded-xl bg-[#4e3b3d] text-[15px] font-bold text-white disabled:opacity-60"
              >
                {busy ? '처리 중' : '수락'}
              </button>
            </div>
          </section>
        </div>
      ) : null}
      {peek ? (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#1c1416]/35 p-4">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="consult-empty-title"
            className="w-full max-w-sm rounded-[28px] bg-[#fffdfa] p-5"
          >
            <h2 id="consult-empty-title" className="text-lg leading-7 font-bold text-[#4e3b3d]">
              새 상담 요청이 없습니다
            </h2>
            <p className="mt-2 text-sm leading-6 text-[#8d7266]">
              조건에 맞는 요청이 오면 어느 화면에서든 바로 알려 드립니다.
            </p>
            <button
              type="button"
              onClick={() => setPeek(false)}
              className="mt-4 flex h-12 w-full items-center justify-center rounded-xl bg-[#4e3b3d] text-[15px] font-bold text-white"
            >
              확인
            </button>
          </section>
        </div>
      ) : null}
      </div>
    </ConsultAlertContext.Provider>
  );
}
