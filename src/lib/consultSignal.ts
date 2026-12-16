import { consultDb } from '@/lib/consultMongo';

export type CallDescription = { type: 'offer' | 'answer'; sdp: string };
export type CallIce = { candidate: string; sdpMid: string | null; sdpMLineIndex: number | null };
export type CallSignal = {
  method: string;
  offer: CallDescription | null;
  answer: CallDescription | null;
  caregiverCandidates: CallIce[];
  vetCandidates: CallIce[];
};

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function sdpText(value: unknown) {
  if (typeof value !== 'string') return '';
  const sdp = value.trim();
  if (!sdp) return '';
  return `${sdp}\r\n`;
}

async function signals() {
  return (await consultDb()).collection<SignalDocument>('consult_signals');
}

function description(value: unknown, expected?: 'offer' | 'answer'): CallDescription | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const type = text(record.type);
  const sdp = sdpText(record.sdp);
  if ((type !== 'offer' && type !== 'answer') || !sdp || sdp.length > 20000) return null;
  if (expected && type !== expected) return null;
  return { type, sdp };
}

function iceOf(value: unknown): CallIce | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const candidate = text(record.candidate);
  if (!candidate || candidate.length > 2000) return null;
  const line = record.sdpMLineIndex;
  return {
    candidate,
    sdpMid: text(record.sdpMid) || null,
    sdpMLineIndex: typeof line === 'number' && Number.isFinite(line) ? line : null,
  };
}

function ices(value: unknown): CallIce[] {
  if (!Array.isArray(value)) return [];
  return value.map(iceOf).filter((item): item is CallIce => item !== null).slice(-40);
}

type SignalDocument = {
  _id: string;
  method?: string;
  offer?: CallDescription | null;
  answer?: CallDescription | null;
  caregiverCandidates?: CallIce[];
  vetCandidates?: CallIce[];
  updatedAt?: Date;
};

function emptySignal(): CallSignal {
  return { method: '', offer: null, answer: null, caregiverCandidates: [], vetCandidates: [] };
}

function signalOf(doc: Record<string, unknown> | null): CallSignal {
  if (!doc) return emptySignal();
  return {
    method: text(doc.method),
    offer: description(doc.offer),
    answer: description(doc.answer),
    caregiverCandidates: ices(doc.caregiverCandidates),
    vetCandidates: ices(doc.vetCandidates),
  };
}

export async function readCallSignal(roomId: string) {
  if (!roomId) return emptySignal();
  const doc = await (await signals()).findOne({ _id: roomId });
  return signalOf(doc as Record<string, unknown> | null);
}

export async function writeCallSignal(roomId: string, role: 'caregiver' | 'vet', body: unknown) {
  if (!roomId) return emptySignal();
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
  const kind = text(record.kind);
  const now = new Date();
  const collection = await signals();
  if (kind === 'method') {
    const method = text(record.method);
    if (method === 'video' || method === 'voice' || method === 'chat') {
      const current = await collection.findOne({ _id: roomId });
      if (text(current?.method) === method) return readCallSignal(roomId);
      await collection.updateOne(
        { _id: roomId },
        {
          $set: {
            method,
            offer: null,
            answer: null,
            caregiverCandidates: [],
            vetCandidates: [],
            updatedAt: now,
          },
        },
        { upsert: true },
      );
    }
  } else if (kind === 'offer' && role === 'caregiver') {
    const offer = description(record.description, 'offer');
    if (offer) {
      await collection.updateOne(
        { _id: roomId },
        {
          $set: {
            offer,
            answer: null,
            caregiverCandidates: [],
            vetCandidates: [],
            updatedAt: now,
          },
        },
        { upsert: true },
      );
    }
  } else if (kind === 'answer' && role === 'vet') {
    const answer = description(record.description, 'answer');
    if (answer) {
      await collection.updateOne(
        { _id: roomId },
        { $set: { answer, updatedAt: now } },
        { upsert: true },
      );
    }
  } else if (kind === 'candidate') {
    const ice = iceOf(record.candidate);
    if (ice) {
      const field = role === 'caregiver' ? 'caregiverCandidates' : 'vetCandidates';
      await collection.updateOne(
        { _id: roomId },
        { $addToSet: { [field]: ice }, $set: { updatedAt: now } },
        { upsert: true },
      );
    }
  }
  return readCallSignal(roomId);
}
