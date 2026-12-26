import { executeChunkedBatch, type BatchOp } from '../repository';
import type {
  DailyLog,
  DayStatus,
  DayStatusType,
  DuplicateStrategy,
  Habit,
  ImportSummary,
  ImportTargetType,
  Phase,
  WorkoutKind,
  WorkoutSession,
} from '../../types/models';
import { parseFlexibleDate, slugId, todayKey } from '../../utils/dates';

export interface RowValidationError {
  rowNumber: number; // 1-based data row (excluding header)
  reason: string;
}

export interface ValidationPreviewResult {
  validRows: Record<string, unknown>[];
  invalidRows: RowValidationError[];
}

function getVal(row: Record<string, unknown>, mapping: Record<string, string>, field: string): unknown {
  const header = mapping[field];
  if (!header) return undefined;
  return row[header];
}

function parseDaysList(raw: unknown): number[] {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s || s === 'daily' || s === 'all' || s === 'every day') return [0, 1, 2, 3, 4, 5, 6];
  const map: Record<string, number> = {
    sun: 0, sunday: 0, '0': 0,
    mon: 1, monday: 1, '1': 1,
    tue: 2, tues: 2, tuesday: 2, '2': 2,
    wed: 3, wednesday: 3, '3': 3,
    thu: 4, thur: 4, thurs: 4, thursday: 4, '4': 4,
    fri: 5, friday: 5, '5': 5,
    sat: 6, saturday: 6, '6': 6,
  };
  const found = new Set<number>();
  for (const part of s.split(/[,;/|\s]+/)) {
    if (part in map) found.add(map[part]);
  }
  return found.size > 0 ? Array.from(found).sort((a, b) => a - b) : [0, 1, 2, 3, 4, 5, 6];
}

function parseBool(raw: unknown): boolean {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return true;
  return ['yes', 'y', 'true', '1', 'done', 'checked', 'x', 'complete', 'completed'].includes(s);
}

