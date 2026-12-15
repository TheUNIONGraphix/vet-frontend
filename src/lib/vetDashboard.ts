import { cache } from 'react';
import { MongoClient } from 'mongodb';
import type { RowDataPacket } from 'mysql2';
import { getClinicPool, loadVetWorkplace, type HospitalHour } from '@/lib/clinicProfile';
import { vetPrisma } from '@/lib/prisma';
import { readServerEnv } from '@/lib/serverEnv';
import { DAY_LABELS, type ReservationItem, type WeekPlan } from '@/lib/vetDashboardView';

export type { ReservationItem, WeekPlan } from '@/lib/vetDashboardView';
export { dayLabels } from '@/lib/vetDashboardView';

export type ConsultItem = {
  id: string;
  petName: string;
  symptoms: string;
  method: string;
  status: 'open' | 'ended';
  when: string;
  preview: string;
};

export type ReviewItem = {
  id: string;
  score: number;
  note: string;
  petName: string;
  when: string;
};

export type CommentItem = {
  id: string;
  title: string;
  content: string;
  when: string;
};

export type VetDashboard = {
  name: string;
  hospitalName: string;
  hours: HospitalHour[];
  week: WeekPlan;
  weekSaved: boolean;
  counts: {
    today: number;
    open: number;
    done: number;
    pending: number;
    confirmed: number;
    reviews: number;
    comments: number;
  };
  reservations: ReservationItem[];
  consults: ConsultItem[];
  reviews: ReviewItem[];
  comments: CommentItem[];
  reservationMessage: string;
  commentMessage: string;
};

const dashMongo = globalThis as typeof globalThis & { vetDashMongo?: MongoClient };

async function dashboardDb() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL');
  if (!dashMongo.vetDashMongo) {
    dashMongo.vetDashMongo = new MongoClient(url, { serverSelectionTimeoutMS: 8000 });
  }
  await dashMongo.vetDashMongo.connect();
  return dashMongo.vetDashMongo.db();
}

const whenFormat = new Intl.DateTimeFormat('ko-KR', {
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZone: 'Asia/Seoul',
});

export function emptyDashboard(name = ''): VetDashboard {
  return {
    name,
    hospitalName: '',
    hours: [],
    week: [true, true, true, true, true, false, false],
    weekSaved: false,
    counts: { today: 0, open: 0, done: 0, pending: 0, confirmed: 0, reviews: 0, comments: 0 },
    reservations: [],
    consults: [],
    reviews: [],
    comments: [],
    reservationMessage: '',
    commentMessage: '',
  };
}

function within<T>(work: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(fallback);
      },
    );
  });
}

function text(value: unknown) {
  return typeof value === 'string' ? value.trim() : value == null ? '' : String(value).trim();
}

function dayKey(value: unknown) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${value.getFullYear()}-${month}-${day}`;
  }
  return text(value).slice(0, 10);
}

function clock(value: unknown) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${String(value.getHours()).padStart(2, '0')}:${String(value.getMinutes()).padStart(2, '0')}`;
  }
  const raw = text(value);
  return raw.length >= 5 ? raw.slice(0, 5) : raw;
}

function asWeek(value: unknown, hours: HospitalHour[]): WeekPlan {
  if (Array.isArray(value) && value.length === 7 && value.every((day) => typeof day === 'boolean')) {
    return value as WeekPlan;
  }
  if (hours.length >= 7) {
    return hours.slice(0, 7).map((hour) => hour.label !== '휴무') as WeekPlan;
  }
  return [true, true, true, true, true, false, false];
}

function kstDateKey() {
  const shifted = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const month = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const day = String(shifted.getUTCDate()).padStart(2, '0');
  return `${shifted.getUTCFullYear()}-${month}-${day}`;
}

function startOfKstDay() {
  const shifted = new Date(Date.now() + 9 * 60 * 60 * 1000);
  return new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) - 9 * 60 * 60 * 1000);
}

async function clinicIdentity(accountId: string) {
  const pool = getClinicPool();
  if (!pool) return null;
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT v.uuid AS vet_uuid, h.uuid AS hospital_uuid, h.name AS hospital_name
       FROM veterinarian v
       LEFT JOIN vet_hospital_affiliation a ON a.vet_id = v.id AND a.ended_at IS NULL
       LEFT JOIN hospital h ON h.id = a.hospital_id
      WHERE v.account_uuid = ?
      LIMIT 1`,
    [accountId],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    vetUuid: text(row.vet_uuid),
    hospitalUuid: text(row.hospital_uuid),
    hospitalName: text(row.hospital_name),
  };
}

function gatewayBase() {
  return (readServerEnv('NEXT_PUBLIC_API_URL') || 'https://api.pawintalk.com').replace(/\/$/, '');
}

function payload(body: unknown) {
  if (!body || typeof body !== 'object') return null;
  const record = body as Record<string, unknown>;
  const data = record.data;
  if (data && typeof data === 'object') return data as Record<string, unknown>;
  return record;
}

function timeText(value: unknown) {
  if (Array.isArray(value) && value.length >= 2) {
    const hour = Number(value[0]);
    const minute = Number(value[1]);
    if (Number.isFinite(hour) && Number.isFinite(minute)) {
      return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    }
  }
  return clock(value);
}

async function clinicJson(accessToken: string, path: string) {
  const response = await fetch(`${gatewayBase()}${path}`, {
    headers: { Accept: 'application/json', Authorization: `Bearer ${accessToken}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(4000),
  });
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) return null;
  return payload(body);
}

