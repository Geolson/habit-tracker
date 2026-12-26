import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Bike,
  Dumbbell,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  RotateCcw,
  StretchHorizontal,
  Trash2,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { ZonesEditor } from '../components/ZonesEditor';
import type { Habit, Phase, TrainingPlan, WorkoutKind, WorkoutTemplate } from '../types/models';
import { DAY_SHORT, slugId, todayKey } from '../utils/dates';
import { buildFullCalendarSyncPreset, buildPhase2BuildPreset } from '../utils/sampleSeed';
import { buildCustomScreenshotHrZones } from '../utils/zones';
import { fetchActivityEventsFromCalendar, type CalendarSyncResult } from '../services/calendarSync';

export function PlanPage() {
  const {
    trainingPlans,
    activePlanId,
    hrZones,
    phases,
    habits,
    workoutTemplates,
    saveTrainingPlan,
    deleteTrainingPlan,
    updateProfileSettings,
    updateDayStatus,
    savePhase,
    deletePhase,
    saveHabit,
    deleteHabit,
    saveWorkoutTemplate,
    deleteWorkoutTemplate,
    saveWorkoutSession,
    workoutSessions,
  } = useAppData();

  const [tab, setTab] = useState<'plans' | 'phases' | 'habits' | 'workouts' | 'zones'>('phases');
  const [showArchived, setShowArchived] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [syncError, setSyncError] = useState('');
  const [syncingLive, setSyncingLive] = useState(false);
  const [includeTravelDays, setIncludeTravelDays] = useState(true);
  const [lastSyncPreview, setLastSyncPreview] = useState<CalendarSyncResult | null>(null);

  const handleLiveCalendarSync = async () => {
    setSyncingLive(true);
    setSyncError('');
    setSyncMessage('');
    try {
      const start = new Date('2026-12-20T00:00:00+05:30');
      const end = new Date();
      end.setDate(end.getDate() + 90);

      const res = await fetchActivityEventsFromCalendar({
        timeMinIso: start.toISOString(),
        timeMaxIso: end.toISOString(),
        includeTravelDays,
        hrZones,
      });

      const existingIds = new Set(workoutSessions.map((s) => s.id));
      let added = 0;
      let updated = 0;

      for (const w of res.workouts) {
        const isNew = !existingIds.has(w.id);
        await saveWorkoutSession(w, isNew);
        if (isNew) added++;
        else updated++;
      }
      for (const st of res.dayStatuses) {
        await updateDayStatus(st.date, st.status, st.note);
      }

      setLastSyncPreview(res);
      setSyncMessage(
        `Live sync done: ${added} added, ${updated} updated, ${res.dayStatuses.length} travel/event day(s). Ignored ${res.skippedCount} non-activity event(s).`,
      );
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Live calendar sync failed.');
    } finally {
      setSyncingLive(false);
    }
  };

  const handleSyncFullCalendar = async () => {
    const cal = buildFullCalendarSyncPreset();

    // Clean up old sample/overlapping templates so Tuesday shows ONLY 1 ride matching your calendar
    const staleTemplateIds = [
      'tpl_zone2_ride',
      'tpl_strength_base',
      'tpl_tue_weekday_z2',
      'tpl_tue_rolling_z2',
      'tpl_thu_easy_flush',
      'tpl_sat_long_z2',
    ];
    for (const oldId of staleTemplateIds) {
      if (workoutTemplates.some((t) => t.id === oldId)) {
        await deleteWorkoutTemplate(oldId);
      }
    }

    await saveTrainingPlan(cal.plan, true);
    await updateProfileSettings({
      activePlanId: cal.plan.id,
      hrZones: buildCustomScreenshotHrZones(),
    });
    for (const ph of cal.phases) await savePhase(ph, true);
    for (const h of cal.habits) await saveHabit(h, true);
    for (const tpl of cal.workoutTemplates) await saveWorkoutTemplate(tpl, true);
    for (const st of cal.dayStatusEntries) {
      await updateDayStatus(st.date, st.status, st.note);
    }
    setSyncMessage('Cleaned old sample rides & synced Phase 0–2 from your Google Calendar (1 ride per day).');
    setTimeout(() => setSyncMessage(''), 5000);
  };

  // Plan form state
  const [editingPlan, setEditingPlan] = useState<TrainingPlan | null>(null);
  const [planName, setPlanName] = useState('');
  const [planStart, setPlanStart] = useState(todayKey());
  const [planEnd, setPlanEnd] = useState('');
  const [planDesc, setPlanDesc] = useState('');

  // Phase form state
  const [editingPhase, setEditingPhase] = useState<Phase | null>(null);
  const [phaseName, setPhaseName] = useState('');
  const [phasePlanId, setPhasePlanId] = useState('');
  const [phaseFocusZone, setPhaseFocusZone] = useState('');
  const [phaseStart, setPhaseStart] = useState(todayKey());
  const [phaseEnd, setPhaseEnd] = useState('');
  const [phaseDesc, setPhaseDesc] = useState('');

  // Habit form state
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [habitTitle, setHabitTitle] = useState('');
  const [habitPlanId, setHabitPlanId] = useState('');
  const [habitPhaseId, setHabitPhaseId] = useState('');
  const [habitCategory, setHabitCategory] = useState('');
  const [habitDays, setHabitDays] = useState<number[]>([0, 1, 2, 3, 4, 5, 6]);
  const [habitNotes, setHabitNotes] = useState('');

  // Workout template form state
  const [editingTpl, setEditingTpl] = useState<WorkoutTemplate | null>(null);
  const [tplTitle, setTplTitle] = useState('');
  const [tplKind, setTplKind] = useState<WorkoutKind>('cycling');
  const [tplDuration, setTplDuration] = useState('45');
  const [tplRideType, setTplRideType] = useState('');
  const [tplTargetZone, setTplTargetZone] = useState('');
  const [tplDays, setTplDays] = useState<number[]>([2, 4, 6]);
  const [tplPhaseId, setTplPhaseId] = useState('');
  const [tplPlanId, setTplPlanId] = useState('');

  const filteredPlans = useMemo(
    () => trainingPlans.filter((p) => (showArchived ? true : !p.archived)),
    [trainingPlans, showArchived],
  );
  const filteredPhases = useMemo(
    () => phases.filter((p) => (showArchived ? true : !p.archived)),
    [phases, showArchived],
  );
  const filteredHabits = useMemo(
    () => habits.filter((h) => (showArchived ? true : !h.archived)),
    [habits, showArchived],
  );
  const filteredTemplates = useMemo(
    () => workoutTemplates.filter((t) => (showArchived ? true : !t.archived)),
    [workoutTemplates, showArchived],
  );

  const toggleDay = (days: number[], day: number, setter: (d: number[]) => void) => {
    if (days.includes(day)) setter(days.filter((d) => d !== day));
    else setter([...days, day].sort((a, b) => a - b));
  };

  // --- Plans ---
  const resetPlanForm = () => {
    setEditingPlan(null);
    setPlanName('');
    setPlanStart(todayKey());
    setPlanEnd('');
    setPlanDesc('');
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planName.trim()) return;
    const now = new Date().toISOString();
    const id = editingPlan?.id ?? slugId('plan');
    await saveTrainingPlan(
      {
        id,
        name: planName.trim(),
        description: planDesc.trim(),
        startDate: planStart || null,
        endDate: planEnd || null,
        order: editingPlan?.order ?? trainingPlans.reduce((m, p) => Math.max(m, p.order), 0) + 1,
        archived: editingPlan?.archived ?? false,
        createdAt: editingPlan?.createdAt ?? now,
        updatedAt: now,
      },
      !editingPlan,
    );
    if (!activePlanId) await updateProfileSettings({ activePlanId: id });
    resetPlanForm();
  };

  // --- Phases ---
  const resetPhaseForm = () => {
    setEditingPhase(null);
    setPhaseName('');
    setPhasePlanId('');
    setPhaseFocusZone('');
    setPhaseStart(todayKey());
    setPhaseEnd('');
    setPhaseDesc('');
  };

  const handleSavePhase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phaseName.trim()) return;
    const now = new Date().toISOString();
    await savePhase(
      {
        id: editingPhase?.id ?? slugId('phase'),
        planId: phasePlanId || activePlanId || null,
        name: phaseName.trim(),
        order: editingPhase?.order ?? phases.reduce((m, p) => Math.max(m, p.order), 0) + 1,
        startDate: phaseStart,
        endDate: phaseEnd || null,
        focusZone: phaseFocusZone || null,
        description: phaseDesc.trim(),
        archived: editingPhase?.archived ?? false,
        createdAt: editingPhase?.createdAt ?? now,
        updatedAt: now,
      },
      !editingPhase,
    );
    resetPhaseForm();
  };

  const movePhaseOrder = async (phase: Phase, direction: -1 | 1) => {
    const idx = filteredPhases.findIndex((p) => p.id === phase.id);
    const swap = filteredPhases[idx + direction];
    if (!swap) return;
    await savePhase({ ...phase, order: swap.order });
    await savePhase({ ...swap, order: phase.order });
  };

  // --- Habits ---
  const resetHabitForm = () => {
    setEditingHabit(null);
    setHabitTitle('');
    setHabitPlanId('');
    setHabitPhaseId('');
    setHabitCategory('');
    setHabitDays([0, 1, 2, 3, 4, 5, 6]);
    setHabitNotes('');
  };

  const handleSaveHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!habitTitle.trim()) return;
    const now = new Date().toISOString();
    await saveHabit(
      {
        id: editingHabit?.id ?? slugId('habit'),
        planId: habitPlanId || null,
        title: habitTitle.trim(),
        phaseId: habitPhaseId || null,
        category: habitCategory.trim(),
        targetDays: habitDays.length > 0 ? habitDays : [0, 1, 2, 3, 4, 5, 6],
        order: editingHabit?.order ?? habits.reduce((m, h) => Math.max(m, h.order), 0) + 1,
        archived: editingHabit?.archived ?? false,
        notes: habitNotes.trim(),
        createdAt: editingHabit?.createdAt ?? now,
        updatedAt: now,
      },
      !editingHabit,
    );
    resetHabitForm();
  };

  const moveHabitOrder = async (habit: Habit, direction: -1 | 1) => {
    const idx = filteredHabits.findIndex((h) => h.id === habit.id);
    const swap = filteredHabits[idx + direction];
    if (!swap) return;
    await saveHabit({ ...habit, order: swap.order });
    await saveHabit({ ...swap, order: habit.order });
  };

  // --- Workout Templates ---
  const resetTplForm = () => {
    setEditingTpl(null);
    setTplTitle('');
    setTplKind('cycling');
    setTplDuration('45');
    setTplRideType('');
    setTplTargetZone('');
    setTplDays([2, 4, 6]);
    setTplPhaseId('');
    setTplPlanId('');
  };

  const handleSaveTpl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplTitle.trim()) return;
    const now = new Date().toISOString();
    await saveWorkoutTemplate(
      {
        id: editingTpl?.id ?? slugId('tpl'),
        planId: tplPlanId || null,
        title: tplTitle.trim(),
        kind: tplKind,
        phaseId: tplPhaseId || null,
        defaultDurationMin: tplDuration ? Number(tplDuration) : null,
        defaultRideType: tplKind === 'cycling' ? tplRideType.trim() || null : null,
        targetZone: tplTargetZone || null,
        scheduledDays: tplDays,
        exercises: editingTpl?.exercises ?? [],
        order: editingTpl?.order ?? workoutTemplates.reduce((m, t) => Math.max(m, t.order), 0) + 1,
        archived: editingTpl?.archived ?? false,
        createdAt: editingTpl?.createdAt ?? now,
        updatedAt: now,
      },
      !editingTpl,
    );
    resetTplForm();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Plan &amp; Zones</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Create multiple training plans, phased blocks, habits, workout templates, and custom HR/power zones.
          </p>
        </div>
        {tab !== 'zones' && (
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            Show archived
          </label>
        )}
      </div>

      {/* Live Google Calendar Activity-Only Sync Banner */}
      <div className="rounded-2xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/70 dark:bg-emerald-950/20 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-emerald-900 dark:text-emerald-200">
            <div className="font-semibold">Live Google Calendar Activity Sync</div>
            <div className="opacity-85 mt-0.5">
              Pulls only training activities (rides, strength, flush, shakeouts{includeTravelDays ? ' + travel/trip days' : ''}) and skips unrelated personal events.
            </div>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              disabled={syncingLive}
              onClick={handleLiveCalendarSync}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {syncingLive ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
              {syncingLive ? 'Syncing…' : 'Sync Activities Now'}
            </button>
            <button
              type="button"
              onClick={handleSyncFullCalendar}
              className="px-3 py-2 rounded-xl border border-emerald-400/70 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200 text-xs font-semibold hover:bg-emerald-100/60 dark:hover:bg-emerald-900/40"
            >
              Apply Phase 0–2 Blueprint
            </button>
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-[11px] text-emerald-900/80 dark:text-emerald-200/80 cursor-pointer">
          <input
            type="checkbox"
            checked={includeTravelDays}
            onChange={(e) => setIncludeTravelDays(e.target.checked)}
            className="rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
          />
          Also sync Travel &amp; Event days (train/flight/trip) to protect streaks
        </label>

        {syncError && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
            {syncError}
          </div>
        )}

        {syncMessage && (
          <div className="rounded-xl bg-white/80 dark:bg-slate-900/80 border border-emerald-200 dark:border-emerald-800 px-3 py-2 text-xs text-emerald-800 dark:text-emerald-200 font-medium space-y-1">
            <div>{syncMessage}</div>
            {lastSyncPreview && lastSyncPreview.skippedTitles.length > 0 && (
              <div className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
                Skipped unrelated: {lastSyncPreview.skippedTitles.slice(0, 5).join(', ')}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex overflow-x-auto gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {(
          [
            { id: 'plans', label: `Plans (${filteredPlans.length})` },
            { id: 'phases', label: `Phases (${filteredPhases.length})` },
            { id: 'habits', label: `Habits (${filteredHabits.length})` },
            { id: 'workouts', label: `Workouts (${filteredTemplates.length})` },
            { id: 'zones', label: `Zones (${hrZones.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`flex-1 whitespace-nowrap py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
              tab === t.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Plans Tab */}
      {tab === 'plans' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleSavePlan}
            className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-soft"
          >
            <h2 className="text-sm font-semibold">
              {editingPlan ? 'Edit Training Plan' : 'Add Training Plan'}
            </h2>
            <input
              type="text"
              required
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
              placeholder="e.g., Gran Fondo Prep 2027"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-xs text-slate-500">Start Date</span>
                <input
                  type="date"
                  value={planStart}
                  onChange={(e) => setPlanStart(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">End Date (opt.)</span>
                <input
                  type="date"
                  value={planEnd}
                  onChange={(e) => setPlanEnd(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                />
              </label>
            </div>
            <textarea
              rows={2}
              value={planDesc}
              onChange={(e) => setPlanDesc(e.target.value)}
              placeholder="Goal or training focus for this plan…"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm resize-none"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 py-2 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                {editingPlan ? 'Update Plan' : 'Add Plan'}
              </button>
              {editingPlan && (
                <button
                  type="button"
                  onClick={resetPlanForm}
                  className="px-3 py-2 rounded-xl text-sm text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-7 space-y-2.5">
            {filteredPlans.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500">
                No training plans created yet. Add one to group phases across seasons or goals.
              </div>
            ) : (
              filteredPlans.map((p) => {
                const isActive = activePlanId === p.id;
                const phaseCount = phases.filter((ph) => ph.planId === p.id && !ph.archived).length;
                return (
                  <div
                    key={p.id}
                    className={`bg-white dark:bg-slate-900 rounded-2xl border p-4 flex items-start justify-between gap-3 ${
                      isActive
                        ? 'border-brand-500 ring-1 ring-brand-500/20'
                        : 'border-slate-200 dark:border-slate-800'
                    } ${p.archived ? 'opacity-60' : ''}`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="font-semibold text-sm flex flex-wrap items-center gap-2">
                        {p.name}
                        {isActive && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-100 dark:bg-brand-500/20 text-brand-700 dark:text-brand-300 font-semibold">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {p.startDate ?? 'No start date'}
                        {p.endDate ? ` → ${p.endDate}` : ''} · {phaseCount} phase{phaseCount === 1 ? '' : 's'}
                      </div>
                      {p.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-300">{p.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {!isActive && !p.archived && (
                        <button
                          type="button"
                          onClick={() => updateProfileSettings({ activePlanId: p.id })}
                          className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-500/20 hover:text-brand-700"
                        >
                          Set Active
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPlan(p);
                          setPlanName(p.name);
                          setPlanStart(p.startDate ?? todayKey());
                          setPlanEnd(p.endDate ?? '');
                          setPlanDesc(p.description ?? '');
                        }}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        aria-label="Edit plan"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => saveTrainingPlan({ ...p, archived: !p.archived })}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        aria-label="Archive plan"
                      >
                        {p.archived ? <RotateCcw className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTrainingPlan(p.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                        aria-label="Delete plan"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Phases Tab */}
      {tab === 'phases' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-brand-200 dark:border-brand-800/60 bg-brand-50/70 dark:bg-brand-950/20 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-brand-900 dark:text-brand-200">
              <div className="font-semibold">From Your Google Calendar: Phase 2: Build (W4–W6)</div>
              <div className="opacity-85 mt-0.5">
                Jan 25 – Feb 13, 2027 • Mon Strength A • Tue Rolling Z2 • Thu Easy Flush • Fri Upper B • Sat Long Z2
              </div>
            </div>
            <button
              type="button"
              onClick={async () => {
                const { phase, workoutTemplates: p2Templates } = buildPhase2BuildPreset(activePlanId);
                await savePhase(phase, true);
                for (const tpl of p2Templates) {
                  await saveWorkoutTemplate(tpl, true);
                }
              }}
              className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shrink-0"
            >
              Add Phase 2 Plan
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleSavePhase}
            className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-soft"
          >
            <h2 className="text-sm font-semibold">
              {editingPhase ? 'Edit Phase' : 'Add Training Phase'}
            </h2>
            <input
              type="text"
              required
              value={phaseName}
              onChange={(e) => setPhaseName(e.target.value)}
              placeholder="e.g., Phase 2: Build"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={phasePlanId}
                onChange={(e) => setPhasePlanId(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="">Default plan</option>
                {trainingPlans.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    {pl.name}
                  </option>
                ))}
              </select>
              <select
                value={phaseFocusZone}
                onChange={(e) => setPhaseFocusZone(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="">Focus zone (opt.)</option>
                {hrZones.map((z) => (
                  <option key={z.id} value={z.label}>
                    {z.label} · {z.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-xs text-slate-500">Start Date</span>
                <input
                  type="date"
                  required
                  value={phaseStart}
                  onChange={(e) => setPhaseStart(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs text-slate-500">End Date (opt.)</span>
                <input
                  type="date"
                  value={phaseEnd}
                  onChange={(e) => setPhaseEnd(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
                />
              </label>
            </div>
            <textarea
              rows={2}
              value={phaseDesc}
              onChange={(e) => setPhaseDesc(e.target.value)}
              placeholder="Optional focus or goal for this phase…"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm resize-none"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 py-2 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                {editingPhase ? 'Update Phase' : 'Add Phase'}
              </button>
              {editingPhase && (
                <button
                  type="button"
                  onClick={resetPhaseForm}
                  className="px-3 py-2 rounded-xl text-sm text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-7 space-y-2.5">
            {filteredPhases.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500">
                No phases created yet.
              </div>
            ) : (
              filteredPhases.map((p, idx) => {
                const plan = trainingPlans.find((pl) => pl.id === p.planId);
                return (
                  <div
                    key={p.id}
                    className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex items-start justify-between gap-3 ${
                      p.archived ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-sm flex flex-wrap items-center gap-2">
                        {p.name}
                        {p.focusZone && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 font-semibold">
                            {p.focusZone}
                          </span>
                        )}
                        {p.archived && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800">
                            Archived
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {plan ? `${plan.name} · ` : ''}Starts {p.startDate}
                        {p.endDate ? ` → ${p.endDate}` : ''}
                      </div>
                      {p.description && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{p.description}</p>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => movePhaseOrder(p, -1)}
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                        aria-label="Move up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === filteredPhases.length - 1}
                        onClick={() => movePhaseOrder(p, 1)}
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                        aria-label="Move down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPhase(p);
                          setPhaseName(p.name);
                          setPhasePlanId(p.planId ?? '');
                          setPhaseFocusZone(p.focusZone ?? '');
                          setPhaseStart(p.startDate);
                          setPhaseEnd(p.endDate ?? '');
                          setPhaseDesc(p.description ?? '');
                        }}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        aria-label="Edit phase"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => savePhase({ ...p, archived: !p.archived })}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                        aria-label="Archive phase"
                      >
                        {p.archived ? <RotateCcw className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePhase(p.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                        aria-label="Delete phase"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
        </div>
      )}

      {/* Habits Tab */}
      {tab === 'habits' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleSaveHabit}
            className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-soft"
          >
            <h2 className="text-sm font-semibold">{editingHabit ? 'Edit Habit' : 'Add Habit'}</h2>
            <input
              type="text"
              required
              value={habitTitle}
              onChange={(e) => setHabitTitle(e.target.value)}
              placeholder="e.g., 10-min mobility flow"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={habitPlanId}
                onChange={(e) => setHabitPlanId(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="">All plans</option>
                {trainingPlans.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    {pl.name}
                  </option>
                ))}
              </select>
              <select
                value={habitPhaseId}
                onChange={(e) => setHabitPhaseId(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="">No phase</option>
                {phases.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={habitCategory}
              onChange={(e) => setHabitCategory(e.target.value)}
              placeholder="Category (e.g., Recovery, Mobility, Sleep)"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <div>
              <span className="text-xs text-slate-500">Target Days</span>
              <div className="flex gap-1.5 mt-1.5">
                {DAY_SHORT.map((lbl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => toggleDay(habitDays, idx, setHabitDays)}
                    className={`w-8 h-8 rounded-lg text-xs font-semibold border transition-colors ${
                      habitDays.includes(idx)
                        ? 'bg-brand-600 border-brand-600 text-white'
                        : 'border-slate-300 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="text"
              value={habitNotes}
              onChange={(e) => setHabitNotes(e.target.value)}
              placeholder="Optional cue or notes"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 py-2 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold"
              >
                {editingHabit ? 'Update Habit' : 'Add Habit'}
              </button>
              {editingHabit && (
                <button
                  type="button"
                  onClick={resetHabitForm}
                  className="px-3 py-2 rounded-xl text-sm text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-7 space-y-2.5">
            {filteredHabits.map((h, idx) => {
              const phase = phases.find((p) => p.id === h.phaseId);
              return (
                <div
                  key={h.id}
                  className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-2 ${
                    h.archived ? 'opacity-60' : ''
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{h.title}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {[phase?.name, h.category].filter(Boolean).join(' · ') || 'Daily habit'}
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveHabitOrder(h, -1)}
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      aria-label="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === filteredHabits.length - 1}
                      onClick={() => moveHabitOrder(h, 1)}
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                      aria-label="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingHabit(h);
                        setHabitTitle(h.title);
                        setHabitPlanId(h.planId ?? '');
                        setHabitPhaseId(h.phaseId ?? '');
                        setHabitCategory(h.category ?? '');
                        setHabitDays(h.targetDays ?? [0, 1, 2, 3, 4, 5, 6]);
                        setHabitNotes(h.notes ?? '');
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      aria-label="Edit habit"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => saveHabit({ ...h, archived: !h.archived })}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      aria-label="Archive habit"
                    >
                      {h.archived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteHabit(h.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                      aria-label="Delete habit"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Workout Templates Tab */}
      {tab === 'workouts' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleSaveTpl}
            className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-soft"
          >
            <h2 className="text-sm font-semibold">
              {editingTpl ? 'Edit Workout Template' : 'Add Workout Template'}
            </h2>
            <input
              type="text"
              required
              value={tplTitle}
              onChange={(e) => setTplTitle(e.target.value)}
              placeholder="e.g., Easy Zone 2 Ride"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={tplKind}
                onChange={(e) => setTplKind(e.target.value as WorkoutKind)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="cycling">Cycling</option>
                <option value="strength">Strength</option>
                <option value="mobility">Mobility</option>
              </select>
              <input
                type="number"
                min="0"
                value={tplDuration}
                onChange={(e) => setTplDuration(e.target.value)}
                placeholder="Minutes"
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={tplTargetZone}
                onChange={(e) => setTplTargetZone(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="">Target zone (opt.)</option>
                {hrZones.map((z) => (
                  <option key={z.id} value={z.label}>
                    {z.label} · {z.name}
                  </option>
                ))}
              </select>
              <select
                value={tplPlanId}
                onChange={(e) => setTplPlanId(e.target.value)}
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
              >
                <option value="">All plans</option>
                {trainingPlans.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    {pl.name}
                  </option>
                ))}
              </select>
            </div>
            {tplKind === 'cycling' && (
              <input
                type="text"
                value={tplRideType}
                onChange={(e) => setTplRideType(e.target.value)}
                placeholder="Default ride type (e.g. Zone 2 Endurance)"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
            )}
            <select
              value={tplPhaseId}
              onChange={(e) => setTplPhaseId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-2 text-xs"
            >
              <option value="">No phase</option>
              {phases.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <div>
              <span className="text-xs text-slate-500">Scheduled Days</span>
              <div className="flex gap-1.5 mt-1.5">
                {DAY_SHORT.map((lbl, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => toggleDay(tplDays, idx, setTplDays)}
                    className={`w-8 h-8 rounded-lg text-xs font-semibold border transition-colors ${
                      tplDays.includes(idx)
                        ? 'bg-brand-600 border-brand-600 text-white'
                        : 'border-slate-300 dark:border-slate-700 text-slate-500'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 py-2 px-4 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold"
              >
                {editingTpl ? 'Update Template' : 'Add Template'}
              </button>
              {editingTpl && (
                <button
                  type="button"
                  onClick={resetTplForm}
                  className="px-3 py-2 rounded-xl text-sm text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          <div className="lg:col-span-7 space-y-2.5">
            {filteredTemplates.map((t) => {
              const Icon =
                t.kind === 'cycling' ? Bike : t.kind === 'mobility' ? StretchHorizontal : Dumbbell;
              return (
                <div
                  key={t.id}
                  className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3 ${
                    t.archived ? 'opacity-60' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4 text-slate-600 dark:text-slate-300" />
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate flex items-center gap-2">
                        {t.title}
                        {t.targetZone && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 font-semibold">
                            {t.targetZone}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {t.kind}
                        {t.defaultDurationMin ? ` · ${t.defaultDurationMin} min` : ''}
                        {t.defaultRideType ? ` · ${t.defaultRideType}` : ''}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTpl(t);
                        setTplTitle(t.title);
                        setTplKind(t.kind);
                        setTplDuration(String(t.defaultDurationMin ?? ''));
                        setTplRideType(t.defaultRideType ?? '');
                        setTplTargetZone(t.targetZone ?? '');
                        setTplDays(t.scheduledDays ?? []);
                        setTplPhaseId(t.phaseId ?? '');
                        setTplPlanId(t.planId ?? '');
                      }}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      aria-label="Edit template"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => saveWorkoutTemplate({ ...t, archived: !t.archived })}
                      className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      aria-label="Archive template"
                    >
                      {t.archived ? <RotateCcw className="w-3.5 h-3.5" /> : <Archive className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteWorkoutTemplate(t.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                      aria-label="Delete template"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Custom Zones Tab */}
      {tab === 'zones' && <ZonesEditor />}
    </div>
  );
}
