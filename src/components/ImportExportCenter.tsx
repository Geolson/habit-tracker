import { useMemo, useRef, useState } from 'react';
import type * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileJson,
  FileSpreadsheet,
  ListPlus,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import {
  autoMapColumns,
  parseCsvFile,
  parseCsvText,
  parseWorkbookSheet,
  readWorkbookSheets,
  TARGET_FIELDS,
  type ParsedTable,
} from '../services/import/parsers';
import { runGuidedImport, validateRows } from '../services/import/importer';
import {
  downloadCsvTemplate,
  downloadXlsxTemplate,
  exportBackupJson,
  exportCheckinsCsv,
  exportWorkoutsCsv,
} from '../services/import/templates';
import type {
  AppBackupData,
  DuplicateStrategy,
  ImportSummary,
  ImportTargetType,
} from '../types/models';
import { todayKey } from '../utils/dates';

type SourceTab = 'file' | 'paste' | 'batch' | 'json';

interface BatchHabitRow {
  phase: string;
  title: string;
  category: string;
  days: string;
}

export function ImportExportCenter() {
  const {
    userId,
    demoMode,
    phases,
    habits,
    dailyLogs,
    dayStatusList,
    workoutSessions,
    savePhase,
    saveHabit,
    saveWorkoutSession,
    restoreBackup,
    getBackupSnapshot,
  } = useAppData();

  const [sourceTab, setSourceTab] = useState<SourceTab>('file');
  const [target, setTarget] = useState<ImportTargetType>('workouts');
  const [preferDMY, setPreferDMY] = useState(true);
  const [duplicateStrategy, setDuplicateStrategy] = useState<DuplicateStrategy>('skip');

  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [parsed, setParsed] = useState<ParsedTable | null>(null);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [pasteText, setPasteText] = useState('');
  const [dragActive, setDragActive] = useState(false);

  const [jsonBackup, setJsonBackup] = useState<AppBackupData | null>(null);
  const [jsonMode, setJsonMode] = useState<'merge' | 'replace'>('merge');

  const [batchRows, setBatchRows] = useState<BatchHabitRow[]>([
    { phase: 'Phase 1: Foundation', title: '', category: '', days: 'Mon,Tue,Wed,Thu,Fri,Sat,Sun' },
  ]);

  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [message, setMessage] = useState<string>('');
  const [error, setError] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const applyParsedTable = (table: ParsedTable, nextTarget: ImportTargetType = target) => {
    setParsed(table);
    setMapping(autoMapColumns(table.headers, nextTarget));
    setSummary(null);
    setError('');
    setMessage('');
  };

  const handleTargetChange = (nextTarget: ImportTargetType) => {
    setTarget(nextTarget);
    if (parsed) {
      setMapping(autoMapColumns(parsed.headers, nextTarget));
    }
    setSummary(null);
  };

  const handleDataFile = async (file: File) => {
    setError('');
    setMessage('');
    setSummary(null);
    const ext = file.name.toLowerCase().split('.').pop() ?? '';
    try {
      if (ext === 'csv' || ext === 'tsv' || ext === 'txt') {
        setWorkbook(null);
        const table = await parseCsvFile(file);
        applyParsedTable(table);
      } else if (ext === 'xlsx' || ext === 'xls') {
        const { workbook: wb, sheetNames } = await readWorkbookSheets(file);
        setWorkbook(wb);
        const first = sheetNames[0];
        if (first) {
          const table = parseWorkbookSheet(wb, first);
          applyParsedTable(table);
        }
      } else if (ext === 'json') {
        setSourceTab('json');
        await handleJsonFile(file);
      } else {
        setError('Unsupported file type. Please choose a .csv, .xlsx, .xls, or .json file.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to read file.');
    }
  };

  const handleSheetChange = (sheetName: string) => {
    if (!workbook) return;
    const table = parseWorkbookSheet(workbook, sheetName);
    applyParsedTable(table);
  };

  const handleParsePaste = () => {
    setError('');
    setSummary(null);
    if (!pasteText.trim()) {
      setError('Paste rows copied from Google Sheets, Excel, or CSV first.');
      return;
    }
    // Support tab-separated or comma-separated automatically via papaparse
    const table = parseCsvText(pasteText);
    if (table.headers.length === 0 || table.rows.length === 0) {
      setError('Could not detect headers and rows. Make sure the first row contains column names.');
      return;
    }
    applyParsedTable(table);
  };

  const handleJsonFile = async (file: File) => {
    setError('');
    setMessage('');
    try {
      const text = await file.text();
      const data = JSON.parse(text) as AppBackupData;
      if (!data || (!Array.isArray(data.habits) && !Array.isArray(data.workoutSessions))) {
        setError('Invalid backup JSON format.');
        return;
      }
      setJsonBackup(data);
    } catch {
      setError('Could not parse JSON backup file.');
    }
  };

  const validation = useMemo(() => {
    if (!parsed) return null;
    return validateRows(target, parsed.rows, mapping, preferDMY);
  }, [parsed, target, mapping, preferDMY]);

  const handleRunImport = async () => {
    if (!parsed || !validation) return;
    if (validation.validRows.length === 0) {
      setError('No valid rows to import. Check your column mapping.');
      return;
    }

    setBusy(true);
    setError('');
    setMessage('');
    setProgress({ done: 0, total: validation.validRows.length });

    try {
      if (demoMode) {
        // In demo mode, insert rows through context helpers so UI reflects changes immediately
        let imported = 0;
        const now = new Date().toISOString();
        if (target === 'habits') {
          for (const r of validation.validRows) {
            const title = String(r[mapping.title] ?? '').trim();
            if (!title) continue;
            await saveHabit(
              {
                id: `habit_${Date.now()}_${imported}`,
                title,
                category: String(r[mapping.category] ?? '').trim(),
                targetDays: [0, 1, 2, 3, 4, 5, 6],
                order: habits.length + imported + 1,
                archived: false,
                notes: String(r[mapping.notes] ?? '').trim(),
                createdAt: now,
                updatedAt: now,
              },
              true,
            );
            imported++;
          }
        } else if (target === 'workouts') {
          for (const r of validation.validRows) {
            const date = String(r[mapping.date] ?? todayKey()).slice(0, 10);
            const title = String(r[mapping.title] ?? 'Imported Workout').trim();
            await saveWorkoutSession(
              {
                id: `ws_${Date.now()}_${imported}`,
                date,
                kind: 'cycling',
                title,
                durationMin: Number(r[mapping.durationMin]) || null,
                distanceKm: Number(r[mapping.distanceKm]) || null,
                avgHr: Number(r[mapping.avgHr]) || null,
                rpe: Number(r[mapping.rpe]) || null,
                notes: String(r[mapping.notes] ?? '').trim(),
                createdAt: now,
                updatedAt: now,
              },
              true,
            );
            imported++;
          }
        }
        setProgress({ done: imported, total: validation.validRows.length });
        setSummary({
          imported,
          updated: 0,
          skipped: validation.validRows.length - imported,
          errors: validation.invalidRows.length,
        });
      } else {
        const res = await runGuidedImport({
          userId,
          target,
          validRows: validation.validRows,
          invalidCount: validation.invalidRows.length,
          mapping,
          duplicateStrategy,
          preferDMY,
          existingPhases: phases,
          existingHabits: habits,
          existingDailyLogs: dailyLogs,
          existingDayStatus: dayStatusList,
          existingWorkouts: workoutSessions,
          onProgress: (done, total) => setProgress({ done, total }),
        });
        setSummary(res);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreJson = async () => {
    if (!jsonBackup) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const count = await restoreBackup(jsonBackup, jsonMode, (done, total) =>
        setProgress({ done, total }),
      );
      setMessage(`Restored ${count} records (${jsonMode} mode).`);
      setJsonBackup(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  const handleSaveBatchHabits = async () => {
    const valid = batchRows.filter((r) => r.title.trim() !== '');
    if (valid.length === 0) {
      setError('Enter at least one habit title.');
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const now = new Date().toISOString();
      const phaseMap = new Map(phases.map((p) => [p.name.toLowerCase(), p.id]));
      let added = 0;

      for (const row of valid) {
        let phaseId: string | null = null;
        if (row.phase.trim()) {
          const key = row.phase.trim().toLowerCase();
          if (phaseMap.has(key)) {
            phaseId = phaseMap.get(key)!;
          } else {
            const newId = `phase_${Date.now().toString(36)}_${added}`;
            await savePhase(
              {
                id: newId,
                name: row.phase.trim(),
                order: phases.length + phaseMap.size + 1,
                startDate: todayKey(),
                archived: false,
                createdAt: now,
                updatedAt: now,
              },
              true,
            );
            phaseMap.set(key, newId);
            phaseId = newId;
          }
        }
        await saveHabit(
          {
            id: `habit_${Date.now().toString(36)}_${added}`,
            title: row.title.trim(),
            phaseId,
            category: row.category.trim(),
            targetDays: [0, 1, 2, 3, 4, 5, 6],
            order: habits.length + added + 1,
            archived: false,
            createdAt: now,
            updatedAt: now,
          },
          true,
        );
        added++;
      }

      setMessage(`Added ${added} habit${added === 1 ? '' : 's'} to your plan.`);
      setBatchRows([{ phase: 'Phase 1: Foundation', title: '', category: '', days: 'Mon,Tue,Wed,Thu,Fri,Sat,Sun' }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Batch add failed.');
    } finally {
      setBusy(false);
    }
  };

  const fields = TARGET_FIELDS[target];
  const requiredMissing = fields.filter((f) => f.required && !mapping[f.key]);

  return (
    <div className="space-y-5">
      {/* Backup Exports & Starter Templates */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-soft">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Download className="w-4 h-4 text-brand-600 dark:text-brand-400" />
            Export &amp; Backup
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            All exports run locally in your browser. Nothing is sent to a third-party server.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => exportBackupJson(getBackupSnapshot())}
              className="px-3 py-2 rounded-xl text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white inline-flex items-center gap-1.5"
            >
              <FileJson className="w-3.5 h-3.5" /> Full JSON Backup
            </button>
            <button
              type="button"
              onClick={() => exportWorkoutsCsv(getBackupSnapshot())}
              className="px-3 py-2 rounded-xl text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Workouts CSV
            </button>
            <button
              type="button"
              onClick={() => exportCheckinsCsv(getBackupSnapshot())}
              className="px-3 py-2 rounded-xl text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Check-ins CSV
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 shadow-soft">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <FileSpreadsheet className="w-4 h-4 text-sky-600 dark:text-sky-400" />
            Starter Templates
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Download pre-filled headers for{' '}
            <strong className="capitalize">{target}</strong> in CSV or Excel format.
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => downloadCsvTemplate(target)}
              className="px-3 py-2 rounded-xl text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Download .csv template
            </button>
            <button
              type="button"
              onClick={() => downloadXlsxTemplate(target)}
              className="px-3 py-2 rounded-xl text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              Download .xlsx template
            </button>
          </div>
        </div>
      </div>

      {/* Main Guided Import Wizard */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-5 shadow-soft">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">Import Center</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Client-side parsing for CSV, Excel (.xlsx/.xls), JSON restore, quick paste, or batch form.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'file', label: 'CSV / Excel', icon: Upload },
                { id: 'paste', label: 'Paste', icon: ClipboardPaste },
                { id: 'batch', label: 'Quick Form', icon: ListPlus },
                { id: 'json', label: 'JSON Restore', icon: FileJson },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSourceTab(id);
                  setError('');
                  setMessage('');
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                  sourceTab === id
                    ? 'bg-slate-900 text-white dark:bg-brand-600'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Step 1: Target Selector (for CSV/Excel/Paste) */}
        {(sourceTab === 'file' || sourceTab === 'paste') && (
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              1. Choose import target
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'habits', label: 'Habits / Phase Plan' },
                  { id: 'workouts', label: 'Workout Logs' },
                  { id: 'checkins', label: 'Daily Habit Check-ins' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleTargetChange(opt.id)}
                  className={`py-2.5 px-3 rounded-xl text-xs font-semibold border text-left transition-colors ${
                    target === opt.id
                      ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* File Drag-and-Drop / Picker */}
        {sourceTab === 'file' && (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleDataFile(f);
            }}
            className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
              dragActive
                ? 'border-brand-500 bg-brand-50/50 dark:bg-brand-950/20'
                : 'border-slate-300 dark:border-slate-700'
            }`}
          >
            <Upload className="w-7 h-7 mx-auto text-slate-400 mb-2" />
            <p className="text-sm font-medium">
              Drop a <code className="font-mono text-xs">.csv</code>,{' '}
              <code className="font-mono text-xs">.xlsx</code>, or{' '}
              <code className="font-mono text-xs">.xls</code> file here
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              or select a file from your phone or computer
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.xlsx,.xls,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleDataFile(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-3 px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-slate-800 text-white hover:opacity-90"
            >
              Choose File
            </button>
          </div>
        )}

        {/* Excel Sheet Picker */}
        {sourceTab === 'file' && parsed?.sheetNames && parsed.sheetNames.length > 1 && (
          <label className="block max-w-xs">
            <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              Select workbook tab / sheet
            </span>
            <select
              value={parsed.selectedSheet ?? ''}
              onChange={(e) => handleSheetChange(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm"
            >
              {parsed.sheetNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        )}

        {/* Quick Paste Tab */}
        {sourceTab === 'paste' && (
          <div className="space-y-2.5">
            <textarea
              rows={5}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={'date\ttitle\ttype\tduration_min\tdistance_km\n2026-01-06\tZone 2 Ride\tcycling\t50\t22.4'}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            <button
              type="button"
              onClick={handleParsePaste}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white"
            >
              Parse Pasted Rows
            </button>
          </div>
        )}

        {/* Structured Batch Quick-Add Form */}
        {sourceTab === 'batch' && (
          <div className="space-y-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Add multiple habits (and auto-create phases) without touching a spreadsheet.
            </p>
            <div className="space-y-2">
              {batchRows.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40"
                >
                  <input
                    type="text"
                    value={row.phase}
                    onChange={(e) =>
                      setBatchRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, phase: e.target.value } : r)),
                      )
                    }
                    placeholder="Phase name"
                    className="sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={row.title}
                    onChange={(e) =>
                      setBatchRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, title: e.target.value } : r)),
                      )
                    }
                    placeholder="Habit title"
                    className="sm:col-span-5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                  />
                  <input
                    type="text"
                    value={row.category}
                    onChange={(e) =>
                      setBatchRows((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, category: e.target.value } : r)),
                      )
                    }
                    placeholder="Category"
                    className="sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setBatchRows((prev) => prev.filter((_, i) => i !== idx))}
                    className="sm:col-span-1 flex items-center justify-center p-2 text-slate-400 hover:text-rose-500"
                    aria-label="Remove row"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() =>
                  setBatchRows((prev) => [
                    ...prev,
                    { phase: prev[prev.length - 1]?.phase ?? '', title: '', category: '', days: 'Daily' },
                  ])
                }
                className="px-3 py-2 rounded-xl text-xs font-medium border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> Add Row
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleSaveBatchHabits}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-50"
              >
                {busy ? 'Saving…' : 'Save All Rows'}
              </button>
            </div>
          </div>
        )}

        {/* JSON Backup Restore Tab */}
        {sourceTab === 'json' && (
          <div className="space-y-3">
            <input
              ref={jsonInputRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleJsonFile(f);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => jsonInputRef.current?.click()}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-2"
            >
              <FileJson className="w-4 h-4" /> Select Backup .json File
            </button>

            {jsonBackup && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50 dark:bg-slate-950/60">
                <div className="text-xs font-semibold">
                  Loaded backup ({jsonBackup.exportedAt?.slice(0, 10) ?? 'unknown date'})
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400">
                  {jsonBackup.phases?.length ?? 0} phases · {jsonBackup.habits?.length ?? 0} habits ·{' '}
                  {jsonBackup.dailyLogs?.length ?? 0} daily logs ·{' '}
                  {jsonBackup.workoutSessions?.length ?? 0} workouts
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setJsonMode('merge')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                      jsonMode === 'merge'
                        ? 'border-brand-500 bg-brand-50 text-brand-700 dark:bg-brand-500/15 dark:text-brand-300'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Merge with existing
                  </button>
                  <button
                    type="button"
                    onClick={() => setJsonMode('replace')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                      jsonMode === 'replace'
                        ? 'border-rose-500 bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    Replace all data
                  </button>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleRestoreJson}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-brand-600 hover:bg-brand-700 text-white disabled:opacity-50"
                >
                  {busy ? 'Restoring…' : `Restore Backup (${jsonMode})`}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Steps 2–5: Preview, Interactive Mapping, Validation & Chunked Import */}
        {(sourceTab === 'file' || sourceTab === 'paste') && parsed && (
          <div className="space-y-5 pt-4 border-t border-slate-200 dark:border-slate-800">
            {/* Step 2: Preview first rows */}
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                2. Preview ({parsed.rows.length} total rows detected)
              </div>
              <div className="hidden sm:block overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-950">
                    <tr>
                      {parsed.headers.map((h) => (
                        <th key={h} className="text-left font-semibold px-3 py-2 border-b border-slate-200 dark:border-slate-800 whitespace-nowrap">
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {parsed.rows.slice(0, 6).map((row, idx) => (
                      <tr key={idx}>
                        {parsed.headers.map((h) => (
                          <td key={h} className="px-3 py-1.5 whitespace-nowrap max-w-[180px] truncate">
                            {String(row[h] ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {/* Mobile stacked card preview (zero horizontal scroll) */}
              <div className="sm:hidden space-y-2">
                {parsed.rows.slice(0, 3).map((row, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 text-xs space-y-1 bg-slate-50 dark:bg-slate-950"
                  >
                    <div className="font-semibold text-slate-400">Row {idx + 1}</div>
                    {parsed.headers.slice(0, 5).map((h) => (
                      <div key={h} className="flex justify-between gap-2">
                        <span className="text-slate-500 truncate">{h}</span>
                        <span className="font-medium truncate">{String(row[h] ?? '—')}</span>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>

            {/* Step 3: Interactive Column Mapping */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  3. Map columns to fields
                </div>
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <span>Ambiguous dates:</span>
                  <select
                    value={preferDMY ? 'dmy' : 'mdy'}
                    onChange={(e) => setPreferDMY(e.target.value === 'dmy')}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                  >
                    <option value="dmy">DD/MM/YYYY</option>
                    <option value="mdy">MM/DD/YYYY</option>
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {fields.map((f) => (
                  <label
                    key={f.key}
                    className="block rounded-xl border border-slate-200 dark:border-slate-800 p-2.5 bg-slate-50/50 dark:bg-slate-950/40"
                  >
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      {f.label}
                      {f.required && <span className="text-rose-500 ml-0.5">*</span>}
                    </span>
                    <select
                      value={mapping[f.key] ?? ''}
                      onChange={(e) => setMapping((prev) => ({ ...prev, [f.key]: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs"
                    >
                      <option value="">— Ignore —</option>
                      {parsed.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>

            {/* Step 4: Validation & Duplicate Strategy */}
            {validation && (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                  4. Validation &amp; duplicate handling
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-medium">
                    {validation.validRows.length} valid
                  </span>
                  {validation.invalidRows.length > 0 && (
                    <span className="px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 font-medium">
                      {validation.invalidRows.length} invalid (will be skipped)
                    </span>
                  )}
                </div>

                {validation.invalidRows.length > 0 && (
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-3 text-xs text-amber-800 dark:text-amber-200 max-h-32 overflow-y-auto space-y-1">
                    {validation.invalidRows.slice(0, 10).map((err) => (
                      <div key={err.rowNumber} className="flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          Row {err.rowNumber}: {err.reason}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { value: 'skip', label: 'Skip duplicates' },
                      { value: 'overwrite', label: 'Overwrite existing' },
                      { value: 'new', label: 'Import as new' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setDuplicateStrategy(opt.value)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        duplicateStrategy === opt.value
                          ? 'border-brand-500 bg-brand-50 dark:bg-brand-500/15 text-brand-700 dark:text-brand-300'
                          : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Step 5: Chunked Batch Write Button & Progress */}
            <div className="space-y-2.5 pt-2">
              {requiredMissing.length > 0 && (
                <p className="text-xs text-rose-600 dark:text-rose-400">
                  Map required field(s): {requiredMissing.map((f) => f.label).join(', ')}
                </p>
              )}

              <button
                type="button"
                disabled={busy || requiredMissing.length > 0 || !validation || validation.validRows.length === 0}
                onClick={handleRunImport}
                className="px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-2"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                {busy
                  ? `Importing… (${progress?.done ?? 0}/${progress?.total ?? 0})`
                  : `Import ${validation?.validRows.length ?? 0} Valid Row(s)`}
              </button>

              {busy && progress && progress.total > 0 && (
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden max-w-md">
                  <div
                    className="h-full bg-brand-500 transition-all"
                    style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* Feedback Banners */}
        {error && (
          <div className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 p-3 text-xs text-rose-700 dark:text-rose-300">
            {error}
          </div>
        )}

        {message && (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {message}
          </div>
        )}

        {summary && (
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-3.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2 font-medium">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Imported {summary.imported}, updated {summary.updated}, skipped {summary.skipped}
              {summary.errors > 0 ? `, ${summary.errors} invalid` : ''}.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
