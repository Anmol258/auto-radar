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
import { haversineKm } from './utils/geo';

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

  const [viewTab, setViewTab] = useState<ViewTab>('all');
  const [platformFilter, setPlatformFilter] = useState<PlatformFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProfileId, setSelectedProfileId] = useState('all');

  const {
    favoriteIds,
    hiddenIds,
    filters,
    setFilters,
    resetFilters,
    toggleFavorite,
    toggleHidden,
  } = useLocalState();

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

  const filteredListings = useMemo<ListingWithDistance[]>(() => {
    const q = searchQuery.trim().toLowerCase();

    const matched: ListingWithDistance[] = [];
    for (const item of listings) {
      const isFav = favoriteIds.has(item.id);
      const isHid = hiddenIds.has(item.id);

      if (viewTab === 'all' && isHid) continue;
      if (viewTab === 'favorites' && (!isFav || isHid)) continue;
      if (viewTab === 'hidden' && !isHid) continue;

      if (platformFilter !== 'all' && item.platform !== platformFilter) continue;
      if (selectedProfileId !== 'all' && item.profileId !== selectedProfileId) {
        continue;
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
        const haystack = `${item.title} ${item.location} ${item.fuel ?? ''}`.toLowerCase();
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
    viewTab,
    platformFilter,
    selectedProfileId,
    filters,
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
        filters={filters}
        onFiltersChange={setFilters}
        onResetFilters={resetFilters}
        scraperProfile={status?.activeProfiles?.[0] ?? null}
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
              Passe Standort, Umkreis, Preis oder Kilometerstand im Filter an.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredListings.map(({ listing, distanceKm }) => (
              <ListingCard
                key={listing.id}
                listing={listing}
                distanceKm={distanceKm}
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
