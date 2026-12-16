import { consultDb } from '@/lib/consultMongo';
import mysql from 'mysql2/promise';
import { readServerEnv } from '@/lib/serverEnv';

const PROFILE_TTL_MS = 30_000;
const PHOTO_WAIT_MS = 800;
const CLINIC_WAIT_MS = 2500;

type ProfileResult = { ok: true; profile: VetWorkplace | null } | { ok: false; message: string };

const runtime = globalThis as typeof globalThis & {
  vetClinicPool?: mysql.Pool;
  vetProfileCache?: Map<string, { at: number; value: ProfileResult }>;
  vetProfileInflight?: Map<string, Promise<ProfileResult>>;
  vetPhotoCache?: Map<string, string>;
  vetPhotoInflight?: Map<string, Promise<string>>;
};

function profileCache() {
  if (!runtime.vetProfileCache) runtime.vetProfileCache = new Map();
  return runtime.vetProfileCache;
}

function profileInflight() {
  if (!runtime.vetProfileInflight) runtime.vetProfileInflight = new Map();
  return runtime.vetProfileInflight;
}

function photoCache() {
  if (!runtime.vetPhotoCache) runtime.vetPhotoCache = new Map();
  return runtime.vetPhotoCache;
}

function photoInflight() {
  if (!runtime.vetPhotoInflight) runtime.vetPhotoInflight = new Map();
  return runtime.vetPhotoInflight;
}

function rememberProfile(accountId: string, value: ProfileResult) {
  if (value.ok) profileCache().set(accountId, { at: Date.now(), value });
}

function forgetProfile(accountId: string) {
  profileCache().delete(accountId);
  photoCache().delete(accountId);
}

export type HospitalHour = {
  day: string;
  label: string;
};

export type VetWorkplace = {
  name: string;
  major: string;
  specialty: string;
  licenseNo: string;
  status: string;
  available: boolean;
  photoUrl: string;
  hospital: {
    name: string;
    address: string;
    tel: string;
    area: string;
    logoUrl: string;
    hours: HospitalHour[];
  } | null;
};

const DAYS = ['월', '화', '수', '목', '금', '토', '일'];

function gatewayBase() {
  return (readServerEnv('NEXT_PUBLIC_API_URL') || 'http://192.168.10.137:8080').replace(/\/$/, '');
}

export function photoUrl(mediaId: string) {
  const id = mediaId.trim();
  if (!id) return '';
  return `${gatewayBase()}/media-service/api/media/${encodeURIComponent(id)}/file`;
}

function workplaceRecord(body: unknown) {
  if (!body || typeof body !== 'object') return null;
  const record = body as Record<string, unknown>;
  if (typeof record.name === 'string') return record;
  const data = record.data;
  if (data && typeof data === 'object' && typeof (data as Record<string, unknown>).name === 'string') {
    return data as Record<string, unknown>;
  }
  return null;
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
}

function clock(value: unknown) {
  const raw = text(value);
  return raw.length >= 5 ? raw.slice(0, 5) : raw;
}

export function getClinicPool() {
  return clinicPool();
}

function clinicPool() {
  const user = readServerEnv('MYSQL_USERNAME');
  const password = readServerEnv('MYSQL_PASSWORD');
  if (!user) return null;
  if (!runtime.vetClinicPool) {
    runtime.vetClinicPool = mysql.createPool({
      host: readServerEnv('MYSQL_HOST') || '192.168.10.137',
      port: Number(readServerEnv('MYSQL_PORT') || 3306),
      user,
      password,
      database: 'svc_clinic',
      connectTimeout: 1500,
      connectionLimit: 4,
      waitForConnections: true,
      enableKeepAlive: true,
    });
  }
  return runtime.vetClinicPool;
}

type RemoteWorkplace = {
  name?: string;
  major?: string;
  specialty?: string;
  licenseNo?: string;
  status?: string;
  available?: boolean;
  hospital?: {
    name?: string;
    address?: string;
    tel?: string;
    area?: string;
    logoUrl?: string;
    hours?: HospitalHour[];
  } | null;
};

