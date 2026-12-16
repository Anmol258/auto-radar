import {
  Car,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Heart,
} from 'lucide-react';
import { useState } from 'react';
import type { Listing, Platform } from '../types';
import { formatRelativeTime } from './StatusBanner';

interface ListingCardProps {
  listing: Listing;
  distanceKm?: number | null;
  isFavorite: boolean;
  isHidden: boolean;
  isSeen?: boolean;
  onToggleFavorite: (id: string) => void;
  onToggleHidden: (id: string) => void;
  onToggleSeen?: (id: string) => void;
}

const PLATFORM_LABELS: Record<Platform, string> = {
  kleinanzeigen: 'Kleinanzeigen',
  autoscout24: 'AutoScout24',
  mobilede: 'mobile.de',
};

export function ListingCard({
  listing,
  distanceKm,
  isFavorite,
  isHidden,
  isSeen = false,
  onToggleFavorite,
  onToggleHidden,
  onToggleSeen,
}: ListingCardProps) {
  const [imgError, setImgError] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);

  const isNew = !isSeen;
  const platformLabel = PLATFORM_LABELS[listing.platform];

  const priceDisplay =
    listing.priceEur != null
      ? `${listing.priceEur.toLocaleString('de-DE')} €`
      : 'VB';

  const specParts = [
    listing.mileageKm != null
      ? `${listing.mileageKm.toLocaleString('de-DE')} km`
      : null,
    listing.year != null ? `EZ ${listing.year}` : null,
    listing.fuel || null,
    listing.transmission || null,
    listing.power || null,
  ].filter(Boolean);

  const descriptionText = listing.description?.trim() ?? '';
  const hasLongDescription =
    descriptionText.length > 130 || descriptionText.includes('\n');

  return (
    <article className="overflow-hidden rounded-xl border border-zinc-200/80 bg-white dark:border-zinc-800/80 dark:bg-[#141417]">
      {/* Photo */}
      <a
        href={listing.url}
        target="_blank"
        rel="noopener noreferrer"
        className="relative block aspect-[16/10] w-full bg-zinc-100 dark:bg-zinc-900"
      >
        {listing.imageUrl && !imgError ? (
          <img
            src={listing.imageUrl}
            alt={listing.title}
            loading="lazy"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-zinc-300 dark:text-zinc-700">
            <Car className="h-9 w-9" />
            <span className="text-[11px] font-medium text-zinc-400 dark:text-zinc-600">
              Kein Foto
            </span>
          </div>
        )}

        <div className="absolute left-2.5 top-2.5 flex items-center gap-1.5">
          <span className="rounded-md bg-black/65 px-2 py-0.5 text-[11px] font-medium text-white/95 backdrop-blur-md">
            {platformLabel}
          </span>
          {isNew && (
            <span className="inline-flex items-center gap-1 rounded-md bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-zinc-900 backdrop-blur-md">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Neu
            </span>
          )}
        </div>
      </a>

      {/* Body */}
      <div className="p-3.5">
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-[19px] font-semibold tracking-tight tabular-nums text-zinc-900 dark:text-zinc-50">
            {priceDisplay}
          </div>
          <div className="text-[11px] text-zinc-400 dark:text-zinc-500">
            {formatRelativeTime(listing.firstSeenAt)}
            {listing.postedAtText ? ` · ${listing.postedAtText}` : ''}
          </div>
        </div>

        <h2 className="mt-1 line-clamp-2 text-[15px] font-medium leading-snug text-zinc-900 dark:text-zinc-100">
          {listing.title}
        </h2>

        {specParts.length > 0 && (
          <p className="mt-1.5 text-[13px] tabular-nums text-zinc-500 dark:text-zinc-400">
            {specParts.join(' · ')}
          </p>
        )}

        <div className="mt-1 flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
          <span className="truncate">
            {listing.location}
            {distanceKm != null ? ` · ${distanceKm} km` : ''}
          </span>
          {listing.sellerType && (
            <span className="shrink-0 text-zinc-400 dark:text-zinc-500">
              {listing.sellerType}
            </span>
          )}
        </div>

        {descriptionText && (
          <div className="mt-2.5 border-t border-zinc-100 pt-2.5 dark:border-zinc-800/70">
            <p
              className={`whitespace-pre-line text-[13px] leading-relaxed text-zinc-600 dark:text-zinc-400 ${
                descExpanded ? '' : 'line-clamp-2'
              }`}
            >
              {descriptionText}
            </p>
            {hasLongDescription && (
              <button
                type="button"
                onClick={() => setDescExpanded((v) => !v)}
                className="mt-1 text-xs font-medium text-zinc-900 hover:underline dark:text-zinc-200"
              >
                {descExpanded ? 'Weniger' : 'Mehr lesen'}
              </button>
            )}
          </div>
        )}

        {/* Action Footer */}
        <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-2.5 dark:border-zinc-800/70">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onToggleFavorite(listing.id)}
              aria-label={isFavorite ? 'Aus Favoriten entfernen' : 'Als Favorit speichern'}
              className={`flex h-9 w-9 items-center justify-center rounded-lg transition active:scale-95 ${
                isFavorite
                  ? 'text-rose-500'
                  : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              <Heart className={`h-4 w-4 ${isFavorite ? 'fill-current' : ''}`} />
            </button>

            {onToggleSeen && (
              <button
                type="button"
                onClick={() => onToggleSeen(listing.id)}
                aria-label={isSeen ? 'Als neu markieren' : 'Als gesehen markieren'}
                title={isSeen ? 'Als neu markieren' : 'Als gesehen markieren'}
                className={`flex h-9 w-9 items-center justify-center rounded-lg transition active:scale-95 ${
                  isSeen
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                <Check className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => onToggleHidden(listing.id)}
              aria-label={isHidden ? 'Inserat wieder einblenden' : 'Inserat ausblenden'}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700 active:scale-95 dark:text-zinc-500 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
            >
              {isHidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
            </button>
          </div>

          <a
            href={listing.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-zinc-900 px-3.5 text-xs font-medium text-white transition active:scale-[0.98] dark:bg-zinc-100 dark:text-zinc-950"
          >
            <span>Inserat öffnen</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </article>
  );
}
