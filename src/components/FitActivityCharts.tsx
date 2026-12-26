import { useMemo } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ZoneDefinition } from '../types/models';
import { computeZoneDistribution } from '../utils/zones';
import { computeAerobicMetrics } from '../utils/aerobic';

interface FitActivityChartsProps {
  records: Record<string, unknown>[];
  timerSeconds: number | null;
  hrZones: ZoneDefinition[];
  powerZones: ZoneDefinition[];
}

interface TelemetryPoint {
  label: string;
  alt?: number;
  hr?: number;
  spd?: number;
  cad?: number;
  pwr?: number;
}

function stats(vals: number[]) {
  if (vals.length === 0) return null;
  const min = Math.min(...vals);
  const max = Math.max(...vals);
  const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
  return {
    min: Number(min.toFixed(1)),
    avg: Number(avg.toFixed(1)),
    max: Number(max.toFixed(1)),
  };
}

function TelemetryCard({
  title,
  unit,
  color,
  dataKey,
  points,
  rawValues,
}: {
  title: string;
  unit: string;
  color: string;
  dataKey: keyof TelemetryPoint;
  points: TelemetryPoint[];
  rawValues: number[];
}) {
  const s = useMemo(() => stats(rawValues), [rawValues]);
  if (!s) return null;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-soft space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums">
        <span className="font-semibold">{title}</span>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          Min <strong className="text-slate-800 dark:text-slate-200">{s.min}</strong> · Avg{' '}
          <strong style={{ color }}>{s.avg}</strong> · Max{' '}
          <strong className="text-slate-800 dark:text-slate-200">{s.max}</strong> {unit}
        </span>
      </div>
      <div className="h-40 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={points} margin={{ top: 4, right: 6, left: -24, bottom: 0 }}>
            <defs>
              <linearGradient id={`grad-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={color} stopOpacity={0.28} />
                <stop offset="95%" stopColor={color} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" strokeOpacity={0.18} />
            <XAxis dataKey="label" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} minTickGap={32} />
            <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} domain={['auto', 'auto']} />
            <Tooltip
              contentStyle={{
                borderRadius: '0.75rem',
                border: '1px solid #334155',
                backgroundColor: '#0f172a',
                color: '#f8fafc',
                fontSize: '12px',
              }}
            />
            <Area
              type="monotone"
              dataKey={dataKey}
              stroke={color}
              strokeWidth={2}
              fill={`url(#grad-${dataKey})`}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function FitActivityCharts({
  records,
  timerSeconds,
  hrZones,
  powerZones,
}: FitActivityChartsProps) {
  const numericSeries = (key: string) =>
    records
      .map((r) => r[key])
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  const altRaw = useMemo(() => numericSeries('altitude_m'), [records]);
  const hrRaw = useMemo(() => numericSeries('heart_rate_bpm'), [records]);
  const spdRaw = useMemo(() => numericSeries('speed_kmh'), [records]);
  const cadRaw = useMemo(() => numericSeries('cadence_rpm'), [records]);
  const pwrRaw = useMemo(() => numericSeries('power_w'), [records]);

  const points = useMemo<TelemetryPoint[]>(() => {
    if (records.length === 0) return [];
    const step = Math.max(1, Math.floor(records.length / 220));
    const out: TelemetryPoint[] = [];
    for (let i = 0; i < records.length; i += step) {
      const r = records[i];
      const distKm = typeof r.distance_km === 'number' ? `${r.distance_km.toFixed(1)}km` : `${i}`;
      out.push({
        label: distKm,
        alt: typeof r.altitude_m === 'number' ? r.altitude_m : undefined,
        hr: typeof r.heart_rate_bpm === 'number' ? r.heart_rate_bpm : undefined,
        spd: typeof r.speed_kmh === 'number' ? r.speed_kmh : undefined,
        cad: typeof r.cadence_rpm === 'number' ? r.cadence_rpm : undefined,
        pwr: typeof r.power_w === 'number' ? r.power_w : undefined,
      });
    }
    return out;
  }, [records]);

  const gpsRoute = useMemo(() => {
    const raw = records.filter(
      (r) => typeof r.latitude_deg === 'number' && typeof r.longitude_deg === 'number',
    ) as { latitude_deg: number; longitude_deg: number }[];
    if (raw.length < 2) return null;

    const lats = raw.map((p) => p.latitude_deg);
    const lons = raw.map((p) => p.longitude_deg);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLon = Math.min(...lons);
    const maxLon = Math.max(...lons);
    const midLatRad = ((minLat + maxLat) / 2) * (Math.PI / 180);
    const lonScale = Math.cos(midLatRad);

    const w = 520;
    const h = 220;
    const pad = 20;
    const dx = Math.max(1e-6, (maxLon - minLon) * lonScale);
    const dy = Math.max(1e-6, maxLat - minLat);
    const scale = Math.min((w - pad * 2) / dx, (h - pad * 2) / dy);
    const offsetX = (w - dx * scale) / 2;
    const offsetY = (h - dy * scale) / 2;

    const project = (lat: number, lon: number) => ({
      x: offsetX + (lon - minLon) * lonScale * scale,
      y: h - offsetY - (lat - minLat) * scale,
    });

    const step = Math.max(1, Math.floor(raw.length / 400));
    const coords: string[] = [];
    for (let i = 0; i < raw.length; i += step) {
      const p = project(raw[i].latitude_deg, raw[i].longitude_deg);
      coords.push(`${p.x.toFixed(1)},${p.y.toFixed(1)}`);
    }
    return {
      path: `M ${coords.join(' L ')}`,
      start: project(raw[0].latitude_deg, raw[0].longitude_deg),
      end: project(raw[raw.length - 1].latitude_deg, raw[raw.length - 1].longitude_deg),
      count: raw.length,
    };
  }, [records]);

  const hrDist = useMemo(
    () => computeZoneDistribution(hrRaw, hrZones, timerSeconds),
    [hrRaw, hrZones, timerSeconds],
  );
  const pwrDist = useMemo(
    () => computeZoneDistribution(pwrRaw, powerZones, timerSeconds),
    [pwrRaw, powerZones, timerSeconds],
  );
  const z2Zone = useMemo(
    () => hrZones.find((z) => z.label.toLowerCase() === 'z2') ?? null,
    [hrZones],
  );
  const aerobic = useMemo(
    () => computeAerobicMetrics(records, z2Zone?.min ?? 142, z2Zone?.max ?? 156),
    [records, z2Zone],
  );

  return (
    <div className="space-y-4">
      {(aerobic.efficiencyIndex !== null || aerobic.z2CompliancePct !== null) && (
        <div className="grid grid-cols-3 gap-3">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 shadow-soft text-center">
            <div className="text-[10px] text-slate-500 dark:text-slate-400">Efficiency (Spd/HR)</div>
            <div className="text-base font-bold tabular-nums mt-0.5 text-brand-600 dark:text-brand-400">
              {aerobic.efficiencyIndex ?? '—'}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 shadow-soft text-center">
            <div className="text-[10px] text-slate-500 dark:text-slate-400">HR Decoupling</div>
            <div
              className={`text-base font-bold tabular-nums mt-0.5 ${
                aerobic.decouplingPct === null
                  ? ''
                  : aerobic.decouplingPct <= 5
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
              }`}
            >
              {aerobic.decouplingPct !== null ? `${aerobic.decouplingPct}%` : '—'}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 shadow-soft text-center">
            <div className="text-[10px] text-slate-500 dark:text-slate-400">
              In Z2 ({z2Zone?.min ?? 142}–{z2Zone?.max ?? 156})
            </div>
            <div className="text-base font-bold tabular-nums mt-0.5">
              {aerobic.z2CompliancePct !== null ? `${aerobic.z2CompliancePct}%` : '—'}
            </div>
          </div>
        </div>
      )}

      {/* Offline GPS Route Preview */}
      {gpsRoute ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-soft space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold">Offline GPS Route Preview</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {gpsRoute.count.toLocaleString()} GPS points
            </span>
          </div>
          <svg
            viewBox="0 0 520 220"
            className="w-full h-52 sm:h-60 rounded-xl bg-slate-950 border border-slate-800"
          >
            <path
              d={gpsRoute.path}
              fill="none"
              stroke="#10b981"
              strokeWidth="2.6"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            <circle cx={gpsRoute.start.x} cy={gpsRoute.start.y} r="5.5" fill="#22c55e" stroke="#fff" strokeWidth="1.5" />
            <circle cx={gpsRoute.end.x} cy={gpsRoute.end.y} r="5.5" fill="#ef4444" stroke="#fff" strokeWidth="1.5" />
          </svg>
          <div className="flex items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" /> Start
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-rose-500" /> Finish
            </span>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-500 dark:text-slate-400 text-center">
          No GPS coordinates in this activity (indoor trainer or non-GPS file).
        </div>
      )}

      {/* Time in Zones */}
      {(hrDist.length > 0 || pwrDist.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {hrDist.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-soft space-y-2.5">
              <div className="text-xs font-semibold">Time in Heart Rate Zones</div>
              <div className="space-y-2">
                {hrDist.map((b) => (
                  <div key={b.zone.id} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-medium">
                        {b.zone.label} · {b.zone.name}{' '}
                        <span className="text-slate-400">
                          ({b.zone.min}–{b.zone.max} bpm)
                        </span>
                      </span>
                      <span className="tabular-nums font-semibold">
                        {b.estimatedMin} min ({b.pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${b.pct}%`, backgroundColor: b.zone.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {pwrDist.length > 0 && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-soft space-y-2.5">
              <div className="text-xs font-semibold">Time in Power Zones</div>
              <div className="space-y-2">
                {pwrDist.map((b) => (
                  <div key={b.zone.id} className="space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="font-medium">
                        {b.zone.label} · {b.zone.name}{' '}
                        <span className="text-slate-400">
                          ({b.zone.min}–{b.zone.max} W)
                        </span>
                      </span>
                      <span className="tabular-nums font-semibold">
                        {b.estimatedMin} min ({b.pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{ width: `${b.pct}%`, backgroundColor: b.zone.color }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Telemetry Metric Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <TelemetryCard title="Heart Rate" unit="bpm" color="#fb7185" dataKey="hr" points={points} rawValues={hrRaw} />
        <TelemetryCard title="Elevation Profile" unit="m" color="#38bdf8" dataKey="alt" points={points} rawValues={altRaw} />
        <TelemetryCard title="Speed" unit="km/h" color="#10b981" dataKey="spd" points={points} rawValues={spdRaw} />
        <TelemetryCard title="Cadence" unit="rpm" color="#f59e0b" dataKey="cad" points={points} rawValues={cadRaw} />
        <TelemetryCard title="Power" unit="W" color="#a855f7" dataKey="pwr" points={points} rawValues={pwrRaw} />
      </div>
    </div>
  );
}
