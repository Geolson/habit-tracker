import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as fbSignOut,
  updateProfile as fbUpdateProfile,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, isFirebaseConfigured } from '../services/firebase';
import { clearCalendarToken } from '../services/calendarSync';
import {
  deleteHabit as repoDeleteHabit,
  deletePhase as repoDeletePhase,
  deleteTrainingPlan as repoDeleteTrainingPlan,
  deleteWorkoutSession as repoDeleteWorkoutSession,
  deleteWorkoutTemplate as repoDeleteWorkoutTemplate,
  ensureInitialProfile,
  restoreBackupData,
  saveDailyLog,
  saveDayStatus,
  saveProfile,
  seedSamplePhase1 as repoSeedSample,
  subscribeCollection,
  subscribeProfile,
  upsertHabit as repoUpsertHabit,
  upsertPhase as repoUpsertPhase,
  upsertTrainingPlan as repoUpsertTrainingPlan,
  upsertWorkoutSession as repoUpsertWorkoutSession,
  upsertWorkoutTemplate as repoUpsertWorkoutTemplate,
} from '../services/repository';
import type {
  AppBackupData,
  DailyLog,
  DayStatus,
  DayStatusType,
  Habit,
  Phase,
  SyncState,
  ThemeMode,
  TrainingPlan,
  UserProfile,
  ViewMode,
  WorkoutSession,
  WorkoutTemplate,
  ZoneDefinition,
} from '../types/models';
import { buildSamplePhase1Seed } from '../utils/sampleSeed';
import { addDays, slugId, todayKey } from '../utils/dates';
import {
  buildDefaultHrZones,
  buildDefaultPowerZones,
  DEFAULT_FTP_WATTS,
  DEFAULT_MAX_HR,
} from '../utils/zones';

interface AppDataContextValue {
  isFirebaseConfigured: boolean;
  demoMode: boolean;
  enterDemoMode: () => void;
  exitDemoMode: () => void;

  user: User | null;
  authLoading: boolean;
  userId: string;
  userEmail: string;
  userDisplayName: string;

  profile: UserProfile | null;
  theme: ThemeMode;
  viewMode: ViewMode;
  syncState: SyncState;
  dataLoaded: boolean;
  sessionTimeoutMin: number;
  setSessionTimeoutMin: (mins: number) => void;
  sessionTimedOut: boolean;
  clearSessionTimedOut: () => void;

  trainingPlans: TrainingPlan[];
  activePlanId: string | null;
  hrZones: ZoneDefinition[];
  powerZones: ZoneDefinition[];
  maxHr: number;
  restingHr: number | null;
  ftpWatts: number;

  phases: Phase[];
  habits: Habit[];
  dailyLogs: DailyLog[];
  dailyLogsMap: Record<string, DailyLog>;
  dayStatusList: DayStatus[];
  dayStatusMap: Record<string, DayStatus>;
  workoutTemplates: WorkoutTemplate[];
  workoutSessions: WorkoutSession[];

  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (name: string, email: string, password: string) => Promise<void>;
  signInGoogle: () => Promise<void>;
  signOut: () => Promise<void>;

  setTheme: (mode: ThemeMode) => Promise<void>;
  setViewMode: (mode: ViewMode) => Promise<void>;
  updateProfileSettings: (partial: Partial<UserProfile>) => Promise<void>;
  seedSamplePhase1: () => Promise<void>;

  saveTrainingPlan: (plan: TrainingPlan, isNew?: boolean) => Promise<void>;
  deleteTrainingPlan: (id: string) => Promise<void>;

  toggleHabitForDate: (date: string, habitId: string) => Promise<void>;
  toggleWorkoutTemplateForDate: (date: string, templateId: string) => Promise<void>;
  updateDailyNote: (date: string, note: string) => Promise<void>;
  updateDayStatus: (date: string, status: DayStatusType, note?: string) => Promise<void>;

