import { useCallback, useEffect, useState } from 'react';

const FAVORITES_KEY = 'auto-radar:favorites:v1';
const HIDDEN_KEY = 'auto-radar:hidden:v1';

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

export function useLocalState() {
  const [favoriteIds, setFavoriteIds] = useState<Set<string>>(() =>
    readIdSet(FAVORITES_KEY)
  );
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() =>
    readIdSet(HIDDEN_KEY)
  );

  useEffect(() => {
    writeIdSet(FAVORITES_KEY, favoriteIds);
  }, [favoriteIds]);

  useEffect(() => {
    writeIdSet(HIDDEN_KEY, hiddenIds);
  }, [hiddenIds]);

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

  return {
    favoriteIds,
    hiddenIds,
    toggleFavorite,
    toggleHidden,
  };
}
