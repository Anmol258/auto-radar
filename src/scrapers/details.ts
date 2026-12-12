import * as cheerio from 'cheerio';
import type { Listing, Platform } from './types.js';
import {
  cleanText,
  detectBlockOrCaptcha,
  fetchWithTimeout,
  getBrowserHeaders,
  politeDelay,
} from './utils.js';

const MAX_DESCRIPTION_CHARS = 1500;

function formatDescriptionText(rawHtmlOrText: string): string {
  const withNewlines = rawHtmlOrText
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])>/gi, '\n');
  const $ = cheerio.load(`<div>${withNewlines}</div>`);
  const text = $('div').text();
  const normalized = text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (normalized.length <= MAX_DESCRIPTION_CHARS) {
    return normalized;
  }
  return `${normalized.slice(0, MAX_DESCRIPTION_CHARS - 1).trimEnd()}…`;
}

async function fetchKleinanzeigenDetails(
  listing: Listing
): Promise<{ listing: Listing; blocked: boolean }> {
  try {
    const res = await fetchWithTimeout(
      listing.url,
      { headers: getBrowserHeaders('https://www.kleinanzeigen.de/') },
      10000
    );
    const html = await res.text();
    const blockCheck = detectBlockOrCaptcha(res.status, html);
    if (blockCheck.blocked) {
      return { listing, blocked: true };
    }
    if (!res.ok) {
      return { listing, blocked: false };
    }

    const $ = cheerio.load(html);
    const descHtml = $('#viewad-description-text').html();
    const fullDesc = descHtml ? formatDescriptionText(descHtml) : '';

    let fuel = listing.fuel ?? null;
    let transmission = listing.transmission ?? null;
    let power = listing.power ?? null;
    let huText: string | null = null;

    $('#viewad-details .addetailslist--detail').each((_, el) => {
      const $el = $(el);
      const val = cleanText($el.find('.addetailslist--detail--value').text());
      const label = cleanText(
        $el.clone().children('.addetailslist--detail--value').remove().end().text()
      ).toLowerCase();

      if (!val) return;
      if (label.includes('kraftstoff')) fuel = val;
      else if (label.includes('getriebe')) transmission = val;
      else if (label.includes('leistung')) power = val;
      else if (label.includes('hu')) huText = val;
    });

    const sellerBadge = cleanText(
      $('#viewad-contact .text-body-regular-strong, #viewad-bizteaser--title').first().text()
    );
    const sellerType =
      listing.sellerType ??
      (sellerBadge
        ? /gewerblich|händler|autohaus|gmbh/i.test(sellerBadge)
          ? 'Händler'
          : 'Privat'
        : null);

    let finalDesc = fullDesc || listing.description || null;
    if (finalDesc && huText && !/\b(hu|tüv)\b/i.test(finalDesc)) {
      finalDesc = `HU: ${huText}\n${finalDesc}`;
    }

    return {
      listing: {
        ...listing,
        fuel,
        transmission,
        power,
        sellerType,
        description: finalDesc,
        descriptionFull: Boolean(fullDesc),
      },
      blocked: false,
    };
  } catch {
    return { listing, blocked: false };
  }
}