async function loadRemoteWorkplace(
  accessToken: string,
): Promise<{ ok: true; profile: VetWorkplace | null } | { ok: false; message: string } | null> {
  let response: Response;
  try {
    response = await fetch(`${gatewayBase()}/clinic-service/api/clinic/veterinarians/me`, {
      headers: { Accept: 'application/json', Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(CLINIC_WAIT_MS),
    });
  } catch {
    return null;
  }
  const body: unknown = await response.json().catch(() => null);
  const record = workplaceRecord(body);
  const code = body && typeof body === 'object' ? (body as { code?: unknown }).code : undefined;
  if (response.status === 404 && code === 'VET_NOT_FOUND') {
    return { ok: true, profile: null };
  }
  if (!response.ok || !record) return null;
  const remote = record as RemoteWorkplace;
  const hospital = remote.hospital;
  return {
    ok: true,
    profile: {
      name: text(remote.name),
      major: text(remote.major),
      specialty: text(remote.specialty),
      licenseNo: text(remote.licenseNo),
      status: text(remote.status),
      available: remote.available === true,
      photoUrl: '',
      hospital: hospital && text(hospital.name)
        ? {
            name: text(hospital.name),
            address: text(hospital.address),
            tel: text(hospital.tel),
            area: text(hospital.area),
            logoUrl: text(hospital.logoUrl),
            hours: Array.isArray(hospital.hours) ? hospital.hours : [],
          }
        : null,
    },
  };
}

export async function loadVetWorkplace(
  accountId: string,
  accessToken = '',
): Promise<ProfileResult> {
  const hit = profileCache().get(accountId);
  if (hit && Date.now() - hit.at < PROFILE_TTL_MS) return hit.value;
  const running = profileInflight().get(accountId);
  if (running) return running;
  const pending = loadVetWorkplaceFresh(accountId, accessToken).finally(() => {
    profileInflight().delete(accountId);
  });
  profileInflight().set(accountId, pending);
  return pending;
}

async function loadVetWorkplaceFresh(accountId: string, accessToken: string): Promise<ProfileResult> {
  const photo = photoWithin(accountId);
  if (accessToken) {
    const remote = await loadRemoteWorkplace(accessToken);
    if (remote) {
      if (remote.ok && remote.profile) remote.profile.photoUrl = photoUrl(await photo);
      rememberProfile(accountId, remote);
      return remote;
    }
  }
  const pool = clinicPool();
  if (!pool) {
    const missing = { ok: false as const, message: '병원 데이터베이스에 연결할 설정이 없습니다.' };
    return missing;
  }
  try {
    const [rows] = await pool.query(
      `SELECT v.name, v.major, v.specialty, v.license_no, v.status, v.is_available,
              h.id AS hospital_id, h.name AS hospital_name, h.road_address, h.tel,
              h.region, h.si, h.gu, h.logo_url
       FROM veterinarian v
       LEFT JOIN vet_hospital_affiliation a ON a.vet_id = v.id AND a.ended_at IS NULL
       LEFT JOIN hospital h ON h.id = a.hospital_id
       WHERE v.account_uuid = ?
       LIMIT 1`,
      [accountId],
    );
    const row = (rows as Array<Record<string, unknown>>)[0];
    if (!row) {
      const empty = { ok: true as const, profile: null };
      rememberProfile(accountId, empty);
      return empty;
    }
    const hospitalId = Number(row.hospital_id);
    const hours = Number.isFinite(hospitalId) && hospitalId > 0 ? await loadHours(pool, hospitalId) : [];
    const area = [row.region, row.si, row.gu].map(text).filter(Boolean).join(' ');
    const logo = text(row.logo_url);
    const loaded = {
      ok: true as const,
      profile: {
        name: text(row.name),
        major: text(row.major),
        specialty: text(row.specialty),
        licenseNo: text(row.license_no),
        status: text(row.status),
        available: row.is_available === 1 || row.is_available === true,
        photoUrl: photoUrl(await photo),
        hospital: text(row.hospital_name)
          ? {
              name: text(row.hospital_name),
              address: text(row.road_address),
              tel: text(row.tel),
              area,
              logoUrl: /^https?:\/\//i.test(logo) ? logo : '',
              hours,
            }
          : null,
      },
    };
    rememberProfile(accountId, loaded);
    return loaded;
  } catch {
    return { ok: false, message: '수의사 정보를 불러오지 못했습니다.' };
  }
}

async function loadHours(pool: mysql.Pool, hospitalId: number) {
  const [rows] = await pool.query(
    `SELECT day_of_week, is_closed, open_time, close_time
     FROM hospital_hours
     WHERE hospital_id = ?
     ORDER BY day_of_week`,
    [hospitalId],
  );
  return (rows as Array<Record<string, unknown>>).map((row) => {
    const index = Number(row.day_of_week) - 1;
    const closed = row.is_closed === 1 || row.is_closed === true;
    const open = clock(row.open_time);
    const close = clock(row.close_time);
    return {
      day: DAYS[index] || '',
      label: closed || !open || !close ? '휴무' : `${open}–${close}`,
    };
  });
}

function photoWithin(accountId: string) {
  const known = photoCache().get(accountId);
  if (known !== undefined) return Promise.resolve(known);
  const running = photoInflight().get(accountId);
  const pending =
    running ??
    readPhotoMediaId(accountId)
      .then((id) => {
        if (id) {
          photoCache().set(accountId, id);
          const hit = profileCache().get(accountId);
          if (hit?.value.ok && hit.value.profile) hit.value.profile.photoUrl = photoUrl(id);
        }
        return id;
      })
      .finally(() => {
        photoInflight().delete(accountId);
      });
  if (!running) photoInflight().set(accountId, pending);
  return Promise.race([
    pending,
    new Promise<string>((resolve) => {
      setTimeout(() => resolve(''), PHOTO_WAIT_MS);
    }),
  ]);
}

async function readPhotoMediaId(accountId: string) {
  if (!readServerEnv('DATABASE_URL')) return '';
  try {
    const row = await (await consultDb())
      .collection('vet_profile_photos')
      .findOne({ accountUuid: accountId });
    return text(row?.mediaId);
  } catch {
    return '';
  }
}

export async function saveVetPhoto(accountId: string, mediaId: string) {
  if (!readServerEnv('DATABASE_URL')) {
    return { ok: false as const, message: '프로필 사진을 저장할 수 없습니다.' };
  }
  try {
    await (await consultDb())
      .collection('vet_profile_photos')
      .updateOne(
        { accountUuid: accountId },
        { $set: { accountUuid: accountId, mediaId, updatedAt: new Date() } },
        { upsert: true },
      );
    forgetProfile(accountId);
    photoCache().set(accountId, mediaId);
    return { ok: true as const };
  } catch {
    return { ok: false as const, message: '프로필 사진을 저장하지 못했습니다.' };
  }
}

async function saveRemoteWorkplace(
  accessToken: string,
  input: { name: string; major: string; specialty: string },
) {
  let response: Response;
  try {
    response = await fetch(`${gatewayBase()}/clinic-service/api/clinic/veterinarians/me`, {
      method: 'PUT',
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(input),
      cache: 'no-store',
      signal: AbortSignal.timeout(CLINIC_WAIT_MS),
    });
  } catch {
    return null;
  }
  const body: unknown = await response.json().catch(() => null);
  const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : null;
  if (response.status === 404 && record?.code === 'VET_NOT_FOUND') {
    return { ok: false as const, message: '수정할 수의사 정보가 없습니다.' };
  }
  if (response.status === 404) return null;
  if (!response.ok) return { ok: false as const, message: '수의사 정보를 저장하지 못했습니다.' };
  return { ok: true as const };
}

export async function saveVetWorkplace(
  accountId: string,
  input: { name: string; major: string; specialty: string },
  accessToken = '',
) {
  if (accessToken) {
    const remote = await saveRemoteWorkplace(accessToken, input);
    if (remote) {
      if (remote.ok) forgetProfile(accountId);
      return remote;
    }
  }
  const pool = clinicPool();
  if (!pool) return { ok: false as const, message: '병원 데이터베이스에 연결할 설정이 없습니다.' };
  try {
    const [result] = await pool.query(
      `UPDATE veterinarian
       SET name = ?, major = ?, specialty = ?, updated_at = NOW()
       WHERE account_uuid = ?`,
      [input.name, input.major, input.specialty, accountId],
    );
    const changed = Number((result as { affectedRows?: number }).affectedRows) > 0;
    if (!changed) {
      const [found] = await pool.query(
        'SELECT 1 AS ok FROM veterinarian WHERE account_uuid = ? LIMIT 1',
        [accountId],
      );
      if (!(found as unknown[]).length) {
        return { ok: false as const, message: '수정할 수의사 정보가 없습니다.' };
      }
    }
    forgetProfile(accountId);
    return { ok: true as const };
  } catch {
    return { ok: false as const, message: '수의사 정보를 저장하지 못했습니다.' };
  }
}
