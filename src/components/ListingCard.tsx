import {
  Calendar,
  Car,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Cog,
  ExternalLink,
  Eye,
  EyeOff,
  Fuel,
  Gauge,
  Heart,
  MapPin,
  User,
  Zap,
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

const PLATFORM_STYLES: Record<
  Platform,
  { label: string; className: string }
> = {
  kleinanzeigen: {
    label: 'Kleinanzeigen',
    className: 'bg-lime-500/95 text-slate-950',
  },
  autoscout24: {
    label: 'AutoScout24',
    className: 'bg-amber-400/95 text-slate-950',
  },
  mobilede: {
    label: 'mobile.de',
    className: 'bg-orange-500/95 text-white',
  },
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
  const badge = PLATFORM_STYLES[listing.platform];

  const priceDisplay =
    listing.priceEur != null
      ? `${listing.priceEur.toLocaleString('de-DE')} €`
      : 'VB / Preis a.A.';

  const descriptionText = listing.description?.trim() ?? '';
  const hasLongDescription =
    descriptionText.length > 140 || descriptionText.includes('\n');

  return (
    <article className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
      {/* Thumbnail */}
      <div className="relative aspect-[16/10] w-full bg-slate-100 dark:bg-slate-800">
        {listing.imageUrl && !imgError ? (
          <img
            src={listing.imageUrl}
            alt={listing.title}
            loading="lazy"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-slate-300 dark:text-slate-600">
            <Car className="h-10 w-10" />
            <span className="text-[11px] font-medium text-slate-400 dark:text-slate-500">
              Kein Vorschaubild
            </span>
          </div>
        )}

        <div className="absolute left-3 top-3 flex items-center gap-1.5">
          <span
            className={`rounded-full px-2.5 py-1 text-[11px] font-bold shadow-sm ${badge.className}`}
          >
            {badge.label}
          </span>
          {isNew && (
            <span className="rounded-full bg-blue-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
              NEU
            </span>
          )}
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        <div className="flex items-baseline justify-between gap-2">
          <div className="text-xl font-extrabold tracking-tight text-slate-900 tabular-nums dark:text-white">
            {priceDisplay}
          </div>
          <div className="flex items-center gap-1 text-[11px] text-slate-400 dark:text-slate-400">
            <Clock className="h-3 w-3" />
            <span>
              {formatRelativeTime(listing.firstSeenAt)}
              {listing.postedAtText ? ` · ${listing.postedAtText}` : ''}
            </span>
          </div>
        </div>

        <h2 className="mt-1 line-clamp-2 text-base font-semibold leading-snug text-slate-800 dark:text-slate-100">
          {listing.title}
        </h2>

        {/* Specs */}
        <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs text-slate-600 dark:text-slate-300">
          {listing.mileageKm != null && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-medium tabular-nums dark:bg-slate-800">
              <Gauge className="h-3.5 w-3.5 text-slate-400" />
              {listing.mileageKm.toLocaleString('de-DE')} km
            </span>
          )}
          {listing.year != null && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-medium tabular-nums dark:bg-slate-800">
              <Calendar className="h-3.5 w-3.5 text-slate-400" />
              EZ {listing.year}
            </span>
          )}
          {listing.fuel && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-medium capitalize dark:bg-slate-800">
              <Fuel className="h-3.5 w-3.5 text-slate-400" />
              {listing.fuel}
            </span>
          )}
          {listing.transmission && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-medium dark:bg-slate-800">
              <Cog className="h-3.5 w-3.5 text-slate-400" />
              {listing.transmission}
            </span>
          )}
          {listing.power && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-medium dark:bg-slate-800">
              <Zap className="h-3.5 w-3.5 text-slate-400" />
              {listing.power}
            </span>
          )}
          {listing.sellerType && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-medium dark:bg-slate-800">
              <User className="h-3.5 w-3.5 text-slate-400" />
              {listing.sellerType}
            </span>
          )}
          <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 font-medium dark:bg-slate-800">
            <MapPin className="h-3.5 w-3.5 text-slate-400" />
            {listing.location}
            {distanceKm != null ? ` · ${distanceKm} km` : ''}
          </span>
        </div>

        {/* Description Box */}
        {descriptionText && (
          <div className="mt-3 rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600 dark:bg-slate-800/70 dark:text-slate-300">
            <p
              className={`whitespace-pre-line ${
                descExpanded ? '' : 'line-clamp-3'
              }`}
            >
              {descriptionText}
            </p>
            {hasLongDescription && (
              <button
                type="button"
                onClick={() => setDescExpanded((v) => !v)}
                className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400"
              >
                <span>{descExpanded ? 'Weniger anzeigen' : 'Mehr anzeigen'}</span>
                {descExpanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>
        )}

        {/* Touch Actions */}
        <div className="mt-4 flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleFavorite(listing.id)}
            aria-label={isFavorite ? 'Aus Favoriten entfernen' : 'Als Favorit speichern'}
            className={`flex h-11 min-w-[44px] items-center justify-center rounded-xl border px-3 transition active:scale-95 ${
              isFavorite
                ? 'border-rose-200 bg-rose-50 text-rose-600 dark:border-rose-500/40 dark:bg-rose-950/60 dark:text-rose-400'
                : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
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
              className={`flex h-11 min-w-[44px] items-center justify-center rounded-xl border px-3 transition active:scale-95 ${
                isSeen
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-600 dark:border-emerald-500/40 dark:bg-emerald-950/60 dark:text-emerald-400'
                  : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
              }`}
            >
              <Check className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onToggleHidden(listing.id)}
            aria-label={isHidden ? 'Inserat wieder einblenden' : 'Inserat ausblenden'}
            className="flex h-11 min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white px-3 text-slate-500 transition active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            {isHidden ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
          </button>

          <a
            href={listing.url}
            target="_blank"
            rel="noopener noreferrer"
            className="flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white shadow-sm transition active:scale-[0.98]"
          >
            <span>Inserat öffnen</span>
            <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </div>
    </article>
  );
}
