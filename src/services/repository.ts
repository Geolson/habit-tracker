import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  setDoc,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db } from './firebase';
import type {
  AppBackupData,
  DailyLog,
  DayStatus,
  DayStatusType,
  Habit,
  Phase,
  TrainingPlan,
  UserProfile,
  WorkoutSession,
  WorkoutTemplate,
} from '../types/models';
import { buildSamplePhase1Seed } from '../utils/sampleSeed';

function requireDb() {
  if (!db) {
    throw new Error('Firebase is not configured. Check your .env.local credentials.');
  }
  return db;
}

function userCol(userId: string, name: string) {
  return collection(requireDb(), 'users', userId, name);
}

function userDoc(userId: string, name: string, id: string) {
  return doc(requireDb(), 'users', userId, name, id);
}

/** Strips undefined keys and keeps null/primitives clean for Firestore rules compliance. */
function cleanPayload<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out;
}

export function subscribeProfile(
  userId: string,
  onData: (profile: UserProfile | null, fromCache: boolean, hasPending: boolean) => void,
): Unsubscribe {
  return onSnapshot(
    userDoc(userId, 'profile', 'settings'),
    { includeMetadataChanges: true },
    (snap) => {
      onData(
        snap.exists() ? (snap.data() as UserProfile) : null,
        snap.metadata.fromCache,
        snap.metadata.hasPendingWrites,
      );
    },
    (err) => {
      console.error('Profile subscription error:', err);
    },
  );
}

export function subscribeCollection<T extends object>(
  userId: string,
  colName: string,
  onData: (items: T[], fromCache: boolean, hasPending: boolean) => void,
): Unsubscribe {
  return onSnapshot(
    userCol(userId, colName),
    { includeMetadataChanges: true },
    (snap) => {
      const items = snap.docs.map((d) => ({ ...(d.data() as T), id: d.id }));
      onData(items, snap.metadata.fromCache, snap.metadata.hasPendingWrites);
    },
    (err) => {
      console.error(`${colName} subscription error:`, err);
    },
  );
}

export async function saveProfile(userId: string, partial: Partial<UserProfile>): Promise<void> {
  const now = new Date().toISOString();
  const payload = cleanPayload({
    ...partial,
    updatedAt: now,
  });
  await setDoc(userDoc(userId, 'profile', 'settings'), payload, { merge: true });
}

export async function ensureInitialProfile(
  userId: string,
  displayName: string,
  email: string,
): Promise<void> {
  const now = new Date().toISOString();
  await setDoc(
    userDoc(userId, 'profile', 'settings'),
    cleanPayload({
      displayName: displayName || email.split('@')[0] || 'Athlete',
      email,
      theme: 'light',
      viewMode: 'simple',
      seeded: false,
      createdAt: now,
      updatedAt: now,
    }),
    { merge: true },
  );
}

export async function seedSamplePhase1(userId: string): Promise<void> {
  const firestore = requireDb();
  const { phases, habits, workoutTemplates } = buildSamplePhase1Seed();
  const batch = writeBatch(firestore);
  const now = new Date().toISOString();

  for (const phase of phases) {
    const { id, ...body } = phase;
    batch.set(doc(firestore, 'users', userId, 'phases', id), cleanPayload(body));
  }
  for (const habit of habits) {
    const { id, ...body } = habit;
    batch.set(doc(firestore, 'users', userId, 'habits', id), cleanPayload(body));
  }
  for (const tpl of workoutTemplates) {
    const { id, ...body } = tpl;
    batch.set(doc(firestore, 'users', userId, 'workoutTemplates', id), cleanPayload(body));
  }
  batch.set(
    doc(firestore, 'users', userId, 'profile', 'settings'),
    cleanPayload({ seeded: true, updatedAt: now }),
    { merge: true },
  );

  await batch.commit();
}

// --- Training Plans ---
export async function upsertTrainingPlan(
  userId: string,
  plan: TrainingPlan,
  isNew = false,
): Promise<void> {
  const now = new Date().toISOString();
  const { id, createdAt, ...rest } = plan;
  const payload = cleanPayload({
    ...rest,
    ...(isNew ? { createdAt: createdAt || now } : {}),
    updatedAt: now,
  });
  await setDoc(userDoc(userId, 'trainingPlans', id), payload, { merge: !isNew });
}

