import { CarFront, CheckCheck, ExternalLink, Loader2, Settings2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FilterBar } from './components/FilterBar';
import { Header } from './components/Header';
import { ListingCard } from './components/ListingCard';
import {
  getSavedGhToken,
  ScanModal,
  triggerGithubScrape,
} from './components/ScanModal';
import { StatusBanner } from './components/StatusBanner';
import { useLocalState } from './hooks/useLocalState';
import { useTheme } from './hooks/useTheme';
import type {
  Listing,
  PlatformFilter,
  SortOption,
  StatusReport,
  ViewTab,
} from './types';
import { haversineKm } from './utils/geo';
import { buildMobileDeSearchUrl } from './utils/mobiledeUrl';

interface ListingWithDistance {
  listing: Listing;
  distanceKm: number | null;
}

export default function App() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [status, setStatus] = useState<StatusReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [scanModalOpen, setScanModalOpen] = useState(false);
  const [scanBanner, setScanBanner] = useState<{
    kind: 'polling' | 'done' | 'error';
    text: string;
  } | null>(null);
  const pollTimerRef = useRef<number | null>(null);

  const [viewTab, setViewTab] = useState<ViewTab>('new');
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProfileId, setSelectedProfileId] = useState('all');

  const {
    favoriteIds,
    hiddenIds,
    seenIds,
    filters,
    setFilters,
    resetFilters,
    toggleFavorite,
    toggleHidden,
    toggleSeen,
    markAllSeen,
  } = useLocalState();
  const { isDark, toggleTheme } = useTheme();

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => stopPolling, [stopPolling]);

  const loadData = useCallback(async (manual = false) => {
    if (manual) setIsRefreshing(true);
    setLoadError(null);
    const cacheBust = `t=${Date.now()}`;
    try {
      const [listingsRes, statusRes] = await Promise.all([
        fetch(`./data/listings.json?${cacheBust}`, { cache: 'no-store' }),
        fetch(`./data/status.json?${cacheBust}`, { cache: 'no-store' }),
      ]);

      if (!listingsRes.ok) {
        throw new Error(`listings.json HTTP ${listingsRes.status}`);
      }
      const listingsData = (await listingsRes.json()) as Listing[];
      setListings(Array.isArray(listingsData) ? listingsData : []);

      if (statusRes.ok) {
        const statusData = (await statusRes.json()) as StatusReport;
        setStatus(statusData);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const startPollingForNewRun = useCallback(
    (preScanLastRunAt: string | undefined) => {
      stopPolling();
      setScanBanner({
        kind: 'polling',
        text: 'Live-Scan läuft auf GitHub… Aktualisiert sich automatisch in ~60 Sek.',
      });

      let attempts = 0;
      const maxAttempts = 6;
      pollTimerRef.current = window.setInterval(async () => {
        attempts += 1;
        try {
          const res = await fetch(`./data/status.json?t=${Date.now()}`, {
            cache: 'no-store',
          });
          if (res.ok) {
            const nextStatus = (await res.json()) as StatusReport;
            if (nextStatus.lastRunAt && nextStatus.lastRunAt !== preScanLastRunAt) {
              stopPolling();
              await loadData(false);
              setScanBanner({
                kind: 'done',
                text: 'Neue Inserate geladen!',
              });
              window.setTimeout(() => setScanBanner(null), 5000);
              return;
            }
          }
        } catch {
          // Ignore transient polling errors
        }

        if (attempts >= maxAttempts) {
          stopPolling();
          await loadData(false);
          setScanBanner({
            kind: 'done',
            text: 'Scan dauert noch an — tippe später auf Aktualisieren.',
          });
          window.setTimeout(() => setScanBanner(null), 5000);
        }
      }, 15000);
    },
    [loadData, stopPolling]
  );

  const handleScanButtonClick = useCallback(async () => {
    const token = getSavedGhToken();
    if (!token) {
      setScanModalOpen(true);
      return;
    }

    const preScanLastRunAt = status?.lastRunAt;
    setScanBanner({
      kind: 'polling',
      text: 'Live-Scan wird gestartet…',
    });

    try {
      await triggerGithubScrape(token);
      startPollingForNewRun(preScanLastRunAt);
    } catch (err) {
      setScanBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Scan konnte nicht gestartet werden.',
      });
      setScanModalOpen(true);
    }
  }, [startPollingForNewRun, status?.lastRunAt]);

  const profiles = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of listings) {
      if (item.profileId && !map.has(item.profileId)) {
        map.set(item.profileId, item.profileName || item.profileId);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [listings]);

  const counts = useMemo(() => {
    let newCount = 0;
    let all = 0;
    let favorites = 0;
    let hidden = 0;
    for (const item of listings) {
      if (hiddenIds.has(item.id)) {
        hidden += 1;
      } else {
        all += 1;
        if (!seenIds.has(item.id)) newCount += 1;
        if (favoriteIds.has(item.id)) favorites += 1;
      }
    }
    return { new: newCount, all, favorites, hidden };
  }, [listings, favoriteIds, hiddenIds, seenIds]);

  const filteredListings = useMemo<ListingWithDistance[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    const nowMs = Date.now();

    const matched: ListingWithDistance[] = [];
    for (const item of listings) {
      const isFav = favoriteIds.has(item.id);
      const isHid = hiddenIds.has(item.id);
      const isSeen = seenIds.has(item.id);

      if (viewTab === 'new' && (isHid || isSeen)) continue;
      if (viewTab === 'all' && isHid) continue;
      if (viewTab === 'favorites' && (!isFav || isHid)) continue;
      if (viewTab === 'hidden' && !isHid) continue;

      if (platformFilter !== 'all' && item.platform !== platformFilter) continue;
      if (selectedProfileId !== 'all' && item.profileId !== selectedProfileId) {
        continue;
      }

      if (filters.maxAgeHours != null) {
        const seenAtMs = Date.parse(item.firstSeenAt);
        if (
          !Number.isNaN(seenAtMs) &&
          nowMs - seenAtMs > filters.maxAgeHours * 3600 * 1000
        ) {
          continue;
        }
      }

      if (filters.maxPrice != null && item.priceEur != null && item.priceEur > filters.maxPrice) {
        continue;
      }
      if (filters.minPrice != null && item.priceEur != null && item.priceEur < filters.minPrice) {
        continue;
      }
      if (
        filters.maxMileage != null &&
        item.mileageKm != null &&
        item.mileageKm > filters.maxMileage
      ) {
        continue;
      }

      const distanceKm =
        item.lat != null && item.lon != null
          ? haversineKm(filters.centerLat, filters.centerLon, item.lat, item.lon)
          : null;

      if (filters.radiusKm != null && distanceKm != null && distanceKm > filters.radiusKm) {
        continue;
      }

      if (q) {
        const haystack = [
          item.title,
          item.location,
          item.fuel,
          item.transmission,
          item.power,
          item.sellerType,
          item.description,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) continue;
      }

      matched.push({ listing: item, distanceKm });
    }

    return matched.sort((a, b) => {
      if (sortBy === 'distance_asc') {
        const da = a.distanceKm ?? Number.MAX_SAFE_INTEGER;
        const db = b.distanceKm ?? Number.MAX_SAFE_INTEGER;
        return da - db;
      }
      if (sortBy === 'price_asc') {
        const pa = a.listing.priceEur ?? Number.MAX_SAFE_INTEGER;
        const pb = b.listing.priceEur ?? Number.MAX_SAFE_INTEGER;
        return pa - pb;
      }
      if (sortBy === 'mileage_asc') {
        const ma = a.listing.mileageKm ?? Number.MAX_SAFE_INTEGER;
        const mb = b.listing.mileageKm ?? Number.MAX_SAFE_INTEGER;
        return ma - mb;
      }
      return Date.parse(b.listing.firstSeenAt) - Date.parse(a.listing.firstSeenAt);
    });
  }, [
    listings,
    favoriteIds,
    hiddenIds,
    seenIds,
    viewTab,
    platformFilter,
    selectedProfileId,
    filters,
    searchQuery,
    sortBy,
  ]);

  return (
    <div className="min-h-screen bg-[#F7F7F5] pb-12 pb-safe dark:bg-[#0B0B0D]">
      <Header
        visibleCount={filteredListings.length}
        totalCount={counts.all}
        isRefreshing={isRefreshing}
        isScanning={scanBanner?.kind === 'polling'}
        isDark={isDark}
        onRefresh={() => void loadData(true)}
        onScanClick={() => void handleScanButtonClick()}
        onToggleTheme={toggleTheme}
      />

      {scanBanner && (
        <div className="mx-auto max-w-2xl px-4 pt-2.5">
          <div
            className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
              scanBanner.kind === 'error'
                ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300'
                : scanBanner.kind === 'done'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
                  : 'border-zinc-200 bg-white text-zinc-700 dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-200'
            }`}
          >
            <div className="flex items-center gap-2">
              {scanBanner.kind === 'polling' && (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
              )}
              <span>{scanBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setScanModalOpen(true)}
              aria-label="Scan-Einstellungen"
              className="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
            >
              <Settings2 className="h-3 w-3" />
              <span>Token</span>
            </button>
          </div>
        </div>
      )}

      <StatusBanner status={status} />

      <FilterBar
        viewTab={viewTab}
        onViewTabChange={setViewTab}
        platformFilter={platformFilter}
        onPlatformFilterChange={setPlatformFilter}
        sortBy={sortBy}
        onSortChange={setSortBy}
        searchQuery={searchQuery}
        onSearchQueryChange={setSearchQuery}
        profiles={profiles}
        selectedProfileId={selectedProfileId}
        onProfileChange={setSelectedProfileId}
        filters={filters}
        onFiltersChange={setFilters}
        onResetFilters={resetFilters}
        scraperProfile={status?.activeProfiles?.[0] ?? null}
        visibleCount={filteredListings.length}
        counts={counts}
      />

      <main className="mx-auto max-w-2xl px-4 pt-3">
        {viewTab === 'new' && filteredListings.length > 0 && (
          <div className="mb-3 flex items-center justify-between px-0.5 text-xs">
            <span className="font-medium tabular-nums text-zinc-500 dark:text-zinc-400">
              {filteredListings.length} neue{filteredListings.length === 1 ? 's' : ''} Inserat
              {filteredListings.length === 1 ? '' : 'e'}
            </span>
            <button
              type="button"
              onClick={() =>
                markAllSeen(filteredListings.map((item) => item.listing.id))
              }
              className="inline-flex items-center gap-1 font-medium text-zinc-700 hover:text-zinc-900 active:opacity-70 dark:text-zinc-300 dark:hover:text-white"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              <span>Alle gesehen</span>
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-72 animate-pulse rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800 dark:bg-[#141417]"
              />
            ))}
          </div>
        ) : loadError ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300">
            Fehler beim Laden der Inserate: {loadError}
          </div>
        ) : filteredListings.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-zinc-300 bg-white/60 px-6 py-14 text-center dark:border-zinc-800 dark:bg-[#141417]/60">
            <CarFront className="h-9 w-9 text-zinc-300 dark:text-zinc-700" />
            {viewTab === 'new' && counts.all > 0 ? (
              <>
                <p className="mt-3 text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  Alles gesehen
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Neue Treffer erscheinen automatisch nach dem nächsten Scan.
                </p>
                <button
                  type="button"
                  onClick={() => setViewTab('all')}
                  className="mt-4 inline-flex h-9 items-center rounded-lg bg-zinc-900 px-4 text-xs font-medium text-white active:scale-95 dark:bg-zinc-100 dark:text-zinc-950"
                >
                  Alle Inserate anzeigen ({counts.all})
                </button>
              </>
            ) : (
              <>
                <p className="mt-3 text-sm font-medium text-zinc-800 dark:text-zinc-200">
                  Keine passenden Inserate
                </p>
                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                  Passe Standort, Umkreis, Preis oder Kilometerstand im Filter an.
                </p>
                {platformFilter === 'mobilede' && (
                  <a
                    href={buildMobileDeSearchUrl(filters, searchQuery)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-orange-500 px-4 text-xs font-medium text-white active:scale-95"
                  >
                    <span>Suche auf mobile.de öffnen</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredListings.map(({ listing, distanceKm }) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                distanceKm={distanceKm}
                isFavorite={favoriteIds.has(listing.id)}
                isHidden={hiddenIds.has(listing.id)}
                isSeen={seenIds.has(listing.id)}
                onToggleFavorite={toggleFavorite}
                onToggleHidden={toggleHidden}
                onToggleSeen={toggleSeen}
              />
            ))}
          </div>
        )}
      </main>

      <ScanModal
        open={scanModalOpen}
        onClose={() => setScanModalOpen(false)}
        onScanStarted={() => startPollingForNewRun(status?.lastRunAt)}
      />
    </div>
  );
}
