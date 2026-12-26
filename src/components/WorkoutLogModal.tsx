import React, { useState } from 'react';
import { Bike, Check, Dumbbell, Plus, StretchHorizontal, Trash2, X } from 'lucide-react';
import type { ExerciseItem, WorkoutKind, WorkoutSession, WorkoutTemplate } from '../types/models';
import { useAppData } from '../context/AppDataContext';
import { slugId } from '../utils/dates';

interface WorkoutLogModalProps {
  date: string;
  initialTemplate?: WorkoutTemplate | null;
  initialSession?: WorkoutSession | null;
  onClose: () => void;
  onSave: (session: WorkoutSession, isNew: boolean) => Promise<void>;
  onDelete?: (id: string) => Promise<void>;
}

export function WorkoutLogModal({
  date,
  initialTemplate,
  initialSession,
  onClose,
  onSave,
  onDelete,
}: WorkoutLogModalProps) {
  const { hrZones } = useAppData();
  const isEditing = Boolean(initialSession);
  const [kind, setKind] = useState<WorkoutKind>(
    initialSession?.kind ?? initialTemplate?.kind ?? 'cycling',
  );
  const [title, setTitle] = useState(
    initialSession?.title ?? initialTemplate?.title ?? '',
  );
  const [sessionDate, setSessionDate] = useState(initialSession?.date ?? date);
  const [durationMin, setDurationMin] = useState(
    String(initialSession?.durationMin ?? initialTemplate?.defaultDurationMin ?? ''),
  );
  const [distanceKm, setDistanceKm] = useState(String(initialSession?.distanceKm ?? ''));
  const [avgHr, setAvgHr] = useState(String(initialSession?.avgHr ?? ''));
  const [hrZone, setHrZone] = useState(initialSession?.hrZone ?? '');
  const [rideType, setRideType] = useState(
    initialSession?.rideType ?? initialTemplate?.defaultRideType ?? '',
  );
  const [rpe, setRpe] = useState<string>(initialSession?.rpe ? String(initialSession.rpe) : '');
  const [notes, setNotes] = useState(initialSession?.notes ?? initialTemplate?.notes ?? '');
  const [exercises, setExercises] = useState<ExerciseItem[]>(
    initialSession?.exercises?.length
      ? initialSession.exercises
      : initialTemplate?.exercises?.map((e) => ({ ...e, completed: false })) ?? [],
  );
  const [saving, setSaving] = useState(false);

  const addExerciseRow = () => {
    setExercises((prev) => [...prev, { name: '', sets: 3, reps: '10', load: '', completed: false }]);
  };

  const updateExercise = (idx: number, patch: Partial<ExerciseItem>) => {
    setExercises((prev) => prev.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  };

  const removeExercise = (idx: number) => {
    setExercises((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const numOrNull = (val: string) => {
        if (!val.trim()) return null;
        const n = Number(val);
        return Number.isFinite(n) ? n : null;
      };
      const session: WorkoutSession = {
        id: initialSession?.id ?? slugId('ws'),
        date: sessionDate,
        templateId: initialSession?.templateId ?? initialTemplate?.id ?? null,
        kind,
        title: title.trim() || (kind === 'cycling' ? 'Cycling Session' : kind === 'mobility' ? 'Mobility Flow' : 'Strength Session'),
        durationMin: numOrNull(durationMin),
        distanceKm: kind === 'cycling' ? numOrNull(distanceKm) : null,
        avgHr: kind === 'cycling' ? numOrNull(avgHr) : null,
        hrZone: kind === 'cycling' ? hrZone.trim() || null : null,
        rideType: kind === 'cycling' ? rideType.trim() || null : null,
        rpe: rpe ? Math.min(10, Math.max(1, Number(rpe))) : null,
        exercises:
          kind !== 'cycling'
            ? exercises.filter((ex) => ex.name.trim() !== '')
            : [],
        notes: notes.trim(),
        createdAt: initialSession?.createdAt ?? now,
        updatedAt: now,
      };
      await onSave(session, !isEditing);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white dark:bg-slate-900 w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold">
            {isEditing ? 'Edit Workout Session' : 'Log Workout'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto px-5 py-4 space-y-4">
          {/* Kind selector */}
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: 'cycling', label: 'Cycling', icon: Bike },
                { value: 'strength', label: 'Strength', icon: Dumbbell },
                { value: 'mobility', label: 'Mobility', icon: StretchHorizontal },
              ] as const
            ).map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                onClick={() => setKind(value)}
                className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-medium border transition-colors ${
                  kind === value
                    ? 'bg-brand-50 dark:bg-brand-500/15 border-brand-500 text-brand-700 dark:text-brand-300'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Title</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={kind === 'cycling' ? 'Zone 2 Morning Ride' : 'Foundation Strength A'}
                className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Date</span>
              <input
                type="date"
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </label>
          </div>

          {/* Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Duration (min)</span>
              <input
                type="number"
                min="0"
                max="1440"
                value={durationMin}
                onChange={(e) => setDurationMin(e.target.value)}
                placeholder="45"
                className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </label>

            {kind === 'cycling' && (
              <>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Distance (km)</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={distanceKm}
                    onChange={(e) => setDistanceKm(e.target.value)}
                    placeholder="22.5"
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Avg HR (bpm)</span>
                  <input
                    type="number"
                    min="30"
                    max="240"
                    value={avgHr}
                    onChange={(e) => setAvgHr(e.target.value)}
                    placeholder="135"
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">HR Zone</span>
                  <select
                    value={hrZone}
                    onChange={(e) => setHrZone(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  >
                    <option value="">Select…</option>
                    {hrZones.map((z) => (
                      <option key={z.id} value={z.label}>
                        {z.label} {z.name} ({z.min}–{z.max})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block col-span-2 sm:col-span-2">
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Ride Type</span>
                  <input
                    type="text"
                    value={rideType}
                    onChange={(e) => setRideType(e.target.value)}
                    placeholder="Zone 2 Endurance, Sweet Spot, Long Ride…"
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                </label>
              </>
            )}

            <label className="block">
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">RPE (1–10)</span>
              <input
                type="number"
                min="1"
                max="10"
                value={rpe}
                onChange={(e) => setRpe(e.target.value)}
                placeholder="5"
                className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </label>
          </div>

          {/* Strength / Mobility Exercises */}
          {kind !== 'cycling' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Exercises
                </span>
                <button
                  type="button"
                  onClick={addExerciseRow}
                  className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Add exercise
                </button>
              </div>
              {exercises.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                  No exercises added yet. Tap “Add exercise” to track sets, reps, and load.
                </p>
              ) : (
                <div className="space-y-2">
                  {exercises.map((ex, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 bg-slate-50/70 dark:bg-slate-950/50 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => updateExercise(idx, { completed: !ex.completed })}
                          aria-label="Toggle exercise complete"
                          className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 transition-colors ${
                            ex.completed
                              ? 'bg-brand-500 border-brand-500 text-white'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {ex.completed && <Check className="w-3.5 h-3.5" />}
                        </button>
                        <input
                          type="text"
                          value={ex.name}
                          onChange={(e) => updateExercise(idx, { name: e.target.value })}
                          placeholder="Exercise name"
                          className="flex-1 min-w-0 bg-transparent text-sm font-medium focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => removeExercise(idx)}
                          className="p-1 text-slate-400 hover:text-rose-500"
                          aria-label="Remove exercise"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-3 gap-2 pl-8">
                        <input
                          type="number"
                          min="1"
                          value={ex.sets ?? ''}
                          onChange={(e) =>
                            updateExercise(idx, { sets: e.target.value ? Number(e.target.value) : null })
                          }
                          placeholder="Sets"
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                        />
                        <input
                          type="text"
                          value={ex.reps}
                          onChange={(e) => updateExercise(idx, { reps: e.target.value })}
                          placeholder="Reps"
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                        />
                        <input
                          type="text"
                          value={ex.load ?? ''}
                          onChange={(e) => updateExercise(idx, { load: e.target.value })}
                          placeholder="Load (kg/BW)"
                          className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <label className="block">
            <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Notes</span>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="How did the session feel?"
              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500 resize-none"
            />
          </label>

          <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            {isEditing && onDelete && initialSession ? (
              <button
                type="button"
                onClick={async () => {
                  await onDelete(initialSession.id);
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 rounded-xl text-sm font-semibold bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-60 transition-colors"
              >
                {saving ? 'Saving…' : isEditing ? 'Save Changes' : 'Save Workout'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
