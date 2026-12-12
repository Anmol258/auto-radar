export type {
  AppConfig,
  FuelType,
  Listing,
  Platform,
  PlatformHealth,
  PlatformStatus,
  SearchProfile,
  StatusReport,
} from './scrapers/types';

export type SortOption = 'newest' | 'price_asc' | 'mileage_asc';
export type ViewTab = 'all' | 'favorites' | 'hidden';
export type PlatformFilter = 'all' | 'kleinanzeigen' | 'autoscout24' | 'mobilede';
