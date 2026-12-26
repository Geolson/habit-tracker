import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { ImportTargetType } from '../../types/models';

export interface ParsedTable {
  headers: string[];
  rows: Record<string, unknown>[];
  sheetNames?: string[];
  selectedSheet?: string;
}

export interface TargetFieldDef {
  key: string;
  label: string;
  required?: boolean;
  aliases: string[];
  hint?: string;
}

export const TARGET_FIELDS: Record<ImportTargetType, TargetFieldDef[]> = {
  habits: [
    { key: 'title', label: 'Habit Title', required: true, aliases: ['habit', 'title', 'name', 'item', 'activity'] },
    { key: 'phase', label: 'Phase Name', aliases: ['phase', 'stage', 'block', 'plan'] },
    { key: 'startDate', label: 'Phase Start Date', aliases: ['start_date', 'startdate', 'start', 'begin'] },
    { key: 'category', label: 'Category', aliases: ['category', 'group', 'tag', 'type'] },
    { key: 'days', label: 'Target Days (e.g. Mon,Wed,Fri)', aliases: ['days', 'target_days', 'schedule', 'frequency'] },
    { key: 'notes', label: 'Notes', aliases: ['notes', 'note', 'description', 'details', 'comment'] },
  ],
  workouts: [
    { key: 'date', label: 'Date', required: true, aliases: ['date', 'timestamp', 'day', 'workout_date'] },
    { key: 'title', label: 'Workout Title', aliases: ['title', 'workout', 'session', 'name', 'activity'] },
    { key: 'kind', label: 'Kind (cycling / strength / mobility)', aliases: ['kind', 'type', 'category', 'modality', 'sport'] },
    { key: 'rideType', label: 'Ride Type', aliases: ['ride_type', 'ridetype', 'zone', 'workout_type', 'subtype'] },
    { key: 'durationMin', label: 'Duration (min)', aliases: ['duration', 'duration_min', 'minutes', 'mins', 'time'] },
    { key: 'distanceKm', label: 'Distance (km)', aliases: ['distance', 'distance_km', 'km', 'dist'] },
    { key: 'avgHr', label: 'Avg HR (bpm)', aliases: ['avg_hr', 'avghr', 'heart_rate', 'hr', 'bpm'] },
    { key: 'hrZone', label: 'HR Zone', aliases: ['hr_zone', 'hrzone', 'zone'] },
    { key: 'rpe', label: 'RPE (1–10)', aliases: ['rpe', 'effort', 'perceived_effort', 'rating'] },
    { key: 'sets', label: 'Sets', aliases: ['sets', 'set_count'] },
    { key: 'reps', label: 'Reps', aliases: ['reps', 'repetitions'] },
    { key: 'load', label: 'Weight / Load', aliases: ['weight', 'load', 'resistance', 'kg', 'lbs'] },
    { key: 'notes', label: 'Notes', aliases: ['notes', 'note', 'comments', 'summary', 'details'] },
  ],
  checkins: [
    { key: 'date', label: 'Date', required: true, aliases: ['date', 'timestamp', 'day', 'log_date'] },
    { key: 'habit', label: 'Habit Name', required: true, aliases: ['habit', 'title', 'name', 'item', 'activity'] },
    { key: 'completed', label: 'Completed (yes/no/true/1)', aliases: ['completed', 'done', 'status', 'checked', 'value'] },
    { key: 'dayStatus', label: 'Day Status (normal/travel/rest/event)', aliases: ['day_status', 'daystatus', 'day_type'] },
    { key: 'notes', label: 'Notes', aliases: ['notes', 'note', 'comment', 'details'] },
  ],
};

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function autoMapColumns(
  headers: string[],
  target: ImportTargetType,
): Record<string, string> {
  const fields = TARGET_FIELDS[target];
  const mapping: Record<string, string> = {};
  const usedHeaders = new Set<string>();

  for (const field of fields) {
    // 1. Exact normalized match
    let matched = headers.find((h) => {
      if (usedHeaders.has(h)) return false;
      const norm = normalizeHeader(h);
      return field.aliases.includes(norm) || norm === normalizeHeader(field.key);
    });

    // 2. Substring fallback
    if (!matched) {
      matched = headers.find((h) => {
        if (usedHeaders.has(h)) return false;
        const norm = normalizeHeader(h);
        return field.aliases.some((alias) => norm.includes(alias) || alias.includes(norm));
      });
    }

    if (matched) {
      mapping[field.key] = matched;
      usedHeaders.add(matched);
    } else {
      mapping[field.key] = '';
    }
  }

  return mapping;
}

export function parseCsvText(text: string): ParsedTable {
  const result = Papa.parse<Record<string, unknown>>(text.trim(), {
    header: true,
    skipEmptyLines: true,
    dynamicTyping: false,
    transformHeader: (h) => h.trim(),
  });
  const headers = result.meta.fields?.filter(Boolean) ?? [];
  return {
    headers,
    rows: result.data.filter((row) =>
      Object.values(row).some((v) => v !== null && v !== undefined && String(v).trim() !== ''),
    ),
  };
}

export function parseCsvFile(file: File): Promise<ParsedTable> {
  return new Promise((resolve, reject) => {
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: false,
      transformHeader: (h) => h.trim(),
      complete: (result) => {
        const headers = result.meta.fields?.filter(Boolean) ?? [];
        const rows = result.data.filter((row) =>
          Object.values(row).some((v) => v !== null && v !== undefined && String(v).trim() !== ''),
        );
        resolve({ headers, rows });
      },
      error: (err) => reject(err),
    });
  });
}

export async function readWorkbookSheets(file: File): Promise<{
  workbook: XLSX.WorkBook;
  sheetNames: string[];
}> {
  const buf = await file.arrayBuffer();
  const workbook = XLSX.read(buf, { type: 'array', cellDates: false });
  return { workbook, sheetNames: workbook.SheetNames };
}

export function parseWorkbookSheet(workbook: XLSX.WorkBook, sheetName: string): ParsedTable {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) return { headers: [], rows: [], sheetNames: workbook.SheetNames, selectedSheet: sheetName };
  const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: true,
  });
  const headerSet = new Set<string>();
  for (const row of jsonRows) {
    for (const k of Object.keys(row)) {
      if (k && !k.startsWith('__EMPTY')) headerSet.add(k.trim());
    }
  }
  const headers = Array.from(headerSet);
  const rows = jsonRows
    .map((r) => {
      const normalized: Record<string, unknown> = {};
      for (const h of headers) normalized[h] = r[h] ?? '';
      return normalized;
    })
    .filter((r) => Object.values(r).some((v) => String(v ?? '').trim() !== ''));

  return {
    headers,
    rows,
    sheetNames: workbook.SheetNames,
    selectedSheet: sheetName,
  };
}
