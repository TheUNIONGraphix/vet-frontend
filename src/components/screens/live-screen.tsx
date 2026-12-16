'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChevronDown,
  ChevronLeft,
  Maximize2,
  MessageCircle,
  Mic,
  MicOff,
  Minimize2,
  PawPrint,
  PhoneOff,
  Plus,
  Search,
  Send,
  Star,
  SwitchCamera,
  Video,
  VideoOff,
} from 'lucide-react';
import { PetFacts, Screen, ScreenHeader, cardClass } from '@/components/shell/chrome';
import {
  acceptWaitingConsult,
  blockEndedConsult,
  closeConsult,
  rateEndedConsult,
  reportEndedConsult,
  sendConsultLine,
} from '@/lib/liveActions';
import { publishConsultMethod, useConsultCall, useConsultMethod, useRemoteAudio } from '@/components/screens/consult-call';

type WaitingRoom = {
  id: string;
  petName: string;
  symptoms: string;
  method: string;
  vetName: string;
  hospitalName: string;
  openedAt?: string;
};

type ConsultedRoom = WaitingRoom & {
  status: 'open' | 'ended';
  consultedAt: string;
  lastAt: string;
  messageCount: number;
  lastText: string;
  lastFrom: 'vet' | 'guardian';
  pending?: boolean;
};

type WaitingMatch = {
  requestUuid: string;
  petName: string;
  symptoms: string;
  department: string;
  method: string;
  vetName: string;
  hospitalName: string;
  createdAt: string;
};