function monthKey(offset: number) {
  const shifted = new Date(Date.now() + 9 * 60 * 60 * 1000);
  const date = new Date(Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth() + offset, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
}

async function loadRemoteReservations(accessToken: string) {
  const months = [monthKey(0), monthKey(1)];
  const calendars = await Promise.all(
    months.map((month) =>
      clinicJson(
        accessToken,
        `/clinic-service/api/clinic/veterinarians/me/visit-reservations/calendar/monthly?year=${month.year}&month=${month.month}`,
      ).catch(() => null),
    ),
  );
  if (calendars.every((calendar) => !calendar)) return null;
  const today = kstDateKey();
  const dates = calendars
    .flatMap((calendar) => (Array.isArray(calendar?.days) ? calendar.days : []))
    .map((day) => {
      const record = day && typeof day === 'object' ? (day as Record<string, unknown>) : {};
      return { date: text(record.date).slice(0, 10), count: Number(record.count) || 0 };
    })
    .filter((day) => day.date >= today && day.count > 0)
    .sort((left, right) => left.date.localeCompare(right.date))
    .slice(0, 6);
  const days = await Promise.all(
    dates.map(async (day) => {
      const body = await clinicJson(
        accessToken,
        `/clinic-service/api/clinic/veterinarians/me/visit-reservations/daily?date=${encodeURIComponent(day.date)}`,
      ).catch(() => null);
      const items = Array.isArray(body?.items) ? body.items : [];
      return items.map((item) => {
        const record = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
        return {
          id: text(record.reservationUuid) || `${day.date}-${timeText(record.slotStartTime)}`,
          petName: '내원 예약',
          breed: '',
          subject: '',
          memo: '',
          status: text(record.reservationStatus),
          date: day.date,
          time: timeText(record.slotStartTime),
        } satisfies ReservationItem;
      });
    }),
  );
  return { items: days.flat(), message: '' };
}

async function loadReservations(hospitalUuid: string, accessToken = '') {
  if (accessToken) {
    const remote = await loadRemoteReservations(accessToken).catch(() => null);
    if (remote) return remote;
  }
  const pool = getClinicPool();
  if (!pool || !hospitalUuid) return { items: [] as ReservationItem[], message: '' };
  const sql = `SELECT r.uuid, r.status, r.hoped_visit_date, r.hoped_start_time, r.symptom_memo,
                      s.name AS subject, p.name AS pet_name, b.name AS breed_name
                 FROM svc_care.visit_reservation r
                 LEFT JOIN svc_care.medical_subject s ON s.id = r.medical_subject_id
                 LEFT JOIN svc_pet.pet p ON p.uuid = r.pet_uuid
                 LEFT JOIN svc_pet.breed b ON b.id = p.breed_id
                WHERE r.hospital_uuid = ?
                  AND r.hoped_visit_date >= DATE_SUB(CURDATE(), INTERVAL 14 DAY)
                  AND r.hoped_visit_date < DATE_ADD(CURDATE(), INTERVAL 70 DAY)
                ORDER BY r.hoped_visit_date, r.hoped_start_time
                LIMIT 80`;
  try {
    const [rows] = await pool.query<RowDataPacket[]>(sql, [hospitalUuid]);
    return {
      items: rows.map((row) => ({
        id: text(row.uuid),
        petName: text(row.pet_name) || '반려동물',
        breed: text(row.breed_name),
        subject: text(row.subject),
        memo: text(row.symptom_memo),
        status: text(row.status),
        date: dayKey(row.hoped_visit_date),
        time: clock(row.hoped_start_time),
      })),
      message: '',
    };
  } catch {
    try {
      const [rows] = await pool.query<RowDataPacket[]>(
        `SELECT r.uuid, r.status, r.hoped_visit_date, r.hoped_start_time, r.symptom_memo, s.name AS subject
           FROM svc_care.visit_reservation r
           LEFT JOIN svc_care.medical_subject s ON s.id = r.medical_subject_id
          WHERE r.hospital_uuid = ?
            AND r.hoped_visit_date >= DATE_SUB(CURDATE(), INTERVAL 14 DAY)
          ORDER BY r.hoped_visit_date, r.hoped_start_time
          LIMIT 80`,
        [hospitalUuid],
      );
      return {
        items: rows.map((row) => ({
          id: text(row.uuid),
          petName: '반려동물',
          breed: '',
          subject: text(row.subject),
          memo: text(row.symptom_memo),
          status: text(row.status),
          date: dayKey(row.hoped_visit_date),
          time: clock(row.hoped_start_time),
        })),
        message: '',
      };
    } catch {
      return { items: [] as ReservationItem[], message: '예약 일정을 불러오지 못했습니다.' };
    }
  }
}

async function loadComments(accountId: string) {
  const pool = getClinicPool();
  if (!pool) return { items: [] as CommentItem[], total: 0, message: '' };
  try {
    const [rows] = await pool.query<RowDataPacket[]>(
      `SELECT c.uuid, c.content, c.created_at, p.title
         FROM svc_community.post_comment c
         LEFT JOIN svc_community.post p ON p.uuid = c.post_uuid
        WHERE c.author_uuid = ? AND c.deleted_at IS NULL
        ORDER BY c.created_at DESC
        LIMIT 8`,
      [accountId],
    );
    const [counted] = await pool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total
         FROM svc_community.post_comment
        WHERE author_uuid = ? AND deleted_at IS NULL`,
      [accountId],
    );
    return {
      items: rows.map((row) => ({
        id: text(row.uuid),
        title: text(row.title) || '게시글',
        content: text(row.content),
        when: row.created_at instanceof Date ? whenFormat.format(row.created_at) : '',
      })),
      total: Number(counted[0]?.total) || rows.length,
      message: '',
    };
  } catch {
    return { items: [] as CommentItem[], total: 0, message: '댓글을 불러오지 못했습니다.' };
  }
}

async function loadConsults(accountId: string) {
  const where = { vetAccountId: accountId, status: { not: 'cancelled' } };
  const today = startOfKstDay();
  const [open, done, todayCount, recent] = await Promise.all([
    vetPrisma.consultRoom.count({ where: { ...where, status: 'open' } }),
    vetPrisma.consultRoom.count({ where: { ...where, status: 'ended' } }),
    vetPrisma.consultRoom.count({ where: { ...where, openedAt: { gte: today } } }),
    vetPrisma.consultRoom.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      take: 5,
      include: { messages: { orderBy: { createdAt: 'desc' }, take: 1 } },
    }),
  ]);
  return {
    open,
    done,
    today: todayCount,
    consults: recent.map((room) => {
      const latest = room.messages[0];
      const preview = latest?.body.trim() || room.symptoms || '';
      return {
        id: room.id,
        petName: room.petName || '반려동물',
        symptoms: room.symptoms || '',
        method: room.method || 'chat',
        status: room.status === 'open' ? ('open' as const) : ('ended' as const),
        when: whenFormat.format(latest?.createdAt ?? room.updatedAt),
        preview: preview.length > 48 ? `${preview.slice(0, 47)}…` : preview,
      };
    }),
  };
}

async function loadReviews(accountId: string, vetUuid: string) {
  const db = await dashboardDb();
  const filter = {
    role: 'caregiver',
    $or: [{ targetAccountId: accountId }, ...(vetUuid ? [{ targetVetUuid: vetUuid }] : [])],
  };
  const ratings = db.collection('consult_ratings');
  const [rows, total] = await Promise.all([
    ratings.find(filter).sort({ updatedAt: -1 }).limit(8).toArray(),
    ratings.countDocuments(filter),
  ]);
  const requestIds = rows.map((row) => text(row.requestUuid)).filter(Boolean);
  const rooms = requestIds.length
    ? await vetPrisma.consultRoom
        .findMany({
          where: { requestUuid: { in: requestIds } },
          select: { requestUuid: true, petName: true },
        })
        .catch(() => [])
    : [];
  const pets = new Map(rooms.map((room) => [room.requestUuid, room.petName || '']));
  return {
    total,
    items: rows.map((row) => {
      const requestUuid = text(row.requestUuid);
      const updated =
        row.updatedAt instanceof Date ? row.updatedAt : row.createdAt instanceof Date ? row.createdAt : null;
      return {
        id: requestUuid || String(row._id),
        score: Number(row.score) || 0,
        note: text(row.note),
        petName: pets.get(requestUuid) || '상담',
        when: updated ? whenFormat.format(updated) : '',
      };
    }),
  };
}

async function loadRemoteWeek(accessToken: string, hours: HospitalHour[]) {
  const today = kstDateKey();
  const body = await clinicJson(
    accessToken,
    `/clinic-service/api/clinic/veterinarians/me/days-off?from=${today}&to=${today}`,
  ).catch(() => null);
  if (!body || !Array.isArray(body.weekdayOffs)) return null;
  const week = asWeek(null, hours);
  body.weekdayOffs.forEach((value) => {
    const day = Number(value);
    if (day >= 1 && day <= 7) week[day - 1] = false;
  });
  return { week, weekSaved: false };
}

async function loadWeek(accountId: string, hours: HospitalHour[], savedWeek: boolean[] | null, accessToken = '') {
  void accountId;
  if (Array.isArray(savedWeek)) return { week: asWeek(savedWeek, hours), weekSaved: true };
  if (accessToken) {
    const remote = await loadRemoteWeek(accessToken, hours).catch(() => null);
    if (remote) return remote;
  }
  return { week: asWeek(null, hours), weekSaved: false };
}

export const loadVetDashboard = cache(async function loadVetDashboard(
  accountId: string,
  name: string,
  accessToken = '',
  savedWeek: boolean[] | null = null,
  includeActivity = true,
): Promise<VetDashboard> {
  const base = emptyDashboard(name);
  const [identity, hoursResult, workplace] = await Promise.all([
    clinicIdentity(accountId).catch(() => null),
    loadHoursForAccount(accountId).catch(() => [] as HospitalHour[]),
    accessToken ? loadVetWorkplace(accountId, accessToken).catch(() => null) : Promise.resolve(null),
  ]);
  const profile = workplace?.ok ? workplace.profile : null;
  const hours = hoursResult.length > 0 ? hoursResult : (profile?.hospital?.hours ?? []);
  const [reservations, comments, consults, reviews, week] = await Promise.all([
    loadReservations(identity?.hospitalUuid ?? '', accessToken).catch(() => ({
      items: [] as ReservationItem[],
      message: '예약 일정을 불러오지 못했습니다.',
    })),
    loadComments(accountId).catch(() => ({
      items: [] as CommentItem[],
      total: 0,
      message: '댓글을 불러오지 못했습니다.',
    })),
    includeActivity
      ? within(loadConsults(accountId), 2000, {
          open: 0,
          done: 0,
          today: 0,
          consults: [] as ConsultItem[],
        })
      : Promise.resolve({ open: 0, done: 0, today: 0, consults: [] as ConsultItem[] }),
    includeActivity
      ? within(loadReviews(accountId, identity?.vetUuid ?? ''), 2000, {
          total: 0,
          items: [] as ReviewItem[],
        })
      : Promise.resolve({ total: 0, items: [] as ReviewItem[] }),
    loadWeek(accountId, hours, savedWeek, accessToken).catch(() => ({
      week: asWeek(savedWeek, hours),
      weekSaved: Array.isArray(savedWeek),
    })),
  ]);
  const today = kstDateKey();
  const active = reservations.items.filter(
    (item) => (item.status === 'PENDING' || item.status === 'CONFIRMED') && item.date >= today,
  );
  return {
    ...base,
    name: profile?.name || name,
    hospitalName: identity?.hospitalName || profile?.hospital?.name || '',
    hours,
    week: week.week,
    weekSaved: week.weekSaved,
    counts: {
      today: consults.today,
      open: consults.open,
      done: consults.done,
      pending: active.filter((item) => item.status === 'PENDING').length,
      confirmed: active.filter((item) => item.status === 'CONFIRMED').length,
      reviews: reviews.total,
      comments: comments.total,
    },
    reservations: active,
    consults: consults.consults,
    reviews: reviews.items,
    comments: comments.items,
    reservationMessage: reservations.message,
    commentMessage: comments.message,
  };
});

async function loadHoursForAccount(accountId: string) {
  const pool = getClinicPool();
  if (!pool) return [];
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT h.id AS hospital_id
       FROM veterinarian v
       JOIN vet_hospital_affiliation a ON a.vet_id = v.id AND a.ended_at IS NULL
       JOIN hospital h ON h.id = a.hospital_id
      WHERE v.account_uuid = ?
      LIMIT 1`,
    [accountId],
  );
  const hospitalId = Number(rows[0]?.hospital_id);
  if (!Number.isFinite(hospitalId) || hospitalId <= 0) return [];
  const [hours] = await pool.query<RowDataPacket[]>(
    `SELECT day_of_week, is_closed, open_time, close_time
       FROM hospital_hours
      WHERE hospital_id = ?
      ORDER BY day_of_week`,
    [hospitalId],
  );
  return hours.map((row) => {
    const index = Number(row.day_of_week) - 1;
    const closed = row.is_closed === 1 || row.is_closed === true;
    const open = clock(row.open_time);
    const close = clock(row.close_time);
    return {
      day: DAY_LABELS[index] || '',
      label: closed || !open || !close ? '휴무' : `${open}–${close}`,
    };
  });
}
