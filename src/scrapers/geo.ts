import fs from 'node:fs';
import path from 'node:path';
import type { Listing } from './types.js';
import { fetchWithTimeout } from './utils.js';

export interface PlzGeoEntry {
  lat: number;
  lon: number;
  place?: string;
}

const PLZ_CACHE_PATH = path.join(process.cwd(), 'data/plz-cache.json');

const SEED_PLZ_CACHE: Record<string, PlzGeoEntry> = {
  '64372': { lat: 49.8315, lon: 8.7428, place: 'Ober-Ramstadt' },
};

export function extractPlz(location: string | null | undefined): string | null {
  if (!location) return null;
  const match = location.match(/\b(\d{5})\b/);
  return match ? match[1] : null;
}

function loadPlzCache(): Record<string, PlzGeoEntry> {
  try {
    if (!fs.existsSync(PLZ_CACHE_PATH)) {
      return { ...SEED_PLZ_CACHE };
    }
    const raw = fs.readFileSync(PLZ_CACHE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Record<string, PlzGeoEntry>;
    return { ...SEED_PLZ_CACHE, ...parsed };
  } catch {
    return { ...SEED_PLZ_CACHE };
  }
}

function savePlzCache(cache: Record<string, PlzGeoEntry>): void {
  fs.mkdirSync(path.dirname(PLZ_CACHE_PATH), { recursive: true });
  fs.writeFileSync(PLZ_CACHE_PATH, JSON.stringify(cache, null, 2) + '\n', 'utf-8');
}

async function lookupGermanPlz(plz: string): Promise<PlzGeoEntry | null> {
  try {
    const res = await fetchWithTimeout(
      `https://api.zippopotam.us/de/${encodeURIComponent(plz)}`,
      { headers: { Accept: 'application/json' } },
      5000
    );
    if (res.ok) {
      const data = (await res.json()) as {
        places?: Array<{
          'place name'?: string;
          latitude?: string;
          longitude?: string;
        }>;
      };
      const first = data.places?.[0];
      const lat = first?.latitude ? Number.parseFloat(first.latitude) : NaN;
      const lon = first?.longitude ? Number.parseFloat(first.longitude) : NaN;
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        return { lat, lon, place: first?.['place name'] };
      }
    }
  } catch {
    // Fall through to Nominatim
  }

  try {
    const nomUrl = `https://nominatim.openstreetmap.org/search?postalcode=${encodeURIComponent(plz)}&country=Germany&format=json&limit=1`;
    const res = await fetchWithTimeout(
      nomUrl,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'AutoRadar/1.0 (personal car aggregator)',
        },
      },
      5000
    );
    if (res.ok) {
      const items = (await res.json()) as Array<{
        lat?: string;
        lon?: string;
        display_name?: string;
      }>;
      const first = items[0];
      const lat = first?.lat ? Number.parseFloat(first.lat) : NaN;
      const lon = first?.lon ? Number.parseFloat(first.lon) : NaN;
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        return { lat, lon, place: first?.display_name?.split(',')[0]?.trim() };
      }
    }
  } catch {
    // Ignore lookup failure
  }

  return null;
}

export async function enrichListingsWithCoords(
  listings: Listing[]
): Promise<Listing[]> {
  const cache = loadPlzCache();
  let cacheUpdated = !fs.existsSync(PLZ_CACHE_PATH);

  const missingPlzs = new Set<string>();
  for (const item of listings) {
    const plz = item.plz || extractPlz(item.location);
    if (plz && !cache[plz]) {
      missingPlzs.add(plz);
    }
  }

  const toFetch = Array.from(missingPlzs).slice(0, 50);
  const batchSize = 5;
  for (let i = 0; i < toFetch.length; i += batchSize) {
    const batch = toFetch.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map(async (plz) => ({ plz, entry: await lookupGermanPlz(plz) }))
    );
    for (const { plz, entry } of results) {
      if (entry) {
        cache[plz] = entry;
        cacheUpdated = true;
      }
    }
  }

  if (cacheUpdated) {
    savePlzCache(cache);
  }

  return listings.map((item) => {
    const plz = item.plz || extractPlz(item.location);
    if (!plz) return item;
    const geo = cache[plz];
    if (!geo) {
      return item.plz === plz ? item : { ...item, plz };
    }
    return {
      ...item,
      plz,
      lat: geo.lat,
      lon: geo.lon,
    };
  });
}
