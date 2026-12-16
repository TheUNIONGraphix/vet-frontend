import { readServerEnv } from '@/lib/serverEnv';

export type RemoteOffer = {
  offerId: string;
  requestUuid: string;
  method: string;
  petName: string;
  symptoms: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function gatewayBase() {
  return (readServerEnv('NEXT_PUBLIC_API_URL') || 'http://192.168.10.137:8080').replace(/\/$/, '');
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function distanceLabel(meters: number) {
  if (!Number.isFinite(meters) || meters < 0) return '';
  if (meters < 1000) return `${Math.round(meters)}m`;
  return `${(meters / 1000).toFixed(1)}km`;
}

function methodOf(channel: string) {
  return channel === 'VIDEO' ? 'video' : 'chat';
}

function channelLabel(channel: string) {
  return channel === 'VIDEO' ? '화상' : '채팅';
}

async function matchingFetch(path: string, accessToken: string, init?: RequestInit) {
  return fetch(`${gatewayBase()}/matching-service${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers ?? {}),
    },
    cache: 'no-store',
    signal: init?.signal ?? AbortSignal.timeout(8000),
  });
}

function dataOf(body: unknown) {
  if (!body || typeof body !== 'object') return null;
  const record = body as Record<string, unknown>;
  return record.data ?? null;
}

export async function listRemoteOffers(accessToken: string): Promise<RemoteOffer[]> {
  if (!accessToken) return [];
  const response = await matchingFetch(`/api/veterinarians/me/matching-offers?t=${Date.now()}`, accessToken);
  if (!response.ok) return [];
  const data = dataOf(await response.json().catch(() => null));
  if (!Array.isArray(data)) return [];
  const offers: RemoteOffer[] = [];
  for (const row of data) {
    if (!row || typeof row !== 'object') continue;
    const record = row as Record<string, unknown>;
    const offerId = text(record.offerId);
    const requestUuid = text(record.requestId);
    if (!UUID.test(offerId) || !UUID.test(requestUuid)) continue;
    const channel = text(record.channel);
    const meters = typeof record.distanceMeters === 'number' ? record.distanceMeters : Number(record.distanceMeters);
    const distance = distanceLabel(meters);
    const label = channelLabel(channel);
    const symptom = text(record.symptom);
    const where = distance ? `${label} · ${distance}` : label;
    offers.push({
      offerId,
      requestUuid,
      method: methodOf(channel),
      petName: text(record.petName),
      symptoms: symptom && where ? `${symptom} · ${where}` : symptom || where,
    });
  }
  return offers;
}

export async function releaseRemoteAssignment(accessToken: string, requestUuid: string) {
  if (!accessToken || !UUID.test(requestUuid)) return;
  await matchingFetch(
    `/api/consultations/${encodeURIComponent(requestUuid)}/assignment-release`,
    accessToken,
    { method: 'POST' },
  ).catch(() => undefined);
}

export async function acceptRemoteOffer(accessToken: string, requestUuid: string, offerId = '') {
  const offers = await listRemoteOffers(accessToken).catch(() => []);
  const offer =
    offers.find((row) => row.offerId === offerId) ??
    offers.find((row) => row.requestUuid === requestUuid) ??
    null;
  const targetId = offer?.offerId || (UUID.test(offerId) ? offerId : '');
  if (!targetId) return { ok: false as const, message: '수락할 상담 요청이 없습니다.' };
  const response = await matchingFetch(
    `/api/veterinarians/me/matching-offers/${encodeURIComponent(targetId)}/acceptance`,
    accessToken,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' },
  );
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: unknown } | null;
    const message = text(body?.message);
    return { ok: false as const, message: message || '상담 요청을 수락하지 못했습니다.' };
  }
  return {
    ok: true as const,
    offer: offer ?? {
      offerId: targetId,
      requestUuid,
      method: 'chat',
      petName: '',
      symptoms: '',
    },
  };
}

export async function declineRemoteOffer(accessToken: string, requestUuid: string, offerId = '') {
  if (!accessToken) return { ok: false as const, message: '거절할 상담 요청이 없습니다.' };
  const offers = await listRemoteOffers(accessToken).catch(() => []);
  const offer =
    offers.find((row) => row.offerId === offerId) ??
    offers.find((row) => row.requestUuid === requestUuid) ??
    null;
  const targetId = offer?.offerId || (UUID.test(offerId) ? offerId : '');
  if (!targetId) return { ok: false as const, message: '거절할 상담 요청이 없습니다.' };
  const response = await matchingFetch(
    `/api/veterinarians/me/matching-offers/${encodeURIComponent(targetId)}/rejection`,
    accessToken,
    { method: 'POST' },
  );
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: unknown } | null;
    return { ok: false as const, message: text(body?.message) || '상담 요청을 거절하지 못했습니다.' };
  }
  return { ok: true as const };
}

export async function openRemoteConnection(accessToken: string, requestUuid: string) {
  if (!accessToken || !UUID.test(requestUuid)) return;
  await matchingFetch(`/api/consultations/${encodeURIComponent(requestUuid)}/connections`, accessToken, {
    method: 'POST',
    headers: { 'Idempotency-Key': requestUuid },
  }).catch(() => undefined);
}
