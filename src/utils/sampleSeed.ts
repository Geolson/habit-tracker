import type { DayStatusType, Habit, Phase, TrainingPlan, WorkoutTemplate } from '../types/models';
import { todayKey } from './dates';

export function buildFullCalendarSyncPreset(): {
  plan: TrainingPlan;
  phases: Phase[];
  habits: Habit[];
  workoutTemplates: WorkoutTemplate[];
  dayStatusEntries: { date: string; status: DayStatusType; note: string }[];
} {
  const now = new Date().toISOString();
  const planId = 'plan_cal_2027_base_build';

  const plan: TrainingPlan = {
    id: planId,
    name: '2027 Base & Build (Calendar)',
    description:
      'Synced from Google Calendar (Dec 29, 2026 – Feb 13, 2027): Shakeout & TVC trip, Phase 1 Base (W1–W3), and Phase 2 Build (W4–W6).',
    startDate: '2026-12-29',
    endDate: '2027-02-13',
    order: 1,
    archived: false,
    createdAt: now,
    updatedAt: now,
  };

  const phases: Phase[] = [
    {
      id: 'phase_0_shakeout',
      planId,
      name: 'Phase 0: Shakeout & Trip',
      order: 0,
      startDate: '2026-12-29',
      endDate: '2027-01-06',
      focusZone: 'Z1',
      description: 'Post-travel & pre-trip shakeout spins plus Thiruvananthapuram cycling trip (Jan 2–3).',
      archived: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'phase_1_foundation',
      planId,
      name: 'Phase 1: Base (W1–W3)',
      order: 1,
      startDate: '2027-01-07',
      endDate: '2027-01-23',
      focusZone: 'Z2',
      description: 'Tue Aerobic Z2 (60m) • Thu Easy Flush (60m) • Sat Long Z2 (120–150m).',
      archived: false,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'phase_2_build',
      planId,
      name: 'Phase 2: Build (W4–W6)',
      order: 2,
      startDate: '2027-01-25',
      endDate: '2027-02-13',
      focusZone: 'Z2',
      description: 'Mon Strength A • Tue Rolling Z2 (70–80m) • Thu Easy Flush (60m) • Fri Upper B • Sat Long Z2 (150–180m).',
      archived: false,
      createdAt: now,
      updatedAt: now,
    },
  ];

  const habits: Habit[] = [
    {
      id: 'habit_cal_morning_water',
      planId,
      title: 'Morning hydration (350–500 ml on waking)',
      phaseId: null,
      category: 'Hydration',
      targetDays: [0, 1, 2, 3, 4, 5, 6],
      order: 1,
      archived: false,
      notes: 'Before workouts or coffee.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'habit_cal_daily_fluid',
      planId,
      title: 'Daily fluid target (2.8–3.2 L; 4.5+ L Sat)',
      phaseId: null,
      category: 'Hydration',
      targetDays: [0, 1, 2, 3, 4, 5, 6],
      order: 2,
      archived: false,
      notes: 'Includes electrolytes on ride days.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'habit_cal_nutrition',
      planId,
      title: 'Hit daily protein & carb target',
      phaseId: null,
      category: 'Nutrition',
      targetDays: [0, 1, 2, 3, 4, 5, 6],
      order: 3,
      archived: false,
      notes: '~2,200 kcal / 150g P on strength days; ~3,100+ kcal on long rides.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'habit_cal_sleep',
      planId,
      title: 'Lights out on time (9:30 PM Fri)',
      phaseId: null,
      category: 'Sleep',
      targetDays: [0, 1, 2, 3, 4, 5, 6],
      order: 4,
      archived: false,
      notes: 'Protect 7.5 hrs before Saturday long rides.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'habit_cal_prep_sat',
      planId,
      title: 'Prep bottles & snacks for Sat long ride',
      phaseId: null,
      category: 'Prep',
      targetDays: [5], // Friday
      order: 5,
      archived: false,
      notes: '2× 750 ml bottles + carbs (50–65g/hr).',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const workoutTemplates: WorkoutTemplate[] = [
    // Phase 0: Shakeout Spins
    {
      id: 'tpl_p0_shakeout_tue',
      planId,
      title: 'Post-Travel Shakeout Spin',
      kind: 'cycling',
      phaseId: 'phase_0_shakeout',
      defaultDurationMin: 60,
      defaultRideType: 'Easy Flush',
      targetZone: 'Z1',
      scheduledDays: [2],
      order: 1,
      archived: false,
      notes: 'Sanguthurai Beach Flat Loop (24.3 km). Keep it light and easy.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tpl_p0_shakeout_thu',
      planId,
      title: 'Pre-Trip Shakeout Spin',
      kind: 'cycling',
      phaseId: 'phase_0_shakeout',
      defaultDurationMin: 60,
      defaultRideType: 'Easy Flush',
      targetZone: 'Z1',
      scheduledDays: [4],
      order: 2,
      archived: false,
      notes: 'Chothavilai Beach Coastal Loop (25.7 km). Pre-trip leg opener.',
      createdAt: now,
      updatedAt: now,
    },
    // Phase 1: Base (W1–W3)
    {
      id: 'tpl_p1_tue_aerobic',
      planId,
      title: 'P1: Weekday Aerobic Ride (60m)',
      kind: 'cycling',
      phaseId: 'phase_1_foundation',
      defaultDurationMin: 60,
      defaultRideType: 'Weekday Z2',
      targetZone: 'Z2',
      scheduledDays: [2],
      order: 3,
      archived: false,
      notes: 'W2 Sanguthurai Ext (26.7 km) • W3 Chothavilai Loop (25.7 km). Warm Up 10m (135–145) • Main 40m (142–156) • Cool Down 10m (90–141).',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tpl_p1_thu_flush',
      planId,
      title: 'P1: Easy Flush Ride (60m)',
      kind: 'cycling',
      phaseId: 'phase_1_foundation',
      defaultDurationMin: 60,
      defaultRideType: 'Easy Flush',
      targetZone: 'Easy Z2',
      scheduledDays: [4],
      order: 4,
      archived: false,
      notes: 'Sanguthurai Beach Flat Loop (24.3 km). Warm Up 10m (90–141) • Main 40m (135–152) • Cool Down 10m (90–141).',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tpl_p1_sat_long',
      planId,
      title: 'P1: Saturday Long Ride (120–150m)',
      kind: 'cycling',
      phaseId: 'phase_1_foundation',
      defaultDurationMin: 135,
      defaultRideType: 'Long Z2',
      targetZone: 'Z2',
      scheduledDays: [6],
      order: 5,
      archived: false,
      notes: 'W1 Manakudy (38 km, 120m) • W2 Kanniyakumari (52.2 km, 135m) • W3 Marthandam (51.2 km, 150m). HR 142–156 bpm.',
      createdAt: now,
      updatedAt: now,
    },
    // Phase 2: Build (W4–W6)
    ...buildPhase2BuildPreset(planId).workoutTemplates,
  ];

  const dayStatusEntries: { date: string; status: DayStatusType; note: string }[] = [
    { date: '2026-12-25', status: 'travel', note: 'Train to Nagercoil Town (NJT)' },
    { date: '2026-12-27', status: 'travel', note: 'Stay at Hotel City Square' },
    { date: '2026-12-28', status: 'travel', note: 'Train to Thiruvananthapuram C (TVC)' },
    { date: '2027-01-02', status: 'event', note: 'Thiruvananthapuram Cycling Trip (Outbound)' },
    { date: '2027-01-03', status: 'event', note: 'Thiruvananthapuram Cycling Trip (Return)' },
  ];

  return { plan, phases, habits, workoutTemplates, dayStatusEntries };
}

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

export function buildPhase2BuildPreset(planId?: string | null): {
  phase: Phase;
  workoutTemplates: WorkoutTemplate[];
} {
  const now = new Date().toISOString();
  const phaseId = 'phase_2_build';

  const phase: Phase = {
    id: phaseId,
    planId: planId ?? null,
    name: 'Phase 2: Build (W4–W6)',
    order: 2,
    startDate: '2027-01-25',
    endDate: '2027-02-13',
    focusZone: 'Z2',
    description:
      'Synced from Google Calendar: Mon Strength & Core A • Tue Rolling Z2 (70–80m) • Thu Easy Flush (60m) • Fri Upper & Core B • Sat Long Z2 (150–180m).',
    archived: false,
    createdAt: now,
    updatedAt: now,
  };

  const workoutTemplates: WorkoutTemplate[] = [
    {
      id: 'tpl_p2_strength_a',
      planId: planId ?? null,
      title: 'P2: Strength & Core A (25m)',
      kind: 'strength',
      phaseId,
      defaultDurationMin: 25,
      scheduledDays: [1], // Monday
      exercises: [
        { name: 'Contralateral Bulgarian Split Squat', sets: 3, reps: '8-10/leg', load: '12-18 kg', completed: false },
        { name: 'Single-Leg DB RDL', sets: 3, reps: '8-10/leg', load: '12-18 kg', completed: false },
        { name: 'Banded Pallof Press', sets: 3, reps: '12/side', load: '10 kg band', completed: false },
        { name: 'Dead Bug + Band Pull-Down', sets: 3, reps: '10/side', load: '10 kg band', completed: false },
      ],
      order: 10,
      archived: false,
      notes: '1x 24 kg adjustable DB + 10 kg band. Rest 60–75s between sets.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tpl_p2_tue_aerobic',
      planId: planId ?? null,
      title: 'P2: Weekday Aerobic Ride (70–80m)',
      kind: 'cycling',
      phaseId,
      defaultDurationMin: 80,
      defaultRideType: 'Rolling Z2',
      targetZone: 'Z2',
      scheduledDays: [2], // Tuesday
      order: 11,
      archived: false,
      notes: 'W4 Muttom/Rajakkamangalam (28.7 km, 70m) • W5–W6 Thuckalay Loop (31.8 km, 80m). HR 142–156 bpm.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tpl_p2_thu_flush',
      planId: planId ?? null,
      title: 'P2: Easy Flush Ride (60m)',
      kind: 'cycling',
      phaseId,
      defaultDurationMin: 60,
      defaultRideType: 'Easy Flush',
      targetZone: 'Easy Z2',
      scheduledDays: [4], // Thursday
      order: 12,
      archived: false,
      notes: 'Sanguthurai Beach Flat Loop (24.3 km). Warm Up 10m (90–141) • Main 40m (135–152) • Cool Down 10m.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tpl_p2_upper_b',
      planId: planId ?? null,
      title: 'P2: Upper Body & Core B (20m)',
      kind: 'strength',
      phaseId,
      defaultDurationMin: 20,
      scheduledDays: [5], // Friday
      exercises: [
        { name: 'Single-Arm Bent-Over DB Row', sets: 3, reps: '10-12/arm', load: '14-20 kg', completed: false },
        { name: 'Band Pull-Aparts', sets: 3, reps: '15', load: '10 kg band', completed: false },
        { name: 'Heavy Suitcase Carry / Side Plank', sets: 3, reps: '35-40s/side', load: '20-24 kg', completed: false },
        { name: 'Dead Bug + Band Pull-Down', sets: 3, reps: '10/side', load: '10 kg band', completed: false },
      ],
      order: 13,
      archived: false,
      notes: 'Zero heavy quad load before Saturday long ride.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'tpl_p2_sat_long',
      planId: planId ?? null,
      title: 'P2: Saturday Long Ride (150–180m)',
      kind: 'cycling',
      phaseId,
      defaultDurationMin: 165,
      defaultRideType: 'Long Z2',
      targetZone: 'Z2',
      scheduledDays: [6], // Saturday
      order: 14,
      archived: false,
      notes: 'W4 Kanniyakumari+5km (150m) • W5 Marthandam+10km (165m) • W6 Kanniyakumari+15km (~67 km, 180m). HR 142–156 bpm.',
      createdAt: now,
      updatedAt: now,
    },
  ];

  return { phase, workoutTemplates };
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
