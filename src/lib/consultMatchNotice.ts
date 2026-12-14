export type ConsultMatchNotice = {
  eventId: string;
  type: 'waiting' | 'open' | 'cancelled' | 'ended';
  requestUuid: string;
  roomId: string;
  petName: string;
  symptoms: string;
  method: string;
  vetName: string;
  vetAccountId: string;
  hospitalName: string;
  occurredAt: string;
};

const EVENT_TYPES = {
  ConsultMatchWaiting: 'waiting',
  ConsultMatchOpened: 'open',
  ConsultMatchCancelled: 'cancelled',
  ConsultMatchEnded: 'ended',
} as const;

function text(value: unknown) {
  return typeof value === 'string' ? value : '';
}

export function readConsultMatchNotice(raw: string): ConsultMatchNotice | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  if (
    record.type === 'waiting' ||
    record.type === 'open' ||
    record.type === 'cancelled' ||
    record.type === 'ended'
  ) {
    const requestUuid = text(record.requestUuid);
    if (!requestUuid) return null;
    return {
      eventId: text(record.eventId),
      type: record.type,
      requestUuid,
      roomId: text(record.roomId),
      petName: text(record.petName),
      symptoms: text(record.symptoms),
      method: text(record.method) || 'chat',
      vetName: text(record.vetName),
      vetAccountId: text(record.vetAccountId),
      hospitalName: text(record.hospitalName),
      occurredAt: text(record.occurredAt),
    };
  }
  const type = EVENT_TYPES[text(record.event_type) as keyof typeof EVENT_TYPES];
  const payload =
    record.payload && typeof record.payload === 'object' ? (record.payload as Record<string, unknown>) : null;
  const requestUuid = text(payload?.request_uuid) || text(record.aggregate_uuid);
  if (!type || !requestUuid) return null;
  return {
    eventId: text(record.event_id),
    type,
    requestUuid,
    roomId: text(payload?.room_id),
    petName: text(payload?.pet_name),
    symptoms: text(payload?.symptoms),
    method: text(payload?.method) || 'chat',
    vetName: text(payload?.vet_name),
    vetAccountId: text(payload?.vet_account_id),
    hospitalName: text(payload?.hospital_name),
    occurredAt: text(record.occurred_at),
  };
}
