import { connection } from 'next/server';
import type { ConsultMatchNotice } from '@/lib/consultMatchNotice';
import { readConsultDesk } from '@/lib/consultQueries';
import { watchConsultRooms } from '@/lib/consultRoomWatch';
import { subscribeMatchNotices } from '@/lib/matchEventBus';
import { startMatchEventConsumer } from '@/lib/matchEventConsumer';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  await connection();
  const opened = await readConsultDesk();
  if (!opened) return new Response(null, { status: 401 });

  void startMatchEventConsumer().catch(() => undefined);
  const encoder = new TextEncoder();
  let timer: ReturnType<typeof setInterval> | undefined;
  let refresh: ReturnType<typeof setInterval> | undefined;
  let unsubscribe = () => {};
  let unwatch = async () => {};
  let closed = false;
  let pending: ConsultMatchNotice | null = null;
  let queued = false;

  const stream = new ReadableStream({
    start(controller) {
      const write = (chunk: string) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          closed = true;
        }
      };
      const publish = (notice?: ConsultMatchNotice) => {
        if (notice) pending = notice;
        if (queued || closed) return;
        queued = true;
        queueMicrotask(() => {
          queued = false;
          const event = pending;
          pending = null;
          void readConsultDesk()
            .then((desk) => {
              if (!desk) return;
              write(`data: ${JSON.stringify({ ...desk, notice: event ?? undefined })}\n\n`);
            })
            .catch(() => undefined);
        });
      };
      write(`data: ${JSON.stringify(opened)}\n\n`);
      unsubscribe = subscribeMatchNotices((event) => publish(event), { replay: false });
      void watchConsultRooms(() => publish())
        .then((stop) => {
          unwatch = stop;
          if (closed) void stop();
        })
        .catch(() => undefined);
      timer = setInterval(() => write(`: ping\n\n`), 15000);
      refresh = setInterval(() => publish(), 1000);
      request.signal.addEventListener('abort', closeStream, { once: true });

      function closeStream() {
        closed = true;
        unsubscribe();
        void unwatch();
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
      unsubscribe();
      void unwatch();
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
