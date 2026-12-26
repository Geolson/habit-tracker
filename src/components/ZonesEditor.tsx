import { useState } from 'react';
import { Check, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import type { ZoneDefinition } from '../types/models';
import { buildCustomScreenshotHrZones, buildDefaultHrZones, buildDefaultPowerZones } from '../utils/zones';
import { buildStructuredCyclingTemplates } from '../utils/sampleSeed';
import { slugId } from '../utils/dates';

const COLOR_SWATCHES = ['#94a3b8', '#10b981', '#38bdf8', '#f59e0b', '#f97316', '#ef4444', '#a855f7'];

export function ZonesEditor() {
  const { hrZones, powerZones, maxHr, restingHr, ftpWatts, updateProfileSettings, saveWorkoutTemplate, phases } = useAppData();

  const [hrDraft, setHrDraft] = useState<ZoneDefinition[]>(hrZones);
  const [pwrDraft, setPwrDraft] = useState<ZoneDefinition[]>(powerZones);
  const [maxHrInput, setMaxHrInput] = useState(String(maxHr));
  const [restHrInput, setRestHrInput] = useState(restingHr ? String(restingHr) : '');
  const [ftpInput, setFtpInput] = useState(String(ftpWatts));
  const [mode, setMode] = useState<'hr' | 'power'>('hr');
  const [savedBanner, setSavedBanner] = useState(false);

  const list = mode === 'hr' ? hrDraft : pwrDraft;
  const setList = mode === 'hr' ? setHrDraft : setPwrDraft;
  const unit = mode === 'hr' ? 'bpm' : 'W';

  const updateZone = (idx: number, patch: Partial<ZoneDefinition>) => {
    setList((prev) => prev.map((z, i) => (i === idx ? { ...z, ...patch } : z)));
  };

  const addZone = () => {
    const nextIdx = list.length + 1;
    const prevMax = list[list.length - 1]?.max ?? 100;
    setList((prev) => [
      ...prev,
      {
        id: slugId(mode === 'hr' ? 'hr_z' : 'pwr_z'),
        label: `Z${nextIdx}`,
        name: `Custom Zone ${nextIdx}`,
        min: prevMax + 1,
        max: prevMax + 20,
        color: COLOR_SWATCHES[nextIdx % COLOR_SWATCHES.length],
        description: '',
      },
    ]);
  };

  const removeZone = (idx: number) => {
    setList((prev) => prev.filter((_, i) => i !== idx));
  };

  const autoCalc = () => {
    if (mode === 'hr') {
      const m = Math.min(240, Math.max(100, Number(maxHrInput) || 190));
      setHrDraft(buildDefaultHrZones(m));
    } else {
      const f = Math.min(800, Math.max(50, Number(ftpInput) || 220));
      setPwrDraft(buildDefaultPowerZones(f));
    }
  };

  const handleSave = async () => {
    const mHr = Math.min(240, Math.max(100, Number(maxHrInput) || 190));
    const rHr = restHrInput.trim() ? Math.min(120, Math.max(25, Number(restHrInput))) : null;
    const ftp = Math.min(800, Math.max(50, Number(ftpInput) || 220));

    await updateProfileSettings({
      maxHr: mHr,
      restingHr: rHr,
      ftpWatts: ftp,
      hrZones: hrDraft,
      powerZones: pwrDraft,
    });
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 2500);
  };

  const applyPresetFromScreenshots = async () => {
    const mHr = Math.min(240, Math.max(100, Number(maxHrInput) || 190));
    const customZones = buildCustomScreenshotHrZones(mHr);
    setHrDraft(customZones);
    await updateProfileSettings({ maxHr: mHr, hrZones: customZones });
    const phaseId = phases.find((p) => !p.archived)?.id ?? 'phase_1_foundation';
    const templates = buildStructuredCyclingTemplates(phaseId);
    for (const tpl of templates) {
      await saveWorkoutTemplate(tpl, true);
    }
    setSavedBanner(true);
    setTimeout(() => setSavedBanner(false), 3000);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-brand-200 dark:border-brand-800/60 bg-brand-50/70 dark:bg-brand-950/20 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-brand-900 dark:text-brand-200">
          <div className="font-semibold">Quick Preset: Your 4 Structured Rides &amp; Custom HR Bands</div>
          <div className="opacity-85 mt-0.5">
            Warm Up/Cool Down 90–141 • Easy Flush 135–152 • Main/Rolling Z2 142–156 bpm • Tue/Thu/Sat rides
          </div>
        </div>
        <button
          type="button"
          onClick={applyPresetFromScreenshots}
          className="px-3.5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold shrink-0"
        >
          Apply Zones &amp; 4 Rides
        </button>
      </div>

      {/* Thresholds Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-soft space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">Custom Training Zones</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Used in workout logs and to calculate Time-in-Zone graphs on uploaded `.fit` rides.
            </p>
          </div>
          <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setMode('hr')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'hr'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              Heart Rate ({hrDraft.length})
            </button>
            <button
              type="button"
              onClick={() => setMode('power')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                mode === 'power'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500'
              }`}
            >
              Power ({pwrDraft.length})
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <label className="block">
            <span className="text-[11px] font-medium text-slate-500">Max HR (bpm)</span>
            <input
              type="number"
              min="100"
              max="240"
              value={maxHrInput}
              onChange={(e) => setMaxHrInput(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-medium text-slate-500">Resting HR (bpm)</span>
            <input
              type="number"
              min="25"
              max="120"
              value={restHrInput}
              onChange={(e) => setRestHrInput(e.target.value)}
              placeholder="Optional"
              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-[11px] font-medium text-slate-500">FTP (watts)</span>
            <input
              type="number"
              min="50"
              max="800"
              value={ftpInput}
              onChange={(e) => setFtpInput(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-sm"
            />
          </label>
          <div className="flex items-end">
            <button
              type="button"
              onClick={autoCalc}
              className="w-full py-2 px-3 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Auto-calc {mode === 'hr' ? 'HR' : 'Power'}
            </button>
          </div>
        </div>
      </div>

      {/* Zones Rows */}
      <div className="space-y-2">
        {list.map((z, idx) => (
          <div
            key={z.id}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 shadow-soft grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center"
          >
            <div className="sm:col-span-2 flex items-center gap-2">
              <input
                type="color"
                value={z.color}
                onChange={(e) => updateZone(idx, { color: e.target.value })}
                className="w-7 h-7 rounded-lg cursor-pointer bg-transparent border-0 shrink-0"
                aria-label="Zone color"
              />
              <input
                type="text"
                value={z.label}
                onChange={(e) => updateZone(idx, { label: e.target.value })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs font-bold"
              />
            </div>

            <input
              type="text"
              value={z.name}
              onChange={(e) => updateZone(idx, { name: e.target.value })}
              placeholder="Zone name"
              className="sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium"
            />

            <div className="sm:col-span-3 flex items-center gap-1.5">
              <input
                type="number"
                value={z.min}
                onChange={(e) => updateZone(idx, { min: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs tabular-nums"
              />
              <span className="text-xs text-slate-400">–</span>
              <input
                type="number"
                value={z.max}
                onChange={(e) => updateZone(idx, { max: Number(e.target.value) })}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1.5 text-xs tabular-nums"
              />
              <span className="text-[11px] text-slate-400 shrink-0">{unit}</span>
            </div>

            <input
              type="text"
              value={z.description ?? ''}
              onChange={(e) => updateZone(idx, { description: e.target.value })}
              placeholder="Description (optional)"
              className="sm:col-span-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
            />

            <div className="sm:col-span-1 flex justify-end">
              <button
                type="button"
                onClick={() => removeZone(idx)}
                disabled={list.length <= 1}
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 disabled:opacity-30"
                aria-label="Remove zone"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={addZone}
          className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <Plus className="w-3.5 h-3.5" /> Add Zone
        </button>

        <div className="flex items-center gap-3">
          {savedBanner && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <Check className="w-3.5 h-3.5" /> Zones saved
            </span>
          )}
          <button
            type="button"
            onClick={handleSave}
            className="px-5 py-2 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-xs font-semibold"
          >
            Save Zones
          </button>
        </div>
      </div>
    </div>
  );
}
