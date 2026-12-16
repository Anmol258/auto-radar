import { Moon, Play, RefreshCw, Sun } from 'lucide-react';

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
    <header className="sticky top-0 z-30 border-b border-zinc-200/70 bg-[#F7F7F5]/90 pt-safe backdrop-blur-md dark:border-zinc-800/70 dark:bg-[#0B0B0D]/90">
      <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <img
            src="./icons/icon-192.png?v=3"
            alt=""
            className="h-7 w-7 shrink-0 rounded-md object-cover shadow-sm"
          />
          <div className="flex min-w-0 items-baseline gap-2">
            <h1 className="truncate text-[16px] font-semibold tracking-[-0.02em] text-zinc-900 dark:text-zinc-100">
              Auto Radar
            </h1>
            <span className="truncate text-xs tabular-nums text-zinc-400 dark:text-zinc-500">
              {visibleCount} / {totalCount}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onScanClick}
            disabled={isScanning}
            aria-label="Live-Scan auf GitHub starten"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-zinc-900 px-2.5 text-xs font-medium text-white transition active:scale-95 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950"
          >
            <Play className={`h-3 w-3 fill-current ${isScanning ? 'animate-pulse' : ''}`} />
            <span>{isScanning ? 'Läuft…' : 'Scan'}</span>
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isRefreshing}
            aria-label="Daten neu laden"
            title="Aktualisieren"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-600 transition hover:bg-zinc-200/60 active:scale-95 disabled:opacity-60 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            <RefreshCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={isDark ? 'Zum hellen Modus wechseln' : 'Zum dunklen Modus wechseln'}
            title={isDark ? 'Heller Modus' : 'Dunkler Modus'}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-600 transition hover:bg-zinc-200/60 active:scale-95 dark:text-zinc-400 dark:hover:bg-zinc-800"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </header>
  );
}
