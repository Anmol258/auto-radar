export type Platform = 'kleinanzeigen' | 'autoscout24' | 'mobilede';

export type PlatformHealth = 'ok' | 'blocked' | 'error';

export type FuelType =
  | ''
  | 'petrol'
  | 'diesel'
  | 'electric'
  | 'hybrid'
  | 'lpg'
  | 'cng';

export interface SearchProfile {
  id: string;
  name: string;
  enabled: boolean;
  plz: string;
  locationName?: string | null;
  radiusKm: number;
  maxPrice?: number | null;
  minPrice?: number | null;
  maxMileage?: number | null;
  minMileage?: number | null;
  make?: string | null;
  model?: string | null;
  minYear?: number | null;
  fuel?: string | null;
  includeDamaged?: boolean;
  maxPages?: number;
}

export interface AppConfig {
  maxAgeDays: number;
  maxListings?: number;
  profiles: SearchProfile[];
}

export interface Listing {
  id: string;
  platform: Platform;
  profileId: string;
  profileName: string;
  title: string;
  priceEur: number | null;
  mileageKm: number | null;
  year: number | null;
  fuel: string | null;
  transmission?: string | null;
  power?: string | null;
  sellerType?: string | null;
  description?: string | null;
  descriptionFull?: boolean;
  location: string;
  plz?: string | null;
  lat?: number | null;
  lon?: number | null;
  url: string;
  imageUrl: string | null;
  firstSeenAt: string;
  lastSeenAt: string;
  postedAtText?: string;
}

export interface PlatformStatus {
  platform: Platform;
  label: string;
  status: PlatformHealth;
  listingsFound: number;
  newListings: number;
  durationMs: number;
  httpStatus?: number;
  error?: string;
  lastCheckedAt: string;
  lastSuccessAt?: string;
}

export interface ActiveProfileSummary {
  id: string;
  name: string;
  plz: string;
  locationName?: string | null;
  radiusKm: number;
  maxPrice?: number | null;
  minPrice?: number | null;
  maxMileage?: number | null;
}

export interface StatusReport {
  lastRunAt: string;
  totalListings: number;
  newListingsLastRun: number;
  durationMs: number;
  platforms: Record<Platform, PlatformStatus>;
  activeProfiles?: ActiveProfileSummary[];
}

export interface AdapterResult {
  listings: Listing[];
  status: PlatformHealth;
  httpStatus?: number;
  error?: string;
  requestUrl: string;
}
