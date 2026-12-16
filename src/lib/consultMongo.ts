import { setDefaultResultOrder } from 'node:dns';
import net, { setDefaultAutoSelectFamily } from 'node:net';
import tls from 'node:tls';
import { MongoClient, ObjectId, type Document, type MongoClientOptions } from 'mongodb';

setDefaultResultOrder('ipv4first');
setDefaultAutoSelectFamily(false);

const tlsConnect = tls.connect.bind(tls);
tls.connect = ((options: tls.ConnectionOptions, callback?: () => void) => {
  const host = options && typeof options.host === 'string' ? options.host : '';
  if (!host.endsWith('.mongodb.net') || options.socket) {
    return callback ? tlsConnect(options, callback) : tlsConnect(options);
  }
  const tcp = net.connect({
    host,
    port: typeof options.port === 'number' ? options.port : 27017,
    family: 4,
    autoSelectFamily: false,
  });
  const secure = { ...options, socket: tcp, servername: options.servername || host };
  return callback ? tlsConnect(secure, callback) : tlsConnect(secure);
}) as typeof tls.connect;

const globalMongo = globalThis as typeof globalThis & { vetConsultMongo?: MongoClient };

export function consultMongoOptions(): MongoClientOptions {
  return {
    serverSelectionTimeoutMS: 8000,
    autoSelectFamily: false,
    family: 4,
    tls: true,
  };
}

export async function consultDb() {
  const mongo = client();
  await mongo.connect();
  return mongo.db();
}

function client() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL');
  if (!globalMongo.vetConsultMongo) {
    globalMongo.vetConsultMongo = new MongoClient(url, consultMongoOptions());
  }
  return globalMongo.vetConsultMongo;
}

async function rooms() {
  const mongo = client();
  try {
    await mongo.connect();
    return mongo.db().collection('consult_rooms');
  } catch {
    await globalMongo.vetConsultMongo?.close().catch(() => undefined);
    globalMongo.vetConsultMongo = undefined;
    const retry = client();
    await retry.connect();
    return retry.db().collection('consult_rooms');
  }
}

async function messages() {
  const mongo = client();
  await mongo.connect();
  return mongo.db().collection('consult_messages');
}

function text(value: unknown) {
  return typeof value === 'string' ? value : '';
}

function objectId(value: string) {
  if (!ObjectId.isValid(value)) return null;
  const id = new ObjectId(value);
  return id.toHexString() === value ? id : null;
}

export type NativeRoom = {
  id: string;
  requestUuid: string;
  status: string;
  petName: string | null;
  symptoms: string | null;
  method: string | null;
  vetName: string | null;
  vetAccountId: string | null;
  hospitalName: string | null;
};

function roomOf(doc: Document): NativeRoom {
  const id = doc._id instanceof ObjectId ? doc._id.toHexString() : String(doc._id ?? '');
  return {
    id,
    requestUuid: text(doc.requestUuid),
    status: text(doc.status),
    petName: text(doc.petName) || null,
    symptoms: text(doc.symptoms) || null,
    method: text(doc.method) || null,
    vetName: text(doc.vetName) || null,
    vetAccountId: text(doc.vetAccountId) || null,
    hospitalName: text(doc.hospitalName) || null,
  };
}

export async function findNativeRoomByRequest(requestUuid: string) {
  if (!requestUuid) return null;
  const doc = await (await rooms()).findOne({ requestUuid });
  return doc ? roomOf(doc) : null;
}

export async function findNativeRoomById(roomId: string) {
  const id = objectId(roomId);
  if (!id) return null;
  const doc = await (await rooms()).findOne({ _id: id });
  return doc ? roomOf(doc) : null;
}

