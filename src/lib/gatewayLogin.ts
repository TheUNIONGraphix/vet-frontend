import { headers } from 'next/headers';
import { readServerEnv } from '@/lib/serverEnv';

const LOGIN_PATH = '/auth-service/api/auth/login';
const FALLBACK_GATEWAY = 'http://192.168.10.137:8080';
const ROLE_KEYS = ['role', 'roles', 'authorities', 'authority'] as const;
const STAFF_ROLES = new Set(['VETERINARIAN', 'HOSPITAL_ADMIN']);

export type GatewayUser = {
  id: string;
  loginId: string;
  name: string;
  accessToken: string;
  refreshToken: string;
  role: string;
};

export type GatewayLoginResult =
  | { ok: true; user: GatewayUser }
  | { ok: false; message: string };

type RoleHit = { key: string; value: string };

function gatewayBaseUrl() {
  const configured = readServerEnv('NEXT_PUBLIC_API_URL') || readServerEnv('API_URL');
  return (configured || FALLBACK_GATEWAY).replace(/\/$/, '');
}

function firstIp(value: string | null) {
  const candidate = value?.split(',')[0]?.trim() ?? '';
  if (!candidate || /\s/.test(candidate)) return '';
  return candidate;
}

async function clientIp() {
  const requestHeaders = await headers();
  return firstIp(requestHeaders.get('x-real-ip')) || firstIp(requestHeaders.get('x-forwarded-for'));
}

function failure(serverMessage: string) {
  const detail = serverMessage.trim();
  const lead = '로그인에 실패했습니다.';
  if (!detail || detail === lead) return lead;
  return `${lead} ${detail}`;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function text(value: unknown) {
  return typeof value === 'string' && value.trim() ? value.trim() : '';
}

function decodeJwtPayload(token: string): Record<string, unknown> {
  const part = token.split('.')[1];
  if (!part) return {};
  try {
    const json = JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as unknown;
    return asRecord(json) ?? {};
  } catch {
    return {};
  }
}

function collectRoles(sources: Array<Record<string, unknown> | null>): { present: boolean; hits: RoleHit[] } {
  const hits: RoleHit[] = [];
  let present = false;
  for (const source of sources) {
    if (!source) continue;
    for (const key of ROLE_KEYS) {
      if (!Object.prototype.hasOwnProperty.call(source, key)) continue;
      present = true;
      const value = source[key];
      if (typeof value === 'string' && value.trim()) {
        hits.push({ key, value: value.trim() });
      } else if (Array.isArray(value)) {
        for (const item of value) {
          if (typeof item === 'string' && item.trim()) {
            hits.push({ key, value: item.trim() });
          }
        }
      }
    }
  }
  return { present, hits };
}

function isStaffRole(value: string) {
  return STAFF_ROLES.has(value.trim().toUpperCase());
}

function roleDecision(claims: Record<string, unknown>, data: Record<string, unknown> | null) {
  const found = collectRoles([claims, data]);
  if (!found.present) {
    return { allow: true as const, role: '' };
  }
  const staff = found.hits.filter((hit) => isStaffRole(hit.value));
  if (staff.length > 0) {
    return { allow: true as const, role: staff.map((hit) => hit.value).join(',') };
  }
  const shown = found.hits.length
    ? found.hits.map((hit) => `${hit.key}: ${hit.value}`).join(', ')
    : '역할 값이 없습니다.';
  return {
    allow: false as const,
    message: `수의사 또는 병원 관리자 계정이 아니라 들어갈 수 없습니다. (${shown})`,
  };
}

export async function loginWithGateway(loginId: string, password: string): Promise<GatewayLoginResult> {
  const id = loginId.trim();
  if (!id) return { ok: false, message: '아이디를 입력해 주세요.' };
  if (!password) return { ok: false, message: '비밀번호를 입력해 주세요.' };
  const internalKey = readServerEnv('GATEWAY_BFF_INTERNAL_KEY');
  const ip = internalKey ? await clientIp() : '';
  if (internalKey && !ip) {
    return { ok: false, message: failure('로그인 연결 설정이 없습니다.') };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(`${gatewayBaseUrl()}${LOGIN_PATH}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(internalKey ? { 'X-BFF-Internal-Key': internalKey, 'X-Client-IP': ip } : {}),
      },
      body: JSON.stringify({ loginId: id, password }),
      cache: 'no-store',
      signal: controller.signal,
    });
    const parsed: unknown = await response.json().catch(() => null);
    const body = asRecord(parsed);
    const data = asRecord(body?.data);
    const accessToken = text(data?.accessToken);
    if (!response.ok || !accessToken) {
      return { ok: false, message: failure(text(body?.message)) };
    }

    const claims = decodeJwtPayload(accessToken);
    const role = roleDecision(claims, data);
    if (!role.allow) {
      return { ok: false, message: role.message };
    }

    const loginFromToken = text(claims.loginId);
    return {
      ok: true,
      user: {
        id: text(claims.sub) || text(data?.sessionId) || loginFromToken || id,
        loginId: text(data?.loginId) || loginFromToken || id,
        name: text(data?.name) || loginFromToken || id,
        accessToken,
        refreshToken: text(data?.refreshToken),
        role: role.role,
      },
    };
  } catch {
    return { ok: false, message: failure('잠시 후 다시 시도해 주세요.') };
  } finally {
    clearTimeout(timer);
  }
}
