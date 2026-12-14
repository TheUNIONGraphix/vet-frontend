'use server';

import { loginWithGateway } from '@/lib/gatewayLogin';

export async function submitVetLogin(formData: FormData) {
  const loginId = formData.get('loginId');
  const password = formData.get('password');
  const result = await loginWithGateway(
    typeof loginId === 'string' ? loginId : '',
    typeof password === 'string' ? password : '',
  );
  if (!result.ok) return result;
  return { ok: true as const };
}
