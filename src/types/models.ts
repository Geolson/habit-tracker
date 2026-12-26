export type ThemeMode = 'light' | 'dark';
export type ViewMode = 'simple' | 'detailed';
export type DayStatusType = 'normal' | 'travel' | 'rest' | 'event';
export type WorkoutKind = 'cycling' | 'strength' | 'mobility';
export type SyncState = 'synced' | 'syncing' | 'offline';
export type DuplicateStrategy = 'skip' | 'overwrite' | 'new';
export type ImportTargetType = 'habits' | 'workouts' | 'checkins';

export interface ZoneDefinition {
  id: string;
  label: string; // e.g. Z1, Z2, SS, Z3
  name: string; // e.g. Recovery, Endurance
  min: number; // bpm (HR) or watts (Power)
  max: number;
  color: string; // hex color
  description?: string;
}

export interface TrainingPlan {
  id: string;
  name: string;
  description?: string;
  startDate?: string | null;
  endDate?: string | null;
  order: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  displayName: string;
  email: string;
  theme: ThemeMode;
  viewMode: ViewMode;
  seeded: boolean;
  activePlanId?: string | null;
  maxHr?: number | null;
  restingHr?: number | null;
  ftpWatts?: number | null;
  hrZones?: ZoneDefinition[] | null;
  powerZones?: ZoneDefinition[] | null;
  createdAt: string;
  updatedAt: string;
}

export interface Phase {
  id: string;
  planId?: string | null;
  name: string;
  order: number;
  startDate: string; // YYYY-MM-DD
  endDate?: string | null;
  focusZone?: string | null;
  description?: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Habit {
  id: string;
  planId?: string | null;
  title: string;
  phaseId?: string | null;
  category?: string;
  /** 0=Sun, 1=Mon, ..., 6=Sat. Empty or undefined means every day. */
  targetDays?: number[];
  order: number;
  archived: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DailyLog {
  date: string; // YYYY-MM-DD (also doc ID)
  completedHabitIds: string[];
  completedWorkoutTemplateIds?: string[];
  notes?: string;
  updatedAt: string;
}

export interface DayStatus {
  date: string; // YYYY-MM-DD (also doc ID)
  status: DayStatusType;
  note?: string;
  updatedAt: string;
}

export interface ExerciseItem {
  name: string;
  sets: number | null;
  reps: string;
  load?: string | null;
  completed?: boolean;
}

export interface WorkoutTemplate {
  id: string;
  planId?: string | null;
  title: string;
  kind: WorkoutKind;
  phaseId?: string | null;
  defaultDurationMin?: number | null;
  defaultRideType?: string | null;
  targetZone?: string | null;
  /** 0=Sun..6=Sat */
  scheduledDays?: number[];
  exercises?: ExerciseItem[];
  order: number;
  archived: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkoutSession {
  id: string;
  date: string; // YYYY-MM-DD
  templateId?: string | null;
  kind: WorkoutKind;
  title: string;
  durationMin?: number | null;
  distanceKm?: number | null;
  avgHr?: number | null;
  avgCadence?: number | null;
  avgPower?: number | null;
  avgSpeedKmh?: number | null;
  totalAscentM?: number | null;
  hrZone?: string | null;
  rpe?: number | null; // 1-10
  rideType?: string | null;
  sourceFile?: string | null;
  exercises?: ExerciseItem[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppBackupData {
  version: number;
  exportedAt: string;
  profile?: Partial<UserProfile>;
  trainingPlans?: TrainingPlan[];
  phases: Phase[];
  habits: Habit[];
  dailyLogs: DailyLog[];
  dayStatus: DayStatus[];
  workoutTemplates: WorkoutTemplate[];
  workoutSessions: WorkoutSession[];
}

export interface ImportSummary {
  imported: number;
  updated: number;
  skipped: number;
  errors: number;
}
