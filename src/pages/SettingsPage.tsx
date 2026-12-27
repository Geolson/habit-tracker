import { LogOut, Moon, Shield, SlidersHorizontal, Sparkles, Sun, User } from 'lucide-react';
import { useAppData } from '../context/AppDataContext';
import { ImportExportCenter } from '../components/ImportExportCenter';

export function SettingsPage() {
  const {
    userDisplayName,
    userEmail,
    demoMode,
    theme,
    setTheme,
    viewMode,
    setViewMode,
    sessionTimeoutMin,
    setSessionTimeoutMin,
    signOut,
    seedSamplePhase1,
  } = useAppData();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
          Preferences, account sync, and client-side Import / Export tools.
        </p>
      </div>

      {/* Account & Display Preferences */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-soft flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
              <User className="w-5 h-5 text-slate-600 dark:text-slate-300" />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate">{userDisplayName}</div>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {demoMode ? 'Local Demo Session' : userEmail}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="px-3 py-2 rounded-xl text-xs font-medium border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            {demoMode ? 'Exit Demo' : 'Sign out'}
          </button>
        </section>

        <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-soft flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            Theme: <span className="capitalize font-semibold">{theme}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'simple' ? 'detailed' : 'simple')}
            className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700"
          >
            <SlidersHorizontal className="w-4 h-4" />
            View: <span className="capitalize font-semibold">{viewMode}</span>
          </button>
          <button
            type="button"
            onClick={seedSamplePhase1}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-500/15 hover:bg-brand-100 dark:hover:bg-brand-500/25"
          >
            <Sparkles className="w-3.5 h-3.5" /> Seed Phase 1
          </button>
          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <Shield className="w-4 h-4 text-slate-500" />
            <span>Auto sign-out:</span>
            <select
              value={sessionTimeoutMin}
              onChange={(e) => setSessionTimeoutMin(Number(e.target.value))}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-medium"
            >
              <option value={15}>15 min</option>
              <option value={30}>30 min</option>
              <option value={60}>1 hour</option>
              <option value={240}>4 hours</option>
              <option value={0}>Off</option>
            </select>
          </label>
        </section>
      </div>

      {/* Import & Export Center */}
      <ImportExportCenter />
    </div>
  );
}
