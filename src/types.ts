export type {
  ActiveProfileSummary,
  AppConfig,
  FuelType,
  Listing,
  Platform,
  PlatformHealth,
  PlatformStatus,
  SearchProfile,
  StatusReport,
} from './scrapers/types';

export type SortOption = 'newest' | 'distance_asc' | 'price_asc' | 'mileage_asc';
export type ViewTab = 'new' | 'all' | 'favorites' | 'hidden';
export type PlatformFilter = 'all' | 'kleinanzeigen' | 'autoscout24' | 'mobilede';

export interface UserFilters {
  locationQuery: string;
  locationLabel: string;
  locationPlz?: string;
  centerLat: number;
  centerLon: number;
  radiusKm: number | null;
  maxPrice: number | null;
  minPrice: number | null;
  maxMileage: number | null;
  maxAgeHours: number | null;
}
