import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { isRoomId, listConsultedRooms, listLiveRooms, readLiveFeed } from '@/lib/liveRooms';
import {
  listQueuedOffers,
  listOpenRequestUuids,
  listWaitingMatches,
  vetCanAccessRoom,
  vetHasOpenConsult,
  vetOwns,
  type VetActor,
} from '@/lib/matchRequests';
import { listRemoteOffers } from '@/lib/remoteOffers';
import { readVetActor } from '@/lib/vetActor';

export async function vetAccessToken() {
  const signed = await currentSession();
  if (signed?.accessToken) return signed.accessToken;
  const fallback = await readVetActor().catch(() => null);
  return fallback?.accessToken ?? '';
}

export async function currentVet(): Promise<VetActor | null> {
  const signed = await currentSession();
  if (!signed) return null;
  return { accountId: signed.accountId, name: signed.name };
}

async function currentSession() {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user;
    if (!session || !user?.id) return null;
    return {
      accountId: user.id,
      name: user.name ?? '',
      accessToken: session.accessToken ?? '',
    };
  } catch {
    return null;
  }
}

function owned<T extends { vetAccountId?: string | null; vetName?: string | null }>(rows: T[], actor: VetActor) {
  return rows.filter((row) => vetOwns(row, actor));
}

function within<T>(promise: Promise<T>, ms: number, fallback: T) {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}

async function incomingFor(actor: VetActor, accessToken: string) {
  const [remote, assigned, queued, busy, openIds] = await Promise.all([
    listRemoteOffers(accessToken).catch(() => []),
    within(listWaitingMatches().catch(() => []), 1200, []),
    within(listQueuedOffers().catch(() => []), 1200, []),
    within(vetHasOpenConsult(actor).catch(() => false), 1200, false),
    within(listOpenRequestUuids().catch(() => [] as string[]), 1200, [] as string[]),
  ]);
  if (busy) return [];
  const taken = new Set(openIds);
  const offers = queued
    .filter((row) => !taken.has(row.requestUuid) && !row.declinedVetUuids.includes(actor.accountId))
    .map(({ declinedVetUuids, ...row }) => {
      void declinedVetUuids;
      return row;
    });
  const saved = [...owned(assigned, actor), ...offers].filter(
    (row, index, rows) =>
      !taken.has(row.requestUuid) && rows.findIndex((item) => item.requestUuid === row.requestUuid) === index,
  );
  const savedOldest = [...saved].sort(
    (left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt),
  );
  if (savedOldest.length > 0) return [savedOldest[0]];
  const nextRemote = remote.find((row) => !taken.has(row.requestUuid));
  if (!nextRemote) return [];
  return [{
    requestUuid: nextRemote.requestUuid,
    offerId: nextRemote.offerId,
    roomId: '',
    petName: nextRemote.petName || '반려동물',
    symptoms: nextRemote.symptoms,
    department: '',
    method: nextRemote.method,
    vetUuid: '',
    vetAccountId: actor.accountId,
    vetName: actor.name,
    hospitalName: '',
    createdAt: new Date().toISOString(),
  }];
}

async function incomingActor() {
  const signed = await currentSession();
  if (signed?.accessToken) return { actor: signed, accessToken: signed.accessToken };
  const fallback = await readVetActor().catch(() => null);
  if (fallback?.accessToken) {
    return {
      actor: { accountId: fallback.accountId, name: fallback.name || signed?.name || '' },
      accessToken: fallback.accessToken,
    };
  }
  if (!signed) return null;
  return { actor: signed, accessToken: '' };
}

export async function readIncomingConsults() {
  const current = await incomingActor();
  if (!current) return null;
  try {
    return await incomingFor(current.actor, current.accessToken);
  } catch {
    return [];
  }
}

export async function readConsultDesk() {
  const current = await incomingActor();
  if (!current) return null;
  const actor = current.actor;
  const [history, open, waiting] = await Promise.all([
    listConsultedRooms()
      .then((rows) => owned(rows, actor))
      .catch(() => []),
    listLiveRooms('open')
      .then((rows) => owned(rows, actor))
      .catch(() => []),
    incomingFor(actor, current.accessToken).catch(() => []),
  ]);
  return { history, open, waiting };
}

export async function readConsultFeed(roomId: string) {
  const actor = await currentVet();
  if (!actor || !isRoomId(roomId) || !(await vetCanAccessRoom(roomId, actor))) return null;
  try {
    return await readLiveFeed(roomId);
  } catch {
    return { messages: [], ended: false, cancelled: false, partnerTyping: false };
  }
}
