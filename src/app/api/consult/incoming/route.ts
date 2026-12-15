import { connection } from 'next/server';
import { readIncomingConsults } from '@/lib/consultQueries';
import { watchConsultRooms } from '@/lib/consultRoomWatch';
import { startMatchEventConsumer } from '@/lib/matchEventConsumer';
import { subscribeMatchNotices } from '@/lib/matchEventBus';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  await connection();
  const opened = await readIncomingConsults();
  if (!opened) {
    return new Response(null, { status: 401 });
  }

  void startMatchEventConsumer().catch(() => undefined);
  const encoder = new TextEncoder();
  let timer: ReturnType<typeof setInterval> | undefined;
  let refresh: ReturnType<typeof setInterval> | undefined;
  let unsubscribe = () => {};
  let unwatch = async () => {};
  let closed = false;
  let ticket = 0;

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
      const publish = () => {
        if (closed) return;
        const mine = ++ticket;
        queueMicrotask(() => {
          void readIncomingConsults()
            .then((items) => {
              if (mine !== ticket || closed) return;
              if (items) write(`data: ${JSON.stringify({ items })}\n\n`);
            })
            .catch(() => {
              if (mine !== ticket || closed) return;
              write(`event: error\ndata: ${JSON.stringify({ message: '상담 요청을 불러오지 못했습니다.' })}\n\n`);
            });
        });
      };
      write(`data: ${JSON.stringify({ items: opened })}\n\n`);
      unsubscribe = subscribeMatchNotices(() => publish(), { replay: false });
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
