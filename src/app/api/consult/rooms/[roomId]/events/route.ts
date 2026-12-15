import { connection } from 'next/server';
import { watchConsultRoom } from '@/lib/consultRoomWatch';
import { readConsultFeed } from '@/lib/consultQueries';
import { isRoomId, resolveLiveRoomId } from '@/lib/liveRooms';

export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: { params: Promise<{ roomId: string }> }) {
  await connection();
  const { roomId: requested } = await context.params;
  const roomId = isRoomId(requested) ? requested : await resolveLiveRoomId(requested);
  if (!roomId) return new Response(null, { status: 404 });
  const opened = await readConsultFeed(roomId);
  if (!opened) return new Response(null, { status: 401 });

  const encoder = new TextEncoder();
  let timer: ReturnType<typeof setInterval> | undefined;
  let refresh: ReturnType<typeof setInterval> | undefined;
  let stopWatch = async () => {};
  let closed = false;
  let queued = false;

  const stream = new ReadableStream({
    async start(controller) {
      const write = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };
      const publish = () => {
        if (queued || closed) return;
        queued = true;
        queueMicrotask(() => {
          queued = false;
          void readConsultFeed(roomId)
            .then((feed) => write(`data: ${JSON.stringify(feed)}\n\n`))
            .catch(() => undefined);
        });
      };
      write(`data: ${JSON.stringify(opened)}\n\n`);
      try {
        stopWatch = await watchConsultRoom(roomId, publish);
      } catch {
        stopWatch = async () => {};
      }
      timer = setInterval(() => write(`: ping\n\n`), 15000);
      refresh = setInterval(() => publish(), 1000);
      request.signal.addEventListener('abort', () => void closeStream(), { once: true });

      async function closeStream() {
        closed = true;
        await stopWatch();
        if (timer) clearInterval(timer);
        if (refresh) clearInterval(refresh);
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      }
    },
    cancel() {
      closed = true;
      void stopWatch();
      if (timer) clearInterval(timer);
      if (refresh) clearInterval(refresh);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
