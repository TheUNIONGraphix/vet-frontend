import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/authOptions';
import { isRoomId, listConsultedRooms, listLiveRooms, readLiveFeed } from '@/lib/liveRooms';
import {
  listQueuedOffers,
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
  const remotePromise = listRemoteOffers(accessToken).catch(() => []);
  const localPromise = Promise.all([
    listWaitingMatches().catch(() => []),
    listQueuedOffers().catch(() => []),
    within(vetHasOpenConsult(actor).catch(() => false), 800, false),
  ]);
  const remote = await remotePromise;
  const snapshot = await Promise.race([
    localPromise,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 800)),
  ]);
  const assigned = snapshot?.[0] ?? [];
  const queued = snapshot?.[1] ?? [];
  const busy = snapshot?.[2] ?? false;
  if (busy) return [];
  const offers = queued
    .filter((row) => !row.declinedVetUuids.includes(actor.accountId))
    .map(({ declinedVetUuids, ...row }) => {
      void declinedVetUuids;
      return row;
    });
  const saved = [...owned(assigned, actor), ...offers];
  const known = new Set(saved.map((row) => row.requestUuid));
  const now = Date.now();
  const arrived = [...remote]
    .reverse()
    .filter((row) => !known.has(row.requestUuid))
    .map((row, index) => ({
      requestUuid: row.requestUuid,
      roomId: '',
      petName: row.petName || '반려동물',
      symptoms: row.symptoms,
      department: '',
      method: row.method,
      vetUuid: '',
      vetAccountId: actor.accountId,
      vetName: actor.name,
      hospitalName: '',
      createdAt: new Date(now - index).toISOString(),
    }));
  return [...saved, ...arrived].sort(
    (left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt),
  );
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
    return { messages: [], ended: false, cancelled: false };
  }
}
