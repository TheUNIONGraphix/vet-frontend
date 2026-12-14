import { vetPrisma } from '@/lib/prisma';

const requestUuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isRequestUuid(value: string) {
  return requestUuidPattern.test(value);
}

export type VetActor = {
  accountId: string;
  name: string;
};

export function vetOwns(room: { vetAccountId?: string | null; vetName?: string | null }, actor: VetActor) {
  if (room.vetAccountId) return room.vetAccountId === actor.accountId;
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

export async function acceptMatchRequest(requestUuid: string, actor: VetActor) {
  const match = await vetPrisma.consultRoom.findUnique({ where: { requestUuid } });
  if (!match || match.status === 'cancelled') {
    return { ok: false as const, status: 404, message: '매칭 요청이 없습니다.' };
  }
  if (match.status === 'queued' && !match.vetUuid && !match.vetAccountId) {
    if ((match.declinedVetUuids ?? []).includes(actor.accountId)) {
      return { ok: false as const, status: 403, message: '이미 거절한 상담 요청입니다.' };
    }
    if (await vetHasOpenConsult(actor)) {
      return { ok: false as const, status: 409, message: '진행 중인 상담이 있어 새 요청을 받을 수 없습니다.' };
    }
    const claimed = await vetPrisma.consultRoom.updateMany({
      where: { requestUuid, status: 'queued', vetUuid: null, vetAccountId: null },
      data: { status: 'open', vetAccountId: actor.accountId, vetName: actor.name || match.vetName },
    });
    if (claimed.count !== 1) {
      return { ok: false as const, status: 409, message: '다른 수의사가 이미 수락했습니다.' };
    }
    return roomResult({ ...match, vetName: actor.name || match.vetName });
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
