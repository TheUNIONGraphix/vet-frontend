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

export async function currentVet(): Promise<VetActor | null> {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user;
    if (!user?.id) return null;
    return { accountId: user.id, name: user.name ?? '' };
  } catch {
    return null;
  }
}

function owned<T extends { vetAccountId?: string | null; vetName?: string | null }>(rows: T[], actor: VetActor) {
  return rows.filter((row) => vetOwns(row, actor));
}

async function incomingFor(actor: VetActor) {
  if (await vetHasOpenConsult(actor)) return [];
  const [assigned, queued] = await Promise.all([listWaitingMatches(), listQueuedOffers()]);
  const offers = queued
    .filter((row) => !row.declinedVetUuids.includes(actor.accountId))
    .map(({ declinedVetUuids, ...row }) => {
      void declinedVetUuids;
      return row;
    });
  return [...owned(assigned, actor), ...offers];
}

export async function readIncomingConsults() {
  const actor = await currentVet();
  if (!actor) return null;
  try {
    return await incomingFor(actor);
  } catch {
    return [];
  }
}

export async function readConsultDesk() {
  const actor = await currentVet();
  if (!actor) return null;
  try {
    const [history, open, waiting] = await Promise.all([
      listConsultedRooms().then((rows) => owned(rows, actor)),
      listLiveRooms('open').then((rows) => owned(rows, actor)),
      incomingFor(actor),
    ]);
    return { history, open, waiting };
  } catch {
    return { history: [], open: [], waiting: [] };
  }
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
