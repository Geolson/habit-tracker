import type { DailyLog, DayStatus, DayStatusType, Habit } from '../types/models';

export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const DAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayKey(): string {
  return toDateKey(new Date());
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDays(key: string, delta: number): string {
  const d = parseDateKey(key);
  d.setDate(d.getDate() + delta);
  return toDateKey(d);
}

export function formatReadableDate(key: string, opts?: Intl.DateTimeFormatOptions): string {
  const d = parseDateKey(key);
  return d.toLocaleDateString(undefined, opts ?? { weekday: 'short', month: 'short', day: 'numeric' });
}

export function getDayOfWeek(key: string): number {
  return parseDateKey(key).getDay();
}

export function getWeekDates(anchorKey: string): string[] {
  const anchor = parseDateKey(anchorKey);
  // Start week on Monday
  const day = anchor.getDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(anchor);
  monday.setDate(anchor.getDate() + diffToMonday);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return toDateKey(d);
  });
}

export function getMonthGridDates(year: number, monthIndex: number): { date: string; inMonth: boolean }[] {
  const first = new Date(year, monthIndex, 1);
  const startDay = first.getDay();
  const offset = startDay === 0 ? 6 : startDay - 1; // Monday-first
  const gridStart = new Date(year, monthIndex, 1 - offset);
  const cells: { date: string; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    cells.push({ date: toDateKey(d), inMonth: d.getMonth() === monthIndex });
  }
  return cells;
}

export function isPausedStatus(status?: DayStatusType): boolean {
  return status === 'travel' || status === 'rest' || status === 'event';
}

export function isHabitScheduledOn(habit: Habit, dateKey: string): boolean {
  if (!habit.targetDays || habit.targetDays.length === 0) return true;
  return habit.targetDays.includes(getDayOfWeek(dateKey));
}

/**
 * Computes current streak for a single habit up to `asOfDate`.
 * Days marked travel/rest/event and unscheduled days pause the streak without breaking it.
 */
export function computeHabitStreak(
  habit: Habit,
  dailyLogsMap: Record<string, DailyLog>,
  dayStatusMap: Record<string, DayStatus>,
  asOfDate: string = todayKey(),
): number {
  let streak = 0;
  let cursor = asOfDate;
  const maxLookback = 365;

  for (let i = 0; i < maxLookback; i++) {
    const status = dayStatusMap[cursor]?.status ?? 'normal';
    const log = dailyLogsMap[cursor];
    const done = Boolean(log?.completedHabitIds?.includes(habit.id));
    const scheduled = isHabitScheduledOn(habit, cursor);

    if (done) {
      streak++;
    } else if (cursor === asOfDate) {
      // Today not yet completed doesn't break yesterday's streak
    } else if (isPausedStatus(status) || !scheduled) {
      // Travel, Rest, Event, or non-target day pauses expectations
    } else {
      break;
    }

    cursor = addDays(cursor, -1);
  }
  return streak;
}

/**
 * Computes overall daily streak where at least 1 scheduled habit is done (or all scheduled).
 */
export function computeOverallStreak(
  activeHabits: Habit[],
  dailyLogsMap: Record<string, DailyLog>,
  dayStatusMap: Record<string, DayStatus>,
  asOfDate: string = todayKey(),
): number {
  if (activeHabits.length === 0) return 0;
  let streak = 0;
  let cursor = asOfDate;

  for (let i = 0; i < 365; i++) {
    const status = dayStatusMap[cursor]?.status ?? 'normal';
    const scheduled = activeHabits.filter((h) => isHabitScheduledOn(h, cursor));
    const completedIds = dailyLogsMap[cursor]?.completedHabitIds ?? [];
    const doneCount = scheduled.filter((h) => completedIds.includes(h.id)).length;

    if (scheduled.length > 0 && doneCount >= Math.max(1, Math.ceil(scheduled.length * 0.6))) {
      streak++;
    } else if (cursor === asOfDate) {
      // Allow today to be in progress
    } else if (isPausedStatus(status) || scheduled.length === 0) {
      // Paused day preserves streak
    } else {
      break;
    }
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/**
 * Parses flexible date strings (ISO YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY, JS timestamps, Excel serial dates).
 */
export function parseFlexibleDate(value: unknown, preferDMY = true): string | null {
  if (value === null || value === undefined || value === '') return null;

  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return toDateKey(value);
  }

  // Excel serial date (days since 1899-12-30)
  if (typeof value === 'number' && Number.isFinite(value) && value > 20000 && value < 80000) {
    const utcMs = Math.round((value - 25569) * 86400 * 1000);
    const d = new Date(utcMs);
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  const raw = String(value).trim();
  if (!raw) return null;

  // Numeric string Excel serial
  if (/^\d{5}(\.\d+)?$/.test(raw)) {
    const serial = Number(raw);
    if (serial > 20000 && serial < 80000) {
      const utcMs = Math.round((serial - 25569) * 86400 * 1000);
      const d = new Date(utcMs);
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
    }
  }

  // ISO YYYY-MM-DD (optionally with time)
  const isoMatch = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (isValidYMD(y, m, d)) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // Slash or dash numeric: DD/MM/YYYY or MM/DD/YYYY
  const slashMatch = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    let y = Number(slashMatch[3]);
    if (y < 100) y += y >= 70 ? 1900 : 2000;

    let day: number;
    let month: number;
    if (a > 12 && b <= 12) {
      day = a;
      month = b;
    } else if (b > 12 && a <= 12) {
      month = a;
      day = b;
    } else if (preferDMY) {
      day = a;
      month = b;
    } else {
      month = a;
      day = b;
    }
    if (isValidYMD(y, month, day)) {
      return `${y}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // Fallback native Date parse
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return toDateKey(parsed);
  }
  return null;
}

function isValidYMD(y: number, m: number, d: number): boolean {
  if (y < 1970 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function slugId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}
