import { MongoClient } from 'mongodb';
import { consultMongoOptions } from '@/lib/consultMongo';
import { vetPrisma } from '@/lib/prisma';
import { vetOwns, type VetActor } from '@/lib/matchRequests';

const globalMongo = globalThis as typeof globalThis & { vetConsultRelationsMongo?: MongoClient };

function mongo() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL');
  if (!globalMongo.vetConsultRelationsMongo) {
    globalMongo.vetConsultRelationsMongo = new MongoClient(url, consultMongoOptions());
  }
  return globalMongo.vetConsultRelationsMongo;
}

async function database() {
  const client = mongo();
  await client.connect();
  return client.db();
}

async function ownedRoom(roomId: string, actor: VetActor) {
  const room = await vetPrisma.consultRoom.findUnique({ where: { id: roomId } });
  if (!room || !vetOwns(room, actor)) return null;
  if (room.status !== 'open' && room.status !== 'ended') return null;
  return room;
}

export async function rateConsultPartner(actor: VetActor, roomId: string, score: number, note: string) {
  const room = await ownedRoom(roomId, actor);
  const value = Math.round(score);
  if (!room || value < 1 || value > 5) return { ok: false as const, message: '평점을 저장하지 못했습니다.' };
  const db = await database();
  const now = new Date();
  await db.collection('consult_ratings').updateOne(
    { requestUuid: room.requestUuid, raterAccountId: actor.accountId },
    {
      $set: {
        role: 'vet',
        targetAccountId: room.accountId,
        targetVetUuid: room.vetUuid ?? '',
        score: value,
        note: note.trim().slice(0, 200),
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
    },
    { upsert: true },
  );
  return { ok: true as const, message: '평점을 남겼습니다.' };
}

export async function reportConsultPartner(actor: VetActor, roomId: string, reason: string) {
  const room = await ownedRoom(roomId, actor);
  const text = reason.trim().slice(0, 200);
  if (!room || !text) return { ok: false as const, message: '신고 사유를 입력해 주세요.' };
  const db = await database();
  await db.collection('consult_reports').updateOne(
    { requestUuid: room.requestUuid, reporterAccountId: actor.accountId },
    {
      $set: { targetAccountId: room.accountId, reason: text, updatedAt: new Date() },
      $setOnInsert: { createdAt: new Date() },
    },
    { upsert: true },
  );
  return { ok: true as const, message: '신고를 접수했습니다.' };
}

export async function blockConsultPartner(actor: VetActor, roomId: string) {
  const room = await ownedRoom(roomId, actor);
  if (!room || !room.accountId) return { ok: false as const, message: '다시 만나지 않기를 저장하지 못했습니다.' };
  const db = await database();
  await db.collection('consult_blocks').updateOne(
    { ownerAccountId: actor.accountId, otherAccountId: room.accountId },
    {
      $set: { ownerVetUuid: room.vetUuid ?? '', otherVetUuid: '' },
      $setOnInsert: { createdAt: new Date() },
    },
    { upsert: true },
  );
  return { ok: true as const, message: '다음 상담부터 이 보호자와는 매칭되지 않습니다.' };
}
