import type { ZoneDefinition } from '../types/models';

export const DEFAULT_MAX_HR = 190;
export const DEFAULT_FTP_WATTS = 220;

/**
 * Custom HR zones matched to your structured cycling workouts:
 * - Warm Up / Cool Down: 90–141 bpm
 * - Easy Flush (Low Z2): 135–152 bpm
 * - Main / Rolling Z2:   142–156 bpm
 */
export function buildCustomScreenshotHrZones(maxHr = DEFAULT_MAX_HR): ZoneDefinition[] {
  const safeMax = Math.max(165, maxHr);
  return [
    {
      id: 'hr_z1_rec',
      label: 'Z1',
      name: 'Warm Up / Cool Down',
      min: 90,
      max: 141,
      color: '#38bdf8',
      description: 'Easy warm up, cool down & recovery spinning',
    },
    {
      id: 'hr_z2_easy',
      label: 'Easy Z2',
      name: 'Easy Flush',
      min: 135,
      max: 152,
      color: '#10b981',
      description: 'Thu Easy Flush aerobic recovery (60m)',
    },
    {
      id: 'hr_z2_main',
      label: 'Z2',
      name: 'Main / Rolling Z2',
      min: 142,
      max: 156,
      color: '#f59e0b',
      description: 'Tue Weekday/Rolling Z2 & Sat Long Z2 target band',
    },
    {
      id: 'hr_z3_tempo',
      label: 'Z3',
      name: 'Tempo',
      min: 157,
      max: Math.min(168, safeMax - 12),
      color: '#f97316',
      description: 'Steady aerobic tempo',
    },
    {
      id: 'hr_z4_thresh',
      label: 'Z4',
      name: 'Threshold',
      min: Math.min(169, safeMax - 11),
      max: Math.min(179, safeMax - 5),
      color: '#ef4444',
      description: 'Sustained lactate threshold',
    },
    {
      id: 'hr_z5_vo2',
      label: 'Z5',
      name: 'VO2 Max',
      min: Math.min(180, safeMax - 4),
      max: safeMax,
      color: '#a855f7',
      description: 'High-intensity intervals',
    },
  ];
}

export function buildDefaultHrZones(maxHr = DEFAULT_MAX_HR): ZoneDefinition[] {
  return buildCustomScreenshotHrZones(maxHr);
}

export function buildDefaultPowerZones(ftp = DEFAULT_FTP_WATTS): ZoneDefinition[] {
  const pct = (p: number) => Math.round(ftp * p);
  return [
    { id: 'pwr_z1', label: 'Z1', name: 'Active Recovery', min: 0, max: pct(0.55), color: '#94a3b8' },
    { id: 'pwr_z2', label: 'Z2', name: 'Endurance', min: pct(0.55) + 1, max: pct(0.75), color: '#10b981' },
    { id: 'pwr_z3', label: 'Z3', name: 'Tempo', min: pct(0.75) + 1, max: pct(0.9), color: '#38bdf8' },
    { id: 'pwr_z4', label: 'Z4', name: 'Threshold', min: pct(0.9) + 1, max: pct(1.05), color: '#f59e0b' },
    { id: 'pwr_z5', label: 'Z5', name: 'VO2 Max', min: pct(1.05) + 1, max: pct(1.2), color: '#f97316' },
    { id: 'pwr_z6', label: 'Z6', name: 'Anaerobic', min: pct(1.2) + 1, max: pct(1.5), color: '#ef4444' },
  ];
}

export interface ZoneTimeBucket {
  zone: ZoneDefinition;
  samples: number;
  pct: number;
  estimatedMin: number;
}

/**
 * Computes time-in-zone distribution across numeric telemetry samples.
 * For overlapping custom bands (e.g., 135-152 vs 142-156), checks the most
 * specific matching band by ascending `max` so each sample maps cleanly to one bucket.
 */
export function computeZoneDistribution(
  values: number[],
  zones: ZoneDefinition[],
  totalSeconds?: number | null,
): ZoneTimeBucket[] {
  if (values.length === 0 || zones.length === 0) return [];
  const counts = new Array(zones.length).fill(0);
  const sorted = [...zones].sort((a, b) => a.min - b.min || a.max - b.max);

  for (const v of values) {
    // Prefer tightest matching band when custom zones overlap slightly
    let matchIdx = -1;
    let bestSpan = Infinity;
    for (let i = 0; i < sorted.length; i++) {
      if (v >= sorted[i].min && v <= sorted[i].max) {
        const span = sorted[i].max - sorted[i].min;
        if (span < bestSpan) {
          bestSpan = span;
          matchIdx = i;
        }
      }
    }
    if (matchIdx === -1) {
      matchIdx = v < sorted[0].min ? 0 : sorted.length - 1;
    }
    counts[matchIdx]++;
  }

  const total = values.length;
  const totalMin = totalSeconds && totalSeconds > 0 ? totalSeconds / 60 : total / 60;
  return sorted.map((zone, i) => ({
    zone,
    samples: counts[i],
    pct: total > 0 ? Math.round((counts[i] / total) * 100) : 0,
    estimatedMin: Number(((counts[i] / Math.max(1, total)) * totalMin).toFixed(1)),
  }));
}

export function getZoneLabelForValue(
  val: number | null | undefined,
  zones: ZoneDefinition[],
): string | null {
  if (val === null || val === undefined || !Number.isFinite(val) || zones.length === 0) return null;
  const sorted = [...zones].sort((a, b) => a.min - b.min || a.max - b.max);
  let best: ZoneDefinition | null = null;
  let bestSpan = Infinity;
  for (const z of sorted) {
    if (val >= z.min && val <= z.max) {
      const span = z.max - z.min;
      if (span < bestSpan) {
        bestSpan = span;
        best = z;
      }
    }
  }
  if (best) return best.label;
  return val < sorted[0].min ? sorted[0].label : sorted[sorted.length - 1].label;
}
