import { loadVetWorkplace } from '@/lib/clinicProfile';
import { vetPrisma } from '@/lib/prisma';
import { acceptRemoteOffer } from '@/lib/remoteOffers';

const requestUuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isRequestUuid(value: string) {
  return requestUuidPattern.test(value);
}

export type VetActor = {
  accountId: string;
  name: string;
};

function sameAccount(left?: string | null, right?: string | null) {
  if (!left || !right) return false;
  return left.trim().toLowerCase() === right.trim().toLowerCase();
}

export function vetOwns(room: { vetAccountId?: string | null; vetName?: string | null }, actor: VetActor) {
  if (room.vetAccountId) return sameAccount(room.vetAccountId, actor.accountId);
  return Boolean(actor.name) && room.vetName === actor.name;
}

function waitingFor(requestUuid: string, actor: VetActor) {
  return {
    requestUuid,
    status: 'waiting' as const,
    OR: [
      { vetAccountId: actor.accountId },
      ...(actor.name ? [{ vetAccountId: null, vetName: actor.name }] : []),
    ],
  };
}

export async function vetCanAccessRoom(roomId: string, actor: VetActor) {
  const room = await vetPrisma.consultRoom.findUnique({
    where: { id: roomId },
    select: { vetAccountId: true, vetName: true },
  });
  return room != null && vetOwns(room, actor);
}

export async function vetHasOpenConsult(actor: VetActor) {
  const count = await vetPrisma.consultRoom.count({
    where: {
      status: 'open',
      OR: [
        { vetAccountId: actor.accountId },
        ...(actor.name ? [{ vetAccountId: null, vetName: actor.name }] : []),
      ],
    },
  });
  return count > 0;
}

export async function listQueuedOffers() {
  const rows = await vetPrisma.consultRoom.findMany({
    where: { status: 'queued', vetAccountId: null, vetUuid: null },
    orderBy: { openedAt: 'asc' },
    take: 30,
  });
  return rows.map((row) => ({
    ...waitingView(row),
    declinedVetUuids: row.declinedVetUuids ?? [],
  }));
}

function waitingView(row: {
  requestUuid: string;
  id: string;
  petName: string | null;
  symptoms: string | null;
  desiredDepartment: string | null;
  vetSpecialty: string | null;
  method: string | null;
  vetUuid: string | null;
  vetAccountId: string | null;
  vetName: string | null;
  hospitalName: string | null;
  openedAt: Date;
}) {
  return {
    requestUuid: row.requestUuid,
    roomId: row.id,
    petName: row.petName || '반려동물',
    symptoms: row.symptoms || '',
    department: row.desiredDepartment || row.vetSpecialty || '',
    method: row.method || 'chat',
    vetUuid: row.vetUuid || '',
    vetAccountId: row.vetAccountId || '',
    vetName: row.vetName || '',
    hospitalName: row.hospitalName || '',
    createdAt: row.openedAt.toISOString(),
  };
}

export async function listWaitingMatches() {
  const rows = await vetPrisma.consultRoom.findMany({
    where: { status: 'waiting' },
    orderBy: { openedAt: 'asc' },
    take: 30,
  });
  return rows.map((row) => waitingView(row));
}

function roomResult(match: {
  id: string;
  petName: string | null;
  symptoms: string | null;
  method: string | null;
  vetName: string | null;
  hospitalName: string | null;
}) {
  return {
    ok: true as const,
    roomId: match.id,
    petName: match.petName || '반려동물',
    symptoms: match.symptoms || '',
    method: match.method || 'chat',
    vetName: match.vetName || '',
    hospitalName: match.hospitalName || '',
  };
}

async function acceptingVet(actor: VetActor, accessToken: string) {
  if (!accessToken) {
    return { vetName: actor.name, hospitalName: '', hospitalAddress: '', vetSpecialty: '' };
  }
  const workplace = await loadVetWorkplace(actor.accountId, accessToken).catch(() => null);
  const profile = workplace && workplace.ok ? workplace.profile : null;
  return {
    vetName: profile?.name || actor.name,
    hospitalName: profile?.hospital?.name ?? '',
    hospitalAddress: profile?.hospital?.address ?? '',
    vetSpecialty: profile?.specialty || profile?.major || '',
  };
}

async function acceptRemoteMatch(requestUuid: string, actor: VetActor, accessToken: string) {
  const busy = await vetHasOpenConsult(actor).catch(() => false);
  if (busy) {
    return { ok: false as const, status: 409, message: '진행 중인 상담이 있어 새 요청을 받을 수 없습니다.' };
  }
  const accepted = await acceptRemoteOffer(accessToken, requestUuid);
  if (!accepted.ok) return { ok: false as const, status: 409, message: accepted.message };
  const identity = await acceptingVet(actor, accessToken);
  const petName = accepted.offer.petName || '반려동물';
  try {
    const room = await vetPrisma.consultRoom.upsert({
      where: { requestUuid },
      create: {
        requestUuid,
        accountId: '',
        petId: '',
        method: accepted.offer.method,
        status: 'open',
        petName,
        symptoms: accepted.offer.symptoms,
        vetAccountId: actor.accountId,
        vetName: identity.vetName,
        vetSpecialty: identity.vetSpecialty || null,
        hospitalName: identity.hospitalName || null,
        hospitalAddress: identity.hospitalAddress || null,
      },
      update: {
        status: 'open',
        method: accepted.offer.method,
        ...(accepted.offer.symptoms ? { symptoms: accepted.offer.symptoms } : {}),
        ...(accepted.offer.petName ? { petName: accepted.offer.petName } : {}),
        vetAccountId: actor.accountId,
        vetName: identity.vetName,
        ...(identity.vetSpecialty ? { vetSpecialty: identity.vetSpecialty } : {}),
        ...(identity.hospitalName ? { hospitalName: identity.hospitalName } : {}),
        ...(identity.hospitalAddress ? { hospitalAddress: identity.hospitalAddress } : {}),
      },
    });
    return roomResult(room);
  } catch {
    return {
      ok: true as const,
      roomId: requestUuid,
      petName,
      symptoms: accepted.offer.symptoms,
      method: accepted.offer.method,
      vetName: identity.vetName,
      hospitalName: identity.hospitalName,
    };
  }
}

