import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import {
  addDays,
  DAY_SHORT,
  formatReadableDate,
  getDayOfWeek,
  getMonthGridDates,
  getWeekDates,
  isHabitScheduledOn,
  isPausedStatus,
  todayKey,
} from '../utils/dates';

export function ProgressPage() {
  const { phases, habits, dailyLogsMap, dayStatusMap, workoutSessions } = useAppData();
  const activePhases = useMemo(() => phases.filter((p) => !p.archived), [phases]);

  const phaseComparison = useMemo(() => {
    return activePhases.map((p) => {
      const start = p.startDate;
      const end = p.endDate || todayKey();
      const sessions = workoutSessions.filter((w) => w.date >= start && w.date <= end);
      const rides = sessions.filter((w) => w.kind === 'cycling');
      const strength = sessions.filter((w) => w.kind === 'strength');
      const totalKm = rides.reduce((s, w) => s + (w.distanceKm ?? 0), 0);
      const totalMin = sessions.reduce((s, w) => s + (w.durationMin ?? 0), 0);
      const hrVals = rides.map((w) => w.avgHr).filter((v): v is number => typeof v === 'number');
      const avgHr = hrVals.length > 0 ? Math.round(hrVals.reduce((a, b) => a + b, 0) / hrVals.length) : null;
      return { phase: p, rides: rides.length, strength: strength.length, totalKm: Number(totalKm.toFixed(1)), totalMin, avgHr };
    });
  }, [activePhases, workoutSessions]);
  const [monthCursor, setMonthCursor] = useState(() => {
    const d = new Date();
    return { year: d.getFullYear(), month: d.getMonth() };
  });

  const activeHabits = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const weekDates = useMemo(() => getWeekDates(todayKey()), []);
  const monthCells = useMemo(
    () => getMonthGridDates(monthCursor.year, monthCursor.month),
    [monthCursor],
  );
  const monthLabel = new Date(monthCursor.year, monthCursor.month, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  // Last 6 weeks trend data
  const trendData = useMemo(() => {
    const today = todayKey();
    return Array.from({ length: 6 }, (_, i) => {
      const anchor = addDays(today, (i - 5) * 7);
      const dates = getWeekDates(anchor);
      const label = formatReadableDate(dates[0], { month: 'short', day: 'numeric' });
      const minutes = workoutSessions
        .filter((w) => dates.includes(w.date))
        .reduce((s, w) => s + (w.durationMin ?? 0), 0);

      let scheduledTotal = 0;
      let completedTotal = 0;
      for (const dk of dates) {
        const st = dayStatusMap[dk]?.status ?? 'normal';
        if (isPausedStatus(st)) continue;
        const sched = activeHabits.filter((h) => isHabitScheduledOn(h, dk));
        scheduledTotal += sched.length;
        const doneIds = dailyLogsMap[dk]?.completedHabitIds ?? [];
        completedTotal += sched.filter((h) => doneIds.includes(h.id)).length;
      }
      const adherence = scheduledTotal > 0 ? Math.round((completedTotal / scheduledTotal) * 100) : 0;

      return { label, minutes, adherence };
    });
  }, [workoutSessions, activeHabits, dailyLogsMap, dayStatusMap]);

  const shiftMonth = (delta: number) => {
    const d = new Date(monthCursor.year, monthCursor.month + delta, 1);
    setMonthCursor({ year: d.getFullYear(), month: d.getMonth() });
  };

  const cellColor = (date: string, inMonth: boolean) => {
    if (!inMonth) return 'opacity-30';
    const st = dayStatusMap[date]?.status ?? 'normal';
    if (isPausedStatus(st)) {
      return 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300';
    }
    const sched = activeHabits.filter((h) => isHabitScheduledOn(h, date));
    if (sched.length === 0) return 'bg-slate-100 dark:bg-slate-800/60';
    const doneIds = dailyLogsMap[date]?.completedHabitIds ?? [];
    const ratio = sched.filter((h) => doneIds.includes(h.id)).length / sched.length;
    if (ratio === 0) return 'bg-slate-100 dark:bg-slate-800/60 text-slate-500';
    if (ratio < 0.5) return 'bg-brand-100 dark:bg-brand-900/60 text-brand-900 dark:text-brand-200';
    if (ratio < 1) return 'bg-brand-300 dark:bg-brand-700 text-brand-950 dark:text-white';
    return 'bg-brand-600 text-white';
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Progress</h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Weekly consistency, monthly rhythm, phase comparison, and training volume trends.
        </p>
      </div>

      {/* Phase-to-Phase Comparison */}
      {phaseComparison.length > 0 && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {phaseComparison.map((pc) => (
            <div
              key={pc.phase.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-soft space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold truncate">{pc.phase.name}</span>
                {pc.phase.focusZone && (
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300 font-semibold shrink-0">
                    {pc.phase.focusZone}
                  </span>
                )}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {pc.phase.startDate} → {pc.phase.endDate ?? 'ongoing'}
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs tabular-nums">
                <div>
                  <span className="text-slate-500">Rides:</span> <strong>{pc.rides}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Strength:</span> <strong>{pc.strength}</strong>
                </div>
                <div>
                  <span className="text-slate-500">Distance:</span> <strong>{pc.totalKm} km</strong>
                </div>
                <div>
                  <span className="text-slate-500">Volume:</span> <strong>{pc.totalMin}m</strong>
                </div>
                {pc.avgHr && (
                  <div className="col-span-2">
                    <span className="text-slate-500">Avg Ride HR:</span> <strong>{pc.avgHr} bpm</strong>
                  </div>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Weekly Checklist Grid */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft p-4 overflow-hidden">
        <h2 className="text-sm font-semibold mb-3">Weekly Checklist</h2>
        {activeHabits.length === 0 ? (
          <p className="text-sm text-slate-500 py-4 text-center">Add habits in Plan to see your grid.</p>
        ) : (
          <div className="overflow-x-auto -mx-4 px-4">
            <table className="w-full min-w-[460px] text-xs">
              <thead>
                <tr className="text-slate-500 dark:text-slate-400">
                  <th className="text-left font-medium pb-2 pr-3 w-44">Habit</th>
                  {weekDates.map((dk) => (
                    <th key={dk} className="text-center font-medium pb-2 px-1">
                      <div>{DAY_SHORT[getDayOfWeek(dk)]}</div>
                      <div className="text-[10px] opacity-70">{Number(dk.slice(8))}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {activeHabits.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 pr-3 font-medium truncate max-w-[180px]">{h.title}</td>
                    {weekDates.map((dk) => {
                      const done = (dailyLogsMap[dk]?.completedHabitIds ?? []).includes(h.id);
                      const paused = isPausedStatus(dayStatusMap[dk]?.status);
                      return (
                        <td key={dk} className="py-2 px-1 text-center">
                          <span
                            className={`inline-flex w-6 h-6 rounded-lg items-center justify-center ${
                              done
                                ? 'bg-brand-500 text-white'
                                : paused
                                  ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-700'
                                  : 'bg-slate-100 dark:bg-slate-800'
                            }`}
                          >
                            {done && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                          </span>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Heatmap + Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Monthly Calendar Heatmap */}
        <section className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft p-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold">{monthLabel}</h2>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Previous month"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Next month"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-slate-400 mb-1.5">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
              <span key={i}>{d}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {monthCells.map((cell) => (
              <div
                key={cell.date}
                title={cell.date}
                className={`aspect-square rounded-lg flex items-center justify-center text-[11px] font-medium ${cellColor(
                  cell.date,
                  cell.inMonth,
                )}`}
              >
                {Number(cell.date.slice(8))}
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between mt-3 text-[10px] text-slate-500 dark:text-slate-400">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-amber-200 dark:bg-amber-500/30" /> Paused
            </span>
            <span className="flex items-center gap-1">
              Less
              <span className="w-2.5 h-2.5 rounded bg-slate-200 dark:bg-slate-800" />
              <span className="w-2.5 h-2.5 rounded bg-brand-200 dark:bg-brand-900" />
              <span className="w-2.5 h-2.5 rounded bg-brand-400 dark:bg-brand-700" />
              <span className="w-2.5 h-2.5 rounded bg-brand-600" />
              More
            </span>
          </div>
        </section>

        {/* Trend Charts */}
        <div className="lg:col-span-7 space-y-5">
          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft p-4">
            <h2 className="text-sm font-semibold mb-3">Weekly Workout Volume (min)</h2>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={trendData} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '0.75rem',
                      border: '1px solid #334155',
                      backgroundColor: '#0f172a',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="minutes" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-soft p-4">
            <h2 className="text-sm font-semibold mb-3">Habit Adherence (%)</h2>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData} margin={{ top: 4, right: 8, left: -24, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" strokeOpacity={0.2} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '0.75rem',
                      border: '1px solid #334155',
                      backgroundColor: '#0f172a',
                      color: '#f8fafc',
                      fontSize: '12px',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="adherence"
                    stroke="#059669"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#10b981' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
