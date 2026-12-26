import { useRef, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Download,
  FileArchive,
  Loader2,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { FitActivityCharts } from '../components/FitActivityCharts';
import { ConsolidatedFitReport } from '../components/ConsolidatedFitReport';
import {
  getDatasetRows,
  parseFitFilesAndZips,
  rowsToCsv,
  type ConvertedFitFile,
  type ExportDatasetType,
} from '../services/fit/fitConverter';
import {
  downsampleRecords,
  exportBatchAsZip,
  exportToGeoJson,
  exportToGpx,
  exportToTcx,
  triggerTextDownload,
} from '../services/fit/exporters';
import { getZoneLabelForValue } from '../utils/zones';
import { parseFlexibleDate, slugId, todayKey } from '../utils/dates';
import type { WorkoutKind, WorkoutSession } from '../types/models';

function formatDuration(sec: number | null): string {
  if (!sec || sec <= 0) return '—';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.round(sec % 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m ${s}s`;
}

function mapSportToKind(sport: string): WorkoutKind {
  const s = sport.toLowerCase();
  if (s.includes('cycl') || s.includes('bik') || s.includes('ride')) return 'cycling';
  if (s.includes('mob') || s.includes('yoga') || s.includes('stretch')) return 'mobility';
  return 'strength';
}

export function ActivitiesPage() {
  const { hrZones, powerZones, workoutSessions, saveWorkoutSession } = useAppData();

  const isAlreadyInLog = (f: ConvertedFitFile) => {
    const date = parseFlexibleDate(f.summary.startTime) ?? '';
    const title = f.fileName.replace(/\.fit$/i, '').replace(/[_-]+/g, ' ').trim().toLowerCase();
    return workoutSessions.some(
      (s) =>
        (s.sourceFile && s.sourceFile.toLowerCase() === f.fileName.toLowerCase()) ||
        (s.date === date && s.title.trim().toLowerCase() === title),
    );
  };

  const [files, setFiles] = useState<ConvertedFitFile[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewTab, setViewTab] = useState<'single' | 'report'>('single');
  const [parsing, setParsing] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [downsampleSec, setDownsampleSec] = useState(1);
  const [exportDataset, setExportDataset] = useState<ExportDatasetType>('records');
  const [banner, setBanner] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const selected = files.find((f) => f.id === selectedId) ?? files.find((f) => f.status === 'ok') ?? null;

  const handleFiles = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList).filter((f) => {
      const n = f.name.toLowerCase();
      return n.endsWith('.fit') || n.endsWith('.zip');
    });
    if (arr.length === 0) return;

    setParsing(true);
    setBanner('');
    try {
      const parsed = await parseFitFilesAndZips(arr);
      setFiles((prev) => {
        const merged = [...parsed, ...prev];
        if (!selectedId && parsed.length > 0) {
          const firstOk = parsed.find((x) => x.status === 'ok');
          if (firstOk) setSelectedId(firstOk.id);
        }
        return merged;
      });
      const okCount = parsed.filter((x) => x.status === 'ok').length;
      if (okCount > 1) setViewTab('report');
      setBanner(`Parsed ${okCount} FIT activity file${okCount === 1 ? '' : 's'} client-side.`);
    } finally {
      setParsing(false);
    }
  };

  const saveOneToLog = async (f: ConvertedFitFile) => {
    if (f.status !== 'ok') return;
    if (isAlreadyInLog(f)) {
      setSavedIds((prev) => new Set(prev).add(f.id));
      setBanner(`Skipped "${f.fileName}" — already saved in your Workout Log.`);
      return;
    }
    const now = new Date().toISOString();
    const date = parseFlexibleDate(f.summary.startTime) ?? todayKey();
    const kind = mapSportToKind(f.summary.sport);
    const hrZone = getZoneLabelForValue(f.summary.avgHeartRate, hrZones);
    const session: WorkoutSession = {
      id: slugId('ws_fit'),
      date,
      templateId: null,
      kind,
      title: f.fileName.replace(/\.fit$/i, '').replace(/[_-]+/g, ' '),
      durationMin: f.summary.timerSeconds ? Math.round(f.summary.timerSeconds / 60) : null,
      distanceKm: f.summary.distanceKm,
      avgHr: f.summary.avgHeartRate,
      avgCadence: f.summary.avgCadence,
      avgPower: f.summary.avgPower,
      avgSpeedKmh: f.summary.avgSpeedKmh,
      totalAscentM: f.summary.totalAscentM,
      hrZone,
      rpe: null,
      rideType: kind === 'cycling' ? f.summary.sport : null,
      sourceFile: f.fileName,
      exercises: [],
      notes: `Imported from ${f.fileName}`,
      createdAt: now,
      updatedAt: now,
    };
    await saveWorkoutSession(session, true);
    setSavedIds((prev) => new Set(prev).add(f.id));
    setBanner(`Saved "${session.title}" (${date}) to your Workout Log.`);
  };

  const saveAllToLog = async () => {
    let count = 0;
    let skipped = 0;
    for (const f of files) {
      if (f.status !== 'ok') continue;
      if (savedIds.has(f.id) || isAlreadyInLog(f)) {
        skipped++;
        continue;
      }
      await saveOneToLog(f);
      count++;
    }
    setBanner(
      `Saved ${count} new activity summari${count === 1 ? 'y' : 'es'}${
        skipped > 0 ? ` (${skipped} duplicate${skipped === 1 ? '' : 's'} skipped)` : ''
      }.`,
    );
  };

  const handleExportCsv = (f: ConvertedFitFile, ds: ExportDatasetType) => {
    const raw = getDatasetRows(f, ds);
    const rows = ds === 'records' ? downsampleRecords(raw, downsampleSec) : raw;
    const base = f.fileName.replace(/\.fit$/i, '');
    triggerTextDownload(rowsToCsv(rows), `${base}-${ds}.csv`, 'text/csv;charset=utf-8');
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">FIT Activities</h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Upload <code className="font-mono text-xs">.fit</code> files or a{' '}
            <code className="font-mono text-xs">.zip</code> archive for graphed telemetry, custom zone analysis, and export.
          </p>
        </div>

        {files.some((f) => f.status === 'ok') && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={saveAllToLog}
              className="px-3 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" /> Save All Summaries
            </button>
            <button
              type="button"
              onClick={() => exportBatchAsZip(files, exportDataset, downsampleSec)}
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <FileArchive className="w-3.5 h-3.5" /> Export All CSV (.zip)
            </button>
          </div>
        )}
      </div>

      {/* Upload Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          if (e.dataTransfer.files) handleFiles(e.dataTransfer.files);
        }}
        className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors bg-white dark:bg-slate-900 ${
          dragActive
            ? 'border-brand-500 bg-brand-50/40 dark:bg-brand-950/20'
            : 'border-slate-300 dark:border-slate-700'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept=".fit,.zip"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        {parsing ? (
          <div className="flex items-center justify-center gap-2 text-sm text-brand-600 dark:text-brand-400">
            <Loader2 className="w-5 h-5 animate-spin" />
            Decoding FIT binary telemetry locally…
          </div>
        ) : (
          <>
            <Upload className="w-7 h-7 mx-auto text-slate-400 mb-2" />
            <p className="text-sm font-medium">
              Drop <code className="font-mono text-xs">.fit</code> files or a{' '}
              <code className="font-mono text-xs">.zip</code> archive here
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Parsed 100% locally in your browser using <code className="font-mono">@garmin/fitsdk</code>.
              Raw GPS/HR telemetry never bloats your free Firestore quota.
            </p>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="mt-3 px-4 py-2 rounded-xl bg-slate-900 dark:bg-brand-600 text-white text-xs font-semibold hover:opacity-90"
            >
              Choose .fit or .zip Files
            </button>
          </>
        )}
      </div>

      {banner && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {banner}
        </div>
      )}

      {/* View Switcher + Parsed Files List / Consolidated Report */}
      {files.length > 0 && (
        <div className="flex gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 max-w-sm">
          <button
            type="button"
            onClick={() => setViewTab('single')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
              viewTab === 'single'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Single Activity
          </button>
          <button
            type="button"
            onClick={() => setViewTab('report')}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors ${
              viewTab === 'report'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Consolidated Report ({files.filter((f) => f.status === 'ok').length})
          </button>
        </div>
      )}

      {files.length > 0 && viewTab === 'report' && (
        <ConsolidatedFitReport
          files={files}
          hrZones={hrZones}
          powerZones={powerZones}
          onSelectActivity={(id) => {
            setSelectedId(id);
            setViewTab('single');
          }}
        />
      )}

      {files.length > 0 && viewTab === 'single' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* File List */}
          <div className="lg:col-span-4 space-y-2">
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
              Loaded Activities ({files.length})
            </div>
            {files.map((f) => {
              const isSel = selected?.id === f.id;
              const isSaved = savedIds.has(f.id) || isAlreadyInLog(f);
              return (
                <div
                  key={f.id}
                  onClick={() => f.status === 'ok' && setSelectedId(f.id)}
                  className={`rounded-2xl border p-3 cursor-pointer transition-colors ${
                    isSel
                      ? 'border-brand-500 bg-brand-50/60 dark:bg-brand-500/10'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{f.fileName}</div>
                      {f.status === 'error' ? (
                        <div className="text-[11px] text-rose-600 dark:text-rose-400 mt-0.5">
                          {f.errorMessage}
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {f.summary.sport} · {f.summary.distanceKm ?? '—'} km ·{' '}
                          {formatDuration(f.summary.timerSeconds)}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setFiles((prev) => prev.filter((x) => x.id !== f.id));
                      }}
                      className="p-1 text-slate-400 hover:text-rose-500 shrink-0"
                      aria-label="Remove file"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {f.status === 'ok' && (
                    <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 dark:border-slate-800/70">
                      <span className="text-[10px] text-slate-400 tabular-nums">
                        {f.recordCount.toLocaleString()} pts · {f.lapCount} laps
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          saveOneToLog(f);
                        }}
                        className={`text-[11px] font-semibold inline-flex items-center gap-1 ${
                          isSaved
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-brand-600 dark:text-brand-400 hover:underline'
                        }`}
                      >
                        <Save className="w-3 h-3" /> {isSaved ? 'Saved' : 'Save to Log'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Selected Activity Detail & Charts */}
          {selected && selected.status === 'ok' && (
            <div className="lg:col-span-8 space-y-4">
              {/* Summary Metrics */}
              <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-soft space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <Activity className="w-4 h-4 text-brand-500 shrink-0" />
                    <h2 className="text-sm font-semibold truncate">{selected.fileName}</h2>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {selected.summary.startTime.slice(0, 16).replace('T', ' ')}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                  <MetricTile label="Distance" value={selected.summary.distanceKm ? `${selected.summary.distanceKm} km` : '—'} />
                  <MetricTile label="Duration" value={formatDuration(selected.summary.timerSeconds)} />
                  <MetricTile label="Avg Speed" value={selected.summary.avgSpeedKmh ? `${selected.summary.avgSpeedKmh} km/h` : '—'} />
                  <MetricTile label="Avg HR" value={selected.summary.avgHeartRate ? `${selected.summary.avgHeartRate} bpm` : '—'} />
                  <MetricTile label="Avg Cadence" value={selected.summary.avgCadence ? `${selected.summary.avgCadence} rpm` : '—'} />
                  <MetricTile label="Avg Power" value={selected.summary.avgPower ? `${selected.summary.avgPower} W` : '—'} />
                  <MetricTile label="Elevation Gain" value={selected.summary.totalAscentM ? `${selected.summary.totalAscentM} m` : '—'} />
                  <MetricTile label="Records" value={selected.recordCount.toLocaleString()} />
                </div>

                {/* Export Controls */}
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-600 dark:text-slate-400 inline-flex items-center gap-1">
                      <Download className="w-3.5 h-3.5" /> Export:
                    </span>
                    <select
                      value={exportDataset}
                      onChange={(e) => setExportDataset(e.target.value as ExportDatasetType)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                    >
                      <option value="records">Records ({selected.recordCount})</option>
                      <option value="laps">Laps ({selected.lapCount})</option>
                      <option value="sessions">Sessions ({selected.sessionCount})</option>
                      <option value="events">Events ({selected.eventCount})</option>
                    </select>
                    <select
                      value={downsampleSec}
                      onChange={(e) => setDownsampleSec(Number(e.target.value))}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                    >
                      <option value={1}>Full (1s raw)</option>
                      <option value={5}>Every 5s</option>
                      <option value={10}>Every 10s</option>
                      <option value={30}>Every 30s</option>
                    </select>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleExportCsv(selected, exportDataset)}
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white"
                    >
                      CSV ({exportDataset})
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerTextDownload(
                          exportToGpx(selected, downsampleRecords(selected.records, downsampleSec)),
                          `${selected.fileName.replace(/\.fit$/i, '')}.gpx`,
                          'application/gpx+xml',
                        )
                      }
                      className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      GPX
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerTextDownload(
                          exportToTcx(selected, downsampleRecords(selected.records, downsampleSec)),
                          `${selected.fileName.replace(/\.fit$/i, '')}.tcx`,
                          'application/vnd.garmin.tcx+xml',
                        )
                      }
                      className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      TCX
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerTextDownload(
                          exportToGeoJson(selected, downsampleRecords(selected.records, downsampleSec)),
                          `${selected.fileName.replace(/\.fit$/i, '')}.geojson`,
                          'application/geo+json',
                        )
                      }
                      className="px-3 py-1.5 rounded-lg text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      GeoJSON
                    </button>
                  </div>
                </div>
              </div>

              {/* Charts */}
              <FitActivityCharts
                records={selected.records}
                timerSeconds={selected.summary.timerSeconds}
                hrZones={hrZones}
                powerZones={powerZones}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function MetricTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-slate-50 dark:bg-slate-950 p-2.5 border border-slate-100 dark:border-slate-800/80">
      <div className="text-[10px] text-slate-500 dark:text-slate-400">{label}</div>
      <div className="text-sm font-bold tabular-nums mt-0.5">{value}</div>
    </div>
  );
}