  savePhase: (phase: Phase, isNew?: boolean) => Promise<void>;
  deletePhase: (id: string) => Promise<void>;
  saveHabit: (habit: Habit, isNew?: boolean) => Promise<void>;
  deleteHabit: (id: string) => Promise<void>;
  saveWorkoutTemplate: (tpl: WorkoutTemplate, isNew?: boolean) => Promise<void>;
  deleteWorkoutTemplate: (id: string) => Promise<void>;
  saveWorkoutSession: (session: WorkoutSession, isNew?: boolean) => Promise<void>;
  deleteWorkoutSession: (id: string) => Promise<void>;

  restoreBackup: (
    backup: AppBackupData,
    mode: 'merge' | 'replace',
    onProgress?: (done: number, total: number) => void,
  ) => Promise<number>;
  getBackupSnapshot: () => AppBackupData;
}

const AppDataContext = createContext<AppDataContextValue | null>(null);

function makeDemoInitialData() {
  const seed = buildSamplePhase1Seed();
  const today = todayKey();
  const now = new Date().toISOString();
  const dailyLogs: DailyLog[] = [
    { date: addDays(today, -6), completedHabitIds: ['habit_hydrate', 'habit_mobility', 'habit_sleep'], updatedAt: now },
    { date: addDays(today, -5), completedHabitIds: ['habit_hydrate', 'habit_sleep', 'habit_walk'], updatedAt: now },
    { date: addDays(today, -4), completedHabitIds: ['habit_hydrate', 'habit_mobility', 'habit_sleep'], updatedAt: now },
    { date: addDays(today, -3), completedHabitIds: ['habit_hydrate', 'habit_sleep'], updatedAt: now },
    { date: addDays(today, -2), completedHabitIds: ['habit_hydrate', 'habit_mobility', 'habit_sleep', 'habit_walk'], updatedAt: now },
    { date: addDays(today, -1), completedHabitIds: ['habit_hydrate', 'habit_mobility', 'habit_sleep'], updatedAt: now },
  ];
  const dayStatusList: DayStatus[] = [
    { date: addDays(today, -3), status: 'travel', note: 'Work trip', updatedAt: now },
  ];
  const workoutSessions: WorkoutSession[] = [
    {
      id: 'ws_demo_1',
      date: addDays(today, -5),
      templateId: 'tpl_zone2_ride',
      kind: 'cycling',
      title: 'Easy Zone 2 Ride',
      durationMin: 48,
      distanceKm: 21.4,
      avgHr: 132,
      hrZone: 'Z2',
      rpe: 5,
      rideType: 'Zone 2 Endurance',
      notes: 'Steady legs, calm morning.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'ws_demo_2',
      date: addDays(today, -2),
      templateId: 'tpl_strength_base',
      kind: 'strength',
      title: 'Foundation Strength A',
      durationMin: 36,
      rpe: 6,
      exercises: [
        { name: 'Goblet Squat', sets: 3, reps: '10', load: '16 kg', completed: true },
        { name: 'Romanian Deadlift', sets: 3, reps: '10', load: '24 kg', completed: true },
        { name: 'Push-Ups', sets: 3, reps: '12', load: 'BW', completed: true },
      ],
      notes: 'Clean form throughout.',
      createdAt: now,
      updatedAt: now,
    },
  ];
  return { ...seed, dailyLogs, dayStatusList, workoutSessions };
}

