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
  slugifySegment,
} from './utils.js';

const locationIdCache = new Map<string, string | null>();

const FUEL_MAP: Record<string, string> = {
  petrol: 'benzin',
  diesel: 'diesel',
  electric: 'elektro',
  hybrid: 'hybrid',
  lpg: 'autogas',
  cng: 'erdgas',
};

async function resolveLocationId(plz: string): Promise<string | null> {
  const key = plz.trim();
  if (!key) return null;
  if (locationIdCache.has(key)) {
    return locationIdCache.get(key) ?? null;
  }

  try {
    const lookupUrl = `https://www.kleinanzeigen.de/s-ort-empfehlungen.json?query=${encodeURIComponent(key)}`;
    const res = await fetchWithTimeout(lookupUrl, {
      headers: {
        ...getBrowserHeaders('https://www.kleinanzeigen.de/'),
        Accept: 'application/json, text/javascript, */*; q=0.01',
        'X-Requested-With': 'XMLHttpRequest',
      },
    });
    if (!res.ok) {
      locationIdCache.set(key, null);
      return null;
    }
    const data = (await res.json()) as Record<string, string>;
    const entries = Object.entries(data).filter(
      ([k]) => k !== '_0' && k !== '0' && k.replace(/^_/, '').trim().length > 0
    );
    if (entries.length === 0) {
      locationIdCache.set(key, null);
      return null;
    }
    const exactMatch = entries.find(([, label]) => label.startsWith(key));
    const chosenKey = (exactMatch ?? entries[0])[0];
    const locId = chosenKey.replace(/^_/, '').trim();
    locationIdCache.set(key, locId || null);
    return locId || null;
  } catch {
    locationIdCache.set(key, null);
    return null;
  }
}

export async function buildKleinanzeigenUrl(profile: SearchProfile): Promise<string> {
  const locationId = await resolveLocationId(profile.plz);

  if (!locationId) {
    const params = new URLSearchParams({
      categoryId: '216',
      locationStr: profile.plz,
      radius: String(profile.radiusKm),
      sortingField: 'SORTING_DATE',
    });
    if (profile.minPrice != null) params.set('minPrice', String(profile.minPrice));
    if (profile.maxPrice != null) params.set('maxPrice', String(profile.maxPrice));
    const kw = [profile.make, profile.model].filter(Boolean).join(' ').trim();
    if (kw) params.set('keywords', kw);
    return `https://www.kleinanzeigen.de/s-suchanfrage.html?${params.toString()}`;
  }

  const segments = ['https://www.kleinanzeigen.de/s-autos', 'sortierung:neuste'];

  if (profile.minPrice != null || profile.maxPrice != null) {
    const minP = profile.minPrice != null ? String(profile.minPrice) : '';
    const maxP = profile.maxPrice != null ? String(profile.maxPrice) : '';
    segments.push(`preis:${minP}:${maxP}`);
  }

  const kwSlug = slugifySegment([profile.make, profile.model].filter(Boolean).join(' '));
  if (kwSlug) {
    segments.push(kwSlug);
    segments.push('k0');
  }

  const locSeg = `c216l${locationId}${profile.radiusKm ? `r${profile.radiusKm}` : ''}`;
  const facets: string[] = [];

  if (profile.minMileage != null || profile.maxMileage != null) {
    const minM = profile.minMileage != null ? String(profile.minMileage) : '';
    const maxM = profile.maxMileage != null ? String(profile.maxMileage) : '';
    facets.push(`autos.km_i:${minM},${maxM}`);
  }

  if (profile.minYear != null) {
    facets.push(`autos.ez_i:${profile.minYear},`);
  }

  const fuelKey = normalizeFuel(profile.fuel);
  if (fuelKey && FUEL_MAP[fuelKey]) {
    facets.push(`autos.fuel_s:${FUEL_MAP[fuelKey]}`);
  }

  const finalSegment = facets.length > 0 ? `${locSeg}+${facets.join('+')}` : locSeg;
  segments.push(finalSegment);

  return segments.join('/');
}