export async function saveNativeAcceptedRoom(
  requestUuid: string,
  room: {
    method: string;
    petName: string;
    symptoms: string;
    vetAccountId: string;
    vetName: string;
    vetSpecialty: string;
    hospitalName: string;
    hospitalAddress: string;
  },
) {
  const collection = await rooms();
  const now = new Date();
  const existing = await collection.find({ requestUuid }).sort({ openedAt: 1 }).toArray();
  const open = existing.find((doc) => doc.status !== 'cancelled' && doc.status !== 'ended');
  if (existing.length > 0 && !open) return null;
  if (open) {
    const current = roomOf(open);
    await collection.updateMany(
      { requestUuid, status: { $nin: ['cancelled', 'ended'] } },
      {
        $set: {
          status: 'open',
          method: room.method,
          petName: room.petName,
          symptoms: room.symptoms,
          vetAccountId: room.vetAccountId,
          vetName: room.vetName,
          vetSpecialty: room.vetSpecialty || null,
          hospitalName: room.hospitalName || null,
          hospitalAddress: room.hospitalAddress || null,
          updatedAt: now,
        },
      },
    );
    const saved = await collection.findOne({ _id: open._id });
    return saved ? roomOf(saved) : current;
  }
  const inserted = await collection.insertOne({
    requestUuid,
    accountId: '',
    petId: '',
    method: room.method,
    status: 'open',
    petName: room.petName,
    symptoms: room.symptoms,
    vetAccountId: room.vetAccountId,
    vetName: room.vetName,
    vetSpecialty: room.vetSpecialty || null,
    hospitalName: room.hospitalName || null,
    hospitalAddress: room.hospitalAddress || null,
    declinedVetUuids: [],
    openedAt: now,
    updatedAt: now,
  });
  const saved = await collection.findOne({ _id: inserted.insertedId });
  return saved ? roomOf(saved) : null;
}

export async function listNativeMessages(roomId: string) {
  const id = objectId(roomId);
  if (!id) return [];
  const docs = await (await messages())
    .find({ $or: [{ roomId: id }, { roomId }] })
    .sort({ createdAt: 1 })
    .toArray();
  return docs.map((doc) => ({
    id: doc._id instanceof ObjectId ? doc._id.toHexString() : String(doc._id ?? ''),
    sender: text(doc.sender),
    body: text(doc.body),
    createdAt: doc.createdAt instanceof Date ? doc.createdAt : new Date(),
  }));
}

export async function addNativeMessage(roomId: string, sender: string, body: string) {
  const id = objectId(roomId);
  if (!id) return false;
  await (await messages()).insertOne({
    roomId: id,
    sender,
    body,
    mediaKind: null,
    mediaName: null,
    createdAt: new Date(),
  });
  return true;
}

export async function endNativeRoom(roomId: string) {
  const id = objectId(roomId);
  if (!id) return null;
  const collection = await rooms();
  const existing = await collection.findOne({ _id: id });
  if (!existing) return null;
  const room = roomOf(existing);
  if (room.status === 'ended' || room.status === 'cancelled') return room;
  if (room.status !== 'open') return null;
  await collection.updateOne(
    { _id: id, status: 'open' },
    { $set: { status: 'ended', endedAt: new Date(), updatedAt: new Date() } },
  );
  return findNativeRoomById(roomId);
}

async function typing() {
  const mongo = client();
  await mongo.connect();
  return mongo.db().collection('consult_typing');
}

export async function setConsultTyping(roomId: string, role: 'caregiver' | 'vet', active: boolean) {
  const id = objectId(roomId);
  if (!id) return;
  await (await typing()).updateOne(
    { roomId: id, role },
    { $set: { until: new Date(Date.now() + (active ? 2500 : 0)) } },
    { upsert: true },
  );
}

export async function consultPartnerTyping(roomId: string, partner: 'caregiver' | 'vet') {
  const id = objectId(roomId);
  if (!id) return false;
  const doc = await (await typing()).findOne({ roomId: id, role: partner });
  return doc?.until instanceof Date && doc.until.getTime() > Date.now();
}
