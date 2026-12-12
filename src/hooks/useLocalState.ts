import { useCallback, useEffect, useState } from 'react';
import type { UserFilters } from '../types';

const FAVORITES_KEY = 'auto-radar:favorites:v1';
const HIDDEN_KEY = 'auto-radar:hidden:v1';
const SEEN_KEY = 'auto-radar:seen:v1';
const FILTERS_KEY = 'auto-radar:filters:v2';

export const DEFAULT_FILTERS: UserFilters = {
  locationQuery: 'Ober-Ramstadt',
  locationLabel: '64372 Ober-Ramstadt',
  locationPlz: '64372',
  centerLat: 49.8315,
  centerLon: 8.7428,
  radiusKm: 50,
  maxPrice: 1500,
  minPrice: null,
  maxMileage: null,
  maxAgeHours: null,
};

function readIdSet(key: string): Set<string> {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function writeIdSet(key: string, set: Set<string>): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(Array.from(set)));
  } catch {
    // Ignore quota errors in private browsing
  }
}

function readFilters(): UserFilters {
  try {
    const raw = window.localStorage.getItem(FILTERS_KEY);
    if (!raw) return DEFAULT_FILTERS;
    const parsed = JSON.parse(raw) as Partial<UserFilters>;
    if (
      typeof parsed.centerLat !== 'number' ||
      typeof parsed.centerLon !== 'number'
    ) {
      return DEFAULT_FILTERS;
    }
    return {
      ...DEFAULT_FILTERS,
      ...parsed,
    };
  } catch {
    return DEFAULT_FILTERS;
  }
}

export function useLocalState() {
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() =>
    readIdSet(FAVORITES_KEY)
  );
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() =>
    readIdSet(HIDDEN_KEY)
  );
  const [seenIds, setSeenIds] = useState<Set<string>>(() => readIdSet(SEEN_KEY));
  const [filters, setFilters] = useState<UserFilters>(() => readFilters());

  useEffect(() => {
    writeIdSet(FAVORITES_KEY, favoriteIds);
  }, [favoriteIds]);

  useEffect(() => {
    writeIdSet(HIDDEN_KEY, hiddenIds);
  }, [hiddenIds]);

  useEffect(() => {
    writeIdSet(SEEN_KEY, seenIds);
  }, [seenIds]);

  useEffect(() => {
    try {
      window.localStorage.setItem(FILTERS_KEY, JSON.stringify(filters));
    } catch {
      // Ignore quota errors
    }
  }, [filters]);

  const toggleFavorite = useCallback((id: string) => {
    setFavoriteIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const toggleHidden = useCallback((id: string) => {
    setHiddenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const markSeen = useCallback((id: string) => {
    setSeenIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  }, []);

  const unmarkSeen = useCallback((id: string) => {
    setSeenIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  }, []);

  const toggleSeen = useCallback((id: string) => {
    setSeenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const markAllSeen = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setSeenIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.add(id);
      return next;
    });
  }, []);

  const resetFilters = useCallback(() => {
    setFilters(DEFAULT_FILTERS);
  }, []);

  return {
    favoriteIds,
    hiddenIds,
    seenIds,
    filters,
    setFilters,
    resetFilters,
    toggleFavorite,
    toggleHidden,
    markSeen,
    unmarkSeen,
    toggleSeen,
    markAllSeen,
  };
}
