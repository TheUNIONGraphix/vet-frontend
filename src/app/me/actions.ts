'use server';

import { redirect } from 'next/navigation';
import { saveVetPhoto, saveVetWorkplace } from '@/lib/clinicProfile';
import { uploadProfilePhoto } from '@/lib/mediaUpload';
import { readVetActor } from '@/lib/vetActor';

export type ProfileSaveState = { message: string } | null;

function field(formData: FormData, name: string, limit: number) {
  const value = formData.get(name);
  return typeof value === 'string' ? value.trim().slice(0, limit) : '';
}

export async function saveVetProfile(
  _previous: ProfileSaveState,
  formData: FormData,
): Promise<ProfileSaveState> {
  const actor = await readVetActor();
  if (!actor) return { message: '다시 로그인한 뒤 저장해 주세요.' };
  const name = field(formData, 'name', 50);
  const major = field(formData, 'major', 100);
  const specialty = field(formData, 'specialty', 100);
  if (!name || !major || !specialty) {
    return { message: '성명, 전공, 진료분야를 입력해 주세요.' };
  }
  const photo = formData.get('photo');
  if (photo instanceof File && photo.size > 0) {
    const uploaded = await uploadProfilePhoto(actor.accessToken, photo);
    if (!uploaded.ok) return { message: uploaded.message };
    const stored = await saveVetPhoto(actor.accountId, uploaded.mediaId);
    if (!stored.ok) return { message: stored.message };
  }
  const saved = await saveVetWorkplace(actor.accountId, { name, major, specialty }, actor.accessToken);
  if (!saved.ok) return { message: saved.message };
  redirect('/me?saved=1');
}
