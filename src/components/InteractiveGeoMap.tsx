import React, { useMemo, useState } from 'react';
import { MapPin, Navigation } from 'lucide-react';
import type { CurrencyCode, Property } from '../types/domain.ts';
import { formatMoney } from '../lib/i18n.ts';

interface InteractiveGeoMapProps {
  properties: (Property & { distanceFromAnchorKm?: number })[];
  centerLat: number;
  centerLng: number;
  centerLabel: string;
  radiusKm?: number;
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  onSelectProperty: (property: Property) => void;
  heightClass?: string;
}

export const InteractiveGeoMap: React.FC<InteractiveGeoMapProps> = ({
  properties,
  centerLat,
  centerLng,
  centerLabel,
  radiusKm = 0,
  currency,
  rates,
  onSelectProperty,
  heightClass = 'h-[360px]',
}) => {
  const [hoveredId, setHoveredId] = useState<string | null>(null);

  const bounds = useMemo(() => {
    const lats = [centerLat, ...properties.map((p) => p.latitude)];
    const lngs = [centerLng, ...properties.map((p) => p.longitude)];
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    const padLat = Math.max(0.03, (maxLat - minLat) * 0.25);
    const padLng = Math.max(0.04, (maxLng - minLng) * 0.25);
    return {
      minLat: minLat - padLat,
      maxLat: maxLat + padLat,
      minLng: minLng - padLng,
      maxLng: maxLng + padLng,
    };
  }, [properties, centerLat, centerLng]);

  const project = (lat: number, lng: number) => {
    const x = ((lng - bounds.minLng) / (bounds.maxLng - bounds.minLng)) * 84 + 8;
    const y = 92 - ((lat - bounds.minLat) / (bounds.maxLat - bounds.minLat)) * 84;
    return { x: Math.min(94, Math.max(6, x)), y: Math.min(92, Math.max(8, y)) };
  };

  const centerPt = project(centerLat, centerLng);
  const hoveredProp = properties.find((p) => p.id === hoveredId) || properties[0];

  return (
    <div className={`relative w-full ${heightClass} rounded-xl border border-slate-200 bg-[#EBF3F9] overflow-hidden select-none`}>
      {/* Subtle topographic grid lines */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs>
          <pattern id="geo-grid" width="10" height="10" patternUnits="userSpaceOnUse">
            <path d="M 10 0 L 0 0 0 10" fill="none" stroke="rgba(15, 23, 42, 0.06)" strokeWidth="0.3" />
          </pattern>
          <radialGradient id="sea-wash" cx="50%" cy="50%" r="70%">
            <stop offset="0%" stopColor="#E0F2FE" />
            <stop offset="100%" stopColor="#BAE6FD" stopOpacity="0.45" />
          </radialGradient>
        </defs>
        <rect width="100" height="100" fill="url(#sea-wash)" />
        <rect width="100" height="100" fill="url(#geo-grid)" />
        {/* Coastal contour decoration */}
        <path
          d="M 0 68 Q 25 58, 52 64 T 100 54 L 100 100 L 0 100 Z"
          fill="#F1F5F9"
          fillOpacity="0.65"
        />
        {radiusKm > 0 && (
          <circle
            cx={centerPt.x}
            cy={centerPt.y}
            r={Math.min(42, Math.max(12, radiusKm * 1.15))}
            fill="rgba(2, 132, 199, 0.09)"
            stroke="rgba(2, 132, 199, 0.45)"
            strokeDasharray="1.5 1.5"
            strokeWidth="0.5"
          />
        )}
      </svg>

      {/* Top left anchor indicator */}
      <div className="absolute top-3 left-3 z-10 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg px-3 py-1.5 text-xs text-slate-700 flex items-center gap-2 shadow-sm">
        <Navigation className="w-3.5 h-3.5 text-[#0284C7]" />
        <span className="font-semibold text-slate-900">{centerLabel}</span>
        {radiusKm > 0 && (
          <span className="text-slate-500 tabular-nums">· Rayon {radiusKm} km</span>
        )}
        <span className="text-slate-400">·</span>
        <span className="tabular-nums text-slate-600">{properties.length} bien(s)</span>
      </div>

      {/* Anchor city marker */}
      <div
        className="absolute -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none"
        style={{ left: `${centerPt.x}%`, top: `${centerPt.y}%` }}
      >
        <div className="w-3.5 h-3.5 rounded-full bg-[#0F172A] border-2 border-white shadow" />
      </div>

      {/* Interactive Property Price Pins */}
      {properties.map((prop) => {
        const pt = project(prop.latitude, prop.longitude);
        const isActive = hoveredId === prop.id;
        return (
          <button
            key={prop.id}
            type="button"
            onMouseEnter={() => setHoveredId(prop.id)}
            onFocus={() => setHoveredId(prop.id)}
            onClick={() => onSelectProperty(prop)}
            style={{ left: `${pt.x}%`, top: `${pt.y}%` }}
            className={`absolute -translate-x-1/2 -translate-y-1/2 px-2.5 py-1 rounded-md text-xs font-semibold tabular-nums transition-transform duration-150 shadow-sm border cursor-pointer whitespace-nowrap ${
              isActive
                ? 'z-30 bg-[#0F172A] text-white border-[#0F172A] scale-110'
                : 'z-20 bg-white text-slate-900 border-slate-300 hover:bg-[#0284C7] hover:text-white hover:border-[#0284C7]'
            }`}
          >
            {formatMoney(prop.nightlyRateEur, currency, rates)}
          </button>
        );
      })}

      {/* Bottom floating preview card for active pin */}
      {hoveredProp && (
        <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:w-80 z-30 bg-white border border-slate-200 rounded-lg p-2.5 shadow-md flex items-center gap-3">
          <img
            src={hoveredProp.photos[0]}
            alt={hoveredProp.title}
            referrerPolicy="no-referrer"
            className="w-16 h-14 rounded-md object-cover shrink-0 bg-slate-100"
          />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900 truncate">{hoveredProp.title}</p>
            <p className="text-[11px] text-slate-500 truncate mt-0.5 flex items-center gap-1">
              <MapPin className="w-3 h-3 shrink-0 text-[#0284C7]" />
              {hoveredProp.cityName}
              {hoveredProp.distanceFromAnchorKm !== undefined && ` · ${hoveredProp.distanceFromAnchorKm} km`}
            </p>
            <div className="flex items-center justify-between mt-1">
              <span className="text-xs font-semibold text-slate-900 tabular-nums">
                {formatMoney(hoveredProp.nightlyRateEur, currency, rates)} / nuit
              </span>
              <button
                type="button"
                onClick={() => onSelectProperty(hoveredProp)}
                className="text-xs font-medium text-[#0284C7] hover:underline whitespace-nowrap"
              >
                Voir →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
