import { readConsultDesk } from '@/lib/consultQueries';

export const dynamic = 'force-dynamic';

export async function GET() {
  const desk = await readConsultDesk();
  if (!desk) return Response.json({ history: [], open: [], waiting: [] }, { status: 401 });
  return Response.json(desk, { headers: { 'Cache-Control': 'no-store' } });
}