export function AppDataProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(isFirebaseConfigured);
  const [demoMode, setDemoMode] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [trainingPlans, setTrainingPlans] = useState<TrainingPlan[]>([]);
  const [phases, setPhases] = useState<Phase[]>([]);
  const [habits, setHabits] = useState<Habit[]>([]);
  const [dailyLogs, setDailyLogs] = useState<DailyLog[]>([]);
  const [dayStatusList, setDayStatusList] = useState<DayStatus[]>([]);
  const [workoutTemplates, setWorkoutTemplates] = useState<WorkoutTemplate[]>([]);
  const [workoutSessions, setWorkoutSessions] = useState<WorkoutSession[]>([]);

  const [localTheme, setLocalTheme] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('cadence_theme');
    return saved === 'dark' ? 'dark' : 'light';
  });
  const [localViewMode, setLocalViewMode] = useState<ViewMode>(() => {
    const saved = localStorage.getItem('cadence_view_mode');
    return saved === 'detailed' ? 'detailed' : 'simple';
  });

  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [pendingWrites, setPendingWrites] = useState(false);
  const [dataLoaded, setDataLoaded] = useState(false);
  const [sessionTimeoutMin, setSessionTimeoutMinState] = useState<number>(() => {
    const saved = Number(localStorage.getItem('cadence_session_timeout_min'));
    return Number.isFinite(saved) && saved >= 0 ? saved : 30;
  });
  const [sessionTimedOut, setSessionTimedOut] = useState(false);

  const setSessionTimeoutMin = useCallback((mins: number) => {
    setSessionTimeoutMinState(mins);
    localStorage.setItem('cadence_session_timeout_min', String(mins));
    localStorage.setItem('cadence_last_activity', String(Date.now()));
  }, []);

  const clearSessionTimedOut = useCallback(() => setSessionTimedOut(false), []);

  // Track browser connectivity
  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Helper: refresh service worker & wipe sensitive transient caches on auth transitions
  const refreshBrowserCache = useCallback(async () => {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update().catch(() => undefined)));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        // Drop any old non-workbox runtime caches so fresh data/assets load cleanly
        await Promise.all(
          keys
            .filter((k) => !k.startsWith('workbox-precache-v2-'))
            .map((k) => caches.delete(k).catch(() => false)),
        );
      }
    } catch {
      // non-fatal
    }
  }, []);

  const clearInMemoryUserState = useCallback(() => {
    clearCalendarToken();
    setProfile(null);
    setTrainingPlans([]);
    setPhases([]);
    setHabits([]);
    setDailyLogs([]);
    setDayStatusList([]);
    setWorkoutTemplates([]);
    setWorkoutSessions([]);
    setDataLoaded(false);
  }, []);

  // Auth listener (strict isolation + auto cache refresh on login/account switch)
  useEffect(() => {
    if (!auth) {
      setAuthLoading(false);
      return;
    }
    let lastUid: string | null = null;
    return onAuthStateChanged(auth, (fbUser) => {
      const nextUid = fbUser?.uid ?? null;
      if (lastUid && lastUid !== nextUid) {
        clearInMemoryUserState();
      }
      lastUid = nextUid;
      setUser(fbUser);
      setAuthLoading(false);
      if (!fbUser) {
        clearInMemoryUserState();
      } else {
        void refreshBrowserCache();
      }
    });
  }, [clearInMemoryUserState, refreshBrowserCache]);

  // Gently check for new deployed app versions when returning to the tab
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshBrowserCache();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refreshBrowserCache]);

  // Live Firestore subscriptions
  useEffect(() => {
    if (!user || demoMode || !isFirebaseConfigured) return;

    const uid = user.uid;
    let pendingFlags: Record<string, boolean> = {};
    const updatePending = (key: string, hasPending: boolean) => {
      pendingFlags = { ...pendingFlags, [key]: hasPending };
      setPendingWrites(Object.values(pendingFlags).some(Boolean));
    };

    const loaded = new Set<string>();
    const markLoaded = (key: string) => {
      loaded.add(key);
      if (loaded.size >= 4) setDataLoaded(true);
    };

    const unsubs = [
      subscribeProfile(uid, (p, _fromCache, hasPending) => {
        setProfile(p);
        if (p?.theme) setLocalTheme(p.theme);
        if (p?.viewMode) setLocalViewMode(p.viewMode);
        updatePending('profile', hasPending);
        markLoaded('profile');
      }),
      subscribeCollection<TrainingPlan>(uid, 'trainingPlans', (items, _fc, hasPending) => {
        setTrainingPlans(items.sort((a, b) => a.order - b.order));
        updatePending('trainingPlans', hasPending);
      }),
      subscribeCollection<Phase>(uid, 'phases', (items, _fc, hasPending) => {
        setPhases(items.sort((a, b) => a.order - b.order));
        updatePending('phases', hasPending);
        markLoaded('phases');
      }),
      subscribeCollection<Habit>(uid, 'habits', (items, _fc, hasPending) => {
        setHabits(items.sort((a, b) => a.order - b.order));
        updatePending('habits', hasPending);
        markLoaded('habits');
      }),
      subscribeCollection<DailyLog>(uid, 'dailyLogs', (items, _fc, hasPending) => {
        setDailyLogs(items);
        updatePending('dailyLogs', hasPending);
        markLoaded('dailyLogs');
      }),
      subscribeCollection<DayStatus>(uid, 'dayStatus', (items, _fc, hasPending) => {
        setDayStatusList(items);
        updatePending('dayStatus', hasPending);
      }),
      subscribeCollection<WorkoutTemplate>(uid, 'workoutTemplates', (items, _fc, hasPending) => {
        setWorkoutTemplates(items.sort((a, b) => a.order - b.order));
        updatePending('workoutTemplates', hasPending);
      }),
      subscribeCollection<WorkoutSession>(uid, 'workoutSessions', (items, _fc, hasPending) => {
        setWorkoutSessions(items.sort((a, b) => b.date.localeCompare(a.date)));
        updatePending('workoutSessions', hasPending);
      }),
    ];

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [user, demoMode]);

  // Apply theme class to <html>
  const theme = profile?.theme ?? localTheme;
  const viewMode = profile?.viewMode ?? localViewMode;

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') root.classList.add('dark');
    else root.classList.remove('dark');
    localStorage.setItem('cadence_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('cadence_view_mode', viewMode);
  }, [viewMode]);

  const dailyLogsMap = useMemo(() => {
    const map: Record<string, DailyLog> = {};
    for (const l of dailyLogs) map[l.date] = l;
    return map;
  }, [dailyLogs]);

  const dayStatusMap = useMemo(() => {
    const map: Record<string, DayStatus> = {};
    for (const s of dayStatusList) map[s.date] = s;
    return map;
  }, [dayStatusList]);

  const syncState: SyncState = !isOnline
    ? 'offline'
    : pendingWrites
      ? 'syncing'
      : 'synced';

  const enterDemoMode = useCallback(() => {
    const demo = makeDemoInitialData();
    const now = new Date().toISOString();
    setDemoMode(true);
    setProfile({
      displayName: 'Demo Athlete',
      email: 'demo@local',
      theme: localTheme,
      viewMode: localViewMode,
      seeded: true,
      createdAt: now,
      updatedAt: now,
    });
    setPhases(demo.phases);
    setHabits(demo.habits);
    setWorkoutTemplates(demo.workoutTemplates);
    setDailyLogs(demo.dailyLogs);
    setDayStatusList(demo.dayStatusList);
    setWorkoutSessions(demo.workoutSessions);
    setDataLoaded(true);
  }, [localTheme, localViewMode]);

  const exitDemoMode = useCallback(() => {
    setDemoMode(false);
    setProfile(null);
    setPhases([]);
    setHabits([]);
    setDailyLogs([]);
    setDayStatusList([]);
    setWorkoutTemplates([]);
    setWorkoutSessions([]);
    setDataLoaded(false);
  }, []);

  const signInEmail = useCallback(async (email: string, password: string) => {
    if (!auth) throw new Error('Firebase is not configured.');
    await signInWithEmailAndPassword(auth, email, password);
  }, []);

  const signUpEmail = useCallback(async (name: string, email: string, password: string) => {
    if (!auth) throw new Error('Firebase is not configured.');
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    if (name.trim()) {
      await fbUpdateProfile(cred.user, { displayName: name.trim() });
    }
    await ensureInitialProfile(cred.user.uid, name.trim(), email);
  }, []);

  const signInGoogle = useCallback(async () => {
    if (!auth) throw new Error('Firebase is not configured.');
    const cred = await signInWithPopup(auth, googleProvider);
    await ensureInitialProfile(cred.user.uid, cred.user.displayName ?? '', cred.user.email ?? '');
  }, []);

  const signOut = useCallback(async () => {
    try {
      clearCalendarToken();
      sessionStorage.clear();
      localStorage.removeItem('cadence_last_activity');
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k).catch(() => false)));
      }
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.update().catch(() => undefined)));
      }
    } catch {
      // non-fatal
    }
    clearInMemoryUserState();
    if (demoMode) {
      exitDemoMode();
      return;
    }
    if (auth) await fbSignOut(auth);
  }, [demoMode, exitDemoMode, clearInMemoryUserState]);

  // Inactivity login timeout (checks across tab reloads / phone wakeups via localStorage)
  useEffect(() => {
    if (!user || demoMode || sessionTimeoutMin <= 0) return;

    const ACTIVITY_KEY = 'cadence_last_activity';
    const timeoutMs = sessionTimeoutMin * 60 * 1000;
    let lastWrite = 0;

    const markActive = () => {
      const now = Date.now();
      if (now - lastWrite > 15_000) {
        lastWrite = now;
        try {
          localStorage.setItem(ACTIVITY_KEY, String(now));
        } catch {
          // ignore
        }
      }
    };

    const checkTimeout = () => {
      const raw = Number(localStorage.getItem(ACTIVITY_KEY) || '0');
      if (raw > 0 && Date.now() - raw >= timeoutMs) {
        setSessionTimedOut(true);
        localStorage.removeItem(ACTIVITY_KEY);
        void signOut();
      }
    };

    // Initialize timestamp if missing; otherwise check immediately on mount
    if (!localStorage.getItem(ACTIVITY_KEY)) {
      localStorage.setItem(ACTIVITY_KEY, String(Date.now()));
    } else {
      checkTimeout();
    }

    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;
    events.forEach((ev) => window.addEventListener(ev, markActive, { passive: true }));
    const timer = window.setInterval(checkTimeout, 30_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkTimeout();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, markActive));
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user, demoMode, sessionTimeoutMin, signOut]);

  const setTheme = useCallback(
    async (mode: ThemeMode) => {
      setLocalTheme(mode);
      setProfile((prev) => (prev ? { ...prev, theme: mode } : prev));
      if (user && !demoMode) await saveProfile(user.uid, { theme: mode });
    },
    [user, demoMode],
  );

  const setViewMode = useCallback(
    async (mode: ViewMode) => {
      setLocalViewMode(mode);
      setProfile((prev) => (prev ? { ...prev, viewMode: mode } : prev));
      if (user && !demoMode) await saveProfile(user.uid, { viewMode: mode });
    },
    [user, demoMode],
  );

  const updateProfileSettings = useCallback(
    async (partial: Partial<UserProfile>) => {
      const now = new Date().toISOString();
      setProfile((prev) => ({
        displayName: prev?.displayName ?? (demoMode ? 'Demo Athlete' : user?.displayName ?? 'Athlete'),
        email: prev?.email ?? (demoMode ? 'demo@local' : user?.email ?? ''),
        theme: prev?.theme ?? localTheme,
        viewMode: prev?.viewMode ?? localViewMode,
        seeded: prev?.seeded ?? false,
        createdAt: prev?.createdAt ?? now,
        updatedAt: now,
        ...prev,
        ...partial,
      }));
      if (user && !demoMode) await saveProfile(user.uid, partial);
    },
    [user, demoMode, localTheme, localViewMode],
  );

  const saveTrainingPlan = useCallback(
    async (plan: TrainingPlan, isNew = false) => {
      const id = plan.id || slugId('plan');
      const full = { ...plan, id };
      setTrainingPlans((prev) => {
        const idx = prev.findIndex((p) => p.id === id);
        const list = idx === -1 ? [...prev, full] : prev.map((p) => (p.id === id ? full : p));
        return list.sort((a, b) => a.order - b.order);
      });
      if (user && !demoMode) await repoUpsertTrainingPlan(user.uid, full, isNew);
    },
    [user, demoMode],
  );

  const deleteTrainingPlan = useCallback(
    async (id: string) => {
      setTrainingPlans((prev) => prev.filter((p) => p.id !== id));
      if (user && !demoMode) await repoDeleteTrainingPlan(user.uid, id);
    },
    [user, demoMode],
  );

  const seedSamplePhase1 = useCallback(async () => {
    if (demoMode) {
      const seed = buildSamplePhase1Seed();
      setPhases(seed.phases);
      setHabits(seed.habits);
      setWorkoutTemplates(seed.workoutTemplates);
      setProfile((p) => (p ? { ...p, seeded: true } : p));
      return;
    }
    if (!user) return;
    await repoSeedSample(user.uid);
  }, [user, demoMode]);

  const toggleHabitForDate = useCallback(
    async (date: string, habitId: string) => {
      const now = new Date().toISOString();
      const existing = dailyLogsMap[date] ?? {
        date,
        completedHabitIds: [],
        completedWorkoutTemplateIds: [],
        notes: '',
        updatedAt: now,
      };
      const exists = existing.completedHabitIds.includes(habitId);
      const nextIds = exists
        ? existing.completedHabitIds.filter((id) => id !== habitId)
        : [...existing.completedHabitIds, habitId];
      const nextLog: DailyLog = { ...existing, completedHabitIds: nextIds, updatedAt: now };

      // Optimistic local update
      setDailyLogs((prev) => {
        const idx = prev.findIndex((l) => l.date === date);
        if (idx === -1) return [...prev, nextLog];
        const copy = [...prev];
        copy[idx] = nextLog;
        return copy;
      });

      if (user && !demoMode) await saveDailyLog(user.uid, nextLog);
    },
    [dailyLogsMap, user, demoMode],
  );

  const toggleWorkoutTemplateForDate = useCallback(
    async (date: string, templateId: string) => {
      const now = new Date().toISOString();
      const existing = dailyLogsMap[date] ?? {
        date,
        completedHabitIds: [],
        completedWorkoutTemplateIds: [],
        notes: '',
        updatedAt: now,
      };
      const current = existing.completedWorkoutTemplateIds ?? [];
      const exists = current.includes(templateId);
      const nextIds = exists ? current.filter((id) => id !== templateId) : [...current, templateId];
      const nextLog: DailyLog = { ...existing, completedWorkoutTemplateIds: nextIds, updatedAt: now };

      setDailyLogs((prev) => {
        const idx = prev.findIndex((l) => l.date === date);
        if (idx === -1) return [...prev, nextLog];
        const copy = [...prev];
        copy[idx] = nextLog;
        return copy;
      });

      if (user && !demoMode) await saveDailyLog(user.uid, nextLog);
    },
    [dailyLogsMap, user, demoMode],
  );

  const updateDailyNote = useCallback(
    async (date: string, note: string) => {
      const now = new Date().toISOString();
      const existing = dailyLogsMap[date] ?? {
        date,
        completedHabitIds: [],
        completedWorkoutTemplateIds: [],
        notes: '',
        updatedAt: now,
      };
      const nextLog: DailyLog = { ...existing, notes: note, updatedAt: now };
      setDailyLogs((prev) => {
        const idx = prev.findIndex((l) => l.date === date);
        if (idx === -1) return [...prev, nextLog];
        const copy = [...prev];
        copy[idx] = nextLog;
        return copy;
      });
      if (user && !demoMode) await saveDailyLog(user.uid, nextLog);
    },
    [dailyLogsMap, user, demoMode],
  );

  const updateDayStatus = useCallback(
    async (date: string, status: DayStatusType, note?: string) => {
      const now = new Date().toISOString();
      const next: DayStatus = { date, status, note: note ?? '', updatedAt: now };
      setDayStatusList((prev) => {
        const idx = prev.findIndex((s) => s.date === date);
        if (idx === -1) return [...prev, next];
        const copy = [...prev];
        copy[idx] = next;
        return copy;
      });
      if (user && !demoMode) await saveDayStatus(user.uid, date, status, note);
    },
    [user, demoMode],
  );

  const savePhase = useCallback(
    async (phase: Phase, isNew = false) => {
      const id = phase.id || slugId('phase');
      const full = { ...phase, id };
      setPhases((prev) => {
        const idx = prev.findIndex((p) => p.id === id);
        const list = idx === -1 ? [...prev, full] : prev.map((p) => (p.id === id ? full : p));
        return list.sort((a, b) => a.order - b.order);
      });
      if (user && !demoMode) await repoUpsertPhase(user.uid, full, isNew);
    },
    [user, demoMode],
  );

  const deletePhase = useCallback(
    async (id: string) => {
      setPhases((prev) => prev.filter((p) => p.id !== id));
      if (user && !demoMode) await repoDeletePhase(user.uid, id);
    },
    [user, demoMode],
  );

  const saveHabit = useCallback(
    async (habit: Habit, isNew = false) => {
      const id = habit.id || slugId('habit');
      const full = { ...habit, id };
      setHabits((prev) => {
        const idx = prev.findIndex((h) => h.id === id);
        const list = idx === -1 ? [...prev, full] : prev.map((h) => (h.id === id ? full : h));
        return list.sort((a, b) => a.order - b.order);
      });
      if (user && !demoMode) await repoUpsertHabit(user.uid, full, isNew);
    },
    [user, demoMode],
  );

  const deleteHabit = useCallback(
    async (id: string) => {
      setHabits((prev) => prev.filter((h) => h.id !== id));
      if (user && !demoMode) await repoDeleteHabit(user.uid, id);
    },
    [user, demoMode],
  );

  const saveWorkoutTemplate = useCallback(
    async (tpl: WorkoutTemplate, isNew = false) => {
      const id = tpl.id || slugId('tpl');
      const full = { ...tpl, id };
      setWorkoutTemplates((prev) => {
        const idx = prev.findIndex((t) => t.id === id);
        const list = idx === -1 ? [...prev, full] : prev.map((t) => (t.id === id ? full : t));
        return list.sort((a, b) => a.order - b.order);
      });
      if (user && !demoMode) await repoUpsertWorkoutTemplate(user.uid, full, isNew);
    },
    [user, demoMode],
  );

  const deleteWorkoutTemplate = useCallback(
    async (id: string) => {
      setWorkoutTemplates((prev) => prev.filter((t) => t.id !== id));
      if (user && !demoMode) await repoDeleteWorkoutTemplate(user.uid, id);
    },
    [user, demoMode],
  );

  const saveWorkoutSession = useCallback(
    async (session: WorkoutSession, isNew = false) => {
      const id = session.id || slugId('ws');
      const full = { ...session, id };
      setWorkoutSessions((prev) => {
        const idx = prev.findIndex((s) => s.id === id);
        const list = idx === -1 ? [full, ...prev] : prev.map((s) => (s.id === id ? full : s));
        return list.sort((a, b) => b.date.localeCompare(a.date));
      });
      if (user && !demoMode) await repoUpsertWorkoutSession(user.uid, full, isNew);
    },
    [user, demoMode],
  );

  const deleteWorkoutSession = useCallback(
    async (id: string) => {
      setWorkoutSessions((prev) => prev.filter((s) => s.id !== id));
      if (user && !demoMode) await repoDeleteWorkoutSession(user.uid, id);
    },
    [user, demoMode],
  );

  const restoreBackup = useCallback(
    async (
      backup: AppBackupData,
      mode: 'merge' | 'replace',
      onProgress?: (done: number, total: number) => void,
    ): Promise<number> => {
      if (demoMode) {
        if (mode === 'replace') {
          setPhases(backup.phases ?? []);
          setHabits(backup.habits ?? []);
          setDailyLogs(backup.dailyLogs ?? []);
          setDayStatusList(backup.dayStatus ?? []);
          setWorkoutTemplates(backup.workoutTemplates ?? []);
          setWorkoutSessions(backup.workoutSessions ?? []);
        } else {
          const mergeById = <T extends { id: string }>(prev: T[], next: T[]) => {
            const map = new Map(prev.map((x) => [x.id, x]));
            next.forEach((x) => map.set(x.id, x));
            return Array.from(map.values());
          };
          const mergeByDate = <T extends { date: string }>(prev: T[], next: T[]) => {
            const map = new Map(prev.map((x) => [x.date, x]));
            next.forEach((x) => map.set(x.date, x));
            return Array.from(map.values());
          };
          setPhases((p) => mergeById(p, backup.phases ?? []));
          setHabits((h) => mergeById(h, backup.habits ?? []));
          setDailyLogs((l) => mergeByDate(l, backup.dailyLogs ?? []));
          setDayStatusList((s) => mergeByDate(s, backup.dayStatus ?? []));
          setWorkoutTemplates((t) => mergeById(t, backup.workoutTemplates ?? []));
          setWorkoutSessions((w) => mergeById(w, backup.workoutSessions ?? []));
        }
        const total =
          (backup.phases?.length ?? 0) +
          (backup.habits?.length ?? 0) +
          (backup.dailyLogs?.length ?? 0) +
          (backup.dayStatus?.length ?? 0) +
          (backup.workoutTemplates?.length ?? 0) +
          (backup.workoutSessions?.length ?? 0);
        onProgress?.(total, total);
        return total;
      }
      if (!user) throw new Error('Not signed in.');
      return restoreBackupData(
        user.uid,
        backup,
        mode,
        {
          phases,
          habits,
          dailyLogs,
          dayStatus: dayStatusList,
          workoutTemplates,
          workoutSessions,
        },
        onProgress,
      );
    },
    [user, demoMode, phases, habits, dailyLogs, dayStatusList, workoutTemplates, workoutSessions],
  );

  const getBackupSnapshot = useCallback((): AppBackupData => {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      profile: profile ?? undefined,
      trainingPlans,
      phases,
      habits,
      dailyLogs,
      dayStatus: dayStatusList,
      workoutTemplates,
      workoutSessions,
    };
  }, [profile, trainingPlans, phases, habits, dailyLogs, dayStatusList, workoutTemplates, workoutSessions]);

  const maxHr = profile?.maxHr ?? DEFAULT_MAX_HR;
  const restingHr = profile?.restingHr ?? null;
  const ftpWatts = profile?.ftpWatts ?? DEFAULT_FTP_WATTS;
  const hrZones = useMemo(
    () => (profile?.hrZones && profile.hrZones.length > 0 ? profile.hrZones : buildDefaultHrZones(maxHr)),
    [profile?.hrZones, maxHr],
  );
  const powerZones = useMemo(
    () => (profile?.powerZones && profile.powerZones.length > 0 ? profile.powerZones : buildDefaultPowerZones(ftpWatts)),
    [profile?.powerZones, ftpWatts],
  );
  const activePlanId = profile?.activePlanId ?? null;

  const value: AppDataContextValue = {
    isFirebaseConfigured,
    demoMode,
    enterDemoMode,
    exitDemoMode,
    user,
    authLoading,
    userId: demoMode ? 'demo' : user?.uid ?? '',
    userEmail: demoMode ? 'demo@local' : user?.email ?? '',
    userDisplayName: demoMode
      ? 'Demo Athlete'
      : profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Athlete',
    profile,
    theme,
    viewMode,
    syncState,
    dataLoaded,
    sessionTimeoutMin,
    setSessionTimeoutMin,
    sessionTimedOut,
    clearSessionTimedOut,
    trainingPlans,
    activePlanId,
    hrZones,
    powerZones,
    maxHr,
    restingHr,
    ftpWatts,
    phases,
    habits,
    dailyLogs,
    dailyLogsMap,
    dayStatusList,
    dayStatusMap,
    workoutTemplates,
    workoutSessions,
    signInEmail,
    signUpEmail,
    signInGoogle,
    signOut,
    setTheme,
    setViewMode,
    updateProfileSettings,
    seedSamplePhase1,
    saveTrainingPlan,
    deleteTrainingPlan,
    toggleHabitForDate,
    toggleWorkoutTemplateForDate,
    updateDailyNote,
    updateDayStatus,
    savePhase,
    deletePhase,
    saveHabit,
    deleteHabit,
    saveWorkoutTemplate,
    deleteWorkoutTemplate,
    saveWorkoutSession,
    deleteWorkoutSession,
    restoreBackup,
    getBackupSnapshot,
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}

export function useAppData() {
  const ctx = useContext(AppDataContext);
  if (!ctx) throw new Error('useAppData must be used inside AppDataProvider');
  return ctx;
}
