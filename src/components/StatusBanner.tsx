import { ChevronDown, ChevronUp } from 'lucide-react';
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

function StatusDot({ status }: { status: PlatformStatus['status'] }) {
  const color =
    status === 'ok'
      ? 'bg-emerald-500'
      : status === 'blocked'
        ? 'bg-amber-500'
        : 'bg-rose-500';
  return <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${color}`} />;
}

export function StatusBanner({ status }: StatusBannerProps) {
  const [expanded, setExpanded] = useState(false);

  if (!status) {
    return (
      <div className="border-b border-zinc-200/60 dark:border-zinc-800/60">
        <div className="mx-auto max-w-2xl px-4 py-2 text-[11px] text-zinc-400 dark:text-zinc-500">
          Noch kein Scraper-Status verfügbar.
        </div>
      </div>
    );
  }

  return (
    <div className="border-b border-zinc-200/60 dark:border-zinc-800/60">
      <div className="mx-auto max-w-2xl px-4 py-2">
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="flex w-full items-center justify-between gap-2 text-left text-[11px] text-zinc-500 dark:text-zinc-400"
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {PLATFORM_ORDER.map((key) => {
              const p = status.platforms?.[key];
              if (!p) return null;
              return (
                <span key={key} className="inline-flex items-center gap-1.5">
                  <StatusDot status={p.status} />
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    {p.label}
                  </span>
                  {p.status === 'ok' && (
                    <span className="tabular-nums text-zinc-400 dark:text-zinc-500">
                      {p.listingsFound}
                    </span>
                  )}
                </span>
              );
            })}
          </div>

          <div className="flex shrink-0 items-center gap-1 text-zinc-400 dark:text-zinc-500">
            <span>{formatRelativeTime(status.lastRunAt)}</span>
            {expanded ? (
              <ChevronUp className="h-3 w-3" />
            ) : (
              <ChevronDown className="h-3 w-3" />
            )}
          </div>
        </button>

        {expanded && (
          <div className="mt-2 divide-y divide-zinc-200/60 border-t border-zinc-200/60 pt-1 text-[11px] dark:divide-zinc-800/60 dark:border-zinc-800/60">
            <div className="flex items-center justify-between py-1.5 text-zinc-400 dark:text-zinc-500">
              <span>
                Letzter Scan: {new Date(status.lastRunAt).toLocaleString('de-DE')}
              </span>
              <span className="tabular-nums">
                {status.newListingsLastRun} neu
              </span>
            </div>
            {PLATFORM_ORDER.map((key) => {
              const p = status.platforms?.[key];
              if (!p) return null;
              return (
                <div
                  key={key}
                  className="flex items-start justify-between gap-3 py-1.5"
                >
                  <div>
                    <div className="font-medium text-zinc-800 dark:text-zinc-200">
                      {p.label}
                    </div>
                    {p.error ? (
                      <div className="text-amber-600 dark:text-amber-400">
                        {p.error}
                      </div>
                    ) : (
                      <div className="text-zinc-500 dark:text-zinc-400">
                        {p.listingsFound} Treffer · {p.newListings} neu ·{' '}
                        {p.durationMs}ms
                      </div>
                    )}
                  </div>
                  <div className="shrink-0 text-right tabular-nums text-zinc-400 dark:text-zinc-500">
                    {p.httpStatus ? `HTTP ${p.httpStatus}` : ''}
                    {p.lastSuccessAt && (
                      <div>OK {formatRelativeTime(p.lastSuccessAt)}</div>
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
