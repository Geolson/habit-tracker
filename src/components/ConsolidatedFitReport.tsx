import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Calendar, Download, FileJson } from 'lucide-react';
import type { ConvertedFitFile } from '../services/fit/fitConverter';
import { rowsToCsv } from '../services/fit/fitConverter';
import { triggerTextDownload } from '../services/fit/exporters';
import type { ZoneDefinition } from '../types/models';
import { computeZoneDistribution, getZoneLabelForValue } from '../utils/zones';
import { addDays, parseFlexibleDate, todayKey } from '../utils/dates';

interface ConsolidatedFitReportProps {
  files: ConvertedFitFile[];
  hrZones: ZoneDefinition[];
  powerZones: ZoneDefinition[];
  onSelectActivity?: (id: string) => void;
}

function fmtDuration(sec: number): string {
  if (!sec || sec <= 0) return '0m';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function avgNonNull(vals: (number | null)[]): number | null {
  const clean = vals.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (clean.length === 0) return null;
  return Number((clean.reduce((a, b) => a + b, 0) / clean.length).toFixed(1));
}

export function ConsolidatedFitReport({
  files,
  hrZones,
  powerZones,
  onSelectActivity,
}: ConsolidatedFitReportProps) {
  const okFiles = useMemo(() => files.filter((f) => f.status === 'ok'), [files]);

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const applyPreset = (preset: 'all' | '7d' | '30d' | 'month') => {
    const today = todayKey();
    if (preset === 'all') {
      setFromDate('');
      setToDate('');
    } else if (preset === '7d') {
      setFromDate(addDays(today, -6));
      setToDate(today);
    } else if (preset === '30d') {
      setFromDate(addDays(today, -29));
      setToDate(today);
    } else {
      setFromDate(`${today.slice(0, 7)}-01`);
      setToDate(today);
    }
  };

  const rows = useMemo(() => {
    return okFiles
      .map((f) => {
        const date = parseFlexibleDate(f.summary.startTime) ?? '';
        return {
          file: f,
          date,
          startTime: f.summary.startTime,
          sport: f.summary.sport,
          distanceKm: f.summary.distanceKm ?? 0,
          timerSec: f.summary.timerSeconds ?? 0,
          avgSpeedKmh: f.summary.avgSpeedKmh,
          avgHr: f.summary.avgHeartRate,
          hrZone: getZoneLabelForValue(f.summary.avgHeartRate, hrZones) ?? '—',
          avgCadence: f.summary.avgCadence,
          avgPower: f.summary.avgPower,
          ascentM: f.summary.totalAscentM ?? 0,
        };
      })
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [okFiles, hrZones]);

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (fromDate && r.date && r.date < fromDate) return false;
      if (toDate && r.date && r.date > toDate) return false;
      return true;
    });
  }, [rows, fromDate, toDate]);

  const totals = useMemo(() => {
    const totalDist = filtered.reduce((s, r) => s + r.distanceKm, 0);
    const totalSec = filtered.reduce((s, r) => s + r.timerSec, 0);
    const totalAscent = filtered.reduce((s, r) => s + r.ascentM, 0);
    return {
      count: filtered.length,
      distanceKm: Number(totalDist.toFixed(2)),
      timerSec: totalSec,
      ascentM: Math.round(totalAscent),
      avgSpeedKmh: avgNonNull(filtered.map((r) => r.avgSpeedKmh)),
      avgHr: avgNonNull(filtered.map((r) => r.avgHr)),
      avgCadence: avgNonNull(filtered.map((r) => r.avgCadence)),
      avgPower: avgNonNull(filtered.map((r) => r.avgPower)),
    };
  }, [filtered]);

  const hrDist = useMemo(() => {
    const samples: number[] = [];
    let totalSec = 0;
    for (const r of filtered) {
      totalSec += r.timerSec;
      for (const rec of r.file.records) {
        if (typeof rec.heart_rate_bpm === 'number' && Number.isFinite(rec.heart_rate_bpm)) {
          samples.push(rec.heart_rate_bpm);
        }
      }
    }
    return computeZoneDistribution(samples, hrZones, totalSec);
  }, [filtered, hrZones]);

  const pwrDist = useMemo(() => {
    const samples: number[] = [];
    let totalSec = 0;
    for (const r of filtered) {
      totalSec += r.timerSec;
      for (const rec of r.file.records) {
        if (typeof rec.power_w === 'number' && Number.isFinite(rec.power_w)) {
          samples.push(rec.power_w);
        }
      }
    }
    return computeZoneDistribution(samples, powerZones, totalSec);
  }, [filtered, powerZones]);

  const chartData = useMemo(
    () =>
      filtered.map((r) => ({
        label: r.date ? r.date.slice(5) : r.file.fileName.slice(0, 8),
        distanceKm: Number(r.distanceKm.toFixed(1)),
        minutes: Math.round(r.timerSec / 60),
      })),
    [filtered],
  );

  const exportRows = (subset: typeof rows, tag: string) => {
    const payload = subset.map((r) => ({
      date: r.date,
      file_name: r.file.fileName,
      sport: r.sport,
      distance_km: r.distanceKm,
      duration_min: Math.round(r.timerSec / 60),
      avg_speed_kmh: r.avgSpeedKmh ?? '',
      avg_hr_bpm: r.avgHr ?? '',
      hr_zone: r.hrZone,
      avg_cadence_rpm: r.avgCadence ?? '',
      avg_power_w: r.avgPower ?? '',
      total_ascent_m: r.ascentM,
      record_count: r.file.recordCount,
      lap_count: r.file.lapCount,
    }));
    triggerTextDownload(rowsToCsv(payload), `cadence-consolidated-${tag}.csv`, 'text/csv;charset=utf-8');
  };

  const exportJson = (subset: typeof rows, tag: string) => {
    const payload = {
      exportedAt: new Date().toISOString(),
      filter: { fromDate: fromDate || null, toDate: toDate || null },
      totals,
      hrZoneDistribution: hrDist.map((b) => ({
        zone: b.zone.label,
        name: b.zone.name,
        rangeBpm: `${b.zone.min}-${b.zone.max}`,
        estimatedMin: b.estimatedMin,
        pct: b.pct,
      })),
      activities: subset.map((r) => ({
        date: r.date,
        fileName: r.file.fileName,
        sport: r.sport,
        distanceKm: r.distanceKm,
        durationMin: Math.round(r.timerSec / 60),
        avgSpeedKmh: r.avgSpeedKmh,
        avgHr: r.avgHr,
        hrZone: r.hrZone,
        avgCadence: r.avgCadence,
        avgPower: r.avgPower,
        totalAscentM: r.ascentM,
      })),
    };
    triggerTextDownload(
      JSON.stringify(payload, null, 2),
      `cadence-consolidated-${tag}.json`,
      'application/json',
    );
  };

  return (
    <div className="space-y-4">
      {/* Date Range Filter & Export Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-soft space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Calendar className="w-4 h-4 text-brand-500" />
            Consolidated Report
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'Full Result (All)' },
                { id: '7d', label: 'Last 7d' },
                { id: '30d', label: 'Last 30d' },
                { id: 'month', label: 'This Month' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-brand-50 dark:hover:bg-brand-500/20 hover:text-brand-700"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <label className="block">
              <span className="text-[11px] text-slate-500">From date</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="mt-1 block rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-slate-500">To date</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="mt-1 block rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => exportRows(filtered, fromDate || toDate ? 'filtered' : 'all')}
              className="px-3 py-1.5 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Export Filtered CSV
            </button>
            <button
              type="button"
              disabled={rows.length === 0}
              onClick={() => exportRows(rows, 'full-result')}
              className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 disabled:opacity-50 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" /> Full CSV
            </button>
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={() => exportJson(filtered, fromDate || toDate ? 'filtered' : 'full')}
              className="px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 disabled:opacity-50 text-xs font-medium inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <FileJson className="w-3.5 h-3.5" /> JSON
            </button>
          </div>
        </div>
      </div>

      {/* KPI Totals */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Kpi label="Activities" value={String(totals.count)} />
        <Kpi label="Total Distance" value={`${totals.distanceKm} km`} />
        <Kpi label="Total Time" value={fmtDuration(totals.timerSec)} />
        <Kpi label="Total Ascent" value={`${totals.ascentM} m`} />
        <Kpi label="Avg Speed" value={totals.avgSpeedKmh ? `${totals.avgSpeedKmh} km/h` : '—'} />
        <Kpi label="Avg HR" value={totals.avgHr ? `${totals.avgHr} bpm` : '—'} />
        <Kpi label="Avg Cadence" value={totals.avgCadence ? `${totals.avgCadence} rpm` : '—'} />
        <Kpi label="Avg Power" value={totals.avgPower ? `${totals.avgPower} W` : '—'} />
      </div>

      {/* Consolidated Charts & Zone Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-6 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-soft space-y-2.5">
          <div className="text-xs font-semibold">Combined Time in HR Zones</div>
          {hrDist.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">No heart-rate telemetry in selected dates.</p>
          ) : (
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
          )}

          {pwrDist.length > 0 && (
            <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="text-xs font-semibold">Combined Time in Power Zones</div>
              {pwrDist.map((b) => (
                <div key={b.zone.id} className="flex items-center gap-2 text-[11px]">
                  <span className="w-10 font-semibold shrink-0">{b.zone.label}</span>
                  <div className="flex-1 h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${b.pct}%`, backgroundColor: b.zone.color }}
                    />
                  </div>
                  <span className="w-20 text-right tabular-nums text-slate-500">
                    {b.estimatedMin}m ({b.pct}%)
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-soft space-y-2">
          <div className="text-xs font-semibold">Distance by Activity (km)</div>
          {chartData.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">No matching activities in range.</p>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '0.75rem',
                      border: '1px solid #334155',
                      backgroundColor: '#0f172a',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="distanceKm" name="Distance (km)" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* Full Consolidated Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <h3 className="text-sm font-semibold">
            Activity Table ({filtered.length} of {rows.length})
          </h3>
          {(fromDate || toDate) && (
            <span className="text-[11px] text-slate-500">
              {fromDate || '…'} → {toDate || '…'}
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500">
              <tr>
                <th className="text-left font-semibold px-3 py-2">Date</th>
                <th className="text-left font-semibold px-3 py-2">File</th>
                <th className="text-left font-semibold px-3 py-2">Sport</th>
                <th className="text-right font-semibold px-3 py-2">Dist</th>
                <th className="text-right font-semibold px-3 py-2">Time</th>
                <th className="text-right font-semibold px-3 py-2">Avg Spd</th>
                <th className="text-right font-semibold px-3 py-2">Avg HR</th>
                <th className="text-center font-semibold px-3 py-2">Zone</th>
                <th className="text-right font-semibold px-3 py-2">Cad</th>
                <th className="text-right font-semibold px-3 py-2">Ascent</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80 tabular-nums">
              {filtered.map((r) => (
                <tr
                  key={r.file.id}
                  onClick={() => onSelectActivity?.(r.file.id)}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer"
                >
                  <td className="px-3 py-2 whitespace-nowrap">{r.date || '—'}</td>
                  <td className="px-3 py-2 max-w-[180px] truncate font-medium">{r.file.fileName}</td>
                  <td className="px-3 py-2 capitalize">{r.sport}</td>
                  <td className="px-3 py-2 text-right">{r.distanceKm.toFixed(2)} km</td>
                  <td className="px-3 py-2 text-right">{fmtDuration(r.timerSec)}</td>
                  <td className="px-3 py-2 text-right">{r.avgSpeedKmh ? `${r.avgSpeedKmh}` : '—'}</td>
                  <td className="px-3 py-2 text-right">{r.avgHr ?? '—'}</td>
                  <td className="px-3 py-2 text-center">
                    <span className="px-1.5 py-0.5 rounded bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 font-semibold text-[10px]">
                      {r.hrZone}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right">{r.avgCadence ?? '—'}</td>
                  <td className="px-3 py-2 text-right">{r.ascentM} m</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 shadow-soft text-center">
      <div className="text-[10px] text-slate-500 dark:text-slate-400">{label}</div>
      <div className="text-base font-bold tabular-nums mt-0.5">{value}</div>
    </div>
  );
}
