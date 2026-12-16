export type WeekPlan = [boolean, boolean, boolean, boolean, boolean, boolean, boolean];

export type ReservationItem = {
  id: string;
  petName: string;
  breed: string;
  subject: string;
  memo: string;
  status: string;
  date: string;
  time: string;
};

export const DAY_LABELS = ['월', '화', '수', '목', '금', '토', '일'] as const;

export function dayLabels() {
  return DAY_LABELS;
}

export function readWeekCookie(value: string | undefined) {
  if (!value) return null;
  try {
    const days = JSON.parse(value) as unknown;
    if (Array.isArray(days) && days.length === 7 && days.every((day) => typeof day === 'boolean')) {
      return days as boolean[];
    }
  } catch {
    return null;
  }
  return null;
}
