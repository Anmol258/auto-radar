import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import type { Platform, PlatformStatus, StatusReport } from '../types';

interface StatusBannerProps {
  status: StatusReport | null;
}

const PLATFORM_ORDER: Platform[] = ['kleinanzeigen', 'autoscout24', 'mobilede'];

export function formatRelativeTime(isoDate: string | undefined): string {
  if (!isoDate) return '—';
  const diffMs = Date.now() - Date.parse(isoDate);
  if (Number.isNaN(diffMs) || diffMs < 0) return 'gerade eben';
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'gerade eben';
  if (mins < 60) return `vor ${mins} Min.`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `vor ${hours} Std.`;
  const days = Math.floor(hours / 24);
  return `vor ${days} Tag${days === 1 ? '' : 'en'}`;
}

function StatusBadge({ item }: { item: PlatformStatus }) {
  if (item.status === 'ok') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-medium text-emerald-700 ring-1 ring-inset ring-emerald-600/20 dark:bg-emerald-950/70 dark:text-emerald-300 dark:ring-emerald-500/30">
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        <span>{item.label}</span>
        <span className="font-semibold tabular-nums">({item.listingsFound})</span>
      </span>
    );
  }
  if (item.status === 'blocked') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800 ring-1 ring-inset ring-amber-600/20 dark:bg-amber-950/70 dark:text-amber-300 dark:ring-amber-500/30">
        <ShieldAlert className="h-3 w-3 shrink-0" />
        <span>{item.label}: Blockiert</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-700 ring-1 ring-inset ring-rose-600/20 dark:bg-rose-950/70 dark:text-rose-300 dark:ring-rose-500/30">
      <AlertTriangle className="h-3 w-3 shrink-0" />
      <span>{item.label}: Fehler</span>
    </span>
  );
}

export function StatusBanner({ status }: StatusBannerProps) {
  const [expanded, setExpanded] = useState(false);

  if (!status) {
    return (
      <div className="mx-auto max-w-2xl px-4 pt-3">
        <div className="rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
          Noch kein Scraper-Status verfügbar.
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 pt-3">
      <div className="rounded-2xl border border-slate-200/90 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-2 text-left"
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {PLATFORM_ORDER.map((key) => {
              const p = status.platforms?.[key];
              return p ? <StatusBadge key={key} item={p} /> : null;
            })}
          </div>
          <div className="flex shrink-0 items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span>{formatRelativeTime(status.lastRunAt)}</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </div>
        </button>

        {expanded && (
          <div className="mt-3 space-y-2 border-t border-slate-100 pt-2.5 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                Letzter Scan: {new Date(status.lastRunAt).toLocaleString('de-DE')}
              </span>
              <span>Neu im letzten Lauf: {status.newListingsLastRun}</span>
            </div>
            {PLATFORM_ORDER.map((key) => {
              const p = status.platforms?.[key];
              if (!p) return null;
              return (
                <div
                  key={key}
                  className="flex items-start justify-between gap-2 rounded-xl bg-slate-50 px-2.5 py-2 dark:bg-slate-800/70"
                >
                  <div>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      {p.label}
                    </div>
                    {p.error ? (
                      <div className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-400">
                        {p.error}
                      </div>
                    ) : (
                      <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {p.listingsFound} Treffer · {p.newListings} neu · {p.durationMs}ms
                      </div>
                    )}
                  </div>
                  <div className="shrink-0 text-right text-[11px] text-slate-400">
                    {p.httpStatus ? `HTTP ${p.httpStatus}` : ''}
                    {p.lastSuccessAt && (
                      <div>OK: {formatRelativeTime(p.lastSuccessAt)}</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