export async function deleteTrainingPlan(userId: string, id: string): Promise<void> {
  await deleteDoc(userDoc(userId, 'trainingPlans', id));
}

// --- Phases ---
export async function upsertPhase(userId: string, phase: Phase, isNew = false): Promise<void> {
  const now = new Date().toISOString();
  const { id, createdAt, ...rest } = phase;
  const payload = cleanPayload({
    ...rest,
    ...(isNew ? { createdAt: createdAt || now } : {}),
    updatedAt: now,
  });
  await setDoc(userDoc(userId, 'phases', id), payload, { merge: !isNew });
}

export async function deletePhase(userId: string, id: string): Promise<void> {
  await deleteDoc(userDoc(userId, 'phases', id));
}

// --- Habits ---
export async function upsertHabit(userId: string, habit: Habit, isNew = false): Promise<void> {
  const now = new Date().toISOString();
  const { id, createdAt, ...rest } = habit;
  const payload = cleanPayload({
    ...rest,
    ...(isNew ? { createdAt: createdAt || now } : {}),
    updatedAt: now,
  });
  await setDoc(userDoc(userId, 'habits', id), payload, { merge: !isNew });
}

export async function deleteHabit(userId: string, id: string): Promise<void> {
  await deleteDoc(userDoc(userId, 'habits', id));
}

// --- Daily Logs ---
export async function saveDailyLog(userId: string, log: DailyLog): Promise<void> {
  const now = new Date().toISOString();
  const payload = cleanPayload({
    date: log.date,
    completedHabitIds: log.completedHabitIds,
    completedWorkoutTemplateIds: log.completedWorkoutTemplateIds ?? [],
    notes: log.notes ?? '',
    updatedAt: now,
  });
  await setDoc(userDoc(userId, 'dailyLogs', log.date), payload, { merge: true });
}

// --- Day Status ---
export async function saveDayStatus(
  userId: string,
  date: string,
  status: DayStatusType,
  note?: string,
): Promise<void> {
  const now = new Date().toISOString();
  const payload = cleanPayload({
    date,
    status,
    note: note ?? '',
    updatedAt: now,
  });
  await setDoc(userDoc(userId, 'dayStatus', date), payload, { merge: true });
}

// --- Workout Templates ---
export async function upsertWorkoutTemplate(
  userId: string,
  tpl: WorkoutTemplate,
  isNew = false,
): Promise<void> {
  const now = new Date().toISOString();
  const { id, createdAt, ...rest } = tpl;
  const payload = cleanPayload({
    ...rest,
    ...(isNew ? { createdAt: createdAt || now } : {}),
    updatedAt: now,
  });
  await setDoc(userDoc(userId, 'workoutTemplates', id), payload, { merge: !isNew });
}

export async function deleteWorkoutTemplate(userId: string, id: string): Promise<void> {
  await deleteDoc(userDoc(userId, 'workoutTemplates', id));
}

// --- Workout Sessions ---
export async function upsertWorkoutSession(
  userId: string,
  session: WorkoutSession,
  isNew = false,
): Promise<void> {
  const now = new Date().toISOString();
  const { id, createdAt, ...rest } = session;
  const payload = cleanPayload({
    ...rest,
    ...(isNew ? { createdAt: createdAt || now } : {}),
    updatedAt: now,
  });
  await setDoc(userDoc(userId, 'workoutSessions', id), payload, { merge: !isNew });
}

export async function deleteWorkoutSession(userId: string, id: string): Promise<void> {
  await deleteDoc(userDoc(userId, 'workoutSessions', id));
}

// --- Chunked Batch Write Helper (≤ 500 ops/batch, we use 400 for safety) ---
export interface BatchOp {
  type: 'set' | 'delete';
  col:
    | 'profile'
    | 'trainingPlans'
    | 'phases'
    | 'habits'
    | 'dailyLogs'
    | 'dayStatus'
    | 'workoutTemplates'
    | 'workoutSessions';
  id: string;
  data?: Record<string, unknown>;
  merge?: boolean;
}

