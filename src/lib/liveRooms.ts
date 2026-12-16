import {
  addNativeMessage,
  consultPartnerTyping,
  endNativeRoom,
  findNativeRoomById,
  findNativeRoomByRequest,
  listNativeMessages,
} from '@/lib/consultMongo';
import { vetPrisma } from '@/lib/prisma';

const clock = new Intl.DateTimeFormat('ko-KR', {
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Seoul',
});

const roomIdPattern = /^[a-f0-9]{24}$/i;

const requestUuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isRoomId(value: string) {
  return roomIdPattern.test(value);
}

export async function resolveLiveRoomId(value: string) {
  if (isRoomId(value)) return value;
  if (!requestUuidPattern.test(value)) return '';
  try {
    const room = await vetPrisma.consultRoom.findUnique({
      where: { requestUuid: value },
      select: { id: true, status: true },
    });
    if (room && room.status !== 'cancelled') return room.id;
  } catch {
    // Prisma가 저장소에 닿지 못하면 아래 드라이버로 같은 방을 찾는다.
  }
  const native = await findNativeRoomByRequest(value).catch(() => null);
  if (!native || native.status === 'cancelled') return '';
  return native.id;
}

const consultedAt = new Intl.DateTimeFormat('ko-KR', {
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Seoul',
});

export async function listConsultedRooms() {
  const rooms = await vetPrisma.consultRoom.findMany({
    where: { status: { not: 'cancelled' }, messages: { some: {} } },
    orderBy: { updatedAt: 'desc' },
    take: 50,
    include: {
      messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      _count: { select: { messages: true } },
    },
  });
  return rooms.map((room) => {
    const latest = room.messages[0];
    return {
      id: room.id,
      petName: room.petName || '반려동물',
      symptoms: room.symptoms || '',
      method: room.method || 'chat',
      vetName: room.vetName || '',
      vetAccountId: room.vetAccountId || '',
      hospitalName: room.hospitalName || '',
      status: room.status === 'open' ? ('open' as const) : ('ended' as const),
      openedAt: room.openedAt.toISOString(),
      consultedAt: consultedAt.format(latest?.createdAt ?? room.updatedAt),
      lastAt: (latest?.createdAt ?? room.updatedAt).toISOString(),
      messageCount: room._count.messages,
      lastText: latest ? messagePreview(latest) : '',
      lastFrom: latest?.sender === 'vet' ? ('vet' as const) : ('guardian' as const),
    };
  });
}

function messagePreview(message: { body: string; mediaKind: string | null }) {
  const text = message.body.trim();
  if (text) return text;
  if (message.mediaKind === 'image') return '사진을 보냈습니다.';
  if (message.mediaKind === 'video') return '영상을 보냈습니다.';
  return '첨부파일을 보냈습니다.';
}

export async function listLiveRooms(status: 'open' | 'ended') {
  const rooms = await vetPrisma.consultRoom.findMany({
    where: { status },
    orderBy: { openedAt: 'desc' },
    take: 30,
  });
  return rooms.map((room) => ({
    id: room.id,
    petName: room.petName || '반려동물',
    symptoms: room.symptoms || '',
    method: room.method || 'chat',
    vetName: room.vetName || '',
    vetAccountId: room.vetAccountId || '',
    hospitalName: room.hospitalName || '',
    openedAt: room.openedAt.toISOString(),
  }));
}

export async function readLiveFeed(roomId: string) {
  const room =
    (await vetPrisma.consultRoom
      .findUnique({
        where: { id: roomId },
        select: { status: true },
      })
      .catch(() => null)) ?? (await findNativeRoomById(roomId).catch(() => null));
  return {
    messages: room?.status === 'cancelled' ? [] : await listLiveMessages(roomId),
    ended: room?.status === 'ended',
    cancelled: room?.status === 'cancelled',
    partnerTyping: await consultPartnerTyping(roomId, 'caregiver').catch(() => false),
  };
}

function viewLiveMessage(message: { id: string; sender: string; body: string; createdAt: Date }) {
  return {
    id: message.id,
    from: message.sender === 'vet' ? ('vet' as const) : message.sender === 'system' ? ('system' as const) : ('guardian' as const),
    time: clock.format(message.createdAt),
    text: message.body,
  };
}

export async function listLiveMessages(roomId: string) {
  try {
    const messages = await vetPrisma.consultMessage.findMany({
      where: { roomId },
      orderBy: { createdAt: 'asc' },
    });
    return messages.map(viewLiveMessage);
  } catch {
    return (await listNativeMessages(roomId).catch(() => [])).map(viewLiveMessage);
  }
}

export async function sendVetMessage(roomId: string, text: string) {
  const room =
    (await vetPrisma.consultRoom.findUnique({ where: { id: roomId } }).catch(() => null)) ??
    (await findNativeRoomById(roomId).catch(() => null));
  if (!room || room.status !== 'open') {
    const left = room?.status === 'ended' || room?.status === 'cancelled';
    return {
      ok: false as const,
      message: left
        ? '보호자가 상담창을 닫아 메시지를 보낼 수 없습니다.'
        : '진행 중인 상담이 없습니다.',
    };
  }
  try {
    await vetPrisma.consultMessage.create({
      data: { roomId, sender: 'vet', body: text },
    });
  } catch {
    const saved = await addNativeMessage(roomId, 'vet', text).catch(() => false);
    if (!saved) {
      return { ok: false as const, message: '메시지를 보내지 못했습니다. 다시 시도해 주세요.' };
    }
  }
  return { ok: true as const, messages: await listLiveMessages(roomId) };
}

export async function endLiveRoom(roomId: string) {
  const room =
    (await vetPrisma.consultRoom
      .findUnique({
        where: { id: roomId },
        select: { status: true, requestUuid: true },
      })
      .catch(() => null)) ?? (await findNativeRoomById(roomId).catch(() => null));
  if (!room?.requestUuid) return null;
  if (room.status === 'ended' || room.status === 'cancelled') return room.requestUuid;
  if (room.status !== 'open') return null;
  try {
    await vetPrisma.consultRoom.update({
      where: { id: roomId },
      data: { status: 'ended', endedAt: new Date() },
    });
    await vetPrisma.consultMessage.create({
      data: { roomId, sender: 'system', body: '상대방이 상담을 종료했습니다.' },
    });
  } catch {
    const ended = await endNativeRoom(roomId).catch(() => null);
    if (ended?.status !== 'ended') return null;
    await addNativeMessage(roomId, 'system', '상대방이 상담을 종료했습니다.').catch(() => false);
  }
  return room.requestUuid;
}
