import type { Listing } from './types.js';
import { fetchWithTimeout } from './utils.js';

const PLATFORM_LABELS: Record<Listing['platform'], string> = {
  kleinanzeigen: 'Kleinanzeigen',
  autoscout24: 'AutoScout24',
  mobilede: 'mobile.de',
};

function parseNtfyTarget(rawTopic: string): { origin: string; topic: string } {
  const trimmed = rawTopic.trim();
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    const u = new URL(trimmed);
    const topic = u.pathname.replace(/^\/+/, '').replace(/\/+$/, '');
    return { origin: u.origin, topic };
  }
  return { origin: 'https://ntfy.sh', topic: trimmed.replace(/^\/+/, '') };
}

function formatListingMessage(listing: Listing): string {
  const priceStr =
    listing.priceEur != null
      ? `${listing.priceEur.toLocaleString('de-DE')} €`
      : 'VB / k.A.';
  const kmStr =
    listing.mileageKm != null
      ? `${listing.mileageKm.toLocaleString('de-DE')} km`
      : 'k.A.';
  const yearStr = listing.year ? `EZ ${listing.year}` : null;
  const details = [priceStr, kmStr, yearStr, listing.location].filter(Boolean).join(' • ');
  return `${listing.title}\n${details}\n${PLATFORM_LABELS[listing.platform]} (${listing.profileName})`;
}

async function sendNtfyJson(
  origin: string,
  payload: Record<string, unknown>
): Promise<void> {
  const res = await fetchWithTimeout(origin, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`ntfy HTTP ${res.status}: ${body.slice(0, 120)}`);
  }
}

export async function notifyNewListings(
  newListings: Listing[],
  existingCount: number
): Promise<void> {
  if (process.env.SKIP_NOTIFY === '1') {
    console.log('[notify] SKIP_NOTIFY=1 set, skipping push notifications.');
    return;
  }

  const rawTopic = process.env.NTFY_TOPIC?.trim();
  if (!rawTopic) {
    console.log('[notify] NTFY_TOPIC is not set, skipping push notifications.');
    return;
  }

  if (newListings.length === 0) {
    console.log('[notify] No new listings to notify.');
    return;
  }

  const { origin, topic } = parseNtfyTarget(rawTopic);
  if (!topic) {
    console.warn('[notify] Invalid NTFY_TOPIC value, skipping.');
    return;
  }

  try {
    // Anti-spam guard on initial bootstrap run
    if (existingCount === 0 && newListings.length > 5) {
      await sendNtfyJson(origin, {
        topic,
        title: `Auto Radar bereit: ${newListings.length} Treffer`,
        message: `Erster Scan abgeschlossen. Ab jetzt erhältst du Push-Nachrichten für jedes neue Inserat.`,
        tags: ['car', 'white_check_mark'],
        priority: 3,
      });
      console.log(`[notify] Sent bootstrap summary for ${newListings.length} listings.`);
      return;
    }

    const maxIndividual = 8;
    const toSend = newListings.slice(0, maxIndividual);

    for (const listing of toSend) {
      const priceTag =
        listing.priceEur != null
          ? `${listing.priceEur.toLocaleString('de-DE')} €`
          : 'VB';
      await sendNtfyJson(origin, {
        topic,
        title: `${PLATFORM_LABELS[listing.platform]}: ${priceTag}`,
        message: formatListingMessage(listing),
        click: listing.url,
        tags: ['car'],
        priority: 3,
        ...(listing.imageUrl ? { attach: listing.imageUrl } : {}),
      });
      await new Promise((r) => setTimeout(r, 300));
    }

    if (newListings.length > maxIndividual) {
      const remaining = newListings.length - maxIndividual;
      await sendNtfyJson(origin, {
        topic,
        title: `+${remaining} weitere neue Autos gefunden`,
        message: `Insgesamt ${newListings.length} neue Inserate in diesem Durchlauf. Öffne die Auto Radar App für alle Treffer.`,
        tags: ['car'],
        priority: 3,
      });
    }

    console.log(`[notify] Sent notifications for ${newListings.length} new listing(s).`);
  } catch (err) {
    console.warn(
      `[notify] Failed to send ntfy notification (non-fatal): ${err instanceof Error ? err.message : String(err)}`
    );
  }
}
