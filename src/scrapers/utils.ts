import type { FuelType, Listing, SearchProfile } from './types.js';

const USER_AGENTS = [
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7_1) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
];

export function getBrowserHeaders(referer?: string): Record<string, string> {
  const ua = USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
  const headers: Record<string, string> = {
    'User-Agent': ua,
    Accept:
      'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7',
    'Cache-Control': 'no-cache',
    Pragma: 'no-cache',
    'Upgrade-Insecure-Requests': '1',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': referer ? 'same-origin' : 'none',
    'Sec-Fetch-User': '?1',
  };
  if (referer) {
    headers.Referer = referer;
  }
  return headers;
}

export async function politeDelay(minMs = 600, maxMs = 1800): Promise<void> {
  const delay = Math.floor(Math.random() * (maxMs - minMs + 1)) + minMs;
  await new Promise((resolve) => setTimeout(resolve, delay));
}

export async function fetchWithTimeout(
  url: string,
  options: RequestInit = {},
  timeoutMs = 15000
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      redirect: 'follow',
    });
  } finally {
    clearTimeout(timer);
  }
}

const BLOCK_MARKERS = [
  'captcha',
  'are you a robot',
  'access denied',
  'zugriff verweigert',
  'cf-challenge',
  'challenge-platform',
  'perimeterx',
  'datadome',
  'akamai',
  'verify you are human',
  'sicherheitsüberprüfung',
  'bot protection',
  'pardon our interruption',
];

export function detectBlockOrCaptcha(
  status: number,
  body: string
): { blocked: boolean; reason?: string } {
  if (status === 403 || status === 429 || status === 503) {
    return { blocked: true, reason: `HTTP ${status} anti-bot / rate limit response` };
  }

  const lower = body.slice(0, 60000).toLowerCase();
  for (const marker of BLOCK_MARKERS) {
    if (lower.includes(marker)) {
      return {
        blocked: true,
        reason: `Anti-bot / CAPTCHA marker detected ("${marker}")`,
      };
    }
  }

  return { blocked: false };
}

export function parseGermanInt(text: string | null | undefined): number | null {
  if (!text) return null;
  const cleaned = text.replace(/\./g, '').replace(/\s+/g, '');
  const match = cleaned.match(/\d+/);
  if (!match) return null;
  const num = Number.parseInt(match[0], 10);
  return Number.isFinite(num) ? num : null;
}

export function parseYear(text: string | null | undefined): number | null {
  if (!text) return null;
  const match = text.match(/\b(19[7-9]\d|20[0-3]\d)\b/);
  if (!match) return null;
  return Number.parseInt(match[1], 10);
}

export function normalizeFuel(fuel: string | null | undefined): FuelType {
  if (!fuel) return '';
  const f = fuel.trim().toLowerCase();
  if (['petrol', 'benzin', 'gasoline', 'super'].includes(f)) return 'petrol';
  if (['diesel'].includes(f)) return 'diesel';
  if (['electric', 'elektro', 'ev', 'electricity', 'strom'].includes(f)) return 'electric';
  if (['hybrid', 'plug-in-hybrid', 'plugin-hybrid', 'phev'].includes(f)) return 'hybrid';
  if (['lpg', 'autogas'].includes(f)) return 'lpg';
  if (['cng', 'erdgas'].includes(f)) return 'cng';
  return '';
}

export function slugifySegment(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .trim()
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function matchesProfile(listing: Listing, profile: SearchProfile): boolean {
  if (listing.priceEur !== null) {
    if (profile.maxPrice != null && listing.priceEur > profile.maxPrice) return false;
    if (profile.minPrice != null && listing.priceEur < profile.minPrice) return false;
  }

  if (listing.mileageKm !== null) {
    if (profile.maxMileage != null && listing.mileageKm > profile.maxMileage) return false;
    if (profile.minMileage != null && listing.mileageKm < profile.minMileage) return false;
  }

  if (listing.year !== null && profile.minYear != null) {
    if (listing.year < profile.minYear) return false;
  }

  const titleLower = listing.title.toLowerCase();
  if (profile.make && profile.make.trim()) {
    const makeLower = profile.make.trim().toLowerCase();
    if (!titleLower.includes(makeLower)) return false;
  }

  if (profile.model && profile.model.trim()) {
    const modelLower = profile.model.trim().toLowerCase();
    if (!titleLower.includes(modelLower)) return false;
  }

  return true;
}

export function cleanText(text: string | null | undefined): string {
  if (!text) return '';
  return text.replace(/\s+/g, ' ').trim();
}