export function LiveScreen() {
  const [receiving, setReceiving] = useState(true);
  const [rooms, setRooms] = useState<ConsultedRoom[]>([]);
  const [historyQuery, setHistoryQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [notice, setNotice] = useState('');
  const selected = rooms.find((room) => room.id === selectedId) ?? null;
  const confirmRoom = rooms.find((room) => room.id === confirmId && room.pending) ?? null;

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 6000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const receivingNow = useRef(receiving);
  receivingNow.current = receiving;
  type DeskBody = {
    history?: ConsultedRoom[];
    open?: WaitingRoom[];
    waiting?: WaitingMatch[];
    notice?: { type?: string; petName?: string; requestUuid?: string; roomId?: string };
  };
  const latestDesk = useRef<DeskBody | null>(null);
  const acceptedIds = useRef(new Set<string>());
  const paintDesk = useRef<(body: DeskBody, announce: boolean) => void>(() => {});
  paintDesk.current = (body, announce) => {
    const history = Array.isArray(body.history) ? body.history : [];
    const open = Array.isArray(body.open) ? body.open : [];
    const waiting =
      receivingNow.current && Array.isArray(body.waiting)
        ? body.waiting.filter((item) => !acceptedIds.current.has(item.requestUuid))
        : [];
    const pending = waiting.map(pendingFromMatch);
    const merged = mergeConsultRooms(history, open).filter(
      (room) => !pending.some((item) => item.id === room.id),
    );
    setRooms([...pending, ...merged]);
    if (!announce) return;
    const arrived = body.notice;
    if (arrived?.type === 'waiting' && !acceptedIds.current.has(arrived.requestUuid ?? '')) {
      setNotice(`${arrived.petName || '반려동물'} 보호자의 상담 요청이 도착했습니다.`);
    }
    if (arrived?.type === 'cancelled') {
      setConfirmId((current) => (current === arrived.requestUuid ? null : current));
      setSelectedId((current) =>
        current === arrived.roomId || current === arrived.requestUuid ? null : current,
      );
    }
  };

  useEffect(() => {
    if (!receiving) setConfirmId(null);
    if (latestDesk.current) paintDesk.current(latestDesk.current, false);
  }, [receiving]);

  useEffect(() => {
    const source = new EventSource('/api/consult/desk');
    source.onmessage = (event) => {
      let body: DeskBody;
      try {
        body = JSON.parse(event.data) as DeskBody;
      } catch {
        return;
      }
      latestDesk.current = body;
      paintDesk.current(body, true);
    };
    return () => source.close();
  }, []);

  function chooseMatch(id: string) {
    const room = rooms.find((item) => item.id === id);
    if (!room?.pending) {
      setSelectedId(id);
      return;
    }
    setConfirmId(id);
  }

  async function acceptConfirmed() {
    const id = confirmId;
    const room = rooms.find((item) => item.id === id);
    if (!id || !room?.pending || accepting) return;
    setAccepting(true);
    const body = await acceptWaitingConsult(id);
    setAccepting(false);
    if (!body.ok) {
      const duplicate = (body.message || '').includes('이미 수락');
      if (duplicate) {
        acceptedIds.current.add(id);
        setConfirmId(null);
        setRooms((current) => current.filter((item) => !(item.pending && item.id === id)));
      }
      setNotice(body.message || '상담을 연결하지 못했습니다.');
      return;
    }
    acceptedIds.current.add(id);
    setConfirmId(null);
    const accepted: ConsultedRoom = {
      id: body.roomId,
      petName: body.petName || room.petName,
      symptoms: body.symptoms || room.symptoms,
      method: body.method || room.method,
      vetName: body.vetName || room.vetName,
      hospitalName: body.hospitalName || room.hospitalName,
      status: 'open',
      consultedAt: '',
      lastAt: new Date().toISOString(),
      messageCount: 0,
      lastText: '상담이 연결되었습니다.',
      lastFrom: 'guardian',
    };
    setRooms((current) => [
      accepted,
      ...current.filter((item) => item.id !== id && item.id !== body.roomId),
    ]);
    setSelectedId(body.roomId);
  }

  return (
    <Screen tab="live" fit>
      <ScreenHeader title="실시간 상담" />
      {notice ? <p className="bg-[#f7e7db] px-4 py-2 text-sm font-bold text-[#352c32]">{notice}</p> : null}
      <div className="relative flex min-h-0 flex-1 border-t border-[#e6d8d2]">
        <ConsultHistoryList
          rooms={rooms}
          query={historyQuery}
          onQuery={setHistoryQuery}
          selectedId={selectedId}
          onSelect={(id) => void chooseMatch(id)}
          receiving={receiving}
          onReceiving={setReceiving}
          className={selected ? 'hidden lg:flex' : 'flex'}
        />
        <section className={`${selected ? 'flex' : 'hidden lg:flex'} min-h-0 min-w-0 flex-1 flex-col bg-[#faf6f2]`}>
          {selected ? (
            <ConsultChatPane
              key={selected.id}
              room={selected}
              onBack={() => setSelectedId(null)}
              onEnded={(id) =>
                setRooms((current) =>
                  current.map((item) => (item.id === id ? { ...item, status: 'ended' } : item)),
                )
              }
              onFailed={setNotice}
            />
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
              <span className="flex size-16 items-center justify-center rounded-[18px] bg-white text-[#77565e] shadow-[0_12px_30px_rgba(78,59,61,0.06)]">
                <MessageCircle aria-hidden size={28} />
              </span>
              <p className="mt-4 text-lg font-bold text-[#352c32]">상담을 선택하세요</p>
              <p className="mt-2 max-w-sm text-sm leading-6 text-[#8d7266]">
                왼쪽 상담자 목록을 누르면 이 자리에 기존 대화가 열립니다.
              </p>
            </div>
          )}
        </section>
        {confirmRoom ? (
          <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#1c1416]/75 px-6">
            <div className="w-full max-w-[342px] rounded-[28px] bg-white p-5">
              <p className="text-base leading-6 font-bold text-[#352c32]">상담을 연결할까요?</p>
              <p className="mt-2 text-sm leading-6 text-[#8d7266]">
                {confirmRoom.petName} 보호자의 요청을 수락하면 상담이 바로 시작됩니다.
              </p>
              {notice ? <p className="mt-3 text-sm font-bold text-[#c4513a]">{notice}</p> : null}
              <div className="mt-4 flex gap-2">
                <button type="button" className={secondarySplitClass} disabled={accepting} onClick={() => setConfirmId(null)}>
                  아니오
                </button>
                <button type="button" className={primarySplitClass} disabled={accepting} onClick={() => void acceptConfirmed()}>
                  {accepting ? '연결 중' : '예'}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </Screen>
  );
}

function pendingFromMatch(item: WaitingMatch): ConsultedRoom {
  return {
    id: item.requestUuid,
    petName: item.petName,
    symptoms: item.symptoms,
    method: item.method,
    vetName: item.vetName,
    hospitalName: item.hospitalName,
    status: 'open',
    consultedAt: '',
    lastAt: item.createdAt,
    messageCount: 0,
    lastText: item.symptoms ? `${item.symptoms} · 수락 대기` : '수락 대기',
    lastFrom: 'guardian',
    pending: true,
  };
}

function mergeConsultRooms(history: ConsultedRoom[], incoming: WaitingRoom[]) {
  const known = new Set(history.map((room) => room.id));
  const fresh = incoming
    .filter((room) => !known.has(room.id))
    .map((room) => ({
      ...room,
      status: 'open' as const,
      consultedAt: '',
      lastAt: room.openedAt || new Date().toISOString(),
      messageCount: 0,
      lastText: '새 상담 요청',
      lastFrom: 'guardian' as const,
    }));
  return [...fresh, ...history];
}

function formatListTime(iso?: string) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  return new Intl.DateTimeFormat('ko-KR', {
    month: sameDay ? undefined : 'numeric',
    day: sameDay ? undefined : 'numeric',
    hour: sameDay ? 'numeric' : undefined,
    minute: sameDay ? '2-digit' : undefined,
    timeZone: 'Asia/Seoul',
  }).format(date);
}

function ConsultHistoryList({
  rooms,
  query,
  onQuery,
  selectedId,
  onSelect,
  receiving,
  onReceiving,
  className,
}: {
  rooms: ConsultedRoom[];
  query: string;
  onQuery: (value: string) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
  receiving: boolean;
  onReceiving: (value: boolean) => void;
  className: string;
}) {
  const needle = query.trim().toLowerCase();
  const visible = needle
    ? rooms.filter((room) =>
        `${room.petName} ${room.symptoms} ${room.lastText}`.toLowerCase().includes(needle),
      )
    : rooms;
  const unreadCount = rooms.filter((room) => room.status === 'open' && room.lastFrom === 'guardian').length;

  return (
    <aside className={`${className} h-full min-h-0 w-full shrink-0 flex-col bg-white lg:w-[340px] lg:border-r lg:border-[#e6d8d2]`}>
      <div className="flex items-center justify-between gap-3 px-4 pt-4">
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-bold text-[#352c32]">상담</h2>
          {unreadCount > 0 ? (
            <span className="rounded-full bg-[#b14040] px-2 py-0.5 text-[11px] font-semibold text-white">
              {unreadCount > 99 ? '99+' : unreadCount}
            </span>
          ) : null}
        </div>
        <label className="flex items-center gap-2 text-xs font-bold text-[#352c32]">
          수신
          <button
            type="button"
            aria-pressed={receiving}
            aria-label="상담수신상태"
            onClick={() => onReceiving(!receiving)}
            className={`h-6 w-11 rounded-full p-0.5 ${receiving ? 'bg-[#4e3b3d]' : 'bg-[#e6d8d2]'}`}
          >
            <span className={`block size-5 rounded-full bg-white transition ${receiving ? 'translate-x-5' : ''}`} />
          </button>
        </label>
      </div>
      <label className="relative mx-4 mt-3 mb-3 block">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-[#8d7266]" />
        <input
          type="search"
          value={query}
          onChange={(event) => onQuery(event.target.value)}
          placeholder="보호자·증상 검색"
          aria-label="상담 검색"
          className="h-11 w-full rounded-full border border-[#e6d8d2] bg-[#faf6f2] pr-4 pl-10 text-sm text-[#352c32] outline-none placeholder:text-[#8d7266]"
        />
      </label>
      <p className="px-4 pb-1 text-xs font-semibold text-[#8d7266]">대화</p>
      {rooms.length === 0 ? (
        <p className="px-6 py-10 text-center text-sm leading-6 text-[#8d7266]">
          {receiving
            ? '새 상담을 기다리거나, 대화를 나누면 여기에 표시됩니다.'
            : '상담 수신을 켜면 새 요청이 오고, 나눈 대화는 여기에 남습니다.'}
        </p>
      ) : visible.length === 0 ? (
        <p className="px-6 py-10 text-center text-sm leading-6 text-[#8d7266]">검색 결과가 없습니다.</p>
      ) : (
        <ul className="scrollbar-none min-h-0 flex-1 overflow-y-auto">
          {visible.map((item) => {
            const unread = item.status === 'open' && item.lastFrom === 'guardian';
            const selected = item.id === selectedId;
            const name = `${item.petName} 보호자`;
            const preview = item.lastText.length > 42 ? `${item.lastText.slice(0, 42)}…` : item.lastText;
            return (
              <li key={item.id}>
                <button
                  type="button"
                  aria-current={selected ? 'true' : undefined}
                  onClick={() => onSelect(item.id)}
                  className={`flex w-full items-start gap-2.5 border-b border-[#e6d8d2] px-4 py-2.5 text-left ${
                    selected ? 'bg-[#f7e7db]' : 'hover:bg-[#faf6f2]'
                  }`}
                >
                  <span className="relative shrink-0">
                    <span className="inline-flex size-11 items-center justify-center rounded-[12px] bg-[#f3ebe7] text-sm font-bold text-[#77565e]">
                      {item.petName.slice(0, 1)}
                    </span>
                    {unread ? (
                      <span className="absolute -top-1 -right-1 size-2.5 rounded-full bg-[#b14040] ring-2 ring-white" />
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1 pt-0.5">
                    <span className="flex items-start justify-between gap-2">
                      <span className={`truncate text-sm text-[#352c32] ${unread ? 'font-bold' : 'font-semibold'}`}>
                        {name}
                      </span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        {formatListTime(item.lastAt) ? (
                          <span className="text-xs text-[#8d7266]">{formatListTime(item.lastAt)}</span>
                        ) : null}
                        {unread ? (
                          <span className="rounded-full bg-[#b14040] px-1.5 py-0.5 text-[10px] font-bold text-white">1</span>
                        ) : null}
                      </span>
                    </span>
                    <span className={`mt-1 block truncate text-xs ${unread ? 'font-semibold text-[#352c32]' : 'text-[#8d7266]'}`}>
                      {preview || '대화를 시작해 보세요'}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </aside>
  );
}

function ConsultChatPane({
  room,
  onBack,
  onEnded,
  onFailed,
}: {
  room: ConsultedRoom;
  onBack: () => void;
  onEnded: (id: string) => void;
  onFailed: (message: string) => void;
}) {
  const [messages, setMessages] = useState<LogMessage[]>([]);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [ended, setEnded] = useState(room.status !== 'open');
  const [channel, setChannel] = useState<SessionChannel>('chat');
  const remoteMethod = useConsultMethod(room.id);
  const preferred = useRef<SessionChannel | ''>('');
  const chooseChannel = (next: SessionChannel) => {
    preferred.current = next;
    setChannel(next);
    publishConsultMethod(room.id, next);
  };
  const [modal, setModal] = useState<Modal>(null);
  const [problem, setProblem] = useState('');
  const elapsed = useSessionClock();
  const options = ended ? [] : channelOptions('chat');
  const holdFeed = useRef(0);
  const messageCount = useRef(0);
  const endedLocally = useRef(false);
  messageCount.current = messages.length;

  useEffect(() => {
    setEnded(room.status !== 'open');
  }, [room.status]);

  useEffect(() => {
    if (endedLocally.current) return;
    if (remoteMethod !== 'video' && remoteMethod !== 'voice' && remoteMethod !== 'chat') return;
    if (preferred.current && preferred.current !== remoteMethod) return;
    preferred.current = '';
    setChannel(remoteMethod);
  }, [remoteMethod]);

  const leave = useRef(onBack);
  leave.current = onBack;
  const closing = useRef(false);
  useEffect(() => {
    const source = new EventSource(`/api/consult/rooms/${encodeURIComponent(room.id)}/events`);
    source.onmessage = (event) => {
      let feed: { messages?: LogMessage[]; ended?: boolean; cancelled?: boolean; partnerTyping?: boolean };
      try {
        feed = JSON.parse(event.data) as typeof feed;
      } catch {
        return;
      }
      setPartnerTyping(feed.partnerTyping === true);
      if ((feed.ended || feed.cancelled) && !endedLocally.current && !closing.current) {
        closing.current = true;
        setProblem(PARTNER_LEFT);
        setEnded(true);
        window.setTimeout(() => leave.current(), 1400);
      }
      if (Array.isArray(feed.messages)) {
        if (Date.now() < holdFeed.current && feed.messages.length < messageCount.current) return;
        setMessages((current) => mergeFeed(feed.messages ?? [], current));
      }
    };
    return () => source.close();
  }, [room.id]);

  async function send(text: string) {
    const pending: LogMessage = {
      id: `pending-${Date.now()}`,
      from: 'vet',
      time: clockLabel(),
      text,
      pending: true,
    };
    setMessages((current) => [...current, pending]);
    setProblem('');
    const saved = await sendConsultLine(room.id, text);
    if (!saved.ok) {
      setMessages((current) => current.filter((item) => item.id !== pending.id));
      setProblem(saved.message || '메시지를 보내지 못했습니다.');
      if (saved.closed) {
        setEnded(true);
        setChannel('chat');
      }
      return false;
    }
    holdFeed.current = Date.now() + 3000;
    setMessages(saved.messages);
    return true;
  }

  async function finish() {
    endedLocally.current = true;
    const result = await closeConsult(room.id);
    if (!result.ok) {
      endedLocally.current = false;
      setModal(null);
      onFailed(result.message || '상담을 종료하지 못했습니다.');
      return;
    }
    onEnded(room.id);
    setProblem('');
    setEnded(true);
    setChannel('chat');
    setModal(null);
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <button
        type="button"
        onClick={onBack}
        className="flex h-11 shrink-0 items-center gap-1 px-2 text-sm font-bold text-[#352c32] lg:hidden"
      >
        <ChevronLeft aria-hidden size={20} />
        목록
      </button>
      {problem ? <p className="bg-[#f7e7db] px-4 py-2 text-sm font-bold text-[#352c32]">{problem}</p> : null}
      {channel === 'chat' || ended ? (
        <ChatDesk
          roomId={room.id}
          name={`${room.petName} 보호자`}
          elapsed={elapsed}
          ended={ended}
          options={options}
          channel={channel}
          messages={messages}
          partnerTyping={partnerTyping}
          onChannel={chooseChannel}
          onSend={(text) => send(text)}
          onEnd={() => setModal('end')}
        />
      ) : channel === 'voice' ? (
        <VoiceDesk
          roomId={room.id}
          name={room.petName}
          elapsed={elapsed}
          options={options}
          channel={channel}
          onChannel={chooseChannel}
          onEnd={() => setModal('end')}
        />
      ) : (
        <VideoDesk
          roomId={room.id}
          name={room.petName}
          symptoms={room.symptoms}
          elapsed={elapsed}
          options={options}
          channel={channel}
          onChannel={chooseChannel}
          onEnd={() => setModal('end')}
          onExtendWait={() => undefined}
          onExtend={() => undefined}
          onGuardian={() => undefined}
        />
      )}
      {modal === 'end' ? (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#1c1416]/75 px-6">
          <div className="w-full max-w-[342px] rounded-[28px] bg-white p-5">
            <p className="text-base leading-6 font-bold text-[#352c32]">상담을 종료하시겠습니까?</p>
            <div className="mt-4 flex gap-2">
              <button type="button" className={secondarySplitClass} onClick={() => setModal(null)}>
                취소
              </button>
              <button type="button" className={primarySplitClass} onClick={() => void finish()}>
                종료
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

type SessionMode = 'video' | 'chat' | 'voice' | 'both' | 'thread';
type SessionChannel = 'video' | 'chat' | 'voice';
type Modal = 'end' | 'extend-wait' | 'extend' | 'guardian' | null;
type LogMessage = { id: string; from: 'guardian' | 'vet' | 'system'; time: string; text: string; pending?: boolean };

const PARTNER_LEFT = '보호자가 상담을 종료했습니다.';

function mergeFeed(incoming: LogMessage[], current: LogMessage[]) {
  const delivered = new Set(incoming.map((item) => `${item.from}\n${item.text}`));
  const pending = current.filter((item) => item.pending && !delivered.has(`${item.from}\n${item.text}`));
  return [...incoming, ...pending];
}

const SEED_MESSAGES: LogMessage[] = [
  { id: 'photo', from: 'guardian', time: '오전 11:11', text: '상태 사진보냅니다.' },
  { id: 'thanks', from: 'vet', time: '오전 11:12', text: '감사합니다.' },
];

const secondaryActionClass =
  'flex h-14 w-full items-center justify-center rounded-2xl border border-[#e4d8d4] bg-[#fffdfa] text-[15px] leading-[22px] font-bold text-[#77565e]';
const primaryFullClass =
  'flex h-14 w-full items-center justify-center rounded-2xl bg-[#77565e] text-[15px] leading-[22px] font-bold text-white';
const primarySplitClass =
  'flex h-14 flex-1 items-center justify-center rounded-2xl bg-[#77565e] text-[15px] leading-[22px] font-bold text-white';
const secondarySplitClass =
  'flex h-14 flex-1 items-center justify-center rounded-2xl border border-[#e4d8d4] bg-[#fffdfa] text-[15px] leading-[22px] font-bold text-[#77565e]';
const controlIconClass = 'size-[18px] text-white';

export function SessionScreen({ mode, name = '반려동물', roomId = '' }: { mode: SessionMode; name?: string; roomId?: string }) {
  const router = useRouter();
  const elapsed = useSessionClock();
  const [modal, setModal] = useState<Modal>(null);
  const [channel, setChannel] = useState<SessionChannel>(mode === 'chat' || mode === 'thread' ? 'chat' : mode === 'voice' ? 'voice' : 'video');
  const remoteMethod = useConsultMethod(roomId);
  const preferred = useRef<SessionChannel | ''>('');
  const chooseChannel = (next: SessionChannel) => {
    preferred.current = next;
    setChannel(next);
    publishConsultMethod(roomId, next);
  };
  const [messages, setMessages] = useState<LogMessage[]>(roomId ? [] : SEED_MESSAGES);
  const [partnerTyping, setPartnerTyping] = useState(false);
  const [closed, setClosed] = useState(mode === 'thread');
  const [problem, setProblem] = useState('');
  const ended = closed;
  const options = ended ? [] : channelOptions(mode);
  const holdFeed = useRef(0);
  const messageCount = useRef(0);
  const endedLocally = useRef(false);
  messageCount.current = messages.length;

  useEffect(() => {
    if (endedLocally.current) return;
    if (remoteMethod !== 'video' && remoteMethod !== 'voice' && remoteMethod !== 'chat') return;
    if (preferred.current && preferred.current !== remoteMethod) return;
    preferred.current = '';
    setChannel(remoteMethod);
  }, [remoteMethod]);

  useEffect(() => {
    if (!roomId) return;
    const source = new EventSource(`/api/consult/rooms/${encodeURIComponent(roomId)}/events`);
    source.onmessage = (event) => {
      let feed: { messages?: LogMessage[]; ended?: boolean; cancelled?: boolean; partnerTyping?: boolean };
      try {
        feed = JSON.parse(event.data) as typeof feed;
      } catch {
        return;
      }
      setPartnerTyping(feed.partnerTyping === true);
      if ((feed.ended || feed.cancelled) && !endedLocally.current) {
        setProblem('');
        setClosed(true);
        setModal('guardian');
      }
      if (Array.isArray(feed.messages)) {
        if (Date.now() < holdFeed.current && feed.messages.length < messageCount.current) return;
        setMessages((current) => mergeFeed(feed.messages ?? [], current));
      }
    };
    return () => source.close();
  }, [roomId]);

  async function send(text: string) {
    const pending: LogMessage = {
      id: `pending-${Date.now()}`,
      from: 'vet',
      time: clockLabel(),
      text,
      pending: true,
    };
    setMessages((current) => [...current, pending]);
    setProblem('');
    if (!roomId) return true;
    const saved = await sendConsultLine(roomId, text);
    if (!saved.ok) {
      setMessages((current) => current.filter((item) => item.id !== pending.id));
      setProblem(saved.message || '메시지를 보내지 못했습니다.');
      if (saved.closed) {
        setClosed(true);
        setChannel('chat');
      }
      return false;
    }
    holdFeed.current = Date.now() + 3000;
    setMessages(saved.messages);
    return true;
  }

  useEffect(() => {
    if (modal !== 'guardian') return;
    const timer = window.setTimeout(() => router.push('/live'), 1400);
    return () => window.clearTimeout(timer);
  }, [modal, router]);

  async function finish() {
    if (!roomId) {
      setProblem('상담 방을 찾지 못했습니다.');
      setModal(null);
      return;
    }
    endedLocally.current = true;
    const result = await closeConsult(roomId);
    if (!result.ok) {
      endedLocally.current = false;
      setProblem(result.message || '상담을 종료하지 못했습니다.');
      setModal(null);
      return;
    }
    setProblem('');
    endedLocally.current = true;
    setClosed(true);
    setChannel('chat');
    setModal(null);
  }

  const dialog = modal ? (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#1c1416]/75 px-6">
      <button
        type="button"
        className="absolute inset-0"
        aria-label="닫기"
        onClick={() => (modal === 'guardian' ? router.push('/live') : setModal(null))}
      />
      <div className="relative z-10 w-full max-w-[342px] rounded-[28px] bg-white p-5">
        {modal === 'extend-wait' ? (
          <p className="text-sm leading-[22px] text-[#352c32]">
            무료상담이 종료되어 보호자가 상담 연장을 진행중입니다. 잠시만 기다려주세요.
          </p>
        ) : null}
        {modal === 'end' ? <p className="text-base leading-6 font-bold text-[#352c32]">상담을 종료하시겠습니까?</p> : null}
        {modal === 'extend' ? (
          <p className="text-base leading-6 font-bold text-[#352c32]">상담자가 상담연장을 요청합니다. 연장하시겠습니까?</p>
        ) : null}
        {modal === 'guardian' ? (
          <p role="status" className="text-base leading-6 font-bold text-[#352c32]">
            보호자가 상담을 종료했습니다.
          </p>
        ) : null}
        <div className="mt-4 flex gap-2">
          {modal === 'guardian' || modal === 'extend-wait' ? (
            <button
              type="button"
              className={primaryFullClass}
              onClick={() => (modal === 'guardian' ? router.push('/live') : setModal(null))}
            >
              확인
            </button>
          ) : (
            <>
              <button type="button" className={secondarySplitClass} onClick={() => setModal(null)}>
                {modal === 'end' ? '취소' : '거절'}
              </button>
              <button
                type="button"
                className={primarySplitClass}
                onClick={() => (modal === 'end' ? void finish() : setModal(null))}
              >
                {modal === 'end' ? '종료' : '연장'}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  ) : null;

  return (
    <Screen tab="live" overlay={dialog} fit>
      <ScreenHeader title={ended ? '상담관리' : '실시간 상담관리'} />
      {problem ? <p className="bg-[#f7e7db] px-4 py-2 text-sm font-bold text-[#352c32]">{problem}</p> : null}
      <div className="relative flex min-h-0 min-w-0 flex-1 flex-col text-[#352c32]">
        {channel === 'chat' || ended ? (
          <ChatDesk
            roomId={roomId}
            name={name}
            elapsed={elapsed}
            ended={ended}
            options={options}
            channel={channel}
            messages={messages}
            partnerTyping={partnerTyping}
            onChannel={chooseChannel}
            onSend={(text) => send(text)}
            onLeave={() => router.push('/live')}
            onEnd={() => setModal('end')}
            onExtendWait={() => setModal('extend-wait')}
            onExtend={() => setModal('extend')}
            onGuardian={() => setModal('guardian')}
          />
        ) : channel === 'voice' ? (
          <VoiceDesk
            roomId={roomId}
            name={name}
            elapsed={elapsed}
            options={options}
            channel={channel}
            onChannel={chooseChannel}
            onEnd={() => setModal('end')}
          />
        ) : (
          <VideoDesk
            roomId={roomId}
            name={name}
            elapsed={elapsed}
            options={options}
            channel={channel}
            onChannel={chooseChannel}
            onEnd={() => setModal('end')}
            onExtendWait={() => setModal('extend-wait')}
            onExtend={() => setModal('extend')}
            onGuardian={() => setModal('guardian')}
          />
        )}
      </div>
    </Screen>
  );
}

function channelOptions(mode: SessionMode) {
  if (mode === 'thread') return [];
  return [
    { id: 'voice' as const, label: '음성' },
    { id: 'video' as const, label: '화상' },
    { id: 'chat' as const, label: '채팅' },
  ];
}

function MethodSwitch({
  options,
  channel,
  onChannel,
}: {
  options: { id: SessionChannel; label: string }[];
  channel: SessionChannel;
  onChannel: (channel: SessionChannel) => void;
}) {
  if (options.length === 0) {
    return null;
  }
  return (
    <div
      className="grid gap-1 rounded-2xl bg-white p-1"
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      role="group"
      aria-label="상담 방식 전환"
    >
      {options.map((option) => {
        const selected = channel === option.id;
        const Icon = option.id === 'video' ? Video : option.id === 'voice' ? Mic : MessageCircle;
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={selected}
            onClick={() => onChannel(option.id)}
            className={`flex h-9 min-w-0 items-center justify-center gap-1 rounded-xl px-2 text-xs leading-[18px] font-bold ${
              selected ? 'bg-[#77565e] text-white' : 'text-[#796a70]'
            }`}
          >
            <Icon aria-hidden className="size-[18px] shrink-0" strokeWidth={1.7} />
            <span className="truncate">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}

function VetActions({
  onExtendWait,
  onExtend,
  onGuardian,
}: {
  onExtendWait: () => void;
  onExtend: () => void;
  onGuardian: () => void;
}) {
  const className =
    'flex min-h-11 min-w-0 items-center justify-center rounded-2xl border border-[#e4d8d4] bg-[#fffdfa] px-1 text-xs leading-4 font-bold text-[#77565e]';
  return (
    <div className="grid grid-cols-3 gap-2">
      <button type="button" className={className} onClick={onExtendWait}>
        연장 대기
      </button>
      <button type="button" className={className} onClick={onExtend}>
        연장 요청
      </button>
      <button type="button" className={className} onClick={onGuardian}>
        보호자 종료
      </button>
    </div>
  );
}

function VoiceDesk({
  roomId = '',
  name,
  elapsed,
  options,
  channel,
  onChannel,
  onEnd,
}: {
  roomId?: string;
  name: string;
  elapsed: string;
  options: { id: SessionChannel; label: string }[];
  channel: SessionChannel;
  onChannel: (channel: SessionChannel) => void;
  onEnd: () => void;
}) {
  const [micOn, setMicOn] = useState(true);
  const call = useConsultCall(roomId, 'vet', roomId ? 'voice' : '');
  const remoteAudio = useRemoteAudio(call.remoteStream);
  const heard = Boolean(call.remoteStream?.getAudioTracks().length);
  useEffect(() => {
    call.localStream?.getAudioTracks().forEach((track) => {
      track.enabled = micOn;
    });
  }, [call.localStream, micOn]);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <audio ref={remoteAudio} autoPlay />
      <div className="flex min-h-0 flex-1 flex-col gap-2 px-5 pt-2 pb-3">
        <MethodSwitch options={options} channel={channel} onChannel={onChannel} />
        <div className="flex min-h-[240px] flex-1 flex-col items-center justify-center gap-3 rounded-[20px] bg-[#352c32] text-white">
          <span className="flex size-14 items-center justify-center rounded-full bg-white/10">
            {micOn ? <Mic aria-hidden /> : <MicOff aria-hidden />}
          </span>
          <p className="text-sm font-medium">음성 상담 · {name}</p>
          <p className="text-xs text-white/80">{heard ? '보호자 음성이 연결되었습니다' : '보호자 음성을 연결하는 중'}</p>
          <SessionElapsed elapsed={elapsed} tone="dark" />
          <button
            type="button"
            aria-pressed={micOn}
            aria-label={micOn ? '마이크 끄기' : '마이크 켜기'}
            onClick={() => setMicOn((value) => !value)}
            className="flex h-8 w-9 items-center justify-center rounded-xl bg-[#77565e]"
          >
            {micOn ? <Mic className={controlIconClass} aria-hidden /> : <MicOff className={controlIconClass} aria-hidden />}
          </button>
        </div>
      </div>
      <div className="shrink-0 px-5 pt-2 pb-4">
        <button type="button" className={secondaryActionClass} onClick={onEnd}>
          상담 종료
        </button>
      </div>
    </div>
  );
}

function VideoDesk({
  roomId = '',
  name,
  symptoms = '',
  elapsed,
  options,
  channel,
  onChannel,
  onEnd,
  onExtendWait,
  onExtend,
  onGuardian,
}: {
  roomId?: string;
  name: string;
  symptoms?: string;
  elapsed: string;
  options: { id: SessionChannel; label: string }[];
  channel: SessionChannel;
  onChannel: (channel: SessionChannel) => void;
  onEnd: () => void;
  onExtendWait: () => void;
  onExtend: () => void;
  onGuardian: () => void;
}) {
  const [micOn, setMicOn] = useState(true);
  const [videoOn, setVideoOn] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const call = useConsultCall(roomId, 'vet', roomId ? 'video' : '');
  const remoteAudio = useRemoteAudio(call.remoteStream);
  useEffect(() => {
    const media = call.localStream;
    if (!media) return;
    media.getVideoTracks().forEach((track) => {
      track.enabled = videoOn;
    });
    media.getAudioTracks().forEach((track) => {
      track.enabled = micOn;
    });
  }, [call.localStream, micOn, videoOn]);
  const stage = (
    <VideoStage
      name={name}
      elapsed={elapsed}
      micOn={micOn}
      videoOn={videoOn}
      localStream={call.localStream}
      remoteAudio={remoteAudio}
      remoteStream={call.remoteStream}
      fullscreen={fullscreen}
      onMic={() => setMicOn((value) => !value)}
      onVideo={() => setVideoOn((value) => !value)}
      onFullscreen={() => setFullscreen((value) => !value)}
      onEnd={onEnd}
    />
  );

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div className="scrollbar-none min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
        <div className="flex min-h-full flex-col gap-2 px-5 pt-2 pb-3">
          <div className="sticky top-0 z-10 bg-[#faf6f2] pb-1">
            <MethodSwitch options={options} channel={channel} onChannel={onChannel} />
          </div>
          <PetCard name={name} symptoms={symptoms} method={channel} ended={false} collapsible />
          {fullscreen ? <div className="min-h-[240px] flex-1" /> : stage}
        </div>
      </div>
      <div className="shrink-0 px-5 pt-2 pb-4">
        <button type="button" className={secondaryActionClass} onClick={onEnd}>
          상담 종료
        </button>
        <div className="mt-2">
          <VetActions onExtendWait={onExtendWait} onExtend={onExtend} onGuardian={onGuardian} />
        </div>
      </div>
      {fullscreen ? <div className="absolute inset-0 z-20">{stage}</div> : null}
    </div>
  );
}

function VideoStage({
  name,
  elapsed,
  micOn,
  videoOn,
  remoteAudio,
  localStream,
  remoteStream,
  fullscreen,
  onMic,
  onVideo,
  onFullscreen,
  onEnd,
}: {
  name: string;
  elapsed: string;
  micOn: boolean;
  videoOn: boolean;
  remoteAudio: RefObject<HTMLAudioElement | null>;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  fullscreen: boolean;
  onMic: () => void;
  onVideo: () => void;
  onFullscreen: () => void;
  onEnd: () => void;
}) {
  const remoteVideo = useRef<HTMLVideoElement>(null);
  const localVideo = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = remoteVideo.current;
    if (!element || !remoteStream || element.srcObject === remoteStream) return;
    element.srcObject = remoteStream;
    element.muted = true;
    void element.play().catch(() => undefined);
  }, [remoteStream]);
  useEffect(() => {
    const element = localVideo.current;
    if (!element || !localStream || element.srcObject === localStream) return;
    element.srcObject = localStream;
    void element.play().catch(() => undefined);
  }, [localStream]);
  const remoteReady = Boolean(remoteStream?.getVideoTracks().length);
  const localReady = Boolean(localStream?.getVideoTracks().length) && videoOn;
  return (
    <div
      className={
        fullscreen
          ? 'relative h-full overflow-hidden bg-[#352c32]'
          : 'relative min-h-[240px] flex-1 overflow-hidden rounded-[20px] bg-[#352c32]'
      }
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_42%,#5c4a52_0%,#352c32_62%)]" />
      <audio ref={remoteAudio} autoPlay />
      <video
        ref={remoteVideo}
        autoPlay
        muted
        playsInline
        aria-label={`${name} 카메라`}
        className={`absolute inset-0 h-full w-full object-cover ${remoteReady ? '' : 'hidden'}`}
      />
      {remoteReady ? null : (
        <p className="absolute inset-x-8 top-1/2 z-[1] -translate-y-1/2 text-center text-sm font-medium text-white">
          보호자 화면을 연결하는 중
        </p>
      )}
      <div className="absolute top-2.5 left-2.5 z-10 flex flex-col items-start gap-1.5">
        <SessionElapsed elapsed={elapsed} tone="dark" />
        <p className="rounded-full bg-black/45 px-3 py-1 text-[12px] leading-4 font-medium text-white backdrop-blur-sm">
          {name}
        </p>
      </div>
      <div className="absolute top-[84px] right-2.5 z-[1] flex h-[128px] w-[96px] items-end overflow-hidden rounded-2xl border-2 border-white bg-[#1c1416] shadow-[0_8px_18px_rgba(28,20,22,0.35)]">
        <video
          ref={localVideo}
          autoPlay
          muted
          playsInline
          aria-label="내 카메라"
          className={`pointer-events-none h-full w-full -scale-x-100 object-cover ${localReady ? '' : 'hidden'}`}
        />
        {localReady ? null : (
          <p className="absolute inset-0 flex items-center justify-center px-2 text-center text-[11px] leading-4 text-white">
            {videoOn ? '카메라 준비 중' : '카메라 꺼짐'}
          </p>
        )}
        <span className="absolute bottom-1 left-1 rounded bg-[#1c1416]/70 px-1 text-[10px] leading-4 text-white">나</span>
      </div>
      <div className="absolute bottom-2 left-1/2 z-10 flex max-w-[calc(100%-1.25rem)] -translate-x-1/2 flex-wrap justify-center gap-1.5">
        <button
          type="button"
          aria-pressed={micOn}
          aria-label={micOn ? '마이크 끄기' : '마이크 켜기'}
          onClick={onMic}
          className="flex h-8 w-9 items-center justify-center rounded-xl bg-[#77565e]"
        >
          {micOn ? <Mic className={controlIconClass} aria-hidden /> : <MicOff className={controlIconClass} aria-hidden />}
        </button>
        <button
          type="button"
          aria-pressed={videoOn}
          aria-label={videoOn ? '카메라 끄기' : '카메라 켜기'}
          onClick={onVideo}
          className="flex h-8 w-9 items-center justify-center rounded-xl bg-[#77565e]"
        >
          {videoOn ? <Video className={controlIconClass} aria-hidden /> : <VideoOff className={controlIconClass} aria-hidden />}
        </button>
        <button type="button" aria-label="카메라 전환" className="flex h-8 w-9 items-center justify-center rounded-xl bg-[#77565e]">
          <SwitchCamera className={controlIconClass} aria-hidden />
        </button>
        <button
          type="button"
          aria-pressed={fullscreen}
          aria-label={fullscreen ? '전체 화면 나가기' : '전체 화면'}
          onClick={onFullscreen}
          className="flex h-8 w-9 items-center justify-center rounded-xl bg-[#77565e]"
        >
          {fullscreen ? (
            <Minimize2 className={controlIconClass} aria-hidden />
          ) : (
            <Maximize2 className={controlIconClass} aria-hidden />
          )}
        </button>
        <button
          type="button"
          aria-label="통화 종료"
          onClick={onEnd}
          className="flex h-8 w-10 items-center justify-center rounded-xl bg-[#b14040]"
        >
          <PhoneOff className={controlIconClass} aria-hidden />
        </button>
      </div>
    </div>
  );
}

function ClosureActions({ roomId }: { roomId: string }) {
  const [score, setScore] = useState(0);
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');

  return (
    <div className="mb-3 rounded-[20px] bg-white p-4">
      <p className="text-sm font-bold text-[#352c32]">보호자 평점</p>
      <div className="mt-2 flex gap-1" role="group" aria-label="평점">
        {[1, 2, 3, 4, 5].map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={score === value}
            aria-label={`${value}점`}
            onClick={() => setScore(value)}
            className={`flex size-9 items-center justify-center rounded-full ${
              value <= score ? 'bg-[#77565e] text-white' : 'bg-[#f7e7db] text-[#77565e]'
            }`}
          >
            <Star size={16} className={value <= score ? 'fill-current' : ''} aria-hidden />
          </button>
        ))}
      </div>
      <textarea
        value={note}
        maxLength={200}
        onChange={(event) => setNote(event.target.value)}
        placeholder="후기를 입력해 주세요."
        aria-label="후기"
        className="mt-3 min-h-20 w-full resize-none rounded-2xl border border-[#e4d8d4] p-3 text-sm outline-none"
      />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          className="h-11 rounded-2xl bg-[#77565e] text-sm font-bold text-white"
          onClick={() =>
            void rateEndedConsult(roomId, score, note).then((result) => setMessage(result.message))
          }
        >
          평점 등록
        </button>
        <button
          type="button"
          className="h-11 rounded-2xl border border-[#e4d8d4] text-sm font-bold text-[#77565e]"
          onClick={() => void blockEndedConsult(roomId).then((result) => setMessage(result.message))}
        >
          다시 만나지 않기
        </button>
      </div>
      <textarea
        value={reason}
        maxLength={200}
        onChange={(event) => setReason(event.target.value)}
        placeholder="신고 사유"
        aria-label="신고 사유"
        className="mt-3 min-h-16 w-full resize-none rounded-2xl border border-[#e4d8d4] p-3 text-sm outline-none"
      />
      <button
        type="button"
        className="mt-2 h-11 w-full rounded-2xl border border-[#e4d8d4] text-sm font-bold text-[#b14040]"
        onClick={() => void reportEndedConsult(roomId, reason).then((result) => setMessage(result.message))}
      >
        보호자 신고
      </button>
      {message ? <p className="mt-2 text-sm font-bold text-[#38684f]">{message}</p> : null}
    </div>
  );
}

function ChatDesk({
  roomId = '',
  name,
  elapsed,
  ended,
  options,
  channel,
  messages,
  partnerTyping = false,
  onChannel,
  onSend,
  onLeave,
  onEnd,
  onExtendWait,
  onExtend,
  onGuardian,
}: {
  roomId?: string;
  name: string;
  elapsed: string;
  ended: boolean;
  options: { id: SessionChannel; label: string }[];
  channel: SessionChannel;
  messages: LogMessage[];
  partnerTyping?: boolean;
  onChannel: (channel: SessionChannel) => void;
  onSend: (text: string) => Promise<boolean | void> | boolean | void;
  onLeave?: () => void;
  onEnd: () => void;
  onExtendWait?: () => void;
  onExtend?: () => void;
  onGuardian?: () => void;
}) {
  return (
    <div data-chat-desk className="flex min-h-0 flex-1 flex-col bg-[#faf6f2]">
      <div className="flex shrink-0 items-center gap-2.5 border-b border-[#e4d8d4] bg-white px-4 py-2.5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#f3ebe7] text-[#77565e]">
          <PawPrint aria-hidden size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm leading-[22px] font-bold">{name}</p>
          {ended ? (
            <p className="text-[11px] leading-4 font-medium text-[#38684f]">상담완료</p>
          ) : (
            <SessionElapsed elapsed={elapsed} tone="light" />
          )}
        </div>
        {ended ? null : (
          <button
            type="button"
            onClick={onEnd}
            className="shrink-0 rounded-full px-2.5 py-1.5 text-xs leading-[18px] font-bold text-[#b14040]"
          >
            종료
          </button>
        )}
      </div>
      {options.length > 0 ? (
        <div className="shrink-0 border-b border-[#e4d8d4] bg-[#faf6f2] px-4 py-2">
          <MethodSwitch options={options} channel={channel} onChannel={onChannel} />
        </div>
      ) : null}
      <ChatThread messages={messages} partnerTyping={partnerTyping} />
      {ended ? (
        <div className="shrink-0 px-5 pt-2 pb-4">
          {roomId ? <ClosureActions roomId={roomId} /> : null}
          {onLeave ? (
            <button type="button" className={secondaryActionClass} onClick={onLeave}>
              목록으로
            </button>
          ) : null}
          <p className="pt-2 text-xs leading-5 text-[#8d7266]">
            * 상담이 완료된 시점으로 30일까지만 상담 내용이 저장됩니다.
          </p>
        </div>
      ) : (
        <>
          {onExtendWait && onExtend && onGuardian ? (
            <div className="shrink-0 px-4 pt-2">
              <VetActions onExtendWait={onExtendWait} onExtend={onExtend} onGuardian={onGuardian} />
            </div>
          ) : null}
          <ChatComposer roomId={roomId} onSend={onSend} />
        </>
      )}
    </div>
  );
}

function ChatThread({ messages, partnerTyping }: { messages: LogMessage[]; partnerTyping: boolean }) {
  return (
    <div data-chat-scroll className="scrollbar-none min-h-0 flex-1 overflow-y-auto px-4 py-4">
      <div className="flex flex-col gap-1.5">
        <p className="mx-auto mb-2 rounded-full bg-white px-3 py-1 text-[11px] leading-4 text-[#796a70]">오늘</p>
        {messages.map((message, index) => (
          <ChatBubble
            key={message.id}
            message={message}
            continued={messages[index - 1]?.from === message.from}
            showTime={messages[index + 1]?.from !== message.from}
          />
        ))}
        {partnerTyping ? (
          <div className="mt-2 flex items-end gap-1.5" aria-live="polite">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f3ebe7] text-[#77565e]">
              <PawPrint aria-hidden size={14} />
            </span>
            <p className="flex items-center gap-2 rounded-[18px] rounded-bl-md bg-white px-3.5 py-2 text-sm leading-[22px] text-[#352c32]">
              <span className="inline-flex items-end gap-1" aria-hidden="true">
                {[0, 150, 300].map((delay) => (
                  <span
                    key={delay}
                    className="size-1.5 animate-bounce rounded-full bg-current motion-reduce:animate-none"
                    style={{ animationDelay: `${delay}ms` }}
                  />
                ))}
              </span>
              보호자 작성 중
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function ChatBubble({
  message,
  continued,
  showTime,
}: {
  message: LogMessage;
  continued: boolean;
  showTime: boolean;
}) {
  if (message.from === 'system') {
    return (
      <p className="mx-auto my-2 rounded-full bg-white px-3 py-1 text-[11px] leading-4 text-[#796a70]">
        {message.text}
      </p>
    );
  }
  const mine = message.from === 'vet';
  const time = showTime ? (
    <time className="shrink-0 text-[10px] leading-4 text-[#796a70]">{message.time}</time>
  ) : null;
  return (
    <div className={`flex min-w-0 items-end gap-1.5 ${mine ? 'justify-end' : ''} ${continued ? '' : 'mt-2'}`}>
      {mine ? null : continued ? (
        <span className="size-8 shrink-0" />
      ) : (
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f3ebe7] text-[#77565e]">
          <PawPrint aria-hidden size={14} />
        </span>
      )}
      {mine && showTime ? (
        <span className="flex flex-col items-end gap-0.5">
          <span className="text-[10px] leading-4 text-[#796a70]">{message.pending ? '보내는 중' : '읽음'}</span>
          {time}
        </span>
      ) : null}
      <div className={`flex max-w-[74%] min-w-0 flex-col ${mine ? 'items-end' : 'items-start'}`}>
        {mine || continued ? null : <span className="mb-1 text-[11px] leading-4 text-[#796a70]">보호자</span>}
        <p
          className={`px-3.5 py-2 text-sm leading-[22px] break-words ${
            mine
              ? 'rounded-[18px] rounded-br-md bg-[#77565e] text-white'
              : 'rounded-[18px] rounded-bl-md bg-white text-[#352c32]'
          }`}
        >
          {message.text}
        </p>
      </div>
      {mine ? null : time}
    </div>
  );
}

function ChatComposer({
  roomId,
  onSend,
}: {
  roomId?: string;
  onSend: (text: string) => Promise<boolean | void> | boolean | void;
}) {
  const [draft, setDraft] = useState('');
  const typingSent = useRef(0);

  function publishTyping(active: boolean) {
    if (!roomId) return;
    const now = Date.now();
    if (active && now - typingSent.current < 800) return;
    typingSent.current = active ? now : 0;
    void fetch(`/api/consult/rooms/${encodeURIComponent(roomId)}/typing`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active }),
    });
  }

  return (
    <form
      data-chat-composer
      className="shrink-0 border-t border-[#e4d8d4] bg-[#faf6f2] px-3 pt-2 pb-4"
      onSubmit={(event) => {
        event.preventDefault();
        const text = draft.trim();
        if (!text) {
          return;
        }
        setDraft('');
        publishTyping(false);
        void Promise.resolve(onSend(text)).then((kept) => {
          if (kept === false) setDraft(text);
        });
      }}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="사진 또는 영상 첨부"
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-[#77565e]"
        >
          <Plus aria-hidden size={16} />
        </button>
        <input
          value={draft}
          placeholder="메시지 입력"
          aria-label="메시지 입력"
          onChange={(event) => {
            setDraft(event.target.value);
            publishTyping(Boolean(event.target.value.trim()));
          }}
          className="h-11 min-w-0 flex-1 rounded-full bg-white px-4 text-base text-[#352c32] outline-none placeholder:text-[#796a70]"
        />
        <button
          type="submit"
          aria-label="메시지 보내기"
          disabled={!draft.trim()}
          className="flex size-9 shrink-0 items-center justify-center rounded-full bg-white text-[#77565e] disabled:opacity-40"
        >
          <Send aria-hidden size={16} />
        </button>
      </div>
    </form>
  );
}

function PetCard({
  name,
  symptoms = '',
  method = '',
  ended,
  collapsible = false,
}: {
  name: string;
  symptoms?: string;
  method?: string;
  ended: boolean;
  collapsible?: boolean;
}) {
  const [open, setOpen] = useState(true);
  const status = ended ? '상담완료' : '상담중';

  if (collapsible && !open) {
    return (
      <button
        type="button"
        aria-expanded={false}
        aria-label="보호자 정보 열기"
        onClick={() => setOpen(true)}
        className="flex w-full min-w-0 items-center gap-2 rounded-[20px] bg-[#fffdfa] px-2.5 py-2 text-left"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-[#f3ebe7] text-[#77565e]">
          <PawPrint aria-hidden size={14} />
        </span>
        <span className="min-w-0 truncate text-sm leading-[22px] font-medium">{name}</span>
        <StatusPill>{status}</StatusPill>
        <ChevronDown aria-hidden strokeWidth={1.75} className="ml-auto size-3.5 shrink-0 text-[#8d7c80]" />
      </button>
    );
  }

  return (
    <section className="rounded-[20px] bg-[#fffdfa] p-3">
      <div className="flex items-center gap-2">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#f3ebe7] text-[#77565e] ring-2 ring-[#f3ebe7]">
          <PawPrint aria-hidden size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="min-w-0 truncate text-sm leading-[22px] font-bold">{name}</p>
            <StatusPill>{status}</StatusPill>
          </div>
        </div>
        {collapsible ? (
          <button
            type="button"
            aria-expanded
            aria-label="보호자 정보 접기"
            onClick={() => setOpen(false)}
            className="flex size-6 shrink-0 items-center justify-center self-start rounded-full text-[#8d7c80] transition-colors hover:bg-[#f3ebe7]"
          >
            <ChevronDown aria-hidden strokeWidth={1.75} className="size-3.5 rotate-180" />
          </button>
        ) : null}
      </div>
      <div className="mt-2.5 border-t border-[#f3ebe7] pt-2.5">
        <PetFacts name={name} symptoms={symptoms} method={method} />
      </div>
    </section>
  );
}

function StatusPill({ children }: { children: string }) {
  return (
    <span className="shrink-0 rounded-full bg-[#e7f2ec] px-1.5 py-px text-[10px] leading-4 font-medium text-[#38684f]">
      {children}
    </span>
  );
}

function SessionElapsed({ elapsed, tone }: { elapsed: string; tone: 'dark' | 'light' }) {
  const chip =
    tone === 'dark'
      ? 'inline-flex items-center gap-2 rounded-full bg-black/45 px-3 py-1.5 text-white backdrop-blur-sm'
      : 'inline-flex items-center gap-1.5';
  return (
    <p className={chip} aria-label={`상담중 ${elapsed}`}>
      <span className={`size-1.5 shrink-0 rounded-full ${tone === 'dark' ? 'bg-[#8fd0a8]' : 'bg-[#38684f]'}`} />
      <span className={`text-[11px] leading-4 font-medium ${tone === 'light' ? 'text-[#38684f]' : ''}`}>상담중</span>
      <span className={`font-mono text-[13px] leading-4 font-medium tabular-nums ${tone === 'light' ? 'text-[#38684f]' : ''}`}>
        {elapsed}
      </span>
    </p>
  );
}

function useSessionClock() {
  const [elapsed, setElapsed] = useState('00:00:00');

  useEffect(() => {
    const started = Date.now();
    const tick = () => {
      const total = Math.floor((Date.now() - started) / 1000);
      const hours = Math.floor(total / 3600);
      const minutes = Math.floor((total % 3600) / 60);
      const seconds = total % 60;
      const pad = (value: number) => String(value).padStart(2, '0');
      setElapsed(`${pad(hours)}:${pad(minutes)}:${pad(seconds)}`);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return elapsed;
}

function clockLabel() {
  return new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit' }).format(new Date());
}

export function RequestBanner() {
  return (
    <article className={`p-4 ${cardClass}`}>
      <p className="font-bold">상담 요청이 도착했습니다.</p>
      <PetFacts />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Link href="/home" className="flex h-12 items-center justify-center rounded-xl border border-[#e6d8d2] bg-white font-bold">
          거절
        </Link>
        <Link href="/live/session?mode=both" className="flex h-12 items-center justify-center rounded-xl bg-[#4e3b3d] font-bold text-white">
          수락
        </Link>
      </div>
    </article>
  );
}

export function PlaceholderScreen({
  title,
  tab,
  leading,
}: {
  title: string;
  tab: 'community' | 'me';
  leading?: ReactNode;
}) {
  return (
    <Screen tab={tab}>
      <ScreenHeader title={title} back={false} />
      <div className="px-6 py-6">
        {leading}
        <article className={`p-6 ${cardClass}`}>
          <p className="text-xl leading-7 font-bold">{title}</p>
          <p className="mt-2 text-sm leading-6 text-[#8d7266]">이 메뉴의 상세 화면은 디자인에 아직 없습니다.</p>
        </article>
      </div>
    </Screen>
  );
}