export async function acceptMatchRequest(requestUuid: string, actor: VetActor, accessToken = '') {
  let match: Awaited<ReturnType<typeof vetPrisma.consultRoom.findUnique>> = null;
  try {
    match = await vetPrisma.consultRoom.findUnique({ where: { requestUuid } });
  } catch {
    match = null;
  }
  if (!match || match.status === 'cancelled') {
    if (accessToken) return acceptRemoteMatch(requestUuid, actor, accessToken);
    return { ok: false as const, status: 404, message: '매칭 요청이 없습니다.' };
  }
  if (match.status === 'queued' && !match.vetUuid && !match.vetAccountId) {
    if ((match.declinedVetUuids ?? []).includes(actor.accountId)) {
      return { ok: false as const, status: 403, message: '이미 거절한 상담 요청입니다.' };
    }
    if (await vetHasOpenConsult(actor)) {
      return { ok: false as const, status: 409, message: '진행 중인 상담이 있어 새 요청을 받을 수 없습니다.' };
    }
    const identity = await acceptingVet(actor, accessToken);
    const claimed = await vetPrisma.consultRoom.updateMany({
      where: { requestUuid, status: 'queued', vetUuid: null, vetAccountId: null },
      data: {
        status: 'open',
        vetAccountId: actor.accountId,
        vetName: identity.vetName || match.vetName,
        ...(identity.vetSpecialty ? { vetSpecialty: identity.vetSpecialty } : {}),
        ...(identity.hospitalName ? { hospitalName: identity.hospitalName } : {}),
        ...(identity.hospitalAddress ? { hospitalAddress: identity.hospitalAddress } : {}),
      },
    });
    if (claimed.count !== 1) {
      return { ok: false as const, status: 409, message: '다른 수의사가 이미 수락했습니다.' };
    }
    return roomResult({
      ...match,
      vetName: identity.vetName || match.vetName,
      hospitalName: identity.hospitalName || match.hospitalName,
    });
  }
  if (!vetOwns(match, actor)) {
    return { ok: false as const, status: 403, message: '이 상담 요청의 담당 수의사가 아닙니다.' };
  }
  if (match.status === 'open') return roomResult(match);
  if (match.status !== 'waiting') {
    return { ok: false as const, status: 409, message: '이미 처리된 매칭입니다.' };
  }
  if (await vetHasOpenConsult(actor)) {
    await vetPrisma.consultRoom.updateMany({
      where: waitingFor(requestUuid, actor),
      data: {
        status: 'queued',
        vetUuid: null,
        vetAccountId: null,
        vetName: null,
        vetSpecialty: null,
        hospitalUuid: null,
        hospitalName: null,
        hospitalAddress: null,
      },
    });
    return { ok: false as const, status: 409, message: '진행 중인 상담이 있어 새 요청을 받을 수 없습니다.' };
  }
  const claimed = await vetPrisma.consultRoom.updateMany({
    where: waitingFor(requestUuid, actor),
    data: { status: 'open', vetAccountId: match.vetAccountId || actor.accountId },
  });
  if (claimed.count !== 1) {
    return { ok: false as const, status: 409, message: '다른 수의사가 이미 수락했습니다.' };
  }
  return roomResult(match);
}

export async function rejectMatchRequest(requestUuid: string, actor: VetActor) {
  const match = await vetPrisma.consultRoom.findUnique({ where: { requestUuid } });
  if (!match || (match.status !== 'waiting' && match.status !== 'queued')) {
    return { ok: false as const, message: '거절할 상담 요청이 없습니다.' };
  }
  if (match.status === 'queued' && !match.vetAccountId) {
    const declined = Array.from(new Set([...(match.declinedVetUuids ?? []), actor.accountId].filter(Boolean)));
    const released = await vetPrisma.consultRoom.updateMany({
      where: { requestUuid, status: 'queued', vetAccountId: null },
      data: { declinedVetUuids: declined },
    });
    if (released.count !== 1) {
      return { ok: false as const, message: '이미 처리된 상담 요청입니다.' };
    }
    return { ok: true as const };
  }
  if (!vetOwns(match, actor)) {
    return { ok: false as const, message: '이 상담 요청의 담당 수의사가 아닙니다.' };
  }
  const declined = Array.from(
    new Set([...(match.declinedVetUuids ?? []), match.vetUuid || '', actor.accountId].filter(Boolean)),
  );
  const released = await vetPrisma.consultRoom.updateMany({
    where: waitingFor(requestUuid, actor),
    data: {
      status: 'queued',
      declinedVetUuids: declined,
      vetUuid: null,
      vetAccountId: null,
      vetName: null,
      vetSpecialty: null,
      hospitalUuid: null,
      hospitalName: null,
      hospitalAddress: null,
    },
  });
  if (released.count !== 1) {
    return { ok: false as const, message: '이미 처리된 상담 요청입니다.' };
  }
  return { ok: true as const };
}
