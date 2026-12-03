import React, { useState } from 'react';
import { Heart, MapPin, Star } from 'lucide-react';
import type { CurrencyCode, Property } from '../types/domain.ts';
import { AMENITY_LABELS, formatMoney, PROPERTY_TYPE_LABELS } from '../lib/i18n.ts';

interface PropertyCardProps {
  property: Property & { distanceFromAnchorKm?: number };
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  isFavorite?: boolean;
  onToggleFavorite?: (propertyId: string) => void;
  onSelect: (property: Property) => void;
}

export const PropertyCard: React.FC<PropertyCardProps> = ({
  property,
  currency,
  rates,
  isFavorite = false,
  onToggleFavorite,
  onSelect,
}) => {
  const [imgError, setImgError] = useState(false);

  const effectiveNightly =
    property.isPromo && property.promoDiscountPct > 0
      ? Number((property.nightlyRateEur * (1 - property.promoDiscountPct / 100)).toFixed(2))
      : property.nightlyRateEur;

  const keyAmenities = property.amenities
    .slice(0, 3)
    .map((a) => AMENITY_LABELS[a])
    .join(' · ');

  return (
    <article className="group bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md">
      {/* 4:3 Image slot */}
      <div className="relative aspect-[4/3] bg-slate-100 overflow-hidden">
        {!imgError && property.photos[0] ? (
          <img
            src={property.photos[0]}
            alt={property.title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            onClick={() => onSelect(property)}
            className="w-full h-full object-cover cursor-pointer transition-transform duration-300 group-hover:scale-[1.02]"
          />
        ) : (
          <div
            onClick={() => onSelect(property)}
            className="w-full h-full bg-gradient-to-br from-sky-50 to-slate-100 flex flex-col items-center justify-center p-4 text-center cursor-pointer"
          >
            <MapPin className="w-7 h-7 text-[#0284C7] mb-2" />
            <span className="text-xs font-medium text-slate-700">{property.title}</span>
          </div>
        )}

        {onToggleFavorite && (
          <button
            type="button"
            aria-label={isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
            onClick={(e) => {
              e.stopPropagation();
              onToggleFavorite(property.id);
            }}
            className="absolute top-3 right-3 w-9 h-9 rounded-lg bg-white/90 backdrop-blur-sm border border-slate-200 flex items-center justify-center text-slate-700 hover:text-rose-600 transition-colors cursor-pointer"
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-rose-500 text-rose-500' : ''}`} />
          </button>
        )}
      </div>

      {/* Card Body with Zero-Pill unboxed metadata */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
            <span className="truncate font-medium text-[#0284C7]">
              {PROPERTY_TYPE_LABELS[property.propertyType]} · {property.cityName}
              {property.distanceFromAnchorKm !== undefined ? ` (${property.distanceFromAnchorKm} km)` : ''}
            </span>
            <span className="flex items-center gap-1 shrink-0 tabular-nums font-semibold text-slate-900">
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
              {property.averageRating > 0 ? property.averageRating.toFixed(2) : 'Nouveau'}
              {property.reviewCount > 0 && <span className="font-normal text-slate-500">({property.reviewCount})</span>}
            </span>
          </div>

          <h3
            onClick={() => onSelect(property)}
            className="mt-1.5 text-[15px] font-semibold text-slate-900 leading-snug line-clamp-2 cursor-pointer hover:text-[#0284C7] transition-colors"
          >
            {property.title}
          </h3>

          <p className="mt-2 text-xs text-slate-600 tabular-nums">
            {property.maxGuests} voyageurs · {property.bedrooms} ch. · {property.bathrooms} sdb · Plage à{' '}
            {property.distanceBeachM < 1000
              ? `${property.distanceBeachM} m`
              : `${(property.distanceBeachM / 1000).toFixed(1)} km`}
          </p>

          <p className="mt-1 text-xs text-slate-500 truncate">{keyAmenities}</p>
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
          <div>
            <div className="flex items-baseline gap-1.5">
              {property.isPromo && property.promoDiscountPct > 0 && (
                <span className="text-xs text-slate-400 line-through tabular-nums">
                  {formatMoney(property.nightlyRateEur, currency, rates)}
                </span>
              )}
              <span className="text-base font-bold text-slate-900 tabular-nums">
                {formatMoney(effectiveNightly, currency, rates)}
              </span>
              <span className="text-xs text-slate-500">/ nuit</span>
            </div>
            <p className="text-[11px] text-slate-500">
              {property.bookingMode === 'instant' ? 'Réservation instantanée' : 'Sur demande propriétaire'}
              {property.isPromo && property.promoDiscountPct > 0 ? ` · -${property.promoDiscountPct}%` : ''}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onSelect(property)}
            className="px-4 py-2 text-xs font-semibold bg-[#0284C7] text-white rounded-lg hover:bg-[#0F172A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Réserver
          </button>
        </div>
      </div>
    </article>
  );
};
