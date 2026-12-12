import { CarFront, RefreshCw } from 'lucide-react';

interface HeaderProps {
  visibleCount: number;
  totalCount: number;
  isRefreshing: boolean;
  onRefresh: () => void;
}

export function Header({
  visibleCount,
  totalCount,
  isRefreshing,
  onRefresh,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/85 pt-safe backdrop-blur-md">
      <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-sm">
            <CarFront className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold leading-tight tracking-tight text-slate-900">
              Auto Radar
            </h1>
            <p className="text-xs text-slate-500">
              {visibleCount} von {totalCount} Inseraten
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isRefreshing}
          aria-label="Daten neu laden"
          className="flex h-10 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-sm active:scale-95 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin text-blue-600' : ''}`}
          />
          <span>Aktualisieren</span>
        </button>
      </div>
    </header>
  );
}
