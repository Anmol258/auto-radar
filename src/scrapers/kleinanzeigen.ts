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

const SPAM_TITLE_RE =
  /(^|\W)(suche\s+auto|suche\s+pkw|suche\s+kfz|auto\s*ankauf|kfz\s*ankauf|sofort\s*ankauf|export\s*ankauf|wir\s+kaufen|kaufe\s+ihr|leasingübernahme|parkplatz|garage\s+zu\s+vermieten|stellplatz)(\W|$)|^(suche|kaufe|ankauf)\b/i;

export async function buildKleinanzeigenUrl(
  profile: SearchProfile,
  page = 1
): Promise<string> {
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
    if (page > 1) params.set('pageNum', String(page));
    const kw = [profile.make, profile.model].filter(Boolean).join(' ').trim();
    if (kw) params.set('keywords', kw);
    return `https://www.kleinanzeigen.de/s-suchanfrage.html?${params.toString()}`;
  }

  const segments = ['https://www.kleinanzeigen.de/s-autos', 'sortierung:neuste'];

  if (page > 1) {
    segments.push(`seite:${page}`);
  }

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
  const maxPages = Math.min(Math.max(profile.maxPages ?? 3, 1), 6);
  const firstPageUrl = await buildKleinanzeigenUrl(profile, 1);
  const allListings: Listing[] = [];
  const seenIds = new Set<string>();
  let lastHttpStatus: number | undefined;

  for (let page = 1; page <= maxPages; page++) {
    const requestUrl =
      page === 1 ? firstPageUrl : await buildKleinanzeigenUrl(profile, page);
    await politeDelay(page === 1 ? 500 : 400, page === 1 ? 1000 : 900);

    try {
      const res = await fetchWithTimeout(requestUrl, {
        headers: getBrowserHeaders('https://www.kleinanzeigen.de/'),
      });
      lastHttpStatus = res.status;
      const html = await res.text();
      const blockCheck = detectBlockOrCaptcha(res.status, html);

      if (blockCheck.blocked) {
        if (allListings.length > 0) break;
        return {
          listings: [],
          status: 'blocked',
          httpStatus: res.status,
          error: blockCheck.reason,
          requestUrl,
        };
      }

      if (!res.ok) {
        if (allListings.length > 0) break;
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
      let newOnPage = 0;

      $('article[data-adid]').each((_, el) => {
        const $el = $(el);
        if (
          $el.hasClass('is-topad') ||
          $el.closest('.is-topad, #srchrslt-adtable-topads, [data-testid*="topad"]').length > 0
        ) {
          return;
        }

        const hasPromoBadge = $el
          .find('span, div')
          .toArray()
          .some((node) => {
            const t = cleanText($(node).text());
            return /^top(-anzeige)?$/i.test(t) || /^highlight$/i.test(t);
          });
        if (hasPromoBadge) {
          return;
        }

        const rawId = $el.attr('data-adid')?.trim();
        if (!rawId) return;
        const id = `kleinanzeigen-${rawId}`;
        if (seenIds.has(id)) return;
        seenIds.add(id);

        let ldTitle = '';
        let ldDescription = '';
        let ldImage: string | null = null;
        const ldRaw = $el.find('script[type="application/ld+json"]').first().html();
        if (ldRaw) {
          try {
            const ld = JSON.parse(ldRaw) as {
              title?: string;
              description?: string;
              contentUrl?: string;
            };
            if (ld.title) ldTitle = cleanText(ld.title);
            if (ld.description) ldDescription = ld.description.trim();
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
        if (!title || SPAM_TITLE_RE.test(title)) return;

        const priceText = cleanText(
          $el.find('p.text-title3').first().text() ||
            $el.find('.aditem-main--middle--price-shipping--price').first().text()
        );
        const priceEur =
          priceText.toLowerCase().includes('vb') && !/\d/.test(priceText)
            ? null
            : parseGermanInt(priceText);
        // Skip 1 EUR / 0 EUR dealer placeholder spam while preserving genuine VB (null)
        if (priceEur !== null && priceEur <= 50) return;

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
        const articleText = cleanText($el.text());
        const dateTextMatch = articleText.match(
          /(Heute,\s*\d{2}:\d{2}|Gestern,\s*\d{2}:\d{2}|\b\d{2}\.\d{2}\.\d{4}\b)/i
        );
        const postedAtText =
          cleanText($el.find('.aditem-main--top--right').first().text()) ||
          (dateTextMatch ? dateTextMatch[1] : undefined);

        const imgSrc =
          ldImage ||
          $el.find('img').first().attr('src') ||
          $el.find('img').first().attr('data-src') ||
          $el.find('.imagebox').first().attr('data-imgsrc') ||
          null;

        const snippetDesc =
          ldDescription ||
          cleanText($el.find('p.text-onSurfaceSubdued').first().text()) ||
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
          description: snippetDesc,
          descriptionFull: false,
          location,
          url,
          imageUrl: imgSrc && imgSrc.startsWith('http') ? imgSrc : null,
          firstSeenAt: nowIso,
          lastSeenAt: nowIso,
          postedAtText,
        };

        if (matchesProfile(listing, profile)) {
          allListings.push(listing);
          newOnPage += 1;
        }
      });

      if (newOnPage === 0) break;
    } catch (err) {
      if (allListings.length > 0) break;
      return {
        listings: [],
        status: 'error',
        error: err instanceof Error ? err.message : String(err),
        requestUrl,
      };
    }
  }

  return {
    listings: allListings,
    status: 'ok',
    httpStatus: lastHttpStatus,
    requestUrl: firstPageUrl,
  };
}
