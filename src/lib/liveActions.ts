'use server';

import type { ConsultMatchNotice } from '@/lib/consultMatchNotice';
import { currentVet, vetAccessToken } from '@/lib/consultQueries';
import { endLiveRoom, isRoomId, resolveLiveRoomId, sendVetMessage } from '@/lib/liveRooms';
import { listRecentMatchNotices } from '@/lib/matchEventBus';
import { startMatchEventConsumer } from '@/lib/matchEventConsumer';
import {
  blockConsultPartner,
  rateConsultPartner,
  reportConsultPartner,
} from '@/lib/consultRelations';
import {
  acceptMatchRequest,
  isRequestUuid,
  rejectMatchRequest,
  vetCanAccessRoom,
  vetHasOpenConsult,
  vetOwns,
} from '@/lib/matchRequests';
import { releaseRemoteAssignment, declineRemoteOffer } from '@/lib/remoteOffers';

export async function pullMatchNotices(seenIds: string[]) {
  const actor = await currentVet();
  if (!actor) return [] as ConsultMatchNotice[];
  void startMatchEventConsumer().catch(() => undefined);
  const seen = new Set(seenIds.filter((id) => id).slice(-80));
  const busy = await vetHasOpenConsult(actor).catch(() => false);
  return listRecentMatchNotices().filter((event) => {
    if (!event.eventId || seen.has(event.eventId) || !vetOwns(event, actor)) return false;
    if (busy && event.type === 'waiting') return false;
    return true;
  });
}

export async function acceptWaitingConsult(requestUuid: string, offerId = '') {
  const actor = await currentVet();
  if (!actor || !isRequestUuid(requestUuid)) {
    return { ok: false as const, message: '로그인 후 다시 시도해 주세요.' };
  }
  try {
    const result = await acceptMatchRequest(requestUuid, actor, await vetAccessToken(), offerId);
    if (!result.ok) return { ok: false as const, message: result.message };
    return {
      ok: true as const,
      message: '',
      roomId: result.roomId,
      petName: result.petName,
      symptoms: result.symptoms,
      method: result.method,
      vetName: result.vetName,
      hospitalName: result.hospitalName,
    };
  } catch {
    return { ok: false as const, message: '상담을 연결하지 못했습니다.' };
  }
}

export async function rejectWaitingConsult(requestUuid: string, offerId = '') {
  const actor = await currentVet();
  if (!actor || !isRequestUuid(requestUuid)) {
    return { ok: false as const, message: '로그인 후 다시 시도해 주세요.' };
  }
  try {
    const remote = await declineRemoteOffer(await vetAccessToken(), requestUuid, offerId);
    const local = await rejectMatchRequest(requestUuid, actor);
    if (local.ok || remote.ok) return { ok: true as const, message: '' };
    return { ok: false as const, message: local.message || remote.message };
  } catch {
    return { ok: false as const, message: '상담 요청을 거절하지 못했습니다.' };
  }
}

export async function sendConsultLine(roomId: string, text: string) {
  const body = text.trim();
  const actor = await currentVet();
  const requested = roomId.trim();
  if (!actor) {
    return { ok: false as const, closed: false, message: '로그인 후 다시 시도해 주세요.', messages: [] };
  }
  if (!requested || !body || body.length > 300) {
    return { ok: false as const, closed: false, message: '메시지를 보내지 못했습니다.', messages: [] };
  }
  try {
    const target = (await resolveLiveRoomId(requested)) || (isRoomId(requested) ? requested : '');
    if (!target) {
      return {
        ok: false as const,
        closed: true,
        message: '보호자가 상담창을 닫아 메시지를 보낼 수 없습니다.',
        messages: [],
      };
    }
    if (!(await vetCanAccessRoom(target, actor))) {
      return { ok: false as const, closed: false, message: '이 상담에 메시지를 보낼 수 없습니다.', messages: [] };
    }
    const saved = await sendVetMessage(target, body);
    return {
      ok: saved.ok,
      closed: !saved.ok,
      message: saved.ok ? '' : saved.message,
      messages: saved.ok ? saved.messages : [],
    };
  } catch {
    return { ok: false as const, closed: false, message: '메시지를 보내지 못했습니다. 다시 시도해 주세요.', messages: [] };
  }
}

export async function closeConsult(roomId: string) {
  const actor = await currentVet();
  const requested = roomId.trim();
  if (!actor || !requested) return { ok: false as const, message: '로그인 후 다시 시도해 주세요.' };
  try {
    const target = (await resolveLiveRoomId(requested)) || (isRoomId(requested) ? requested : '');
    if (!target) return { ok: false as const, message: '상담 방을 찾지 못했습니다.' };
    if (!(await vetCanAccessRoom(target, actor))) {
      return { ok: false as const, message: '이 상담을 종료할 수 없습니다.' };
    }
    const requestUuid = await endLiveRoom(target);
    if (!requestUuid) return { ok: false as const, message: '상담을 종료하지 못했습니다.' };
    await releaseRemoteAssignment(await vetAccessToken(), requestUuid);
    return { ok: true as const, message: '' };
  } catch {
    return { ok: false as const, message: '상담을 종료하지 못했습니다.' };
  }
}

export async function rateEndedConsult(roomId: string, score: number, note: string) {
  const actor = await currentVet();
  if (!actor || !isRoomId(roomId)) return { ok: false as const, message: '로그인 후 다시 시도해 주세요.' };
  try {
    return await rateConsultPartner(actor, roomId, score, note);
  } catch {
    return { ok: false as const, message: '평점을 저장하지 못했습니다.' };
  }
}

export async function reportEndedConsult(roomId: string, reason: string) {
  const actor = await currentVet();
  if (!actor || !isRoomId(roomId)) return { ok: false as const, message: '로그인 후 다시 시도해 주세요.' };
  try {
    return await reportConsultPartner(actor, roomId, reason);
  } catch {
    return { ok: false as const, message: '신고를 저장하지 못했습니다.' };
  }
}

export async function blockEndedConsult(roomId: string) {
  const actor = await currentVet();
  if (!actor || !isRoomId(roomId)) return { ok: false as const, message: '로그인 후 다시 시도해 주세요.' };
  try {
    return await blockConsultPartner(actor, roomId);
  } catch {
    return { ok: false as const, message: '다시 만나지 않기를 저장하지 못했습니다.' };
  }
}
