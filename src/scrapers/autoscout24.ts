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

const FUEL_CODES: Record<string, string> = {
  petrol: 'B',
  diesel: 'D',
  electric: 'E',
  hybrid: '2',
  lpg: 'L',
  cng: 'C',
};

export function buildAutoScout24Url(profile: SearchProfile): string {
  const pathParts = ['https://www.autoscout24.de/lst'];
  const makeSlug = slugifySegment(profile.make);
  const modelSlug = slugifySegment(profile.model);
  if (makeSlug) {
    pathParts.push(makeSlug);
    if (modelSlug) {
      pathParts.push(modelSlug);
    }
  }

  const params = new URLSearchParams({
    atype: 'C',
    cy: 'D',
    ustate: 'N,U',
    sort: 'age',
    desc: '1',
    zip: profile.plz,
    zipr: String(profile.radiusKm),
  });

  if (profile.minPrice != null) params.set('pricefrom', String(profile.minPrice));
  if (profile.maxPrice != null) params.set('priceto', String(profile.maxPrice));
  if (profile.minMileage != null) params.set('kmfrom', String(profile.minMileage));
  if (profile.maxMileage != null) params.set('kmto', String(profile.maxMileage));
  if (profile.minYear != null) params.set('fregfrom', String(profile.minYear));

  const fuelKey = normalizeFuel(profile.fuel);
  if (fuelKey && FUEL_CODES[fuelKey]) {
    params.set('fuel', FUEL_CODES[fuelKey]);
  }

  return `${pathParts.join('/')}?${params.toString()}`;
}

function parseFromNextData(
  nextDataRaw: string,
  profile: SearchProfile,
  nowIso: string
): Listing[] {
  const parsed = JSON.parse(nextDataRaw) as {
    props?: {
      pageProps?: {
        listings?: Array<Record<string, unknown>>;
      };
    };
  };

  const items = parsed?.props?.pageProps?.listings;
  if (!Array.isArray(items)) return [];

  const results: Listing[] = [];
  for (const item of items) {
    const rawId = String(item.id ?? '').trim();
    const relUrl = String(item.url ?? '').trim();
    if (!rawId || !relUrl) continue;

    const vehicle = (item.vehicle as Record<string, unknown>) ?? {};
    const tracking = (item.tracking as Record<string, unknown>) ?? {};
    const priceObj = (item.price as Record<string, unknown>) ?? {};
    const locationObj = (item.location as Record<string, unknown>) ?? {};
    const vehicleDetails = Array.isArray(item.vehicleDetails)
      ? (item.vehicleDetails as Array<Record<string, unknown>>)
      : [];
    const images = Array.isArray(item.images) ? (item.images as string[]) : [];

    const titleParts = [
      vehicle.make,
      vehicle.model,
      vehicle.modelVersionInput,
    ]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .map((v) => v.trim());

    const title = cleanText(titleParts.join(' '));
    if (!title) continue;

    const priceEur =
      parseGermanInt(String(tracking.price ?? '')) ??
      parseGermanInt(String(priceObj.priceFormatted ?? ''));

    const mileageFromDetails = vehicleDetails.find(
      (d) => typeof d.data === 'string' && /km/i.test(d.data)
    )?.data as string | undefined;
    const mileageKm =
      parseGermanInt(String(tracking.mileage ?? '')) ??
      parseGermanInt(String(vehicle.mileageInKm ?? '')) ??
      parseGermanInt(mileageFromDetails);

    const regFromDetails = vehicleDetails.find(
      (d) =>
        d.iconName === 'calendar' ||
        (typeof d.data === 'string' && /^\d{2}\/\d{4}$/.test(d.data.trim()))
    )?.data as string | undefined;
    const year =
      parseYear(String(tracking.firstRegistration ?? '')) ??
      parseYear(regFromDetails);

    const fuelFromDetails = vehicleDetails.find(
      (d) => d.iconName === 'gas_pump'
    )?.data as string | undefined;
    const fuelRaw =
      (typeof vehicle.fuel === 'string' && vehicle.fuel) ||
      fuelFromDetails ||
      null;

    const location = cleanText(
      [locationObj.zip, locationObj.city].filter(Boolean).join(' ')
    ) || profile.plz;

    const url = relUrl.startsWith('http')
      ? relUrl
      : `https://www.autoscout24.de${relUrl}`;

    const imageUrl =
      images.length > 0 && typeof images[0] === 'string' && images[0].startsWith('http')
        ? images[0]
        : null;

    const listing: Listing = {
      id: `autoscout24-${rawId}`,
      platform: 'autoscout24',
      profileId: profile.id,
      profileName: profile.name,
      title,
      priceEur,
      mileageKm,
      year,
      fuel: fuelRaw ? cleanText(fuelRaw) : null,
      location,
      url,
      imageUrl,
      firstSeenAt: nowIso,
      lastSeenAt: nowIso,
    };

    if (matchesProfile(listing, profile)) {
      results.push(listing);
    }
  }

  return results;
}

function parseFromDom(
  $: cheerio.CheerioAPI,
  profile: SearchProfile,
  nowIso: string
): Listing[] {
  const results: Listing[] = [];
  $('article[data-guid]').each((_, el) => {
    const $el = $(el);
    const guid = $el.attr('data-guid')?.trim();
    if (!guid) return;

    const href = $el.find('a[href*="/angebote/"]').first().attr('href')?.trim();
    if (!href) return;

    const url = href.startsWith('http') ? href : `https://www.autoscout24.de${href}`;
    const title = cleanText($el.find('h2').first().text());
    if (!title) return;

    const priceEur =
      parseGermanInt($el.attr('data-price')) ??
      parseGermanInt($el.find('[data-testid="regular-price"]').first().text());
    const mileageKm = parseGermanInt($el.attr('data-mileage'));
    const year = parseYear($el.attr('data-first-registration'));
    const location =
      cleanText($el.find('[data-testid="sellerinfo-address"]').first().text()) ||
      profile.plz;
    const img = $el.find('img').first().attr('src') || null;

    const listing: Listing = {
      id: `autoscout24-${guid}`,
      platform: 'autoscout24',
      profileId: profile.id,
      profileName: profile.name,
      title,
      priceEur,
      mileageKm,
      year,
      fuel: null,
      location,
      url,
      imageUrl: img && img.startsWith('http') ? img : null,
      firstSeenAt: nowIso,
      lastSeenAt: nowIso,
    };

    if (matchesProfile(listing, profile)) {
      results.push(listing);
    }
  });
  return results;
}

export async function scrapeAutoScout24(profile: SearchProfile): Promise<AdapterResult> {
  const requestUrl = buildAutoScout24Url(profile);
  await politeDelay(600, 1400);

  try {
    const res = await fetchWithTimeout(requestUrl, {
      headers: getBrowserHeaders('https://www.autoscout24.de/'),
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
    const nextDataText = $('#__NEXT_DATA__').html();

    let listings: Listing[] = [];
    if (nextDataText) {
      try {
        listings = parseFromNextData(nextDataText, profile, nowIso);
      } catch {
        listings = [];
      }
    }

    if (listings.length === 0) {
      listings = parseFromDom($, profile, nowIso);
    }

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
