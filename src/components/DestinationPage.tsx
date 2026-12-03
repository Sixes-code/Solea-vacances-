import React, { useMemo, useState } from 'react';
import { ArrowLeft, Compass, MapPin, SlidersHorizontal } from 'lucide-react';
import type {
  City,
  Country,
  CurrencyCode,
  Destination,
  Property,
  PropertyType,
  Region,
} from '../types/domain.ts';
import { haversineClientKm } from '../lib/geo.ts';
import { PROPERTY_TYPE_LABELS } from '../lib/i18n.ts';
import { InteractiveGeoMap } from './InteractiveGeoMap.tsx';
import { PropertyCard } from './PropertyCard.tsx';

interface DestinationPageProps {
  destination: Destination;
  allDestinations: Destination[];
  countries: Country[];
  regions: Region[];
  cities: City[];
  properties: Property[];
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  favorites: string[];
  onToggleFavorite?: (id: string) => void;
  onSelectProperty: (p: Property) => void;
  onNavigateDestination: (dest: Destination) => void;
  onBackHome: () => void;
}

export const DestinationPage: React.FC<DestinationPageProps> = ({
  destination,
  allDestinations,
  countries,
  regions,
  cities,
  properties,
  currency,
  rates,
  favorites,
  onToggleFavorite,
  onSelectProperty,
  onNavigateDestination,
  onBackHome,
}) => {
  const [radiusKm, setRadiusKm] = useState<number>(destination.level === 'city' ? 15 : 0);
  const [selectedType, setSelectedType] = useState<PropertyType | ''>('');
  const [onlyPool, setOnlyPool] = useState(false);

  const country = countries.find((c) => c.id === destination.countryId);
  const region = destination.regionId ? regions.find((r) => r.id === destination.regionId) : undefined;
  const city = destination.cityId ? cities.find((c) => c.id === destination.cityId) : undefined;

  const matchingProperties = useMemo(() => {
    let list = properties.filter((p) => {
      if (destination.level === 'city' && destination.cityId) {
        if (radiusKm > 0) {
          return haversineClientKm(destination.latitude, destination.longitude, p.latitude, p.longitude) <= radiusKm;
        }
        return p.cityId === destination.cityId;
      }
      if (destination.level === 'region' && destination.regionId) {
        return p.regionId === destination.regionId;
      }
      return p.countryId === destination.countryId;
    });

    if (selectedType) {
      list = list.filter((p) => p.propertyType === selectedType);
    }
    if (onlyPool) {
      list = list.filter((p) => p.amenities.includes('piscine') || p.amenities.includes('piscine_privee'));
    }

    return list.map((p) => ({
      ...p,
      distanceFromAnchorKm: Number(
        haversineClientKm(destination.latitude, destination.longitude, p.latitude, p.longitude).toFixed(1)
      ),
    }));
  }, [properties, destination, radiusKm, selectedType, onlyPool]);

  const neighboringDestinations = useMemo(() => {
    return allDestinations
      .filter((d) => d.id !== destination.id && (d.countryId === destination.countryId || d.isPopular))
      .slice(0, 4);
  }, [allDestinations, destination]);

  const typeCounts = useMemo(() => {
    const counts: Partial<Record<PropertyType, number>> = {};
    matchingProperties.forEach((p) => {
      counts[p.propertyType] = (counts[p.propertyType] || 0) + 1;
    });
    return Object.entries(counts) as [PropertyType, number][];
  }, [matchingProperties]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
      {/* Breadcrumb + Clean SEO URL Path */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 font-medium text-slate-900 hover:text-[#0284C7] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Accueil
          </button>
          <span>/</span>
          {country && <span>{country.nameFr}</span>}
          {region && region.nameFr !== country?.nameFr && (
            <>
              <span>/</span>
              <span>{region.nameFr}</span>
            </>
          )}
          {city && (
            <>
              <span>/</span>
              <span className="font-semibold text-slate-900">{city.nameFr}</span>
            </>
          )}
        </div>
        <span className="font-mono text-[11px] text-slate-500">{destination.urlPath}</span>
      </div>

      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between bg-white border border-slate-200 rounded-xl p-6 sm:p-8">
          <div>
            <p className="text-xs font-medium text-[#0284C7]">{destination.subtitleFr}</p>
            <h1 className="mt-2 text-3xl sm:text-4xl font-semibold text-slate-900 tracking-tight">
              Locations de vacances à {destination.titleFr}
            </h1>
            <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed">
              {destination.tourismOverview}
            </p>
          </div>

          <div className="mt-6 pt-6 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div>
              <p className="text-xs text-slate-500">Hébergements disponibles</p>
              <p className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">{matchingProperties.length}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Coordonnées GPS</p>
              <p className="text-xs font-mono text-slate-700 mt-1.5 tabular-nums">
                {destination.latitude.toFixed(4)}, {destination.longitude.toFixed(4)}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <p className="text-xs text-slate-500">Types représentés</p>
              <p className="text-xs text-slate-700 mt-1.5">
                {typeCounts.length > 0
                  ? typeCounts.map(([t, c]) => `${PROPERTY_TYPE_LABELS[t]} (${c})`).join(' · ')
                  : 'Villas, Maisons, Studios'}
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl overflow-hidden border border-slate-200 min-h-[260px]">
          <img
            src={destination.heroImage}
            alt={destination.titleFr}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
      </section>

      {/* Filters + Interactive Map */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <SlidersHorizontal className="w-4 h-4 text-[#0284C7]" />
            <span>Filtres &amp; Rayon géographique</span>
          </div>

          {destination.level === 'city' && (
            <div>
              <p className="text-xs font-medium text-slate-600 mb-2">Rayon autour de {destination.titleFr}</p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  { val: 0, label: 'Ville uniquement' },
                  { val: 3, label: '3 km' },
                  { val: 7, label: '7 km' },
                  { val: 15, label: '15 km' },
                  { val: 30, label: '30 km' },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setRadiusKm(opt.val)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      radiusKm === opt.val
                        ? 'bg-[#0F172A] text-white border-[#0F172A]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <p className="text-xs font-medium text-slate-600 mb-2">Type d’hébergement</p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedType('')}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                  selectedType === ''
                    ? 'bg-[#0284C7] text-white border-[#0284C7]'
                    : 'bg-slate-50 text-slate-700 border-slate-200'
                }`}
              >
                Tous
              </button>
              {(['villa', 'maison', 'appartement', 'bungalow', 'studio'] as PropertyType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setSelectedType(t)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                    selectedType === t
                      ? 'bg-[#0284C7] text-white border-[#0284C7]'
                      : 'bg-slate-50 text-slate-700 border-slate-200'
                  }`}
                >
                  {PROPERTY_TYPE_LABELS[t]}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer pt-2 border-t border-slate-100">
            <input
              type="checkbox"
              checked={onlyPool}
              onChange={(e) => setOnlyPool(e.target.checked)}
              className="rounded border-slate-300 text-[#0284C7]"
            />
            <span>Afficher uniquement les logements avec piscine</span>
          </label>

          <div className="pt-4 border-t border-slate-100 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Compass className="w-4 h-4 text-[#0284C7]" />
              <span>Conseils touristiques locaux</span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{destination.travelTips}</p>
          </div>
        </div>

        <div className="lg:col-span-7">
          <InteractiveGeoMap
            properties={matchingProperties}
            centerLat={destination.latitude}
            centerLng={destination.longitude}
            centerLabel={destination.titleFr}
            radiusKm={destination.level === 'city' ? radiusKm : 0}
            currency={currency}
            rates={rates}
            onSelectProperty={onSelectProperty}
            heightClass="h-[370px]"
          />
        </div>
      </section>

      {/* Listings Grid */}
      <section className="space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-semibold text-slate-900">
            Hébergements à {destination.titleFr}
          </h2>
          <span className="text-sm text-slate-500 tabular-nums">{matchingProperties.length} résultat(s)</span>
        </div>

        {matchingProperties.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
            <MapPin className="w-6 h-6 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-900">Aucun hébergement ne correspond à ces critères.</p>
            <p className="text-xs text-slate-500 mt-1">Élargissez le rayon géographique ou réinitialisez vos filtres.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {matchingProperties.map((prop) => (
              <PropertyCard
                key={prop.id}
                property={prop}
                currency={currency}
                rates={rates}
                isFavorite={favorites.includes(prop.id)}
                onToggleFavorite={onToggleFavorite}
                onSelect={onSelectProperty}
              />
            ))}
          </div>
        )}
      </section>

      {/* Neighboring Destinations + SEO Summary */}
      <section className="border-t border-slate-200 pt-8 space-y-6">
        <h3 className="text-lg font-semibold text-slate-900">Destinations voisines et complémentaires</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {neighboringDestinations.map((nd) => (
            <button
              key={nd.id}
              type="button"
              onClick={() => onNavigateDestination(nd)}
              className="text-left bg-white border border-slate-200 rounded-xl p-4 hover:border-[#0284C7] transition-colors cursor-pointer"
            >
              <p className="text-sm font-semibold text-slate-900">{nd.titleFr}</p>
              <p className="text-xs text-slate-500 mt-1 truncate">{nd.subtitleFr}</p>
              <p className="text-[11px] font-mono text-[#0284C7] mt-2 truncate">{nd.urlPath}</p>
            </button>
          ))}
        </div>

        <div className="bg-slate-100/70 border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-900">{destination.seoTitle}</p>
          <p className="text-xs text-slate-600 mt-1">{destination.seoDescription}</p>
        </div>
      </section>
    </div>
  );
};
