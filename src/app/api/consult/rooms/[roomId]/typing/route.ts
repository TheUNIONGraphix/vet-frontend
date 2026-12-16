import { setConsultTyping } from '@/lib/consultMongo';
import { currentVet } from '@/lib/consultQueries';
import { isRoomId, resolveLiveRoomId } from '@/lib/liveRooms';
import { vetCanAccessRoom } from '@/lib/matchRequests';

export async function POST(request: Request, context: { params: Promise<{ roomId: string }> }) {
  const { roomId: requested } = await context.params;
  const actor = await currentVet().catch(() => null);
  const roomId = isRoomId(requested) ? requested : await resolveLiveRoomId(requested);
  if (!actor || !roomId || !(await vetCanAccessRoom(roomId, actor).catch(() => false))) {
    return Response.json({ ok: false }, { status: 404 });
  }
  const body = (await request.json().catch(() => null)) as { active?: boolean } | null;
  await setConsultTyping(roomId, 'vet', body?.active === true).catch(() => undefined);
  return Response.json({ ok: true });
}
