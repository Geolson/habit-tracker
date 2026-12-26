export interface AerobicMetrics {
  /** Speed-to-HR efficiency index: (avgSpeedKmh / avgHr) * 100 */
  efficiencyIndex: number | null;
  /** First-half vs second-half HR/speed drift percentage (positive = cardiac drift). */
  decouplingPct: number | null;
  /** Percent of HR samples within target band (default Z2 142–156 bpm). */
  z2CompliancePct: number | null;
}

/**
 * Computes aerobic efficiency (EF) and cardiac drift (decoupling) across FIT record rows.
 * Only uses moving samples with valid heart rate (> 60 bpm) and speed (> 5 km/h).
 */
export function computeAerobicMetrics(
  records: Record<string, unknown>[],
  targetMinHr = 142,
  targetMaxHr = 156,
): AerobicMetrics {
  const hrAll: number[] = [];
  const moving: { hr: number; spd: number }[] = [];

  for (const r of records) {
    const hr = typeof r.heart_rate_bpm === 'number' && Number.isFinite(r.heart_rate_bpm) ? r.heart_rate_bpm : null;
    const spd = typeof r.speed_kmh === 'number' && Number.isFinite(r.speed_kmh) ? r.speed_kmh : null;
    if (hr !== null && hr > 50) hrAll.push(hr);
    if (hr !== null && spd !== null && hr > 60 && spd > 5) {
      moving.push({ hr, spd });
    }
  }

  const z2CompliancePct =
    hrAll.length > 0
      ? Math.round((hrAll.filter((h) => h >= targetMinHr && h <= targetMaxHr).length / hrAll.length) * 100)
      : null;

  if (moving.length < 10) {
    return { efficiencyIndex: null, decouplingPct: null, z2CompliancePct };
  }

  const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
  const fullEf = avg(moving.map((m) => m.spd)) / avg(moving.map((m) => m.hr));

  const mid = Math.floor(moving.length / 2);
  const first = moving.slice(0, mid);
  const second = moving.slice(mid);
  const ef1 = avg(first.map((m) => m.spd)) / avg(first.map((m) => m.hr));
  const ef2 = avg(second.map((m) => m.spd)) / avg(second.map((m) => m.hr));
  const decouplingPct = ef1 > 0 ? Number((((ef1 - ef2) / ef1) * 100).toFixed(1)) : null;

  return {
    efficiencyIndex: Number((fullEf * 100).toFixed(1)),
    decouplingPct,
    z2CompliancePct,
  };
}