export async function executeChunkedBatch(
  userId: string,
  ops: BatchOp[],
  onProgress?: (completed: number, total: number) => void,
): Promise<void> {
  const firestore = requireDb();
  const CHUNK_SIZE = 400;
  let completed = 0;

  for (let i = 0; i < ops.length; i += CHUNK_SIZE) {
    const chunk = ops.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(firestore);
    for (const op of chunk) {
      const ref = doc(firestore, 'users', userId, op.col, op.id);
      if (op.type === 'delete') {
        batch.delete(ref);
      } else if (op.data) {
        batch.set(ref, cleanPayload(op.data), { merge: op.merge ?? false });
      }
    }
    await batch.commit();
    completed += chunk.length;
    onProgress?.(completed, ops.length);
  }
}

// --- Full Backup Restore (JSON) ---
export async function restoreBackupData(
  userId: string,
  backup: AppBackupData,
  mode: 'merge' | 'replace',
  existing: {
    phases: Phase[];
    habits: Habit[];
    dailyLogs: DailyLog[];
    dayStatus: DayStatus[];
    workoutTemplates: WorkoutTemplate[];
    workoutSessions: WorkoutSession[];
  },
  onProgress?: (completed: number, total: number) => void,
): Promise<number> {
  const now = new Date().toISOString();
  const ops: BatchOp[] = [];

  if (mode === 'replace') {
    for (const x of existing.phases) ops.push({ type: 'delete', col: 'phases', id: x.id });
    for (const x of existing.habits) ops.push({ type: 'delete', col: 'habits', id: x.id });
    for (const x of existing.dailyLogs) ops.push({ type: 'delete', col: 'dailyLogs', id: x.date });
    for (const x of existing.dayStatus) ops.push({ type: 'delete', col: 'dayStatus', id: x.date });
    for (const x of existing.workoutTemplates)
      ops.push({ type: 'delete', col: 'workoutTemplates', id: x.id });
    for (const x of existing.workoutSessions)
      ops.push({ type: 'delete', col: 'workoutSessions', id: x.id });
  }

  for (const p of backup.phases ?? []) {
    const { id, ...body } = p;
    ops.push({
      type: 'set',
      col: 'phases',
      id,
      data: { ...body, createdAt: body.createdAt || now, updatedAt: body.updatedAt || now },
      merge: mode === 'merge',
    });
  }
  for (const h of backup.habits ?? []) {
    const { id, ...body } = h;
    ops.push({
      type: 'set',
      col: 'habits',
      id,
      data: { ...body, createdAt: body.createdAt || now, updatedAt: body.updatedAt || now },
      merge: mode === 'merge',
    });
  }
  for (const l of backup.dailyLogs ?? []) {
    ops.push({
      type: 'set',
      col: 'dailyLogs',
      id: l.date,
      data: {
        date: l.date,
        completedHabitIds: l.completedHabitIds ?? [],
        completedWorkoutTemplateIds: l.completedWorkoutTemplateIds ?? [],
        notes: l.notes ?? '',
        updatedAt: l.updatedAt || now,
      },
      merge: mode === 'merge',
    });
  }
  for (const s of backup.dayStatus ?? []) {
    ops.push({
      type: 'set',
      col: 'dayStatus',
      id: s.date,
      data: {
        date: s.date,
        status: s.status ?? 'normal',
        note: s.note ?? '',
        updatedAt: s.updatedAt || now,
      },
      merge: mode === 'merge',
    });
  }
  for (const t of backup.workoutTemplates ?? []) {
    const { id, ...body } = t;
    ops.push({
      type: 'set',
      col: 'workoutTemplates',
      id,
      data: { ...body, createdAt: body.createdAt || now, updatedAt: body.updatedAt || now },
      merge: mode === 'merge',
    });
  }
  for (const w of backup.workoutSessions ?? []) {
    const { id, ...body } = w;
    ops.push({
      type: 'set',
      col: 'workoutSessions',
      id,
      data: { ...body, createdAt: body.createdAt || now, updatedAt: body.updatedAt || now },
      merge: mode === 'merge',
    });
  }

  await executeChunkedBatch(userId, ops, onProgress);
  return ops.length;
}
