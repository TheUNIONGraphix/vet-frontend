import { MongoClient, ObjectId, type ChangeStream } from 'mongodb';
import { consultMongoOptions } from '@/lib/consultMongo';

type WatchState = { client?: Promise<MongoClient> };

function sharedClient(url: string) {
  const state = globalThis as typeof globalThis & { vetMongo?: WatchState };
  if (!state.vetMongo) state.vetMongo = {};
  if (!state.vetMongo.client) {
    state.vetMongo.client = new MongoClient(url, consultMongoOptions()).connect();
  }
  return state.vetMongo.client;
}

export async function watchConsultRooms(onChange: () => void) {
  const url = process.env.DATABASE_URL;
  if (!url) return async () => {};
  const client = await sharedClient(url);
  const stream = client.db().collection('consult_rooms').watch(
    [{ $match: { operationType: { $in: ['insert', 'update', 'replace'] } } }],
    { fullDocument: 'updateLookup' },
  );
  stream.on('change', () => onChange());
  stream.on('error', () => undefined);
  return async () => {
    await stream.close().catch(() => undefined);
  };
}

export async function watchConsultRoom(roomId: string, onChange: () => void) {
  const url = process.env.DATABASE_URL;
  if (!url || !/^[a-f0-9]{24}$/i.test(roomId)) return async () => {};
  const client = await sharedClient(url);
  const db = client.db();
  const oid = new ObjectId(roomId);
  const streams: ChangeStream[] = [];
  const listen = (stream: ChangeStream) => {
    streams.push(stream);
    stream.on('change', () => onChange());
    stream.on('error', () => undefined);
  };
  listen(
    db.collection('consult_messages').watch(
      [{ $match: { operationType: 'insert', 'fullDocument.roomId': oid } }],
      { fullDocument: 'updateLookup' },
    ),
  );
  listen(
    db.collection('consult_rooms').watch([
      {
        $match: {
          operationType: { $in: ['update', 'replace'] },
          'documentKey._id': oid,
        },
      },
    ]),
  );
  return async () => {
    await Promise.all(streams.map((stream) => stream.close().catch(() => undefined)));
  };
}
