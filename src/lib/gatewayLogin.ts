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

function ipv4(value: string) {
  const match = /^(\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?$/.exec(value);
  if (!match) return '';
  const ok = match[1].split('.').every((part) => Number(part) <= 255);
  return ok ? match[1] : '';
}

function ipv6(value: string) {
  const address = value.startsWith('[') ? value.slice(1, value.indexOf(']')) : value;
  if (!address.includes(':') || address.includes('%') || address.split('::').length > 2) return '';
  if (!/^[0-9a-fA-F:]+$/.test(address)) return '';
  return address;
}

function ipCandidates(value: string | null) {
  if (!value) return [];
  return value
    .split(',')
    .map((part) => part.trim())
    .map((part) => ipv4(part) || ipv6(part))
    .filter(Boolean);
}

async function clientIps() {
  const requestHeaders = await headers();
  const found = [
    ...ipCandidates(requestHeaders.get('x-vercel-forwarded-for')),
    ...ipCandidates(requestHeaders.get('x-real-ip')),
    ...ipCandidates(requestHeaders.get('x-forwarded-for')),
  ];
  return found.length > 0 ? [...new Set(found)] : ['127.0.0.1'];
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

async function requestLogin(
  loginId: string,
  password: string,
  internalKey: string,
  ips: string[],
  signal: AbortSignal,
) {
  const attempt = (ip: string) =>
    fetch(`${gatewayBaseUrl()}${LOGIN_PATH}`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(internalKey ? { 'X-BFF-Internal-Key': internalKey, 'X-Client-IP': ip } : {}),
      },
      body: JSON.stringify({ loginId, password }),
      cache: 'no-store',
      signal,
    });

  let response = await attempt(ips[0] ?? '');
  if (!internalKey || response.status !== 403) return response;
  const preview: unknown = await response.clone().json().catch(() => null);
  const code = asRecord(preview)?.code;
  if (code !== 'BFF_ACCESS_DENIED') return response;
  for (const ip of [...ips.slice(1), '127.0.0.1']) {
    response = await attempt(ip);
    if (response.status !== 403) return response;
  }
  return response;
}

export async function loginWithGateway(loginId: string, password: string): Promise<GatewayLoginResult> {
  const id = loginId.trim();
  if (!id) return { ok: false, message: '아이디를 입력해 주세요.' };
  if (!password) return { ok: false, message: '비밀번호를 입력해 주세요.' };
  const internalKey = readServerEnv('GATEWAY_BFF_INTERNAL_KEY');
  const ips = internalKey ? await clientIps() : [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await requestLogin(id, password, internalKey, ips, controller.signal);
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
