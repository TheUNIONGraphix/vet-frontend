import type { ConsultMatchNotice } from '@/lib/consultMatchNotice';

type Listener = (event: ConsultMatchNotice) => void;

type MatchBus = {
  listeners: Set<Listener>;
  recent: ConsultMatchNotice[];
};

function bus(): MatchBus {
  const state = globalThis as typeof globalThis & { vetMatchBus?: MatchBus };
  if (!state.vetMatchBus) {
    state.vetMatchBus = { listeners: new Set(), recent: [] };
  }
  return state.vetMatchBus;
}

export function publishMatchNotice(event: ConsultMatchNotice) {
  const current = bus();
  if (event.eventId && current.recent.some((item) => item.eventId === event.eventId)) return;
  current.recent.push(event);
  if (current.recent.length > 50) current.recent.shift();
  for (const listener of current.listeners) listener(event);
}

export function listRecentMatchNotices() {
  return bus().recent.slice();
}

export function subscribeMatchNotices(listener: Listener, options?: { replay?: boolean }) {
  const current = bus();
  if (options?.replay !== false) {
    for (const event of current.recent) listener(event);
  }
  current.listeners.add(listener);
  return () => {
    current.listeners.delete(listener);
  };
}
