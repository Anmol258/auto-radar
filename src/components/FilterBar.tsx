import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  MapPin,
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
  counts: {
    new: number;
    all: number;
    favorites: number;
    hidden: number;
  };
}

const AGE_PRESETS: Array<{ value: number | null; label: string }> = [
  { value: 2, label: '2 Std.' },
  { value: 6, label: '6 Std.' },
  { value: 24, label: '24 Std.' },
  { value: 72, label: '3 Tage' },
  { value: null, label: 'Alle' },
];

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
      maxListings: 500,
      profiles: [
        {
          id: 'ober-ramstadt',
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
          maxPages: 3,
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

  return (
    <div className="mx-auto max-w-2xl space-y-2.5 px-4 pt-3">
      {/* Segmented View Tabs */}
      <div className="grid grid-cols-4 rounded-xl bg-slate-200/70 p-1 text-xs font-semibold dark:bg-slate-800/80">
        {(
          [
            { key: 'new', label: `Neu (${counts.new})` },
            { key: 'all', label: `Alle (${counts.all})` },
            { key: 'favorites', label: `Favoriten (${counts.favorites})` },
            { key: 'hidden', label: `Verborgen (${counts.hidden})` },
          ] as Array<{ key: ViewTab; label: string }>
        ).map((tab) => {
          const active = viewTab === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => onViewTabChange(tab.key)}
              className={`h-9 rounded-lg transition ${
                active
                  ? 'bg-white text-slate-900 shadow-sm dark:bg-slate-700 dark:text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Active Filter Summary Pill + Toggle */}
      <button
        type="button"
        onClick={() => setPanelOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded-2xl border border-blue-200/80 bg-blue-50/70 px-3.5 py-2.5 text-left transition active:scale-[0.99] dark:border-blue-800/60 dark:bg-blue-950/40"
      >
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-blue-950 dark:text-blue-200">
          <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] shadow-sm dark:bg-slate-900 dark:text-blue-200">
            <MapPin className="h-3 w-3 text-blue-600 dark:text-blue-400" />
            {filters.locationLabel.replace(/^\d{5}\s+/, '')} ·{' '}
            {filters.radiusKm != null ? `${filters.radiusKm} km` : 'Alle km'}
          </span>
          <span className="rounded-full bg-white px-2.5 py-1 text-[11px] shadow-sm tabular-nums dark:bg-slate-900 dark:text-blue-200">
            {filters.maxPrice != null
              ? `≤ ${filters.maxPrice.toLocaleString('de-DE')} €`
              : 'Preis: Alle'}
          </span>
          <span className="rounded-full bg-white px-2.5 py-1 text-[11px] shadow-sm tabular-nums dark:bg-slate-900 dark:text-blue-200">
            {filters.maxMileage != null
              ? `≤ ${filters.maxMileage.toLocaleString('de-DE')} km`
              : 'km-Stand: Alle'}
          </span>
          {filters.maxAgeHours != null && (
            <span className="rounded-full bg-white px-2.5 py-1 text-[11px] shadow-sm tabular-nums dark:bg-slate-900 dark:text-blue-200">
              {filters.maxAgeHours >= 24
                ? `≤ ${Math.round(filters.maxAgeHours / 24)} Tage`
                : `≤ ${filters.maxAgeHours} Std.`}
            </span>
          )}
        </div>

        <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-blue-700 dark:text-blue-400">
          <span>Filter</span>
          {panelOpen ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </span>
      </button>

      {/* Expandable Interactive Area / Price / Mileage Filter Panel */}
      {panelOpen && (
        <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          {/* Location Input */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="location-input"
                className="text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400"
              >
                Standort (Ort oder PLZ)
              </label>
              <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                Aktiv: {filters.locationLabel}
              </span>
            </div>
            <form onSubmit={(e) => void handleLocationSubmit(e)} className="flex gap-2">
              <input
                id="location-input"
                type="text"
                value={locInput}
                onChange={(e) => setLocInput(e.target.value)}
                placeholder="z.B. Ober-Ramstadt oder 64372"
                className="h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm text-slate-900 focus:border-blue-500 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus:bg-slate-800"
              />
              <button
                type="submit"
                disabled={locBusy}
                className="h-11 shrink-0 rounded-xl bg-blue-600 px-4 text-xs font-semibold text-white active:scale-95 disabled:opacity-60"
              >
                {locBusy ? 'Suche…' : 'Anwenden'}
              </button>
            </form>
            {locError && (
              <p className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">
                {locError}
              </p>
            )}
          </div>

          {/* Radius Slider + Presets */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Umkreis
              </span>
              <span className="font-bold text-slate-900 tabular-nums dark:text-slate-100">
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
              className="h-2 w-full cursor-pointer accent-blue-600"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {RADIUS_PRESETS.map((preset) => {
                const active = filters.radiusKm === preset.value;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      onFiltersChange({ ...filters, radiusKm: preset.value })
                    }
                    className={`h-8 rounded-lg px-2.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Max Price Slider + Input + Presets */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Max. Preis (€)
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
                  className="h-8 w-24 rounded-lg border border-slate-200 px-2 text-right text-xs font-bold text-slate-900 tabular-nums focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <span className="font-semibold text-slate-500 dark:text-slate-400">€</span>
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
              className="h-2 w-full cursor-pointer accent-blue-600"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {PRICE_PRESETS.map((preset) => {
                const active = filters.maxPrice === preset.value;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      onFiltersChange({ ...filters, maxPrice: preset.value })
                    }
                    className={`h-8 rounded-lg px-2.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Max Mileage Slider + Input + Presets */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Max. Kilometerstand (km)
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
                      maxMileage: val ? Math.max(0, Number.parseInt(val, 10)) : null,
                    });
                  }}
                  className="h-8 w-24 rounded-lg border border-slate-200 px-2 text-right text-xs font-bold text-slate-900 tabular-nums focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
                <span className="font-semibold text-slate-500 dark:text-slate-400">km</span>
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
              className="h-2 w-full cursor-pointer accent-blue-600"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {MILEAGE_PRESETS.map((preset) => {
                const active = filters.maxMileage === preset.value;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      onFiltersChange({ ...filters, maxMileage: preset.value })
                    }
                    className={`h-8 rounded-lg px-2.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Max Age (Only New Listings) */}
          <div>
            <div className="mb-1.5 flex items-center justify-between text-xs">
              <span className="font-bold uppercase tracking-wide text-slate-600 dark:text-slate-400">
                Zeitraum (Nur neue Inserate)
              </span>
              <span className="font-bold text-slate-900 tabular-nums dark:text-slate-100">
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
                    className={`h-8 rounded-lg px-2.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Background Scraper Info & Helper */}
          <div className="rounded-xl bg-slate-50 p-3 text-[11px] text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
            {scraperProfile ? (
              <div>
                <span className="font-semibold text-slate-700 dark:text-slate-200">
                  Hintergrund-Scan:
                </span>{' '}
                PLZ {scraperProfile.plz}
                {scraperProfile.locationName ? ` (${scraperProfile.locationName})` : ''} ·{' '}
                {scraperProfile.radiusKm} km · bis{' '}
                {scraperProfile.maxPrice?.toLocaleString('de-DE') ?? '∞'} € · bis{' '}
                {scraperProfile.maxMileage?.toLocaleString('de-DE') ?? '∞'} km
              </div>
            ) : (
              <div>
                Filter wirken sofort auf die geladenen Inserate.
              </div>
            )}

            {exceedsScraperWindow && (
              <p className="mt-1 font-medium text-amber-700 dark:text-amber-400">
                Hinweis: Deine Auswahl liegt über dem aktuellen Hintergrund-Scan. Um auch
                Push-Nachrichten für diesen Bereich zu bekommen, übernimm die Werte in{' '}
                <code>config.json</code>.
              </p>
            )}

            <div className="mt-2.5 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={onResetFilters}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-700 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Zurücksetzen</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyConfig()}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 font-semibold text-slate-700 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                {copiedConfig ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-700 dark:text-emerald-400">Kopiert!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span>config.json kopieren</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Search & Sort Row */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Modell, Ort oder Stichwort…"
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchQueryChange('')}
              aria-label="Suche leeren"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="relative shrink-0">
          <SlidersHorizontal className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
          <select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as SortOption)}
            aria-label="Sortierung"
            className="h-10 appearance-none rounded-xl border border-slate-200 bg-white pl-8 pr-7 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="newest">Neueste zuerst</option>
            <option value="distance_asc">Entfernung (nächste)</option>
            <option value="price_asc">Preis aufsteigend</option>
            <option value="mileage_asc">Kilometerstand</option>
          </select>
        </div>
      </div>

      {/* Platform Filter Chips + Optional Profile Selector */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {PLATFORM_CHIPS.map((chip) => {
          const active = platformFilter === chip.value;
          return (
            <button
              key={chip.value}
              type="button"
              onClick={() => onPlatformFilterChange(chip.value)}
              className={`h-8 shrink-0 rounded-full px-3 text-xs font-semibold transition ${
                active
                  ? 'bg-slate-900 text-white dark:bg-blue-600 dark:text-white'
                  : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'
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
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-orange-300 bg-orange-50 px-3 text-xs font-semibold text-orange-700 transition active:scale-95 dark:border-orange-500/40 dark:bg-orange-950/50 dark:text-orange-300"
        >
          <span>mobile.de öffnen</span>
          <ExternalLink className="h-3 w-3" />
        </a>

        {profiles.length > 1 && (
          <select
            value={selectedProfileId}
            onChange={(e) => onProfileChange(e.target.value)}
            aria-label="Suchprofil"
            className="ml-auto h-8 shrink-0 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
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
    </div>
  );
}
