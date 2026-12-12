import { CarFront, Moon, Play, RefreshCw, Sun } from 'lucide-react';

interface HeaderProps {
  visibleCount: number;
  totalCount: number;
  isRefreshing: boolean;
  isScanning: boolean;
  isDark: boolean;
  onRefresh: () => void;
  onScanClick: () => void;
  onToggleTheme: () => void;
}

export function Header({
  visibleCount,
  totalCount,
  isRefreshing,
  isScanning,
  isDark,
  onRefresh,
  onScanClick,
  onToggleTheme,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 pt-safe backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/85">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-2 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm">
            <CarFront className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold leading-tight tracking-tight text-slate-900 dark:text-slate-100">
              Auto Radar
            </h1>
            <p className="truncate text-xs text-slate-500 dark:text-slate-400">
              {visibleCount} von {totalCount} Inseraten
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={onScanClick}
            disabled={isScanning}
            aria-label="Live-Scan auf GitHub starten"
            className="flex h-10 items-center gap-1.5 rounded-full bg-blue-600 px-3 text-xs font-semibold text-white shadow-sm active:scale-95 disabled:opacity-60"
          >
            <Play className={`h-3.5 w-3.5 fill-current ${isScanning ? 'animate-pulse' : ''}`} />
            <span>{isScanning ? 'Läuft…' : 'Scan'}</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Daten neu laden"
            className="flex h-10 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 shadow-sm active:scale-95 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-blue-600 dark:text-blue-400' : ''}`}
            />
            <span className="hidden sm:inline">Aktualisieren</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Zum hellen Modus wechseln' : 'Zum dunklen Modus wechseln'}
            title={isDark ? 'Heller Modus' : 'Dunkler Modus'}
            className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 shadow-sm active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-amber-300"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
