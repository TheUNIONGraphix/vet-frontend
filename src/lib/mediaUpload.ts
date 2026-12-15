import { readServerEnv } from '@/lib/serverEnv';

const MAX_BYTES = 10 * 1024 * 1024;
const TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);

type StartedUpload = {
  uploadId?: string;
  method?: string;
  uploadUrl?: string | null;
  headers?: Record<string, string>;
};

type CompletedMedia = { mediaId?: string };

function gatewayBase() {
  return (readServerEnv('NEXT_PUBLIC_API_URL') || 'http://192.168.10.137:8080').replace(/\/$/, '');
}

async function gateway<T>(path: string, token: string, init: RequestInit) {
  const response = await fetch(`${gatewayBase()}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      ...(init.headers instanceof Headers
        ? Object.fromEntries(init.headers.entries())
        : (init.headers as Record<string, string> | undefined)),
    },
    cache: 'no-store',
  });
  const body: unknown = await response.json().catch(() => null);
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  return {
    ok: response.ok && record?.success === true,
    data: (record?.data ?? null) as T | null,
    message: typeof record?.message === 'string' ? record.message : '',
    pending: record?.code === 'DIRECT_UPLOAD_NOT_READY' || record?.errorCode === 'DIRECT_UPLOAD_NOT_READY',
  };
}

export async function uploadProfilePhoto(token: string, file: File) {
  if (!TYPES.has(file.type)) {
    return { ok: false as const, message: 'JPG, PNG, WEBP 이미지만 올릴 수 있습니다.' };
  }
  if (file.size < 1 || file.size > MAX_BYTES) {
    return { ok: false as const, message: '사진은 10MB 이하로 올려 주세요.' };
  }
  const opened = await gateway<StartedUpload>('/media-service/api/media/uploads', token, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Idempotency-Key': crypto.randomUUID(),
    },
    body: JSON.stringify({
      usage: 'MEMBER_PROFILE',
      fileName: file.name || 'profile.jpg',
      contentType: file.type,
      fileSize: file.size,
    }),
  });
  const uploadId = opened.data?.uploadId ?? '';
  if (!opened.ok || !uploadId) {
    return { ok: false as const, message: opened.message || '사진을 올리지 못했습니다.' };
  }
  if (opened.data?.uploadUrl) {
    const headers = Object.fromEntries(
      Object.entries(opened.data.headers ?? {}).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string',
      ),
    );
    const sent = await fetch(opened.data.uploadUrl, {
      method: opened.data.method || 'PUT',
      headers,
      body: file,
    }).catch(() => null);
    if (!sent?.ok) return { ok: false as const, message: '사진 저장소에 올리지 못했습니다.' };
  }
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const completed = await gateway<CompletedMedia>(
      `/media-service/api/media/uploads/${encodeURIComponent(uploadId)}/complete`,
      token,
      { method: 'POST' },
    );
    const mediaId = completed.data?.mediaId ?? '';
    if (completed.ok && mediaId) return { ok: true as const, mediaId };
    if (!completed.pending) {
      return { ok: false as const, message: completed.message || '올린 사진을 확인하지 못했습니다.' };
    }
    await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)));
  }
  return { ok: false as const, message: '올린 사진을 아직 확인하지 못했습니다.' };
}
