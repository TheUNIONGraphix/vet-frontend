'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { readVetActor } from '@/lib/vetActor';

const WEEK_COOKIE = 'vet-week';

export async function saveWeekPlan(days: boolean[]) {
  const actor = await readVetActor();
  if (!actor) return { ok: false as const, message: '로그인 후 다시 시도해 주세요.' };
  if (days.length !== 7 || days.some((day) => typeof day !== 'boolean')) {
    return { ok: false as const, message: '요일을 확인해 주세요.' };
  }
  const jar = await cookies();
  jar.set(WEEK_COOKIE, JSON.stringify(days), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 180,
  });
  revalidatePath('/home');
  revalidatePath('/schedule');
  return { ok: true as const, message: '' };
}
