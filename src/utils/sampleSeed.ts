import type { Habit, Phase, WorkoutTemplate } from '../types/models';
import { todayKey } from './dates';

/**
 * Neutral, editable starter Phase 1 plan offered to brand-new accounts.
 * Completely generic — contains no user-specific calendar data or routes.
 */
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
      description: 'Keep it calm and consistent: build daily rhythm before adding volume.',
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
      notes: 'Light movement to stay loose between sessions.',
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
      notes: 'Protect consistent recovery sleep.',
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
      notes: 'Easy movement outside.',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const workoutTemplates: WorkoutTemplate[] = [
    {
      id: 'tpl_zone2_ride',
      title: 'Easy Zone 2 Session',
      kind: 'cycling',
      phaseId: 'phase_1_foundation',
      defaultDurationMin: 45,
      defaultRideType: 'Zone 2 Endurance',
      targetZone: 'Z2',
      scheduledDays: [2, 4, 6],
      order: 1,
      archived: false,
      notes: 'Conversational aerobic pace.',
      createdAt: now,
      updatedAt: now,
    },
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
      order: 2,
      archived: false,
      notes: 'Controlled tempo, leave 2 reps in reserve.',
      createdAt: now,
      updatedAt: now,
    },
  ];

  return { phases, habits, workoutTemplates };
}
