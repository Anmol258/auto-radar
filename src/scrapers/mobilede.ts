import * as cheerio from 'cheerio';
import type { AdapterResult, Listing, SearchProfile } from './types.js';
import {
  cleanText,
  detectBlockOrCaptcha,
  fetchWithTimeout,
  getBrowserHeaders,
  matchesProfile,
  normalizeFuel,
  parseGermanInt,
  parseYear,
  politeDelay,
} from './utils.js';

const MOBILEDE_MAKE_IDS: Record<string, number> = {
  vw: 25200,
  volkswagen: 25200,
  bmw: 3500,
  audi: 1900,
  mercedes: 17200,
  'mercedes-benz': 17200,
  opel: 19000,
  ford: 9000,
  skoda: 22900,
  seat: 22500,
  renault: 20700,
  peugeot: 19300,
  hyundai: 11600,
  kia: 13200,
  toyota: 24100,
  mazda: 16800,
  nissan: 18700,
  fiat: 8800,
  volvo: 25100,
  dacia: 6600,
  citroen: 5900,
  honda: 11000,
  mini: 17500,
  porsche: 20100,
  suzuki: 23600,
  mitsubishi: 17700,
  smart: 23000,
  tesla: 135,
};

const FUEL_CODES: Record<string, string> = {
  petrol: 'PETROL',
  diesel: 'DIESEL',
  electric: 'ELECTRICITY',
  hybrid: 'HYBRID',
  lpg: 'LPG',
  cng: 'CNG',
};

export function buildMobileDeUrl(profile: SearchProfile): string {
  const params = new URLSearchParams({
    isSearchRequest: 'true',
    s: 'Car',
    vc: 'Car',
    cn: 'DE',
    sb: 'doc',
    od: 'down',
    gn: profile.plz,
    rd: String(profile.radiusKm),
  });

  if (profile.minPrice != null || profile.maxPrice != null) {
    params.set('p', `${profile.minPrice ?? ''}:${profile.maxPrice ?? ''}`);
  }

  if (profile.minMileage != null || profile.maxMileage != null) {
    params.set('ml', `${profile.minMileage ?? ''}:${profile.maxMileage ?? ''}`);
  }

  if (profile.minYear != null) {
    params.set('fr', `${profile.minYear}:`);
  }

  const fuelKey = normalizeFuel(profile.fuel);
  if (fuelKey && FUEL_CODES[fuelKey]) {
    params.set('ft', FUEL_CODES[fuelKey]);
  }

  if (profile.make && profile.make.trim()) {
    const makeId = MOBILEDE_MAKE_IDS[profile.make.trim().toLowerCase()];
    if (makeId) {
      params.set('ms', `${makeId};;;`);
    }
  }

  return `https://suchen.mobile.de/fahrzeuge/search.html?${params.toString()}`;
}

export async function scrapeMobileDe(profile: SearchProfile): Promise<AdapterResult> {
  const requestUrl = buildMobileDeUrl(profile);
  await politeDelay(700, 1500);

  try {
    const res = await fetchWithTimeout(requestUrl, {
      headers: getBrowserHeaders('https://www.mobile.de/'),
    });
    const html = await res.text();

    const blockCheck = detectBlockOrCaptcha(res.status, html);
    if (blockCheck.blocked) {
      return {
        listings: [],
        status: 'blocked',
        httpStatus: res.status,
        error: blockCheck.reason,
        requestUrl,
      };
    }

    if (!res.ok) {
      return {
        listings: [],
        status: 'error',
        httpStatus: res.status,
        error: `HTTP ${res.status}`,
        requestUrl,
      };
    }

    const $ = cheerio.load(html);
    const nowIso = new Date().toISOString();
    const listings: Listing[] = [];
    const seenIds = new Set<string>();

    // Fallback DOM parser for mobile.de search results
    $('a[href*="/fahrzeuge/details.html"]').each((_, el) => {
      const $a = $(el);
      const href = $a.attr('href')?.trim();
      if (!href) return;

      const idMatch = href.match(/[?&]id=(\d+)/);
      if (!idMatch) return;
      const id = `mobilede-${idMatch[1]}`;
      if (seenIds.has(id)) return;
      seenIds.add(id);

      const $card = $a.closest('article, [data-testid*="result"], .cBox-body--resultitem');
      const scope = $card.length ? $card : $a;

      const title = cleanText(
        scope.find('h2, .h3, [data-testid*="title"]').first().text() || $a.text()
      );
      if (!title || title.length < 3) return;

      const textBlock = cleanText(scope.text());
      const priceMatch = textBlock.match(/([\d.]+)\s*€/);
      const kmMatch = textBlock.match(/([\d.]+)\s*km/i);
      const ezMatch = textBlock.match(/EZ\s*(\d{2}\/\d{4}|\d{4})/i);

      const url = href.startsWith('http') ? href : `https://suchen.mobile.de${href}`;
      const img = scope.find('img').first().attr('src') || null;

      const listing: Listing = {
        id,
        platform: 'mobilede',
        profileId: profile.id,
        profileName: profile.name,
        title,
        priceEur: priceMatch ? parseGermanInt(priceMatch[1]) : null,
        mileageKm: kmMatch ? parseGermanInt(kmMatch[1]) : null,
        year: ezMatch ? parseYear(ezMatch[1]) : null,
        fuel: null,
        location: profile.plz,
        url,
        imageUrl: img && img.startsWith('http') ? img : null,
        firstSeenAt: nowIso,
        lastSeenAt: nowIso,
      };

      if (matchesProfile(listing, profile)) {
        listings.push(listing);
      }
    });

    return {
      listings,
      status: 'ok',
      httpStatus: res.status,
      requestUrl,
    };
  } catch (err) {
    return {
      listings: [],
      status: 'error',
      error: err instanceof Error ? err.message : String(err),
      requestUrl,
    };
  }
}
