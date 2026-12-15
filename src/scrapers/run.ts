import fs from 'node:fs';
import path from 'node:path';
import { scrapeAutoScout24 } from './autoscout24.js';
import { enrichListingsWithDescriptions } from './details.js';
import { enrichListingsWithCoords } from './geo.js';
import { scrapeKleinanzeigen } from './kleinanzeigen.js';
import { scrapeMobileDe } from './mobilede.js';
import { notifyNewListings } from './notify.js';
import type {
  ActiveProfileSummary,
  AdapterResult,
  AppConfig,
  Listing,
  Platform,
  PlatformHealth,
  PlatformStatus,
  SearchProfile,
  StatusReport,
} from './types.js';

const ROOT_DIR = process.cwd();
const CONFIG_PATH = path.join(ROOT_DIR, 'config.json');
const PUBLIC_LISTINGS_PATH = path.join(ROOT_DIR, 'public/data/listings.json');
const PUBLIC_STATUS_PATH = path.join(ROOT_DIR, 'public/data/status.json');
const DATA_STATUS_PATH = path.join(ROOT_DIR, 'data/status.json');
const SEEN_IDS_PATH = path.join(ROOT_DIR, 'data/seen-ids.json');
const MAX_SEEN_IDS = 5000;

interface AdapterEntry {
  platform: Platform;
  label: string;
  run: (profile: SearchProfile) => Promise<AdapterResult>;
}

const ADAPTERS: AdapterEntry[] = [
  { platform: 'kleinanzeigen', label: 'Kleinanzeigen', run: scrapeKleinanzeigen },
  { platform: 'autoscout24', label: 'AutoScout24', run: scrapeAutoScout24 },
  { platform: 'mobilede', label: 'mobile.de', run: scrapeMobileDe },
];

function readJsonSafe<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf-8');
}