async function fetchAutoScout24Details(
  listing: Listing
): Promise<{ listing: Listing; blocked: boolean }> {
  try {
    const res = await fetchWithTimeout(
      listing.url,
      { headers: getBrowserHeaders('https://www.autoscout24.de/') },
      10000
    );
    const html = await res.text();
    const blockCheck = detectBlockOrCaptcha(res.status, html);
    if (blockCheck.blocked) {
      return { listing, blocked: true };
    }
    if (!res.ok) {
      return { listing, blocked: false };
    }

    const $ = cheerio.load(html);
    const nextDataRaw = $('#__NEXT_DATA__').html();
    if (!nextDataRaw) {
      return { listing, blocked: false };
    }

    const parsed = JSON.parse(nextDataRaw) as {
      props?: {
        pageProps?: {
          listingDetails?: {
            description?: string;
            vehicle?: {
              fuelCategory?: { formatted?: string };
              transmissionType?: { formatted?: string };
              rawPowerInHp?: number;
              rawPowerInKw?: number;
            };
            seller?: { type?: string };
          };
        };
      };
    };

    const details = parsed?.props?.pageProps?.listingDetails;
    if (!details) {
      return { listing, blocked: false };
    }

    const fullDesc = details.description
      ? formatDescriptionText(details.description)
      : '';

    const vehicle = details.vehicle;
    const fuel = listing.fuel || vehicle?.fuelCategory?.formatted || null;
    const transmission =
      listing.transmission || vehicle?.transmissionType?.formatted || null;
    const power =
      listing.power ||
      (vehicle?.rawPowerInHp
        ? `${vehicle.rawPowerInHp} PS`
        : vehicle?.rawPowerInKw
          ? `${vehicle.rawPowerInKw} kW`
          : null);

    const sellerRaw = details.seller?.type?.toLowerCase() ?? '';
    const sellerType =
      listing.sellerType ??
      (sellerRaw === 'private'
        ? 'Privat'
        : sellerRaw === 'dealer'
          ? 'Händler'
          : null);

    return {
      listing: {
        ...listing,
        fuel,
        transmission,
        power,
        sellerType,
        description: fullDesc || listing.description || null,
        descriptionFull: Boolean(fullDesc),
      },
      blocked: false,
    };
  } catch {
    return { listing, blocked: false };
  }
}

export async function enrichListingsWithDescriptions(
  listings: Listing[],
  maxFetches = 25
): Promise<Listing[]> {
  const sortedCandidates = listings
    .map((listing, index) => ({ listing, index }))
    .filter(
      ({ listing }) =>
        listing.descriptionFull !== true && listing.platform !== 'mobilede'
    )
    .sort((a, b) => {
      const aBudget = a.listing.priceEur != null && a.listing.priceEur <= 1500 ? 0 : 1;
      const bBudget = b.listing.priceEur != null && b.listing.priceEur <= 1500 ? 0 : 1;
      if (aBudget !== bBudget) return aBudget - bBudget;
      return Date.parse(b.listing.firstSeenAt) - Date.parse(a.listing.firstSeenAt);
    });

  // Interleave Kleinanzeigen and AutoScout24 so both platforms get enriched each run
  const kaQueue = sortedCandidates.filter((c) => c.listing.platform === 'kleinanzeigen');
  const asQueue = sortedCandidates.filter((c) => c.listing.platform === 'autoscout24');
  const candidates: typeof sortedCandidates = [];
  for (let i = 0; candidates.length < maxFetches && (i < kaQueue.length || i < asQueue.length); i++) {
    if (i < kaQueue.length) candidates.push(kaQueue[i]);
    if (candidates.length < maxFetches && i < asQueue.length) candidates.push(asQueue[i]);
  }

  if (candidates.length === 0) {
    return listings;
  }

  const updated = [...listings];
  const blockedPlatforms = new Set<Platform>();
  const batchSize = 3;

  for (let i = 0; i < candidates.length; i += batchSize) {
    const batch = candidates
      .slice(i, i + batchSize)
      .filter(({ listing }) => !blockedPlatforms.has(listing.platform));

    if (batch.length === 0) continue;
    if (i > 0) {
      await politeDelay(250, 500);
    }

    const results = await Promise.all(
      batch.map(async ({ listing, index }) => {
        const res =
          listing.platform === 'kleinanzeigen'
            ? await fetchKleinanzeigenDetails(listing)
            : await fetchAutoScout24Details(listing);
        return { index, ...res };
      })
    );

    for (const r of results) {
      updated[r.index] = r.listing;
      if (r.blocked) {
        blockedPlatforms.add(r.listing.platform);
      }
    }
  }

  return updated;
}
