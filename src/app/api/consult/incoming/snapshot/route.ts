import { readIncomingConsults } from '@/lib/consultQueries';

export const dynamic = 'force-dynamic';

export async function GET() {
  const items = await readIncomingConsults();
  if (!items) return Response.json({ items: [] }, { status: 401 });
  return Response.json(
    { items },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
