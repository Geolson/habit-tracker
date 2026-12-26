import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  Bike,
  Dumbbell,
  Edit3,
  Plus,
  RotateCcw,
  StretchHorizontal,
  Trash2,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import type { Habit, Phase, WorkoutKind, WorkoutTemplate } from '../types/models';
import { DAY_SHORT, slugId, todayKey } from '../utils/dates';

export function PlanPage() {
  const {
    phases,
    habits,
    workoutTemplates,
    savePhase,
    deletePhase,
    saveHabit,
    deleteHabit,
    saveWorkoutTemplate,
    deleteWorkoutTemplate,
  } = useAppData();

  const [tab, setTab] = useState<'phases' | 'habits' | 'workouts'>('phases');
  const [showArchived, setShowArchived] = useState(false);

  // Phase form state
  const [editingPhase, setEditingPhase] = useState<Phase | null>(null);
  const [phaseName, setPhaseName] = useState('');
  const [phaseStart, setPhaseStart] = useState(todayKey());
  const [phaseDesc, setPhaseDesc] = useState('');

  // Habit form state
  const [editingHabit, setEditingHabit] = useState<Habit | null>(null);
  const [habitTitle, setHabitTitle] = useState('');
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
  const [tplDays, setTplDays] = useState<number[]>([2, 4, 6]);
  const [tplPhaseId, setTplPhaseId] = useState('');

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

  const resetPhaseForm = () => {
    setEditingPhase(null);
    setPhaseName('');
    setPhaseStart(todayKey());
    setPhaseDesc('');
  };

  const handleSavePhase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!phaseName.trim()) return;
    const now = new Date().toISOString();
    await savePhase(
      {
        id: editingPhase?.id ?? slugId('phase'),
        name: phaseName.trim(),
        order: editingPhase?.order ?? phases.reduce((m, p) => Math.max(m, p.order), 0) + 1,
        startDate: phaseStart,
        description: phaseDesc.trim(),
        archived: editingPhase?.archived ?? false,
        createdAt: editingPhase?.createdAt ?? now,
        updatedAt: now,
      },
      !editingPhase,
    );
    resetPhaseForm();
  };

  const resetHabitForm = () => {
    setEditingHabit(null);
    setHabitTitle('');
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

  const resetTplForm = () => {
    setEditingTpl(null);
    setTplTitle('');
    setTplKind('cycling');
    setTplDuration('45');
    setTplRideType('');
    setTplDays([2, 4, 6]);
    setTplPhaseId('');
  };

  const handleSaveTpl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplTitle.trim()) return;
    const now = new Date().toISOString();
    await saveWorkoutTemplate(
      {
        id: editingTpl?.id ?? slugId('tpl'),
        title: tplTitle.trim(),
        kind: tplKind,
        phaseId: tplPhaseId || null,
        defaultDurationMin: tplDuration ? Number(tplDuration) : null,
        defaultRideType: tplKind === 'cycling' ? tplRideType.trim() || null : null,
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
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Plan</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Organize training into calm, editable phases, habits, and workout templates.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
          />
          Show archived
        </label>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 max-w-md">
        {(
          [
            { id: 'phases', label: `Phases (${filteredPhases.length})` },
            { id: 'habits', label: `Habits (${filteredHabits.length})` },
            { id: 'workouts', label: `Workouts (${filteredTemplates.length})` },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`flex-1 py-2 px-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === t.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Phases Tab */}
      {tab === 'phases' && (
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
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            <label className="block">
              <span className="text-xs text-slate-500">Start Date</span>
              <input
                type="date"
                required
                value={phaseStart}
                onChange={(e) => setPhaseStart(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
              />
            </label>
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
              filteredPhases.map((p) => (
                <div
                  key={p.id}
                  className={`bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex items-start justify-between gap-3 ${
                    p.archived ? 'opacity-60' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-sm flex items-center gap-2">
                      {p.name}
                      {p.archived && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800">
                          Archived
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Starts {p.startDate}
                    </div>
                    {p.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{p.description}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPhase(p);
                        setPhaseName(p.name);
                        setPhaseStart(p.startDate);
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
                      aria-label={p.archived ? 'Restore phase' : 'Archive phase'}
                    >
                      {p.archived ? <RotateCcw className="w-4 h-4" /> : <Archive className="w-4 h-4" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => deletePhase(p.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      aria-label="Delete phase"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))
            )}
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
              <input
                type="text"
                value={habitCategory}
                onChange={(e) => setHabitCategory(e.target.value)}
                placeholder="Category"
                className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs"
              />
            </div>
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
                      aria-label={h.archived ? 'Restore habit' : 'Archive habit'}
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
                      <div className="text-sm font-medium truncate">{t.title}</div>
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
                        setTplDays(t.scheduledDays ?? []);
                        setTplPhaseId(t.phaseId ?? '');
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
                      aria-label={t.archived ? 'Restore template' : 'Archive template'}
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
    </div>
  );
}