function parseNum(raw: unknown): number | null {
  if (raw === null || raw === undefined || String(raw).trim() === '') return null;
  const n = Number(String(raw).replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

function parseWorkoutKind(raw: unknown, hasRideFields: boolean, hasStrengthFields: boolean): WorkoutKind {
  const s = String(raw ?? '').trim().toLowerCase();
  if (s.includes('cycl') || s.includes('ride') || s.includes('bike') || s.includes('z2') || s.includes('zone')) {
    return 'cycling';
  }
  if (s.includes('mob') || s.includes('stretch') || s.includes('yoga') || s.includes('flow')) {
    return 'mobility';
  }
  if (s.includes('str') || s.includes('lift') || s.includes('gym') || s.includes('core')) {
    return 'strength';
  }
  if (hasRideFields && !hasStrengthFields) return 'cycling';
  if (hasStrengthFields) return 'strength';
  return 'cycling';
}

function parseDayStatus(raw: unknown): DayStatusType | null {
  const s = String(raw ?? '').trim().toLowerCase();
  if (!s) return null;
  if (s.includes('travel') || s.includes('trip') || s.includes('flight')) return 'travel';
  if (s.includes('rest') || s.includes('off') || s.includes('recover')) return 'rest';
  if (s.includes('event') || s.includes('race') || s.includes('long')) return 'event';
  if (s.includes('normal') || s.includes('train')) return 'normal';
  return null;
}

export function validateRows(
  target: ImportTargetType,
  rows: Record<string, unknown>[],
  mapping: Record<string, string>,
  preferDMY: boolean,
): ValidationPreviewResult {
  const validRows: Record<string, unknown>[] = [];
  const invalidRows: RowValidationError[] = [];

  rows.forEach((row, idx) => {
    const rowNumber = idx + 1;
    if (target === 'habits') {
      const title = String(getVal(row, mapping, 'title') ?? '').trim();
      if (!title) {
        invalidRows.push({ rowNumber, reason: 'Missing habit title' });
        return;
      }
      const startRaw = getVal(row, mapping, 'startDate');
      if (startRaw !== undefined && String(startRaw).trim() !== '' && !parseFlexibleDate(startRaw, preferDMY)) {
        invalidRows.push({ rowNumber, reason: `Invalid start date: "${String(startRaw)}"` });
        return;
      }
      validRows.push(row);
    } else if (target === 'workouts') {
      const dateRaw = getVal(row, mapping, 'date');
      const date = parseFlexibleDate(dateRaw, preferDMY);
      if (!date) {
        invalidRows.push({ rowNumber, reason: `Invalid or missing date: "${String(dateRaw ?? '')}"` });
        return;
      }
      const rpeRaw = getVal(row, mapping, 'rpe');
      if (rpeRaw !== undefined && String(rpeRaw).trim() !== '') {
        const rpe = parseNum(rpeRaw);
        if (rpe === null || rpe < 1 || rpe > 10) {
          invalidRows.push({ rowNumber, reason: `RPE must be 1–10 (got "${String(rpeRaw)}")` });
          return;
        }
      }
      validRows.push(row);
    } else if (target === 'checkins') {
      const dateRaw = getVal(row, mapping, 'date');
      const date = parseFlexibleDate(dateRaw, preferDMY);
      if (!date) {
        invalidRows.push({ rowNumber, reason: `Invalid or missing date: "${String(dateRaw ?? '')}"` });
        return;
      }
      const habitTitle = String(getVal(row, mapping, 'habit') ?? '').trim();
      if (!habitTitle) {
        invalidRows.push({ rowNumber, reason: 'Missing habit name' });
        return;
      }
      validRows.push(row);
    }
  });

  return { validRows, invalidRows };
}

export async function runGuidedImport(params: {
  userId: string;
  target: ImportTargetType;
  validRows: Record<string, unknown>[];
  invalidCount: number;
  mapping: Record<string, string>;
  duplicateStrategy: DuplicateStrategy;
  preferDMY: boolean;
  existingPhases: Phase[];
  existingHabits: Habit[];
  existingDailyLogs: DailyLog[];
  existingDayStatus: DayStatus[];
  existingWorkouts: WorkoutSession[];
  onProgress?: (done: number, total: number) => void;
}): Promise<ImportSummary> {
  const {
    userId,
    target,
    validRows,
    invalidCount,
    mapping,
    duplicateStrategy,
    preferDMY,
    existingPhases,
    existingHabits,
    existingDailyLogs,
    existingWorkouts,
    onProgress,
  } = params;

  const now = new Date().toISOString();
  const ops: BatchOp[] = [];
  let imported = 0;
  let updated = 0;
  let skipped = 0;

  const phaseByName = new Map<string, Phase>();
  for (const p of existingPhases) phaseByName.set(p.name.trim().toLowerCase(), p);
  let nextPhaseOrder = existingPhases.reduce((max, p) => Math.max(max, p.order), 0) + 1;

  const habitByTitle = new Map<string, Habit>();
  for (const h of existingHabits) habitByTitle.set(h.title.trim().toLowerCase(), h);
  let nextHabitOrder = existingHabits.reduce((max, h) => Math.max(max, h.order), 0) + 1;

  if (target === 'habits') {
    for (const row of validRows) {
      const title = String(getVal(row, mapping, 'title') ?? '').trim();
      const phaseName = String(getVal(row, mapping, 'phase') ?? '').trim();
      const category = String(getVal(row, mapping, 'category') ?? '').trim();
      const startDate = parseFlexibleDate(getVal(row, mapping, 'startDate'), preferDMY) ?? todayKey();
      const daysRaw = getVal(row, mapping, 'days');
      const targetDays = daysRaw !== undefined && String(daysRaw).trim() !== '' ? parseDaysList(daysRaw) : [0, 1, 2, 3, 4, 5, 6];
      const notes = String(getVal(row, mapping, 'notes') ?? '').trim();

      let phaseId: string | null = null;
      if (phaseName) {
        const key = phaseName.toLowerCase();
        const foundPhase = phaseByName.get(key);
        if (foundPhase) {
          phaseId = foundPhase.id;
        } else {
          const newPhase: Phase = {
            id: slugId('phase'),
            name: phaseName,
            order: nextPhaseOrder++,
            startDate,
            archived: false,
            createdAt: now,
            updatedAt: now,
          };
          phaseByName.set(key, newPhase);
          ops.push({
            type: 'set',
            col: 'phases',
            id: newPhase.id,
            data: {
              name: newPhase.name,
              order: newPhase.order,
              startDate: newPhase.startDate,
              archived: false,
              createdAt: now,
              updatedAt: now,
            },
          });
          phaseId = newPhase.id;
        }
      }

      const existing = habitByTitle.get(title.toLowerCase());
      if (existing && duplicateStrategy === 'skip') {
        skipped++;
        continue;
      }
      if (existing && duplicateStrategy === 'overwrite') {
        ops.push({
          type: 'set',
          col: 'habits',
          id: existing.id,
          data: {
            title,
            phaseId: phaseId ?? existing.phaseId ?? null,
            category: category || existing.category || '',
            targetDays,
            order: existing.order,
            archived: false,
            notes: notes || existing.notes || '',
            updatedAt: now,
          },
          merge: true,
        });
        updated++;
      } else {
        const id = slugId('habit');
        const habit: Habit = {
          id,
          title,
          phaseId,
          category,
          targetDays,
          order: nextHabitOrder++,
          archived: false,
          notes,
          createdAt: now,
          updatedAt: now,
        };
        habitByTitle.set(title.toLowerCase(), habit);
        ops.push({
          type: 'set',
          col: 'habits',
          id,
          data: {
            title: habit.title,
            phaseId: habit.phaseId,
            category: habit.category,
            targetDays: habit.targetDays,
            order: habit.order,
            archived: false,
            notes: habit.notes,
            createdAt: now,
            updatedAt: now,
          },
        });
        imported++;
      }
    }
  } else if (target === 'workouts') {
    const existingByKey = new Map<string, WorkoutSession>();
    for (const w of existingWorkouts) {
      existingByKey.set(`${w.date}|${w.title.trim().toLowerCase()}|${w.kind}`, w);
    }

    for (const row of validRows) {
      const date = parseFlexibleDate(getVal(row, mapping, 'date'), preferDMY)!;
      const distanceKm = parseNum(getVal(row, mapping, 'distanceKm'));
      const avgHr = parseNum(getVal(row, mapping, 'avgHr'));
      const rideType = String(getVal(row, mapping, 'rideType') ?? '').trim() || null;
      const sets = parseNum(getVal(row, mapping, 'sets'));
      const reps = String(getVal(row, mapping, 'reps') ?? '').trim();
      const load = String(getVal(row, mapping, 'load') ?? '').trim();
      const kind = parseWorkoutKind(
        getVal(row, mapping, 'kind'),
        Boolean(distanceKm || avgHr || rideType),
        Boolean(sets || reps || load),
      );
      const rawTitle = String(getVal(row, mapping, 'title') ?? '').trim();
      const title = rawTitle || (kind === 'cycling' ? 'Cycling Session' : kind === 'mobility' ? 'Mobility Flow' : 'Strength Session');
      const durationMin = parseNum(getVal(row, mapping, 'durationMin'));
      const hrZone = String(getVal(row, mapping, 'hrZone') ?? '').trim() || null;
      const rpeRaw = parseNum(getVal(row, mapping, 'rpe'));
      const rpe = rpeRaw !== null ? Math.min(10, Math.max(1, rpeRaw)) : null;
      const notes = String(getVal(row, mapping, 'notes') ?? '').trim();
      const exercises =
        sets || reps || load
          ? [{ name: title, sets: sets ?? 1, reps: reps || '1', load: load || '', completed: true }]
          : [];

      const dedupeKey = `${date}|${title.toLowerCase()}|${kind}`;
      const existing = existingByKey.get(dedupeKey);

      if (existing && duplicateStrategy === 'skip') {
        skipped++;
        continue;
      }

      if (existing && duplicateStrategy === 'overwrite') {
        ops.push({
          type: 'set',
          col: 'workoutSessions',
          id: existing.id,
          data: {
            date,
            kind,
            title,
            durationMin,
            distanceKm,
            avgHr,
            hrZone,
            rpe,
            rideType,
            exercises,
            notes,
            updatedAt: now,
          },
          merge: true,
        });
        updated++;
      } else {
        const id = slugId('ws');
        ops.push({
          type: 'set',
          col: 'workoutSessions',
          id,
          data: {
            date,
            templateId: null,
            kind,
            title,
            durationMin,
            distanceKm,
            avgHr,
            hrZone,
            rpe,
            rideType,
            exercises,
            notes,
            createdAt: now,
            updatedAt: now,
          },
        });
        imported++;
      }
    }
  } else if (target === 'checkins') {
    const logMap = new Map<string, DailyLog>();
    for (const l of existingDailyLogs) {
      logMap.set(l.date, {
        ...l,
        completedHabitIds: [...(l.completedHabitIds ?? [])],
        completedWorkoutTemplateIds: [...(l.completedWorkoutTemplateIds ?? [])],
      });
    }
    const dirtyDates = new Set<string>();
    const statusUpdates = new Map<string, DayStatusType>();

    for (const row of validRows) {
      const date = parseFlexibleDate(getVal(row, mapping, 'date'), preferDMY)!;
      const habitTitle = String(getVal(row, mapping, 'habit') ?? '').trim();
      const done = parseBool(getVal(row, mapping, 'completed'));
      const notes = String(getVal(row, mapping, 'notes') ?? '').trim();
      const daySt = parseDayStatus(getVal(row, mapping, 'dayStatus'));

      if (daySt) statusUpdates.set(date, daySt);

      // Ensure habit exists (auto-create if missing)
      let habit = habitByTitle.get(habitTitle.toLowerCase());
      if (!habit) {
        const id = slugId('habit');
        habit = {
          id,
          title: habitTitle,
          order: nextHabitOrder++,
          archived: false,
          targetDays: [0, 1, 2, 3, 4, 5, 6],
          createdAt: now,
          updatedAt: now,
        };
        habitByTitle.set(habitTitle.toLowerCase(), habit);
        ops.push({
          type: 'set',
          col: 'habits',
          id,
          data: {
            title: habit.title,
            targetDays: habit.targetDays,
            order: habit.order,
            archived: false,
            createdAt: now,
            updatedAt: now,
          },
        });
      }

      let log = logMap.get(date);
      if (!log) {
        log = {
          date,
          completedHabitIds: [],
          completedWorkoutTemplateIds: [],
          notes: '',
          updatedAt: now,
        };
        logMap.set(date, log);
      }

      const alreadyDone = log.completedHabitIds.includes(habit.id);
      if (alreadyDone && duplicateStrategy === 'skip' && done) {
        skipped++;
        continue;
      }

      if (done && !alreadyDone) {
        log.completedHabitIds.push(habit.id);
        imported++;
      } else if (!done && alreadyDone && duplicateStrategy !== 'skip') {
        log.completedHabitIds = log.completedHabitIds.filter((x) => x !== habit!.id);
        updated++;
      } else if (alreadyDone && duplicateStrategy === 'overwrite') {
        updated++;
      } else {
        skipped++;
      }

      if (notes && (!log.notes || duplicateStrategy === 'overwrite')) {
        log.notes = notes;
      }
      dirtyDates.add(date);
    }

    for (const date of dirtyDates) {
      const log = logMap.get(date)!;
      ops.push({
        type: 'set',
        col: 'dailyLogs',
        id: date,
        data: {
          date,
          completedHabitIds: log.completedHabitIds,
          completedWorkoutTemplateIds: log.completedWorkoutTemplateIds ?? [],
          notes: log.notes ?? '',
          updatedAt: now,
        },
        merge: true,
      });
    }
    for (const [date, st] of statusUpdates.entries()) {
      ops.push({
        type: 'set',
        col: 'dayStatus',
        id: date,
        data: { date, status: st, updatedAt: now },
        merge: true,
      });
    }
  }

  if (ops.length > 0) {
    await executeChunkedBatch(userId, ops, onProgress);
  }

  return { imported, updated, skipped, errors: invalidCount };
}
