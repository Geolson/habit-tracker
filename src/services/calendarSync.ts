import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { auth } from './firebase';
import type { DayStatusType, WorkoutKind, WorkoutSession, ZoneDefinition } from '../types/models';

const CALENDAR_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';
const TOKEN_KEY = 'cadence_gcal_token';
const EXPIRY_KEY = 'cadence_gcal_token_exp';

const WORKOUT_KEYWORDS = [
  'phase',
  'ride',
  'z2',
  'zone 2',
  'flush',
  'shakeout',
  'spin',
  'cycling',
  'strength',
  'core',
  'upper body',
  'lower body',
  'mobility',
  'workout',
  'aerobic',
  'hike',
  'run',
  'yoga',
  'swim',
  'tempo',
  'threshold',
  'interval',
  'recovery ride',
];

const TRAVEL_EVENT_KEYWORDS = [
  'travel',
  'train to',
  'flight',
  'stay at',
  'cycling trip',
  'gran fondo',
  'race',
  'brevet',
  'century',
];

export interface GCalEvent {
  id: string;
  summary?: string;
  description?: string;
  location?: string;
  status?: string;
  start?: { dateTime?: string; date?: string };
  end?: { dateTime?: string; date?: string };
}

export interface CalendarSyncResult {
  workouts: WorkoutSession[];
  dayStatuses: { date: string; status: DayStatusType; note: string }[];
  matchedTitles: string[];
  skippedCount: number;
  skippedTitles: string[];
}

export function getCachedCalendarToken(): string | null {
  try {
    const token = sessionStorage.getItem(TOKEN_KEY);
    const exp = Number(sessionStorage.getItem(EXPIRY_KEY) || '0');
    if (token && Date.now() < exp - 60_000) return token;
  } catch {
    // ignore storage errors
  }
  return null;
}

