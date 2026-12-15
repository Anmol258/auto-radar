import type { UserFilters } from '../types';

export function buildMobileDeSearchUrl(
  filters: UserFilters,
  searchQuery?: string
): string {
  const params = new URLSearchParams({
    isSearchRequest: 'true',
    s: 'Car',
    vc: 'Car',
    cn: 'DE',
    sb: 'doc',
    od: 'down',
    gn:
      filters.locationPlz ||
      filters.locationLabel.replace(/^\d{5}\s+/, '') ||
      '64372',
    ll: `${filters.centerLat.toFixed(4)},${filters.centerLon.toFixed(4)}`,
  });

  if (filters.radiusKm != null) {
    params.set('rd', String(filters.radiusKm));
  }

  if (filters.minPrice != null || filters.maxPrice != null) {
    params.set('p', `${filters.minPrice ?? ''}:${filters.maxPrice ?? ''}`);
  }

  if (filters.maxMileage != null) {
    params.set('ml', `:${filters.maxMileage}`);
  }

  const trimmedQuery = searchQuery?.trim();
  if (trimmedQuery) {
    params.set('q', trimmedQuery);
  }

  return `https://suchen.mobile.de/fahrzeuge/search.html?${params.toString()}`;
}
