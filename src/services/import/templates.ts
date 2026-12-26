import * as XLSX from 'xlsx';
import type { AppBackupData, ImportTargetType } from '../../types/models';

const TEMPLATE_SAMPLES: Record<ImportTargetType, { headers: string[]; rows: (string | number)[][] }> = {
  habits: {
    headers: ['phase', 'start_date', 'habit', 'category', 'days', 'notes'],
    rows: [
      ['Phase 1: Foundation', '2026-01-05', 'Morning hydration (500 ml)', 'Recovery', 'Mon,Tue,Wed,Thu,Fri,Sat,Sun', 'Before coffee'],
      ['Phase 1: Foundation', '2026-01-05', '10-min hip mobility', 'Mobility', 'Mon,Tue,Wed,Thu,Fri,Sat', 'Light flow'],
      ['Phase 2: Build', '2026-02-02', 'Core stability (8 min)', 'Strength', 'Mon,Wed,Fri', 'Dead bug + plank'],
    ],
  },
  workouts: {
    headers: ['date', 'title', 'type', 'ride_type', 'duration_min', 'distance_km', 'avg_hr', 'hr_zone', 'rpe', 'sets', 'reps', 'weight', 'notes'],
    rows: [
      ['2026-01-06', 'Zone 2 Morning Ride', 'cycling', 'Zone 2 Endurance', 55, 24.5, 134, 'Z2', 5, '', '', '', 'Smooth cadence'],
      ['2026-01-07', 'Goblet Squat', 'strength', '', 35, '', '', '', 6, 3, '10', '16 kg', 'Controlled tempo'],
      ['2026-01-09', 'Hip & Thoracic Flow', 'mobility', '', 15, '', '', '', 3, '', '', '', 'Post-ride recovery'],
    ],
  },
  checkins: {
    headers: ['date', 'habit', 'completed', 'day_status', 'notes'],
    rows: [
      ['2026-01-06', 'Morning hydration (500 ml)', 'yes', 'normal', ''],
      ['2026-01-06', '10-min hip mobility', 'yes', 'normal', 'Felt looser after ride'],
      ['2026-01-07', 'Morning hydration (500 ml)', 'yes', 'travel', 'Flight day'],
    ],
  },
};

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function downloadCsvTemplate(target: ImportTargetType) {
  const { headers, rows } = TEMPLATE_SAMPLES[target];
  const csv = [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `cadence-${target}-template.csv`);
}

export function downloadXlsxTemplate(target: ImportTargetType) {
  const { headers, rows } = TEMPLATE_SAMPLES[target];
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, target);
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  triggerDownload(
    new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `cadence-${target}-template.xlsx`,
  );
}

export function exportBackupJson(data: AppBackupData) {
  const json = JSON.stringify(data, null, 2);
  const dateStamp = new Date().toISOString().slice(0, 10);
  triggerDownload(new Blob([json], { type: 'application/json' }), `cadence-backup-${dateStamp}.json`);
}

export function exportWorkoutsCsv(data: AppBackupData) {
  const headers = ['date', 'title', 'kind', 'ride_type', 'duration_min', 'distance_km', 'avg_hr', 'hr_zone', 'rpe', 'notes'];
  const rows = [...data.workoutSessions]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((w) => [
      w.date,
      w.title,
      w.kind,
      w.rideType ?? '',
      w.durationMin ?? '',
      w.distanceKm ?? '',
      w.avgHr ?? '',
      w.hrZone ?? '',
      w.rpe ?? '',
      w.notes ?? '',
    ]);
  const csv = [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `cadence-workouts-${new Date().toISOString().slice(0, 10)}.csv`);
}

export function exportCheckinsCsv(data: AppBackupData) {
  const habitById = new Map(data.habits.map((h) => [h.id, h.title]));
  const statusByDate = new Map(data.dayStatus.map((s) => [s.date, s.status]));
  const headers = ['date', 'habit', 'completed', 'day_status', 'notes'];
  const rows: (string | number)[][] = [];

  for (const log of [...data.dailyLogs].sort((a, b) => a.date.localeCompare(b.date))) {
    const daySt = statusByDate.get(log.date) ?? 'normal';
    for (const hid of log.completedHabitIds ?? []) {
      rows.push([log.date, habitById.get(hid) ?? hid, 'yes', daySt, log.notes ?? '']);
    }
  }
  const csv = [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `cadence-checkins-${new Date().toISOString().slice(0, 10)}.csv`);
}