export function clearCalendarToken(): void {
  try {
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EXPIRY_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function connectGoogleCalendar(): Promise<string> {
  if (!auth) throw new Error('Firebase Auth is not initialized.');
  const provider = new GoogleAuthProvider();
  provider.addScope(CALENDAR_SCOPE);
  provider.setCustomParameters({ prompt: 'consent' });
  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken;
  if (!token) {
    throw new Error('Google did not return a Calendar access token. Please allow calendar read access.');
  }
  try {
    sessionStorage.setItem(TOKEN_KEY, token);
    sessionStorage.setItem(EXPIRY_KEY, String(Date.now() + 55 * 60 * 1000));
  } catch {
    // ignore storage errors
  }
  return token;
}

export function isWorkoutEvent(event: GCalEvent): boolean {
  const text = `${event.summary ?? ''}`.toLowerCase();
  return WORKOUT_KEYWORDS.some((kw) => text.includes(kw));
}

export function detectTravelOrEvent(event: GCalEvent): DayStatusType | null {
  const text = `${event.summary ?? ''}`.toLowerCase();
  if (
    text.includes('cycling trip') ||
    text.includes('gran fondo') ||
    text.includes('race') ||
    text.includes('brevet') ||
    text.includes('century')
  ) {
    return 'event';
  }
  if (TRAVEL_EVENT_KEYWORDS.some((kw) => text.includes(kw))) {
    return 'travel';
  }
  return null;
}

function detectKind(summary: string, description: string): WorkoutKind {
  const text = `${summary} ${description}`.toLowerCase();
  if (
    text.includes('strength') ||
    text.includes('upper body') ||
    text.includes('lower body') ||
    text.includes('core') ||
    text.includes('db ') ||
    text.includes('squat')
  ) {
    return 'strength';
  }
  if (text.includes('mobility') || text.includes('yoga') || text.includes('stretch')) {
    return 'mobility';
  }
  return 'cycling';
}

function extractDistanceKm(text: string): number | null {
  const m = text.match(/~?\s*(\d{1,3}(?:\.\d{1,2})?)\s*km/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n > 0 && n < 500 ? n : null;
}

function extractTargetZone(text: string, hrZones: ZoneDefinition[]): string | null {
  const lower = text.toLowerCase();
  if (lower.includes('easy flush') || lower.includes('135-152') || lower.includes('135–152')) {
    return 'Easy Z2';
  }
  if (lower.includes('z2') || lower.includes('zone 2') || lower.includes('142-156') || lower.includes('142–156')) {
    return 'Z2';
  }
  if (lower.includes('shakeout') || lower.includes('z1')) {
    return 'Z1';
  }
  for (const z of hrZones) {
    if (lower.includes(z.label.toLowerCase())) return z.label;
  }
  return null;
}

function safeDocId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80);
}

function eventDateKey(event: GCalEvent): string | null {
  const raw = event.start?.dateTime ?? event.start?.date;
  if (!raw) return null;
  return raw.slice(0, 10);
}

function eventDurationMin(event: GCalEvent): number | null {
  if (!event.start?.dateTime || !event.end?.dateTime) return null;
  const ms = new Date(event.end.dateTime).getTime() - new Date(event.start.dateTime).getTime();
  if (!Number.isFinite(ms) || ms <= 0) return null;
  return Math.round(ms / 60000);
}

function expandDateKeys(startDate: string, endDateExclusive: string): string[] {
  const out: string[] = [];
  const cursor = new Date(`${startDate}T00:00:00`);
  const end = new Date(`${endDateExclusive}T00:00:00`);
  while (cursor < end && out.length < 30) {
    const y = cursor.getFullYear();
    const m = String(cursor.getMonth() + 1).padStart(2, '0');
    const d = String(cursor.getDate()).padStart(2, '0');
    out.push(`${y}-${m}-${d}`);
    cursor.setDate(cursor.getDate() + 1);
  }
  return out;
}

export async function fetchActivityEventsFromCalendar(params: {
  timeMinIso: string;
  timeMaxIso: string;
  includeTravelDays: boolean;
  hrZones: ZoneDefinition[];
  forceReconnect?: boolean;
}): Promise<CalendarSyncResult> {
  const { timeMinIso, timeMaxIso, includeTravelDays, hrZones, forceReconnect } = params;
  let token = forceReconnect ? null : getCachedCalendarToken();
  if (!token) {
    token = await connectGoogleCalendar();
  }

  const url = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events');
  url.searchParams.set('singleEvents', 'true');
  url.searchParams.set('orderBy', 'startTime');
  url.searchParams.set('maxResults', '250');
  url.searchParams.set('timeMin', timeMinIso);
  url.searchParams.set('timeMax', timeMaxIso);

  const res = await fetch(url.toString(), {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (res.status === 401) {
    // Token expired — clear and prompt once
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EXPIRY_KEY);
    if (!forceReconnect) {
      return fetchActivityEventsFromCalendar({ ...params, forceReconnect: true });
    }
    throw new Error('Google Calendar authorization expired. Please click Sync again.');
  }

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    if (body.includes('accessNotConfigured') || body.includes('Calendar API has not been used')) {
      throw new Error(
        'Google Calendar API is not enabled yet for project greeny-cadence-tracker. Enable it once in Google Cloud Console.',
      );
    }
    throw new Error(`Calendar API error (${res.status}). ${body.slice(0, 140)}`);
  }

  const data = (await res.json()) as { items?: GCalEvent[] };
  const items = (data.items ?? []).filter((ev) => ev.status !== 'cancelled');
  const now = new Date().toISOString();

  const workouts: WorkoutSession[] = [];
  const dayStatuses: { date: string; status: DayStatusType; note: string }[] = [];
  const matchedTitles: string[] = [];
  const skippedTitles: string[] = [];

  for (const ev of items) {
    const title = (ev.summary ?? '').trim();
    if (!title) continue;

    const travelOrEvent = includeTravelDays ? detectTravelOrEvent(ev) : null;
    const isActivity = isWorkoutEvent(ev);

    if (!isActivity && !travelOrEvent) {
      skippedTitles.push(title);
      continue;
    }

    matchedTitles.push(title);

    if (travelOrEvent) {
      const startDate = eventDateKey(ev);
      if (startDate) {
        if (ev.start?.date && ev.end?.date) {
          for (const dk of expandDateKeys(ev.start.date, ev.end.date)) {
            dayStatuses.push({ date: dk, status: travelOrEvent, note: title });
          }
        } else {
          dayStatuses.push({ date: startDate, status: travelOrEvent, note: title });
        }
      }
    }

    if (isActivity) {
      const date = eventDateKey(ev);
      if (!date) continue;
      const desc = ev.description ?? '';
      const loc = ev.location ?? '';
      const kind = detectKind(title, desc);
      const distanceKm = extractDistanceKm(`${loc} ${desc} ${title}`);
      const hrZone = extractTargetZone(`${title} ${desc}`, hrZones);
      const durationMin = eventDurationMin(ev);
      const cleanNotes = [loc, desc.slice(0, 450)].filter(Boolean).join('\n').slice(0, 1800);

      workouts.push({
        id: `ws_gcal_${safeDocId(ev.id)}`,
        date,
        templateId: null,
        kind,
        title: title.slice(0, 150),
        durationMin,
        distanceKm,
        hrZone,
        rideType: kind === 'cycling' ? (title.toLowerCase().includes('flush') ? 'Easy Flush' : 'Z2') : null,
        sourceFile: 'google-calendar',
        exercises: [],
        notes: cleanNotes,
        createdAt: now,
        updatedAt: now,
      });
    }
  }

  return {
    workouts,
    dayStatuses,
    matchedTitles,
    skippedCount: skippedTitles.length,
    skippedTitles,
  };
}
