import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { PlatformFilter, SortOption, ViewTab } from '../types';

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
  counts: {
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
  counts,
}: FilterBarProps) {
  return (
    <div className="mx-auto max-w-2xl space-y-2.5 px-4 pt-3">
      {/* Segmented View Tabs */}
      <div className="grid grid-cols-3 rounded-xl bg-slate-200/70 p-1 text-xs font-semibold">
        {(
          [
            { key: 'all', label: `Alle (${counts.all})` },
            { key: 'favorites', label: `Favoriten (${counts.favorites})` },
            { key: 'hidden', label: `Ausgeblendet (${counts.hidden})` },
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
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Search & Sort Row */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Modell, Ort oder Stichwort…"
            className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:outline-none"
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
          <SlidersHorizontal className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <select
            value={sortBy}
            onChange={(e) => onSortChange(e.target.value as SortOption)}
            aria-label="Sortierung"
            className="h-10 appearance-none rounded-xl border border-slate-200 bg-white pl-8 pr-7 text-xs font-semibold text-slate-700 focus:border-blue-500 focus:outline-none"
          >
            <option value="newest">Neueste zuerst</option>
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
                  ? 'bg-slate-900 text-white'
                  : 'border border-slate-200 bg-white text-slate-600'
              }`}
            >
              {chip.label}
            </button>
          );
        })}

        {profiles.length > 1 && (
          <select
            value={selectedProfileId}
            onChange={(e) => onProfileChange(e.target.value)}
            aria-label="Suchprofil"
            className="ml-auto h-8 shrink-0 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 focus:outline-none"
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
