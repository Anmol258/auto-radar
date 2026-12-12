import { CarFront } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FilterBar } from './components/FilterBar';
import { Header } from './components/Header';
import { ListingCard } from './components/ListingCard';
import { StatusBanner } from './components/StatusBanner';
import { useLocalState } from './hooks/useLocalState';
import type {
  Listing,
  PlatformFilter,
  SortOption,
  StatusReport,
  ViewTab,
} from './types';

export default function App() {
  const [listings, setListings] = useState<Listing[]>([]);
  const [status, setStatus] = useState<StatusReport | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [viewTab, setViewTab] = useState<ViewTab>('all');
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProfileId, setSelectedProfileId] = useState('all');

  const { favoriteIds, hiddenIds, toggleFavorite, toggleHidden } = useLocalState();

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
    let all = 0;
    let favorites = 0;
    let hidden = 0;
    for (const item of listings) {
      if (hiddenIds.has(item.id)) {
        hidden += 1;
      } else {
        all += 1;
        if (favoriteIds.has(item.id)) favorites += 1;
      }
    }
    return { all, favorites, hidden };
  }, [listings, favoriteIds, hiddenIds]);

  const filteredListings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const filtered = listings.filter((item) => {
      const isFav = favoriteIds.has(item.id);
      const isHid = hiddenIds.has(item.id);

      if (viewTab === 'all' && isHid) return false;
      if (viewTab === 'favorites' && (!isFav || isHid)) return false;
      if (viewTab === 'hidden' && !isHid) return false;

      if (platformFilter !== 'all' && item.platform !== platformFilter) return false;
      if (selectedProfileId !== 'all' && item.profileId !== selectedProfileId) {
        return false;
      }

      if (q) {
        const haystack = `${item.title} ${item.location} ${item.fuel ?? ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    return filtered.sort((a, b) => {
      if (sortBy === 'price_asc') {
        const pa = a.priceEur ?? Number.MAX_SAFE_INTEGER;
        const pb = b.priceEur ?? Number.MAX_SAFE_INTEGER;
        return pa - pb;
      }
      if (sortBy === 'mileage_asc') {
        const ma = a.mileageKm ?? Number.MAX_SAFE_INTEGER;
        const mb = b.mileageKm ?? Number.MAX_SAFE_INTEGER;
        return ma - mb;
      }
      return Date.parse(b.firstSeenAt) - Date.parse(a.firstSeenAt);
    });
  }, [
    listings,
    favoriteIds,
    hiddenIds,
    viewTab,
    platformFilter,
    selectedProfileId,
    searchQuery,
    sortBy,
  ]);

  return (
    <div className="min-h-screen bg-slate-50 pb-12 pb-safe">
      <Header
        visibleCount={filteredListings.length}
        totalCount={counts.all}
        isRefreshing={isRefreshing}
        onRefresh={() => void loadData(true)}
      />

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
        counts={counts}
      />

      <main className="mx-auto max-w-2xl px-4 pt-4">
        {isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-72 animate-pulse rounded-2xl border border-slate-200 bg-white"
              />
            ))}
          </div>
        ) : loadError ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700">
            Fehler beim Laden der Inserate: {loadError}
          </div>
        ) : filteredListings.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
            <CarFront className="h-10 w-10 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-700">
              Keine passenden Inserate gefunden
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Passe deine Filter an oder warte auf den nächsten automatischen Scan.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredListings.map((listing) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                isFavorite={favoriteIds.has(listing.id)}
                isHidden={hiddenIds.has(listing.id)}
                onToggleFavorite={toggleFavorite}
                onToggleHidden={toggleHidden}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
