import {
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type {
  ActiveProfileSummary,
  PlatformFilter,
  SortOption,
  UserFilters,
  ViewTab,
} from '../types';
import { resolveGermanLocation } from '../utils/geo';
import { buildMobileDeSearchUrl } from '../utils/mobiledeUrl';

interface ProfileOption {
  id: string;
  name: string;
}

interface FilterBarProps {
  viewTab: ViewTab;
  onViewTabChange: (tab: ViewTab) => void;
  platformFilter: PlatformFilter;
  onPlatformFilterChange: (platform: PlatformFilter) => void;
  sortBy: SortOption;
  onSortChange: (sort: SortOption) => void;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  profiles: ProfileOption[];
  selectedProfileId: string;
  onProfileChange: (id: string) => void;
  filters: UserFilters;
  onFiltersChange: (next: UserFilters) => void;
  onResetFilters: () => void;
  scraperProfile?: ActiveProfileSummary | null;
  visibleCount: number;
  counts: {
    new: number;
    all: number;
    favorites: number;
    hidden: number;
  };
}

const PLATFORM_CHIPS: Array<{ value: PlatformFilter; label: string }> = [
  { value: 'all', label: 'Alle' },
  { value: 'kleinanzeigen', label: 'Kleinanzeigen' },
  { value: 'autoscout24', label: 'AutoScout24' },
  { value: 'mobilede', label: 'mobile.de' },
];

const RADIUS_PRESETS: Array<{ value: number | null; label: string }> = [
  { value: 25, label: '25 km' },
  { value: 50, label: '50 km' },
  { value: 100, label: '100 km' },
  { value: 150, label: '150 km' },
  { value: null, label: 'Alle' },
];

const PRICE_PRESETS: Array<{ value: number | null; label: string }> = [
  { value: 500, label: '500 €' },
  { value: 1000, label: '1.000 €' },
  { value: 1500, label: '1.500 €' },
  { value: 2000, label: '2.000 €' },
  { value: 2500, label: '2.500 €' },
  { value: null, label: 'Alle' },
];

const MILEAGE_PRESETS: Array<{ value: number | null; label: string }> = [
  { value: 150000, label: '150.000' },
  { value: 200000, label: '200.000' },
  { value: 250000, label: '250.000' },
  { value: 300000, label: '300.000' },
  { value: null, label: 'Alle' },
];

const AGE_PRESETS: Array<{ value: number | null; label: string }> = [
  { value: 2, label: '2 Std.' },
  { value: 6, label: '6 Std.' },
  { value: 24, label: '24 Std.' },
  { value: 72, label: '3 Tage' },
  { value: null, label: 'Alle' },
];

export function FilterBar({
  viewTab,
  onViewTabChange,
  platformFilter,
  onPlatformFilterChange,
  sortBy,
  onSortChange,
  searchQuery,
  onSearchQueryChange,
  profiles,
  selectedProfileId,
  onProfileChange,
  filters,
  onFiltersChange,
  onResetFilters,
  scraperProfile,
  visibleCount,
  counts,
}: FilterBarProps) {
  const [panelOpen, setPanelOpen] = useState(false);
  const [locInput, setLocInput] = useState(filters.locationQuery);
  const [locBusy, setLocBusy] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [copiedConfig, setCopiedConfig] = useState(false);

  useEffect(() => {
    setLocInput(filters.locationQuery);
  }, [filters.locationQuery]);

  async function handleLocationSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = locInput.trim();
    if (!trimmed) return;
    setLocBusy(true);
    setLocError(null);
    const resolved = await resolveGermanLocation(trimmed);
    setLocBusy(false);

    if (!resolved) {
      setLocError('Ort oder PLZ nicht gefunden (z.B. „Ober-Ramstadt“ oder „64372“).');
      return;
    }

    onFiltersChange({
      ...filters,
      locationQuery: trimmed,
      locationLabel: resolved.label,
      locationPlz: resolved.plz,
      centerLat: resolved.lat,
      centerLon: resolved.lon,
    });
  }

  const exceedsScraperWindow = Boolean(
    scraperProfile &&
      ((filters.radiusKm != null && filters.radiusKm > scraperProfile.radiusKm) ||
        (filters.maxPrice != null &&
          scraperProfile.maxPrice != null &&
          filters.maxPrice > scraperProfile.maxPrice) ||
        (filters.maxMileage != null &&
          scraperProfile.maxMileage != null &&
          filters.maxMileage > scraperProfile.maxMileage) ||
        (filters.locationPlz && filters.locationPlz !== scraperProfile.plz))
  );

  async function handleCopyConfig() {
    const configObj = {
      maxAgeDays: 14,
      maxListings: 1500,
      profiles: [
        {
          id: 'ober-ramstadt-local',
          name: `${filters.locationLabel} Filter`,
          enabled: true,
          plz: filters.locationPlz || scraperProfile?.plz || '64372',
          locationName: filters.locationLabel.replace(/^\d{5}\s+/, ''),
          radiusKm: filters.radiusKm ?? 150,
          maxPrice: filters.maxPrice ?? 2500,
          minPrice: filters.minPrice ?? 100,
          maxMileage: filters.maxMileage,
          minMileage: null,
          includeDamaged: true,
          maxPages: 5,
          make: '',
          model: '',
          minYear: null,
          fuel: '',
        },
      ],
    };

    try {
      await navigator.clipboard.writeText(JSON.stringify(configObj, null, 2));
      setCopiedConfig(true);
      setTimeout(() => setCopiedConfig(false), 2000);
    } catch {
      // Clipboard may be unavailable in insecure contexts
    }
  }

  const cityShort = filters.locationLabel.replace(/^\d{5}\s+/, '');
  const summaryParts = [
    `${cityShort}${filters.radiusKm != null ? ` · ${filters.radiusKm} km` : ''}`,
    filters.maxPrice != null
      ? `≤ ${filters.maxPrice.toLocaleString('de-DE')} €`
      : 'Alle Preise',
    filters.maxMileage != null
      ? `≤ ${filters.maxMileage.toLocaleString('de-DE')} km`
      : null,
    filters.maxAgeHours != null
      ? filters.maxAgeHours >= 24
        ? `≤ ${Math.round(filters.maxAgeHours / 24)} Tage`
        : `≤ ${filters.maxAgeHours} Std.`
      : null,
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-2xl px-4 pt-2">
      {/* Underlined Tab Bar */}
      <div className="grid grid-cols-4 border-b border-zinc-200/80 dark:border-zinc-800/80">
        {(
          [
            { key: 'new', label: 'Neu', count: counts.new },
            { key: 'all', label: 'Alle', count: counts.all },
            { key: 'favorites', label: 'Favoriten', count: counts.favorites },
            { key: 'hidden', label: 'Verborgen', count: counts.hidden },
          ] as Array<{ key: ViewTab; label: string; count: number }>
        ).map((tab) => {
          const active = viewTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onViewTabChange(tab.key)}
              className={`-mb-px flex h-10 items-center justify-center gap-1 border-b-2 text-xs transition ${
                active
                  ? 'border-zinc-900 font-semibold text-zinc-900 dark:border-zinc-100 dark:text-zinc-100'
                  : 'border-transparent font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`tabular-nums text-[11px] ${
                  active
                    ? 'text-zinc-500 dark:text-zinc-400'
                    : 'text-zinc-400 dark:text-zinc-500'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search + Filter + Sort Row */}
      <div className="mt-3 flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Suche…"
            className="h-9 w-full rounded-lg border border-zinc-200/90 bg-white pl-8 pr-7 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-100 dark:placeholder:text-zinc-500 dark:focus:border-zinc-600"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchQueryChange('')}
              aria-label="Suche leeren"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200/90 bg-white px-3 text-xs font-medium text-zinc-700 transition active:scale-95 dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-200"
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-500 dark:text-zinc-400" />
          <span>Filter</span>
        </button>

        <select
          value={sortBy}
          onChange={(e) => onSortChange(e.target.value as SortOption)}
          aria-label="Sortierung"
          className="h-9 shrink-0 rounded-lg border border-zinc-200/90 bg-white px-2.5 text-xs font-medium text-zinc-700 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-200"
        >
          <option value="newest">Neueste</option>
          <option value="distance_asc">Nächste</option>
          <option value="price_asc">Preis ↑</option>
          <option value="mileage_asc">km ↑</option>
        </select>
      </div>

      {/* Quiet Active Summary + Source Strip */}
      <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
        <button
          type="button"
          onClick={() => setPanelOpen(true)}
          className="inline-flex min-w-0 items-center gap-0.5 truncate text-[12px] text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200"
        >
          <span className="truncate">{summaryParts.join(' · ')}</span>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
        </button>
      </div>

      <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        {PLATFORM_CHIPS.map((chip) => {
          const active = platformFilter === chip.value;
          return (
            <button
              key={chip.value}
              type="button"
              onClick={() => onPlatformFilterChange(chip.value)}
              className={`h-7 shrink-0 rounded-md px-2.5 text-xs transition ${
                active
                  ? 'bg-zinc-900 font-medium text-white dark:bg-zinc-100 dark:text-zinc-950'
                  : 'text-zinc-500 hover:bg-zinc-200/60 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-100'
              }`}
            >
              {chip.label}
            </button>
          );
        })}

        <a
          href={buildMobileDeSearchUrl(filters, searchQuery)}
          target="_blank"
          rel="noopener noreferrer"
          className="ml-auto inline-flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-xs font-medium text-orange-600 transition hover:bg-orange-50 active:scale-95 dark:text-orange-400 dark:hover:bg-orange-950/40"
        >
          <span>mobile.de</span>
          <ExternalLink className="h-3 w-3" />
        </a>

        {profiles.length > 1 && (
          <select
            value={selectedProfileId}
            onChange={(e) => onProfileChange(e.target.value)}
            aria-label="Suchprofil"
            className="h-7 shrink-0 rounded-md border border-zinc-200 bg-white px-2 text-[11px] font-medium text-zinc-600 focus:outline-none dark:border-zinc-800 dark:bg-[#141417] dark:text-zinc-300"
          >
            <option value="all">Alle Profile</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {/* Bottom-Sheet Filter Drawer */}
      {panelOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-[2px] sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Filter anpassen"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPanelOpen(false);
          }}
        >
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-t-2xl border-t border-zinc-200/80 bg-white shadow-2xl sm:rounded-2xl sm:border dark:border-zinc-800 dark:bg-[#141417]">
            {/* Drag Handle + Sheet Header */}
            <div className="shrink-0 px-5 pb-3 pt-2.5">
              <div className="mx-auto mb-3 h-1 w-9 rounded-full bg-zinc-300 sm:hidden dark:bg-zinc-700" />
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold text-zinc-900 dark:text-zinc-100">
                  Suchfilter
                </h2>
                <button
                  type="button"
                  onClick={() => setPanelOpen(false)}
                  aria-label="Schließen"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Scrollable Filter Controls */}
            <div className="flex-1 space-y-5 overflow-y-auto px-5 pb-5">
              {/* Location Input */}
              <div>
                <div className="mb-1.5 flex items-center justify-between text-xs">
                  <label
                    htmlFor="location-input"
                    className="font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Standort (Ort oder PLZ)
                  </label>
                  <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                    {filters.locationLabel}
                  </span>
                </div>
                <form onSubmit={(e) => void handleLocationSubmit(e)} className="flex gap-2">
                  <input
                    id="location-input"
                    type="text"
                    value={locInput}
                    onChange={(e) => setLocInput(e.target.value)}
                    placeholder="z.B. Ober-Ramstadt oder 64372"
                    className="h-10 flex-1 rounded-lg border border-zinc-200 bg-zinc-50 px-3 text-sm text-zinc-900 focus:border-zinc-400 focus:bg-white focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100 dark:placeholder:text-zinc-500"
                  />
                  <button
                    type="submit"
                    disabled={locBusy}
                    className="h-10 shrink-0 rounded-lg bg-zinc-900 px-3.5 text-xs font-medium text-white active:scale-95 disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-950"
                  >
                    {locBusy ? 'Suche…' : 'Übernehmen'}
                  </button>
                </form>
                {locError && (
                  <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">
                    {locError}
                  </p>
                )}
              </div>

              {/* Radius */}
              <div>
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    Umkreis
                  </span>
                  <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {filters.radiusKm != null ? `${filters.radiusKm} km` : 'Unbegrenzt'}
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={250}
                  step={5}
                  value={filters.radiusKm ?? 250}
                  onChange={(e) =>
                    onFiltersChange({
                      ...filters,
                      radiusKm: Number.parseInt(e.target.value, 10),
                    })
                  }
                  className="radar-slider"
                />
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {RADIUS_PRESETS.map((preset) => {
                    const active = filters.radiusKm === preset.value;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          onFiltersChange({ ...filters, radiusKm: preset.value })
                        }
                        className={`h-7 rounded-md px-2.5 text-xs font-medium transition ${
                          active
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                            : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800/80 dark:text-zinc-300'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Max Price */}
              <div>
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    Max. Preis
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      step={100}
                      value={filters.maxPrice ?? ''}
                      placeholder="Alle"
                      onChange={(e) => {
                        const val = e.target.value.trim();
                        onFiltersChange({
                          ...filters,
                          maxPrice: val ? Math.max(0, Number.parseInt(val, 10)) : null,
                        });
                      }}
                      className="h-7 w-20 rounded-md border border-zinc-200 bg-transparent px-2 text-right text-xs font-semibold tabular-nums text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:text-zinc-100"
                    />
                    <span className="text-zinc-400">€</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={200}
                  max={5000}
                  step={100}
                  value={Math.min(5000, filters.maxPrice ?? 5000)}
                  onChange={(e) =>
                    onFiltersChange({
                      ...filters,
                      maxPrice: Number.parseInt(e.target.value, 10),
                    })
                  }
                  className="radar-slider"
                />
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {PRICE_PRESETS.map((preset) => {
                    const active = filters.maxPrice === preset.value;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          onFiltersChange({ ...filters, maxPrice: preset.value })
                        }
                        className={`h-7 rounded-md px-2.5 text-xs font-medium transition ${
                          active
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                            : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800/80 dark:text-zinc-300'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Max Mileage */}
              <div>
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    Max. Kilometerstand
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={5000}
                      max={500000}
                      step={5000}
                      value={filters.maxMileage ?? ''}
                      placeholder="Alle"
                      onChange={(e) => {
                        const val = e.target.value.trim();
                        onFiltersChange({
                          ...filters,
                          maxMileage: val
                            ? Math.max(0, Number.parseInt(val, 10))
                            : null,
                        });
                      }}
                      className="h-7 w-20 rounded-md border border-zinc-200 bg-transparent px-2 text-right text-xs font-semibold tabular-nums text-zinc-900 focus:border-zinc-400 focus:outline-none dark:border-zinc-800 dark:text-zinc-100"
                    />
                    <span className="text-zinc-400">km</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={50000}
                  max={400000}
                  step={10000}
                  value={Math.min(400000, filters.maxMileage ?? 400000)}
                  onChange={(e) =>
                    onFiltersChange({
                      ...filters,
                      maxMileage: Number.parseInt(e.target.value, 10),
                    })
                  }
                  className="radar-slider"
                />
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {MILEAGE_PRESETS.map((preset) => {
                    const active = filters.maxMileage === preset.value;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          onFiltersChange({ ...filters, maxMileage: preset.value })
                        }
                        className={`h-7 rounded-md px-2.5 text-xs font-medium transition ${
                          active
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                            : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800/80 dark:text-zinc-300'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Max Age */}
              <div>
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-700 dark:text-zinc-300">
                    Zeitraum
                  </span>
                  <span className="font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                    {filters.maxAgeHours == null
                      ? 'Alle'
                      : filters.maxAgeHours >= 24
                        ? `Letzte ${Math.round(filters.maxAgeHours / 24)} Tage`
                        : `Letzte ${filters.maxAgeHours} Std.`}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {AGE_PRESETS.map((preset) => {
                    const active = filters.maxAgeHours === preset.value;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() =>
                          onFiltersChange({ ...filters, maxAgeHours: preset.value })
                        }
                        className={`h-7 rounded-md px-2.5 text-xs font-medium transition ${
                          active
                            ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950'
                            : 'bg-zinc-100 text-zinc-600 dark:bg-zinc-800/80 dark:text-zinc-300'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quiet Scraper Info & Copy Helper */}
              <div className="border-t border-zinc-200/70 pt-3 text-[11px] text-zinc-500 dark:border-zinc-800 dark:text-zinc-400">
                {scraperProfile && (
                  <div>
                    Hintergrund-Scan: PLZ {scraperProfile.plz} ·{' '}
                    {scraperProfile.radiusKm} km · bis{' '}
                    {scraperProfile.maxPrice?.toLocaleString('de-DE') ?? '∞'} €
                  </div>
                )}
                {exceedsScraperWindow && (
                  <p className="mt-1 text-amber-600 dark:text-amber-400">
                    Auswahl liegt über dem Hintergrund-Scan — für Push-Alerts in{' '}
                    <code>config.json</code> übernehmen.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => void handleCopyConfig()}
                  className="mt-2 inline-flex items-center gap-1 font-medium text-zinc-700 hover:text-zinc-900 dark:text-zinc-300 dark:hover:text-white"
                >
                  {copiedConfig ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
                      <span className="text-emerald-600 dark:text-emerald-400">
                        config.json kopiert
                      </span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>config.json kopieren</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Sticky Sheet Footer */}
            <div className="flex shrink-0 items-center justify-between gap-3 border-t border-zinc-200/80 px-5 py-3.5 pb-safe dark:border-zinc-800">
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Zurücksetzen</span>
              </button>

              <button
                type="button"
                onClick={() => setPanelOpen(false)}
                className="h-10 flex-1 rounded-xl bg-zinc-900 px-4 text-xs font-semibold text-white active:scale-[0.99] dark:bg-zinc-100 dark:text-zinc-950"
              >
                {visibleCount} Treffer anzeigen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
