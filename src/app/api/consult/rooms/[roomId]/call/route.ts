import { readCallSignal, writeCallSignal } from '@/lib/consultSignal';
import { currentVet } from '@/lib/consultQueries';
import { vetCanAccessRoom } from '@/lib/matchRequests';
import { connection } from 'next/server';

async function allowed(roomId: string) {
  const actor = await currentVet();
  if (!actor) return false;
  return vetCanAccessRoom(roomId, actor);
}

export async function GET(_request: Request, context: { params: Promise<{ roomId: string }> }) {
  await connection();
  const { roomId } = await context.params;
  if (!(await allowed(roomId))) return Response.json({ message: '이 상담의 화상을 볼 수 없습니다.' }, { status: 403 });
  return Response.json(await readCallSignal(roomId));
}

export async function POST(request: Request, context: { params: Promise<{ roomId: string }> }) {
  await connection();
  const { roomId } = await context.params;
  if (!(await allowed(roomId))) return Response.json({ message: '이 상담의 화상을 볼 수 없습니다.' }, { status: 403 });
  const body = await request.json().catch(() => null);
  return Response.json(await writeCallSignal(roomId, 'vet', body));
}