export async function scrapeKleinanzeigen(profile: SearchProfile): Promise<AdapterResult> {
  const requestUrl = await buildKleinanzeigenUrl(profile);
  await politeDelay(500, 1200);

  try {
    const res = await fetchWithTimeout(requestUrl, {
      headers: getBrowserHeaders('https://www.kleinanzeigen.de/'),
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
    const parsed: Listing[] = [];
    const seenIds = new Set<string>();

    $('article[data-adid]').each((_, el) => {
      const $el = $(el);
      if ($el.hasClass('is-topad') || $el.closest('#srchrslt-adtable-topads').length > 0) {
        return;
      }

      const rawId = $el.attr('data-adid')?.trim();
      if (!rawId) return;
      const id = `kleinanzeigen-${rawId}`;
      if (seenIds.has(id)) return;
      seenIds.add(id);

      let ldTitle = '';
      let ldImage: string | null = null;
      const ldRaw = $el.find('script[type="application/ld+json"]').first().html();
      if (ldRaw) {
        try {
          const ld = JSON.parse(ldRaw) as { title?: string; contentUrl?: string };
          if (ld.title) ldTitle = cleanText(ld.title);
          if (ld.contentUrl && ld.contentUrl.startsWith('http')) ldImage = ld.contentUrl;
        } catch {
          // Ignore malformed ld+json
        }
      }

      const href =
        $el.attr('data-href')?.trim() ||
        $el.find('h3 a[href], h2 a[href]').first().attr('href')?.trim() ||
        '';
      if (!href) return;
      const url = href.startsWith('http') ? href : `https://www.kleinanzeigen.de${href}`;

      const title =
        cleanText(
          $el.find('h3 a, h2 a').first().text() || $el.find('.ellipsis').first().text()
        ) || ldTitle;
      if (!title) return;

      const priceText = cleanText(
        $el.find('p.text-title3').first().text() ||
          $el.find('.aditem-main--middle--price-shipping--price').first().text()
      );
      const priceEur =
        priceText.toLowerCase().includes('vb') && !/\d/.test(priceText)
          ? null
          : parseGermanInt(priceText);

      let mileageKm: number | null = null;
      let year: number | null = null;
      $el.find('span[data-dhl-promotion], .simpletag').each((__, tagEl) => {
        const tag = cleanText($(tagEl).text());
        if (/km/i.test(tag)) {
          mileageKm = parseGermanInt(tag);
        } else if (/ez|19\d\d|20\d\d/i.test(tag)) {
          const parsedYear = parseYear(tag);
          if (parsedYear) year = parsedYear;
        }
      });

      const location =
        cleanText($el.find('svg[data-title="locationOutline"]').next('span').text()) ||
        cleanText($el.find('.aditem-main--top--left').first().text()) ||
        profile.plz;
      const postedAtText =
        cleanText($el.find('.aditem-main--top--right').first().text()) || undefined;

      const imgSrc =
        ldImage ||
        $el.find('img').first().attr('src') ||
        $el.find('img').first().attr('data-src') ||
        $el.find('.imagebox').first().attr('data-imgsrc') ||
        null;

      const listing: Listing = {
        id,
        platform: 'kleinanzeigen',
        profileId: profile.id,
        profileName: profile.name,
        title,
        priceEur,
        mileageKm,
        year,
        fuel: profile.fuel ? normalizeFuel(profile.fuel) || null : null,
        location,
        url,
        imageUrl: imgSrc && imgSrc.startsWith('http') ? imgSrc : null,
        firstSeenAt: nowIso,
        lastSeenAt: nowIso,
        postedAtText,
      };

      if (matchesProfile(listing, profile)) {
        parsed.push(listing);
      }
    });

    return {
      listings: parsed,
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