async function main(): Promise<void> {
  const runStart = Date.now();
  const nowIso = new Date().toISOString();

  if (!fs.existsSync(CONFIG_PATH)) {
    throw new Error(`Missing config.json at ${CONFIG_PATH}`);
  }

  const config = readJsonSafe<AppConfig>(CONFIG_PATH, {
    maxAgeDays: 14,
    maxListings: 500,
    profiles: [],
  });

  const enabledProfiles = (config.profiles || []).filter((p) => p.enabled !== false);
  const existingListings = readJsonSafe<Listing[]>(PUBLIC_LISTINGS_PATH, []);
  const prevStatus = readJsonSafe<StatusReport | null>(DATA_STATUS_PATH, null);
  const storedSeenIds = readJsonSafe<string[]>(SEEN_IDS_PATH, []);

  const listingMap = new Map<string, Listing>();
  for (const item of existingListings) {
    listingMap.set(item.id, item);
  }

  const seenIdSet = new Set<string>(storedSeenIds);
  for (const item of existingListings) {
    seenIdSet.add(item.id);
  }

  const brandNewListings: Listing[] = [];
  const platformStatuses: Record<Platform, PlatformStatus> = {} as Record<
    Platform,
    PlatformStatus
  >;

  for (const adapter of ADAPTERS) {
    const adapterStart = Date.now();
    let listingsFound = 0;
    let newForPlatform = 0;
    let aggregateStatus: PlatformHealth = 'ok';
    let lastHttpStatus: number | undefined;
    const errors: string[] = [];

    if (enabledProfiles.length === 0) {
      aggregateStatus = 'ok';
    } else {
      for (const profile of enabledProfiles) {
        try {
          const result = await adapter.run(profile);
          if (result.httpStatus) lastHttpStatus = result.httpStatus;

          if (result.status === 'blocked') {
            aggregateStatus = 'blocked';
            if (result.error) errors.push(`${profile.id}: ${result.error}`);
            continue;
          }

          if (result.status === 'error') {
            if (aggregateStatus === 'ok') aggregateStatus = 'error';
            if (result.error) errors.push(`${profile.id}: ${result.error}`);
            continue;
          }

          listingsFound += result.listings.length;
          for (const scraped of result.listings) {
            const existing = listingMap.get(scraped.id);
            if (existing) {
              listingMap.set(scraped.id, {
                ...existing,
                title: scraped.title,
                priceEur: scraped.priceEur ?? existing.priceEur,
                mileageKm: scraped.mileageKm ?? existing.mileageKm,
                year: scraped.year ?? existing.year,
                fuel: existing.fuel ?? scraped.fuel,
                transmission: existing.transmission ?? scraped.transmission ?? null,
                power: existing.power ?? scraped.power ?? null,
                sellerType: existing.sellerType ?? scraped.sellerType ?? null,
                description: existing.descriptionFull
                  ? existing.description
                  : scraped.description ?? existing.description ?? null,
                descriptionFull: existing.descriptionFull ?? scraped.descriptionFull ?? false,
                location: scraped.location || existing.location,
                imageUrl: scraped.imageUrl ?? existing.imageUrl,
                postedAtText: scraped.postedAtText ?? existing.postedAtText,
                lastSeenAt: nowIso,
              });
            } else if (!seenIdSet.has(scraped.id)) {
              const newItem: Listing = {
                ...scraped,
                firstSeenAt: nowIso,
                lastSeenAt: nowIso,
              };
              listingMap.set(newItem.id, newItem);
              seenIdSet.add(newItem.id);
              brandNewListings.push(newItem);
              newForPlatform += 1;
            }
          }
        } catch (err) {
          if (aggregateStatus === 'ok') aggregateStatus = 'error';
          errors.push(
            `${profile.id}: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      }
    }

    const prevSuccess = prevStatus?.platforms?.[adapter.platform]?.lastSuccessAt;
    platformStatuses[adapter.platform] = {
      platform: adapter.platform,
      label: adapter.label,
      status: aggregateStatus,
      listingsFound,
      newListings: newForPlatform,
      durationMs: Date.now() - adapterStart,
      ...(lastHttpStatus ? { httpStatus: lastHttpStatus } : {}),
      ...(errors.length > 0 ? { error: errors.join('; ') } : {}),
      lastCheckedAt: nowIso,
      lastSuccessAt: aggregateStatus === 'ok' ? nowIso : prevSuccess,
    };
  }

  // Prune listings older than maxAgeDays
  const maxAgeDays = config.maxAgeDays > 0 ? config.maxAgeDays : 14;
  const cutoffMs = Date.now() - maxAgeDays * 24 * 60 * 60 * 1000;
  const maxListings = config.maxListings && config.maxListings > 0 ? config.maxListings : 1500;

  const sortedListings = Array.from(listingMap.values())
    .filter((item) => {
      const seenMs = Date.parse(item.firstSeenAt);
      return Number.isNaN(seenMs) || seenMs >= cutoffMs;
    })
    .sort((a, b) => Date.parse(b.firstSeenAt) - Date.parse(a.firstSeenAt))
    .slice(0, maxListings);

  const geocodedListings = await enrichListingsWithCoords(sortedListings);
  const finalListings = await enrichListingsWithDescriptions(geocodedListings, 20);

  // Send push notifications for newly discovered listings
  await notifyNewListings(brandNewListings, existingListings.length);

  const activeProfiles: ActiveProfileSummary[] = enabledProfiles.map((p) => ({
    id: p.id,
    name: p.name,
    plz: p.plz,
    locationName: p.locationName ?? null,
    radiusKm: p.radiusKm,
    maxPrice: p.maxPrice ?? null,
    minPrice: p.minPrice ?? null,
    maxMileage: p.maxMileage ?? null,
  }));

  const statusReport: StatusReport = {
    lastRunAt: nowIso,
    totalListings: finalListings.length,
    newListingsLastRun: brandNewListings.length,
    durationMs: Date.now() - runStart,
    platforms: platformStatuses,
    activeProfiles,
  };

  const seenIdsArray = Array.from(seenIdSet).slice(-MAX_SEEN_IDS);

  writeJson(PUBLIC_LISTINGS_PATH, finalListings);
  writeJson(DATA_STATUS_PATH, statusReport);
  writeJson(PUBLIC_STATUS_PATH, statusReport);
  writeJson(SEEN_IDS_PATH, seenIdsArray);

  console.log('\n=== Auto Radar Scrape Summary ===');
  console.log(`Profiles active: ${enabledProfiles.length}`);
  console.log(`Total stored listings: ${finalListings.length} (new this run: ${brandNewListings.length})`);
  for (const p of ADAPTERS) {
    const st = platformStatuses[p.platform];
    console.log(
      `  - ${st.label.padEnd(14)} | ${st.status.toUpperCase().padEnd(7)} | found=${st.listingsFound} | new=${st.newListings} | ${st.durationMs}ms${st.error ? ` | ${st.error}` : ''}`
    );
  }
  console.log(`Completed in ${statusReport.durationMs}ms.`);
}

main().catch((err) => {
  console.error('[fatal]', err);
  process.exit(1);
});
