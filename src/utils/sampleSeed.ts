import type { Habit, Phase, WorkoutTemplate } from '../types/models';
import { todayKey } from './dates';

export function buildStructuredCyclingTemplates(phaseId = 'phase_1_foundation'): WorkoutTemplate[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'tpl_tue_weekday_z2',
      title: 'Tue Weekday Z2 (60m)',
      kind: 'cycling',
      phaseId,
      defaultDurationMin: 60,
      defaultRideType: 'Weekday Z2',
      targetZone: 'Z2',
      scheduledDays: [2], // Tuesday
      order: 1,
      archived: false,
      notes: 'Warm Up 10m (135–145 bpm) • Cycling 40m (142–156 bpm) • Cool Down 10m (90–141 bpm)',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tpl_tue_rolling_z2',
      title: 'Tue Rolling Z2 (75m)',
      kind: 'cycling',
      phaseId,
      defaultDurationMin: 75,
      defaultRideType: 'Rolling Z2',
      targetZone: 'Z2',
      scheduledDays: [2], // Tuesday
      order: 2,
      archived: false,
      notes: 'Warm Up 10m (90–142 bpm) • Cycling 55m (142–156 bpm) • Cool Down 10m (90–141 bpm)',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tpl_thu_easy_flush',
      title: 'Thu Easy Flush (60m)',
      kind: 'cycling',
      phaseId,
      defaultDurationMin: 60,
      defaultRideType: 'Easy Flush',
      targetZone: 'Easy Z2',
      scheduledDays: [4], // Thursday
      order: 3,
      archived: false,
      notes: 'Warm Up 10m (90–141 bpm) • Cycling 40m (135–152 bpm) • Cool Down 10m (90–141 bpm)',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tpl_sat_long_z2',
      title: 'Sat Long Z2 (135m)',
      kind: 'cycling',
      phaseId,
      defaultDurationMin: 135,
      defaultRideType: 'Long Z2',
      targetZone: 'Z2',
      scheduledDays: [6], // Saturday
      order: 4,
      archived: false,
      notes: 'Warm Up 15m (135–145 bpm) • Cycling 105m (142–156 bpm) • Cool Down 15m (90–141 bpm)',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function buildSamplePhase1Seed(): {
  phases: Phase[];
  habits: Habit[];
  workoutTemplates: WorkoutTemplate[];
} {
  const now = new Date().toISOString();
  const today = todayKey();

  const phases: Phase[] = [
    {
      id: 'phase_1_foundation',
      name: 'Phase 1: Foundation',
      order: 1,
      startDate: today,
      focusZone: 'Z2',
      description: 'Keep it calm and consistent: build daily rhythm and Z2 aerobic base.',
      archived: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const habits: Habit[] = [
    {
      id: 'habit_hydrate',
      title: 'Morning hydration (500 ml)',
      phaseId: 'phase_1_foundation',
      category: 'Recovery',
      targetDays: [0, 1, 2, 3, 4, 5, 6],
      order: 1,
      archived: false,
      notes: 'Before coffee or morning check-in.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'habit_mobility',
      title: '10-min hip & thoracic mobility',
      phaseId: 'phase_1_foundation',
      category: 'Mobility',
      targetDays: [1, 2, 3, 4, 5, 6],
      order: 2,
      archived: false,
      notes: 'Light movement to stay loose between rides.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'habit_sleep',
      title: 'In bed by 10:30 PM',
      phaseId: 'phase_1_foundation',
      category: 'Sleep',
      targetDays: [0, 1, 2, 3, 4, 5, 6],
      order: 3,
      archived: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'habit_walk',
      title: '20-min easy outdoor walk',
      phaseId: 'phase_1_foundation',
      category: 'Aerobic',
      targetDays: [0, 2, 4, 6],
      order: 4,
      archived: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const workoutTemplates: WorkoutTemplate[] = [
    ...buildStructuredCyclingTemplates('phase_1_foundation'),
    {
      id: 'tpl_strength_base',
      title: 'Foundation Strength A',
      kind: 'strength',
      phaseId: 'phase_1_foundation',
      defaultDurationMin: 35,
      scheduledDays: [1, 3, 5],
      exercises: [
        { name: 'Goblet Squat', sets: 3, reps: '10', load: '16 kg', completed: false },
        { name: 'Romanian Deadlift', sets: 3, reps: '10', load: '24 kg', completed: false },
        { name: 'Push-Ups', sets: 3, reps: '12', load: 'BW', completed: false },
        { name: 'Dead Bug', sets: 2, reps: '10/side', load: 'BW', completed: false },
      ],
      order: 5,
      archived: false,
      notes: 'Controlled tempo, leave 2 reps in reserve.',
      createdAt: now,
      updatedAt: now,
    },
  ];

  return { phases, habits, workoutTemplates };
}
