export interface GeoLocation {
  label: string;
  plz?: string;
  lat: number;
  lon: number;
}

const GEO_CACHE_KEY = 'auto-radar:geo-cache:v1';

const KNOWN_PLACES: GeoLocation[] = [
  { label: '64372 Ober-Ramstadt', plz: '64372', lat: 49.8315, lon: 8.7428 },
  { label: '64283 Darmstadt', plz: '64283', lat: 49.8728, lon: 8.6512 },
  { label: '64367 Mühltal', plz: '64367', lat: 49.8253, lon: 8.7042 },
  { label: '64380 Roßdorf', plz: '64380', lat: 49.8606, lon: 8.7589 },
  { label: '64354 Reinheim', plz: '64354', lat: 49.8253, lon: 8.8336 },
  { label: '64807 Dieburg', plz: '64807', lat: 49.8989, lon: 8.8439 },
  { label: '64823 Groß-Umstadt', plz: '64823', lat: 49.8692, lon: 8.9289 },
  { label: '64319 Pfungstadt', plz: '64319', lat: 49.8053, lon: 8.6042 },
  { label: '64331 Weiterstadt', plz: '64331', lat: 49.9044, lon: 8.5964 },
  { label: '64347 Griesheim', plz: '64347', lat: 49.8586, lon: 8.5553 },
  { label: '64342 Seeheim-Jugenheim', plz: '64342', lat: 49.7667, lon: 8.6519 },
  { label: '64625 Bensheim', plz: '64625', lat: 49.6817, lon: 8.6228 },
  { label: '64646 Heppenheim', plz: '64646', lat: 49.6431, lon: 8.6458 },
  { label: '64521 Groß-Gerau', plz: '64521', lat: 49.9206, lon: 8.4819 },
  { label: '60311 Frankfurt am Main', plz: '60311', lat: 50.1109, lon: 8.6821 },
  { label: '63065 Offenbach am Main', plz: '63065', lat: 50.1055, lon: 8.7618 },
  { label: '63450 Hanau', plz: '63450', lat: 50.1264, lon: 8.9283 },
  { label: '63739 Aschaffenburg', plz: '63739', lat: 49.9737, lon: 9.1478 },
  { label: '65183 Wiesbaden', plz: '65183', lat: 50.0826, lon: 8.2400 },
  { label: '55116 Mainz', plz: '55116', lat: 49.9929, lon: 8.2473 },
  { label: '68159 Mannheim', plz: '68159', lat: 49.4875, lon: 8.4660 },
  { label: '69117 Heidelberg', plz: '69117', lat: 49.3988, lon: 8.6724 },
  { label: '67547 Worms', plz: '67547', lat: 49.6341, lon: 8.3507 },
  { label: '10115 Berlin', plz: '10115', lat: 52.5323, lon: 13.3846 },
  { label: '80331 München', plz: '80331', lat: 48.1372, lon: 11.5755 },
  { label: '20095 Hamburg', plz: '20095', lat: 53.5511, lon: 9.9937 },
  { label: '50667 Köln', plz: '50667', lat: 50.9375, lon: 6.9603 },
  { label: '70173 Stuttgart', plz: '70173', lat: 48.7758, lon: 9.1829 },
  { label: '40210 Düsseldorf', plz: '40210', lat: 51.2277, lon: 6.7735 },
  { label: '90402 Nürnberg', plz: '90402', lat: 49.4521, lon: 11.0767 },
  { label: '04109 Leipzig', plz: '04109', lat: 51.3397, lon: 12.3731 },
];

function normalizePlaceName(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[\s\-_]+/g, '');
}

const KNOWN_BY_KEY = new Map<string, GeoLocation>();
for (const place of KNOWN_PLACES) {
  if (place.plz) {
    KNOWN_BY_KEY.set(place.plz, place);
  }
  const cityPart = place.label.replace(/^\d{5}\s+/, '');
  KNOWN_BY_KEY.set(normalizePlaceName(cityPart), place);
  const shortCity = cityPart.split(' ')[0];
  if (!KNOWN_BY_KEY.has(normalizePlaceName(shortCity))) {
    KNOWN_BY_KEY.set(normalizePlaceName(shortCity), place);
  }
}

export function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

function readGeoCache(): Record<string, GeoLocation> {
  try {
    const raw = window.localStorage.getItem(GEO_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, GeoLocation>) : {};
  } catch {
    return {};
  }
}

function writeGeoCache(cache: Record<string, GeoLocation>): void {
  try {
    window.localStorage.setItem(GEO_CACHE_KEY, JSON.stringify(cache));
  } catch {
    // Ignore storage errors
  }
}

export async function resolveGermanLocation(
  rawQuery: string
): Promise<GeoLocation | null> {
  const query = rawQuery.trim();
  if (!query) return null;

  const plzMatch = query.match(/^\d{5}$/);
  if (plzMatch) {
    const known = KNOWN_BY_KEY.get(plzMatch[0]);
    if (known) return known;
  }

  const normKey = normalizePlaceName(query);
  const knownByName = KNOWN_BY_KEY.get(normKey);
  if (knownByName) return knownByName;

  const cache = readGeoCache();
  if (cache[normKey]) return cache[normKey];

  if (plzMatch) {
    try {
      const res = await fetch(`https://api.zippopotam.us/de/${plzMatch[0]}`);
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
          const resolved: GeoLocation = {
            label: `${plzMatch[0]} ${first?.['place name'] || ''}`.trim(),
            plz: plzMatch[0],
            lat,
            lon,
          };
          cache[normKey] = resolved;
          writeGeoCache(cache);
          return resolved;
        }
      }
    } catch {
      // Fall through to Nominatim
    }
  }

  try {
    const nomUrl = `https://nominatim.openstreetmap.org/search?countrycodes=de&format=json&limit=1&q=${encodeURIComponent(query)}`;
    const res = await fetch(nomUrl, {
      headers: { Accept: 'application/json' },
    });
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
        const shortName = first?.display_name?.split(',')[0]?.trim() || query;
        const resolved: GeoLocation = {
          label: plzMatch ? `${plzMatch[0]} ${shortName}` : shortName,
          ...(plzMatch ? { plz: plzMatch[0] } : {}),
          lat,
          lon,
        };
        cache[normKey] = resolved;
        writeGeoCache(cache);
        return resolved;
      }
    }
  } catch {
    // Ignore network error
  }

  return null;
}
