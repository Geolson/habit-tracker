import type { ZoneDefinition } from '../types/models';

export const DEFAULT_MAX_HR = 190;
export const DEFAULT_FTP_WATTS = 220;

export function buildDefaultHrZones(maxHr = DEFAULT_MAX_HR): ZoneDefinition[] {
  const pct = (p: number) => Math.round(maxHr * p);
  return [
    {
      id: 'hr_z1',
      label: 'Z1',
      name: 'Recovery',
      min: 0,
      max: pct(0.6),
      color: '#38bdf8',
      description: 'Very easy spinning & active recovery',
    },
    {
      id: 'hr_z2',
      label: 'Z2',
      name: 'Endurance',
      min: pct(0.6) + 1,
      max: pct(0.72),
      color: '#10b981',
      description: 'Conversational aerobic base',
    },
    {
      id: 'hr_z3',
      label: 'Z3',
      name: 'Tempo',
      min: pct(0.72) + 1,
      max: pct(0.82),
      color: '#f59e0b',
      description: 'Steady moderate aerobic pressure',
    },
    {
      id: 'hr_z4',
      label: 'Z4',
      name: 'Threshold',
      min: pct(0.82) + 1,
      max: pct(0.9),
      color: '#f97316',
      description: 'Lactate threshold / sustained effort',
    },
    {
      id: 'hr_z5',
      label: 'Z5',
      name: 'VO2 Max',
      min: pct(0.9) + 1,
      max: maxHr,
      color: '#ef4444',
      description: 'Short high-intensity intervals',
    },
  ];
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
 * For overlapping custom bands, picks the tightest matching band so each sample maps cleanly to one bucket.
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
