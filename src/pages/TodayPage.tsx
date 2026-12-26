import { useEffect, useMemo, useState } from 'react';
import {
  Bike,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  Plus,
  Sparkles,
  StretchHorizontal,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { WorkoutLogModal } from '../components/WorkoutLogModal';
import type { DayStatusType, WorkoutSession, WorkoutTemplate } from '../types/models';
import {
  addDays,
  computeHabitStreak,
  computeOverallStreak,
  DAY_SHORT,
  formatReadableDate,
  getDayOfWeek,
  getWeekDates,
  isHabitScheduledOn,
  isPausedStatus,
  todayKey,
} from '../utils/dates';

const STATUS_OPTIONS: { value: DayStatusType; label: string; activeClass: string }[] = [
  {
    value: 'normal',
    label: 'Normal',
    activeClass: 'bg-brand-600 text-white border-brand-600',
  },
  {
    value: 'travel',
    label: 'Travel',
    activeClass: 'bg-sky-600 text-white border-sky-600',
  },
  {
    value: 'rest',
    label: 'Rest',
    activeClass: 'bg-indigo-600 text-white border-indigo-600',
  },
  {
    value: 'event',
    label: 'Event / Long Ride',
    activeClass: 'bg-amber-600 text-white border-amber-600',
  },
];

export function TodayPage() {
  const {
    phases,
    habits,
    dailyLogsMap,
    dayStatusMap,
    workoutTemplates,
    workoutSessions,
    viewMode,
    toggleHabitForDate,
    toggleWorkoutTemplateForDate,
    updateDailyNote,
    updateDayStatus,
    saveWorkoutSession,
    deleteWorkoutSession,
    seedSamplePhase1,
  } = useAppData();

  const [selectedDate, setSelectedDate] = useState(todayKey());
  const [noteDraft, setNoteDraft] = useState('');
  const [seeding, setSeeding] = useState(false);
  const [modalState, setModalState] = useState<{
    open: boolean;
    template?: WorkoutTemplate | null;
    session?: WorkoutSession | null;
  }>({ open: false });

  const todayLog = dailyLogsMap[selectedDate];
  const dayStatus = dayStatusMap[selectedDate]?.status ?? 'normal';
  const paused = isPausedStatus(dayStatus);

  useEffect(() => {
    setNoteDraft(dailyLogsMap[selectedDate]?.notes ?? '');
  }, [selectedDate, dailyLogsMap]);

  const activePhases = useMemo(() => phases.filter((p) => !p.archived), [phases]);
  const currentPhase = useMemo(() => {
    const dated = activePhases.find(
      (p) => p.startDate <= selectedDate && (!p.endDate || p.endDate >= selectedDate),
    );
    return dated ?? activePhases[0];
  }, [activePhases, selectedDate]);
  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const scheduledHabits = useMemo(
    () => activeHabits.filter((h) => isHabitScheduledOn(h, selectedDate)),
    [activeHabits, selectedDate],
  );
  const activeTemplates = useMemo(
    () => workoutTemplates.filter((t) => !t.archived),
    [workoutTemplates],
  );
  const scheduledTemplates = useMemo(() => {
    const dow = getDayOfWeek(selectedDate);
    return activeTemplates.filter((t) => {
      const dayMatch = !t.scheduledDays || t.scheduledDays.length === 0 || t.scheduledDays.includes(dow);
      if (!dayMatch) return false;
      if (!t.phaseId) return true;
      const phase = activePhases.find((p) => p.id === t.phaseId);
      if (!phase) return true;
      if (phase.endDate) {
        return selectedDate >= phase.startDate && selectedDate <= phase.endDate;
      }
      return true;
    });
  }, [activeTemplates, activePhases, selectedDate]);

  const daySessions = useMemo(
    () => workoutSessions.filter((s) => s.date === selectedDate),
    [workoutSessions, selectedDate],
  );

  const completedHabitIds = todayLog?.completedHabitIds ?? [];
  const completedTemplateIds = todayLog?.completedWorkoutTemplateIds ?? [];
  const doneHabitCount = scheduledHabits.filter((h) => completedHabitIds.includes(h.id)).length;
  const overallStreak = useMemo(
    () => computeOverallStreak(activeHabits, dailyLogsMap, dayStatusMap, selectedDate),
    [activeHabits, dailyLogsMap, dayStatusMap, selectedDate],
  );
  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);

  const isEmptyAccount = phases.length === 0 && habits.length === 0 && workoutTemplates.length === 0;

  const handleSaveNoteBlur = () => {
    if (noteDraft !== (todayLog?.notes ?? '')) {
      updateDailyNote(selectedDate, noteDraft);
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedSamplePhase1();
    } finally {
      setSeeding(false);
    }
  };

  const pct =
    scheduledHabits.length > 0 ? Math.round((doneHabitCount / scheduledHabits.length) * 100) : 0;

  return (
    <div className="space-y-5">
      {/* Top Heading + Date Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              {selectedDate === todayKey() ? 'Today' : formatReadableDate(selectedDate)}
            </h1>
            {currentPhase && (
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300">
                {currentPhase.name}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {formatReadableDate(selectedDate, {
              weekday: 'long',
              month: 'long',
              day: 'numeric',
            })}
            {paused && ' · Expectations paused (streak protected)'}
          </p>
        </div>

        <div className="flex items-center gap-1.5 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSelectedDate(addDays(selectedDate, -1))}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
            aria-label="Previous day"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(todayKey())}
            className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
          >
            <Calendar className="w-3.5 h-3.5" />
            Today
          </button>
          <button
            type="button"
            onClick={() => setSelectedDate(addDays(selectedDate, 1))}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800"
            aria-label="Next day"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Empty Brand-New Account One-Click Seed */}
      {isEmptyAccount && (
        <div className="rounded-2xl border border-dashed border-brand-400/70 bg-brand-50/70 dark:bg-brand-950/20 p-6 text-center space-y-3">
          <div className="w-10 h-10 rounded-xl bg-brand-100 dark:bg-brand-500/20 text-brand-700 dark:text-brand-300 flex items-center justify-center mx-auto">
            <Sparkles className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h2 className="font-semibold text-base">Start calm with Phase 1</h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
              Seed a small, editable Phase 1 Foundation plan (4 daily habits + 2 workout templates)
              so you can check things off immediately without clutter.
            </p>
          </div>
          <button
            type="button"
            onClick={handleSeed}
            disabled={seeding}
            className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-sm font-semibold transition-colors disabled:opacity-60"
          >
            {seeding ? 'Setting up…' : 'Seed Sample Phase 1 Plan'}
          </button>
        </div>
      )}

      {/* Day Status Tags */}
      <div className="flex flex-wrap gap-2">
        {STATUS_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            type="button"
            onClick={() => updateDayStatus(selectedDate, opt.value)}
            className={`px-3 py-1.5 rounded-full text-xs font-medium border transition-colors ${
              dayStatus === opt.value
                ? opt.activeClass
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Main Split-View Layout: Desktop 2 Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Daily Habits + Workouts */}
        <div className="lg:col-span-7 space-y-5">
          {/* Progress Strip */}
          {scheduledHabits.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-soft flex items-center justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-baseline justify-between mb-1.5">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Daily check-in
                  </span>
                  <span className="text-sm font-semibold">
                    {doneHabitCount} / {scheduledHabits.length}
                    {viewMode === 'detailed' && (
                      <span className="text-xs font-normal text-slate-500 ml-1.5">({pct}%)</span>
                    )}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      paused ? 'bg-amber-400' : 'bg-brand-500'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300 shrink-0">
                <Flame className="w-4 h-4" />
                <span className="text-sm font-bold">{overallStreak}d</span>
              </div>
            </div>
          )}

          {/* Daily Habits */}
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Daily Habits</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {scheduledHabits.length} scheduled
              </span>
            </div>

            {scheduledHabits.length === 0 ? (
              <div className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                No habits scheduled for this day.
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {scheduledHabits.map((habit) => {
                  const checked = completedHabitIds.includes(habit.id);
                  const streak = computeHabitStreak(habit, dailyLogsMap, dayStatusMap, selectedDate);
                  return (
                    <li key={habit.id}>
                      <button
                        type="button"
                        onClick={() => toggleHabitForDate(selectedDate, habit.id)}
                        className="w-full px-4 py-3.5 flex items-center gap-3.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 active:bg-slate-100 dark:active:bg-slate-800 transition-colors"
                      >
                        <span
                          className={`w-7 h-7 rounded-xl border-2 flex items-center justify-center shrink-0 transition-all ${
                            checked
                              ? 'bg-brand-500 border-brand-500 text-white animate-check-pop'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {checked && <Check className="w-4 h-4 stroke-[3]" />}
                        </span>
                        <div className="flex-1 min-w-0">
                          <div
                            className={`text-sm font-medium leading-snug transition-colors ${
                              checked
                                ? 'line-through text-slate-400 dark:text-slate-500'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {habit.title}
                          </div>
                          {viewMode === 'detailed' && (habit.category || habit.notes) && (
                            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                              {[habit.category, habit.notes].filter(Boolean).join(' · ')}
                            </div>
                          )}
                        </div>
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full shrink-0 ${
                            streak > 0
                              ? 'bg-amber-50 dark:bg-amber-500/10 text-amber-700 dark:text-amber-300'
                              : 'text-slate-400 dark:text-slate-600'
                          }`}
                        >
                          <Flame className="w-3 h-3" />
                          {streak}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Workouts */}
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold">Workouts</h2>
              <button
                type="button"
                onClick={() => setModalState({ open: true, template: null, session: null })}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Log session
              </button>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {/* Scheduled Templates */}
              {scheduledTemplates.map((tpl) => {
                const done =
                  completedTemplateIds.includes(tpl.id) ||
                  daySessions.some((s) => s.templateId === tpl.id);
                const Icon =
                  tpl.kind === 'cycling'
                    ? Bike
                    : tpl.kind === 'mobility'
                      ? StretchHorizontal
                      : Dumbbell;
                return (
                  <div
                    key={tpl.id}
                    className="px-4 py-3 flex items-center gap-3 justify-between"
                  >
                    <button
                      type="button"
                      onClick={() => toggleWorkoutTemplateForDate(selectedDate, tpl.id)}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left"
                    >
                      <span
                        className={`w-7 h-7 rounded-xl border-2 flex items-center justify-center shrink-0 transition-all ${
                          done
                            ? 'bg-brand-500 border-brand-500 text-white'
                            : 'border-slate-300 dark:border-slate-600'
                        }`}
                      >
                        {done && <Check className="w-4 h-4 stroke-[3]" />}
                      </span>
                      <Icon className="w-4 h-4 text-slate-400 shrink-0" />
                      <div className="min-w-0">
                        <div className={`text-sm font-medium truncate ${done ? 'line-through text-slate-400' : ''}`}>
                          {tpl.title}
                        </div>
                        {viewMode === 'detailed' && (
                          <div className="text-xs text-slate-500 dark:text-slate-400">
                            {tpl.kind}
                            {tpl.defaultDurationMin ? ` · ${tpl.defaultDurationMin} min` : ''}
                            {tpl.defaultRideType ? ` · ${tpl.defaultRideType}` : ''}
                          </div>
                        )}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalState({ open: true, template: tpl, session: null })}
                      className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 shrink-0"
                    >
                      Log
                    </button>
                  </div>
                );
              })}

              {/* Logged Sessions for selected date */}
              {daySessions.map((sess) => {
                const Icon =
                  sess.kind === 'cycling'
                    ? Bike
                    : sess.kind === 'mobility'
                      ? StretchHorizontal
                      : Dumbbell;
                return (
                  <button
                    key={sess.id}
                    type="button"
                    onClick={() => setModalState({ open: true, template: null, session: sess })}
                    className="w-full px-4 py-3 flex items-center gap-3 text-left bg-brand-50/40 dark:bg-brand-500/5 hover:bg-brand-50 dark:hover:bg-brand-500/10 transition-colors"
                  >
                    <span className="w-8 h-8 rounded-xl bg-brand-100 dark:bg-brand-500/20 text-brand-700 dark:text-brand-300 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-semibold truncate">{sess.title}</div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap gap-x-2">
                        {sess.durationMin && <span>{sess.durationMin} min</span>}
                        {sess.distanceKm && <span>{sess.distanceKm} km</span>}
                        {viewMode === 'detailed' && sess.avgHr && <span>{sess.avgHr} bpm</span>}
                        {viewMode === 'detailed' && sess.hrZone && <span>{sess.hrZone}</span>}
                        {sess.rpe && <span>RPE {sess.rpe}</span>}
                      </div>
                    </div>
                    <span className="text-xs font-medium text-brand-600 dark:text-brand-400 shrink-0">
                      Edit
                    </span>
                  </button>
                );
              })}

              {scheduledTemplates.length === 0 && daySessions.length === 0 && (
                <div className="px-4 py-6 text-center text-sm text-slate-500 dark:text-slate-400">
                  No workouts logged for this day yet.
                </div>
              )}
            </div>
          </section>

          {/* Daily Notes */}
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft p-4">
            <label className="block">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                Daily Notes
              </span>
              <textarea
                rows={2}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                onBlur={handleSaveNoteBlur}
                placeholder="Energy, sleep quality, or quick context for today…"
                className="mt-2 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
              />
            </label>
          </section>
        </div>

        {/* Right Column: Weekly Overview (Split View on Desktop, compact below on Mobile) */}
        <aside className="lg:col-span-5 space-y-5">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">This Week</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {formatReadableDate(weekDates[0], { month: 'short', day: 'numeric' })} –{' '}
                {formatReadableDate(weekDates[6], { month: 'short', day: 'numeric' })}
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5">
              {weekDates.map((dk) => {
                const st = dayStatusMap[dk]?.status ?? 'normal';
                const sched = activeHabits.filter((h) => isHabitScheduledOn(h, dk));
                const done = sched.filter((h) =>
                  (dailyLogsMap[dk]?.completedHabitIds ?? []).includes(h.id),
                ).length;
                const ratio = sched.length > 0 ? done / sched.length : 0;
                const isSelected = dk === selectedDate;
                const isToday = dk === todayKey();
                const dow = getDayOfWeek(dk);

                return (
                  <button
                    key={dk}
                    type="button"
                    onClick={() => setSelectedDate(dk)}
                    className={`flex flex-col items-center gap-1.5 py-2 px-1 rounded-xl border transition-colors ${
                      isSelected
                        ? 'border-brand-500 bg-brand-50/70 dark:bg-brand-500/15'
                        : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      {DAY_SHORT[dow]}
                    </span>
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-semibold ${
                        isPausedStatus(st)
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300'
                          : ratio >= 1 && sched.length > 0
                            ? 'bg-brand-500 text-white'
                            : ratio > 0
                              ? 'bg-brand-100 text-brand-800 dark:bg-brand-500/30 dark:text-brand-200'
                              : isToday
                                ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {Number(dk.slice(8))}
                    </span>
                  </button>
                );
              })}
            </div>

            {viewMode === 'detailed' && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Weekly Workout Time</div>
                  <div className="text-lg font-bold mt-0.5">
                    {workoutSessions
                      .filter((w) => weekDates.includes(w.date))
                      .reduce((sum, w) => sum + (w.durationMin ?? 0), 0)}{' '}
                    <span className="text-xs font-normal text-slate-500">min</span>
                  </div>
                </div>
                <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-3">
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">Weekly Distance</div>
                  <div className="text-lg font-bold mt-0.5">
                    {workoutSessions
                      .filter((w) => weekDates.includes(w.date))
                      .reduce((sum, w) => sum + (w.distanceKm ?? 0), 0)
                      .toFixed(1)}{' '}
                    <span className="text-xs font-normal text-slate-500">km</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {viewMode === 'detailed' && activePhases.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft p-4 space-y-2">
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
                Active Phases
              </div>
              <ul className="space-y-2">
                {activePhases.map((p) => (
                  <li key={p.id} className="text-sm flex items-center justify-between gap-2">
                    <span className="font-medium truncate">{p.name}</span>
                    <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                      Starts {p.startDate}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      {modalState.open && (
        <WorkoutLogModal
          date={selectedDate}
          initialTemplate={modalState.template}
          initialSession={modalState.session}
          onClose={() => setModalState({ open: false })}
          onSave={saveWorkoutSession}
          onDelete={deleteWorkoutSession}
        />
      )}
    </div>
  );
}
