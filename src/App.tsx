import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  Compass,
  Globe,
  LogOut,
  Mail,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  User,
} from 'lucide-react';
import type {
  AmenityCode,
  BlogArticle,
  City,
  Country,
  CurrencyCode,
  Destination,
  LanguageCode,
  Neighborhood,
  PaymentMethodConfig,
  PcsBankAccount,
  Property,
  PropertyType,
  PublicUser,
  Region,
  Review,
  Territory,
  TouristService,
} from './types/domain.ts';
import { apiRequest, setAuthToken } from './lib/api.ts';
import { AMENITY_LABELS, formatMoney, PROPERTY_TYPE_LABELS, UI_TRANSLATIONS } from './lib/i18n.ts';
import { buildWhatsAppUrl } from './lib/whatsapp.ts';
import { PropertyCard } from './components/PropertyCard.tsx';
import { DestinationPage } from './components/DestinationPage.tsx';
import { PropertyDetailAndBooking } from './components/PropertyDetailAndBooking.tsx';
import { TravelerPortal } from './components/TravelerPortal.tsx';
import { OwnerPortal } from './components/OwnerPortal.tsx';
import { AdminPortal } from './components/AdminPortal.tsx';
import { ServicesAndBlogPage } from './components/ServicesAndBlogPage.tsx';
import { AuthModal } from './components/AuthModal.tsx';
import { InteractiveGeoMap } from './components/InteractiveGeoMap.tsx';
import { WhatsAppAssistant } from './components/WhatsAppAssistant.tsx';
import { PcsRibCard } from './components/PcsRibCard.tsx';

type AppView =
  | 'home'
  | 'catalog'
  | 'destination'
  | 'property'
  | 'services'
  | 'traveler'
  | 'owner'
  | 'admin';

interface BootstrapResponse {
  settings: {
    brandName: string;
    contactEmail?: string;
    whatsappNumber?: string;
    pcsBankAccount?: PcsBankAccount;
    defaultCommissionPct: number;
    serviceFeePct: number;
    defaultDepositPct: number;
    enabledLanguages: LanguageCode[];
    enabledCurrencies: CurrencyCode[];
    currencyRatesFromEur: Record<CurrencyCode, number>;
  };
  countries: Country[];
  territories: Territory[];
  regions: Region[];
  cities: City[];
  neighborhoods: Neighborhood[];
  destinations: Destination[];
  properties: Property[];
  reviews: Review[];
  touristServices: TouristService[];
  paymentMethods: PaymentMethodConfig[];
  blogArticles: BlogArticle[];
  user: PublicUser | null;
}

const HERO_IMG = '/src/assets/images/hero_saint_francois_villa_1796292051073.jpg';

export default function App() {
  const [boot, setBoot] = useState<BootstrapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [language, setLanguage] = useState<LanguageCode>('fr');
  const [currency, setCurrency] = useState<CurrencyCode>('EUR');

  const [view, setView] = useState<AppView>('home');
  const [previousView, setPreviousView] = useState<AppView>('catalog');
  const [activeDestination, setActiveDestination] = useState<Destination | null>(null);
  const [activeProperty, setActiveProperty] = useState<Property | null>(null);
  const [guestLookupPrefill, setGuestLookupPrefill] = useState<{ reference: string; email: string } | null>(null);
  const [showGeoMenu, setShowGeoMenu] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [legalModal, setLegalModal] = useState<'cgu' | 'privacy' | 'cancellation' | null>(null);
  const [adminInitialTab, setAdminInitialTab] = useState<'overview' | 'settings'>('overview');

  // Homepage collection tab
  const [homeTab, setHomeTab] = useState<
    'recommended' | 'pool_villas' | 'beachfront' | 'houses' | 'apartments' | 'budget' | 'luxury' | 'newest' | 'promos'
  >('recommended');

  // Search & Catalog filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const [checkIn, setCheckIn] = useState('2026-12-10');
  const [checkOut, setCheckOut] = useState('2026-12-15');
  const [adults, setAdults] = useState(2);
  const [children, setChildren] = useState(0);

  const [filterCountry, setFilterCountry] = useState('');
  const [filterRegion, setFilterRegion] = useState('');
  const [filterCity, setFilterCity] = useState('');
  const [filterRadiusKm, setFilterRadiusKm] = useState<number>(0);
  const [filterType, setFilterType] = useState<PropertyType | ''>('');
  const [filterMinPrice, setFilterMinPrice] = useState<number>(0);
  const [filterMaxPrice, setFilterMaxPrice] = useState<number>(1000);
  const [filterMinBedrooms, setFilterMinBedrooms] = useState<number>(0);
  const [filterMinBathrooms, setFilterMinBathrooms] = useState<number>(0);
  const [filterMaxBeachM, setFilterMaxBeachM] = useState<number>(0);
  const [filterMaxCenterM, setFilterMaxCenterM] = useState<number>(0);
  const [filterAmenities, setFilterAmenities] = useState<AmenityCode[]>([]);
  const [sortBy, setSortBy] = useState<'relevance' | 'price_asc' | 'price_desc' | 'rating' | 'newest'>('relevance');
  const [catalogResults, setCatalogResults] = useState<(Property & { distanceFromAnchorKm?: number })[]>([]);
  const [showCatalogMap, setShowCatalogMap] = useState(true);

  // Newsletter state
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterOk, setNewsletterOk] = useState(false);

  const fetchBootstrap = async () => {
    const data = await apiRequest<BootstrapResponse>('/api/bootstrap');
    setBoot(data);
    if (data.user) setUser(data.user);
    setCatalogResults(data.properties);

    // Sync initial URL if pointing directly to /locations/..., /catalogue, or /logement/...
    const currentPath = window.location.pathname;
    if (currentPath.startsWith('/locations/')) {
      const matched = data.destinations.find((d) => d.urlPath === currentPath);
      if (matched) {
        setActiveDestination(matched);
        setView('destination');
      }
    } else if (currentPath === '/catalogue') {
      setView('catalog');
    } else if (currentPath.startsWith('/logement/')) {
      const slug = currentPath.replace('/logement/', '');
      const matchedProp = data.properties.find((p) => p.slug === slug);
      if (matchedProp) {
        setActiveProperty(matchedProp);
        setView('property');
      }
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchBootstrap().catch(() => setLoading(false));
  }, []);

  useEffect(() => {
    const handleClickOutside = (ev: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(ev.target as Node)) {
        setShowSuggestions(false);
      }
    };
    const handleKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setShowSuggestions(false);
        setShowGeoMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const handlePop = () => {
      if (!boot) return;
      const p = window.location.pathname;
      if (p.startsWith('/locations/')) {
        const matched = boot.destinations.find((d) => d.urlPath === p);
        if (matched) {
          setActiveDestination(matched);
          setView('destination');
          return;
        }
      }
      if (p === '/catalogue') {
        setView('catalog');
        return;
      }
      if (p.startsWith('/logement/')) {
        const slug = p.replace('/logement/', '');
        const matchedProp = boot.properties.find((prop) => prop.slug === slug);
        if (matchedProp) {
          setActiveProperty(matchedProp);
          setView('property');
          return;
        }
      }
      if (p === '/' || p === '') {
        setView('home');
      }
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, [boot]);

  const runServerSearch = async (overrides?: Partial<{
    q: string;
    country: string;
    region: string;
    city: string;
    radiusKm: number;
    amenities: AmenityCode[];
  }>) => {
    const params = new URLSearchParams();
    const qVal = overrides?.q !== undefined ? overrides.q : searchQuery;
    const cVal = overrides?.country !== undefined ? overrides.country : filterCountry;
    const rVal = overrides?.region !== undefined ? overrides.region : filterRegion;
    const ciVal = overrides?.city !== undefined ? overrides.city : filterCity;
    const radVal = overrides?.radiusKm !== undefined ? overrides.radiusKm : filterRadiusKm;
    const amVal = overrides?.amenities !== undefined ? overrides.amenities : filterAmenities;

    if (qVal.trim()) params.set('q', qVal.trim());
    if (cVal) params.set('country', cVal);
    if (rVal) params.set('region', rVal);
    if (ciVal) params.set('city', ciVal);
    if (ciVal && radVal > 0) params.set('radiusKm', String(radVal));
    if (checkIn && checkOut) {
      params.set('checkIn', checkIn);
      params.set('checkOut', checkOut);
    }
    if (adults + children > 0) params.set('guests', String(adults + children));
    if (filterMinPrice > 0) params.set('minPrice', String(filterMinPrice));
    if (filterMaxPrice > 0 && filterMaxPrice < 1000) params.set('maxPrice', String(filterMaxPrice));
    if (filterType) params.set('propertyType', filterType);
    if (filterMinBedrooms > 0) params.set('minBedrooms', String(filterMinBedrooms));
    if (filterMinBathrooms > 0) params.set('minBathrooms', String(filterMinBathrooms));
    if (filterMaxBeachM > 0) params.set('maxBeachM', String(filterMaxBeachM));
    if (filterMaxCenterM > 0) params.set('maxCenterM', String(filterMaxCenterM));
    if (amVal.length > 0) params.set('amenities', amVal.join(','));
    params.set('sort', sortBy);

    const res = await apiRequest<{ total: number; properties: (Property & { distanceFromAnchorKm?: number })[] }>(
      `/api/search?${params.toString()}`
    );
    setCatalogResults(res.properties);
  };

  useEffect(() => {
    if (view === 'catalog' && boot) {
      runServerSearch().catch(() => {});
    }
  }, [
    view,
    filterCountry,
    filterRegion,
    filterCity,
    filterRadiusKm,
    filterType,
    filterMinPrice,
    filterMaxPrice,
    filterMinBedrooms,
    filterMinBathrooms,
    filterMaxBeachM,
    filterMaxCenterM,
    filterAmenities,
    sortBy,
  ]);

  const navigateToDestination = (dest: Destination) => {
    setActiveDestination(dest);
    setView('destination');
    setShowGeoMenu(false);
    window.history.pushState({}, '', dest.urlPath);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateToDestinationSlug = (slug: string) => {
    if (!boot) return;
    const found = boot.destinations.find((d) => d.slug === slug);
    if (found) navigateToDestination(found);
  };

  const navigateToProperty = (prop: Property) => {
    if (view !== 'property') {
      setPreviousView(view === 'home' || view === 'catalog' || view === 'destination' || view === 'traveler' ? view : 'catalog');
    }
    setActiveProperty(prop);
    setView('property');
    setShowGeoMenu(false);
    window.history.pushState({}, '', `/logement/${prop.slug}`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navigateHome = () => {
    setView('home');
    setShowGeoMenu(false);
    window.history.pushState({}, '', '/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleFavorite = async (propertyId: string) => {
    if (!user) {
      setShowAuthModal(true);
      return;
    }
    const res = await apiRequest<{ favorites: string[] }>(`/api/auth/favorites/${propertyId}`, { method: 'POST' });
    setUser((prev) => (prev ? { ...prev, favorites: res.favorites } : prev));
  };

  const handleLogout = () => {
    setAuthToken(null);
    setUser(null);
    if (view === 'admin' || view === 'owner') {
      navigateHome();
    }
  };

  const handleDemoOwnerLogin = async () => {
    const res = await apiRequest<{ token: string; user: PublicUser }>('/api/auth/demo-session', {
      method: 'POST',
      body: JSON.stringify({ profile: 'owner' }),
    });
    setAuthToken(res.token);
    setUser(res.user);
  };

  const handleHeroSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggestions(false);
    setView('catalog');
    window.history.pushState({}, '', '/catalogue');
    runServerSearch().catch(() => {});
  };

  const suggestions = useMemo(() => {
    if (!boot || !searchQuery.trim()) return [];
    const q = searchQuery.toLowerCase();
    const destHits = boot.destinations
      .filter((d) => d.titleFr.toLowerCase().includes(q) || d.subtitleFr.toLowerCase().includes(q))
      .slice(0, 5)
      .map((d) => ({ label: d.titleFr, sub: d.subtitleFr, dest: d }));
    return destHits;
  }, [boot, searchQuery]);

  const homeProperties = useMemo(() => {
    if (!boot) return [];
    const all = boot.properties;
    switch (homeTab) {
      case 'pool_villas':
        return all.filter((p) => p.propertyType === 'villa' && (p.amenities.includes('piscine') || p.amenities.includes('piscine_privee')));
      case 'beachfront':
        return all.filter((p) => p.distanceBeachM <= 350 || p.amenities.includes('vue_mer'));
      case 'houses':
        return all.filter((p) => p.propertyType === 'maison' || p.propertyType === 'bungalow' || p.propertyType === 'chalet');
      case 'apartments':
        return all.filter((p) => p.propertyType === 'appartement' || p.propertyType === 'studio' || p.propertyType === 'residence');
      case 'budget':
        return all.filter((p) => p.isBudget || p.nightlyRateEur <= 140);
      case 'luxury':
        return all.filter((p) => p.isLuxury || p.nightlyRateEur >= 300);
      case 'newest':
        return [...all].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6);
      case 'promos':
        return all.filter((p) => p.isPromo && p.promoDiscountPct > 0);
      default:
        return all.filter((p) => p.isFeatured || p.cityId === 'city-saint-francois').slice(0, 6);
    }
  }, [boot, homeTab]);

  if (loading || !boot) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] text-slate-600 text-sm">
        Chargement de la plateforme SoleaVacances...
      </div>
    );
  }

  const t = UI_TRANSLATIONS[language];
  const rates = boot.settings.currencyRatesFromEur;
  const saintFrancoisDest = boot.destinations.find((d) => d.slug === 'saint-francois');
  const activeAnchorCity = filterCity
    ? boot.cities.find((c) => c.slug === filterCity)
    : boot.cities.find((c) => c.slug === 'saint-francois');

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* TOP BAR CONTRACT: Exact 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={navigateHome}
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <svg className="w-6 h-6 text-[#0284C7]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="10" r="4" />
              <path d="M2 16h20" />
              <path d="M5 19h14" />
              <path d="M12 2v2M4.93 4.93l1.41 1.41M19.07 4.93l-1.41 1.41" />
            </svg>
            <span className="font-editorial">SoleaVacances</span>
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setShowGeoMenu((v) => !v)}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Destinations</span>
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setView('catalog');
                setShowGeoMenu(false);
              }}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'catalog' ? 'text-[#0284C7] font-semibold' : ''
              }`}
            >
              Catalogue
            </button>
            <button
              type="button"
              onClick={() => {
                setView('services');
                setShowGeoMenu(false);
              }}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'services' ? 'text-[#0284C7] font-semibold' : ''
              }`}
            >
              Services
            </button>
            <button
              type="button"
              onClick={() => {
                setView('owner');
                setShowGeoMenu(false);
              }}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'owner' ? 'text-[#0284C7] font-semibold' : ''
              }`}
            >
              Propriétaires
            </button>
            <button
              type="button"
              onClick={() => {
                setView('admin');
                setShowGeoMenu(false);
              }}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'admin' ? 'text-[#0284C7] font-semibold' : ''
              }`}
            >
              Administration
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                if (user) {
                  setView('traveler');
                  setShowGeoMenu(false);
                } else {
                  setShowAuthModal(true);
                }
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] hover:bg-[#0284C7] rounded-lg transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              <span>{user ? user.firstName : 'Connexion'}</span>
            </button>
          </div>
        </div>

        {/* Geographic Mega Menu Dropdown */}
        {showGeoMenu && (
          <div className="border-t border-slate-200 bg-white shadow-lg">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 grid grid-cols-2 sm:grid-cols-4 gap-8 text-xs">
              <div>
                <button
                  type="button"
                  onClick={() => navigateToDestinationSlug('france')}
                  className="font-bold text-slate-900 hover:text-[#0284C7] uppercase tracking-wider mb-2.5 block cursor-pointer"
                >
                  France (Métropole)
                </button>
                <ul className="space-y-1.5 text-slate-600">
                  {[
                    ['provence-alpes-cote-d-azur', "Provence-Alpes-Côte d'Azur"],
                    ['occitanie', 'Occitanie'],
                    ['corse', 'Corse'],
                    ['bretagne', 'Bretagne'],
                  ].map(([slug, label]) => (
                    <li key={slug}>
                      <button type="button" onClick={() => navigateToDestinationSlug(slug)} className="hover:text-[#0284C7] cursor-pointer">
                        {label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => navigateToDestinationSlug('espagne')}
                  className="font-bold text-slate-900 hover:text-[#0284C7] uppercase tracking-wider mb-2.5 block cursor-pointer"
                >
                  Espagne
                </button>
                <ul className="space-y-1.5 text-slate-600">
                  {[
                    ['costa-brava', 'Costa Brava'],
                    ['costa-blanca', 'Costa Blanca'],
                    ['andalousie', 'Andalousie'],
                  ].map(([slug, label]) => (
                    <li key={slug}>
                      <button type="button" onClick={() => navigateToDestinationSlug(slug)} className="hover:text-[#0284C7] cursor-pointer">
                        {label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <p className="font-bold text-slate-900 uppercase tracking-wider mb-2.5">Outre-mer (France)</p>
                <ul className="space-y-1.5 text-slate-600">
                  <li>
                    <button type="button" onClick={() => navigateToDestinationSlug('guadeloupe')} className="font-semibold text-slate-900 hover:text-[#0284C7] cursor-pointer">
                      Guadeloupe
                    </button>
                    <div className="pl-3 mt-1 space-y-1">
                      <button
                        type="button"
                        onClick={() => navigateToDestinationSlug('saint-francois')}
                        className="text-[#0284C7] font-semibold hover:underline block cursor-pointer"
                      >
                        Saint-François (Référence)
                      </button>
                    </div>
                  </li>
                  <li>
                    <button type="button" onClick={() => navigateToDestinationSlug('martinique')} className="hover:text-[#0284C7] cursor-pointer">
                      Martinique
                    </button>
                  </li>
                </ul>
              </div>

              <div>
                <p className="font-bold text-slate-900 uppercase tracking-wider mb-2.5">Autres destinations</p>
                <ul className="space-y-1.5 text-slate-600">
                  {[
                    ['italie', 'Italie'],
                    ['portugal', 'Portugal'],
                    ['croatie', 'Croatie'],
                  ].map(([slug, label]) => (
                    <li key={slug}>
                      <button type="button" onClick={() => navigateToDestinationSlug(slug)} className="hover:text-[#0284C7] cursor-pointer">
                        {label}
                      </button>
                    </li>
                  ))}
                </ul>
                {boot.destinations.filter((d) => !['saint-francois', 'guadeloupe', 'martinique', 'france', 'espagne', 'provence-alpes-cote-d-azur', 'occitanie', 'corse', 'bretagne', 'costa-brava', 'costa-blanca', 'andalousie', 'italie', 'portugal', 'croatie'].includes(d.slug)).length > 0 && (
                  <div className="mt-3 pt-2 border-t border-slate-100">
                    <p className="text-[11px] font-semibold text-slate-500 mb-1">Ajoutées dynamiquement</p>
                    {boot.destinations
                      .filter((d) => !['saint-francois', 'guadeloupe', 'martinique', 'france', 'espagne', 'provence-alpes-cote-d-azur', 'occitanie', 'corse', 'bretagne', 'costa-brava', 'costa-blanca', 'andalousie', 'italie', 'portugal', 'croatie'].includes(d.slug))
                      .map((d) => (
                        <button key={d.id} type="button" onClick={() => navigateToDestination(d)} className="block text-[#0284C7] hover:underline cursor-pointer">
                          {d.titleFr}
                        </button>
                      ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Mobile Secondary Quick Nav (<=15% viewport height) */}
      <div className="md:hidden bg-white border-b border-slate-200 px-4 py-2 flex items-center gap-3 overflow-x-auto text-xs font-medium">
        <button type="button" onClick={() => setShowGeoMenu((v) => !v)} className="whitespace-nowrap text-slate-700">Destinations</button>
        <button type="button" onClick={() => setView('catalog')} className="whitespace-nowrap text-slate-700">Catalogue</button>
        <button type="button" onClick={() => setView('services')} className="whitespace-nowrap text-slate-700">Services</button>
        <button type="button" onClick={() => setView('owner')} className="whitespace-nowrap text-slate-700">Propriétaires</button>
        <button type="button" onClick={() => setView('admin')} className="whitespace-nowrap text-slate-700">Administration</button>
      </div>

      {/* MAIN VIEWPORT */}
      <main className="flex-1">
        {view === 'home' && (
          <div>
            {/* HERO WITH SEARCH ENGINE */}
            <section className="relative bg-slate-900 overflow-hidden">
              <img
                src={HERO_IMG}
                alt="Villa avec piscine à Saint-François en Guadeloupe"
                referrerPolicy="no-referrer"
                className="absolute inset-0 w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/50 to-slate-950/30" />

              <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 space-y-8">
                <div className="max-w-3xl space-y-3 text-white">
                  <p className="text-xs font-semibold text-sky-300">{t.heroKicker}</p>
                  <h1 className="text-3xl sm:text-5xl font-semibold leading-[1.1] tracking-tight">
                    {t.heroTitle}
                  </h1>
                  <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-2xl">
                    {t.heroSubtitle}
                  </p>
                </div>

                {/* Search Form */}
                <form
                  onSubmit={handleHeroSearch}
                  className="bg-white rounded-xl p-3 sm:p-4 shadow-xl border border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end"
                >
                  <div ref={searchBoxRef} className="lg:col-span-4 relative">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">Destination</label>
                    <div className="relative">
                      <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onFocus={() => setShowSuggestions(true)}
                        onChange={(e) => {
                          setSearchQuery(e.target.value);
                          setShowSuggestions(true);
                        }}
                        placeholder={t.destinationPlaceholder}
                        className="w-full pl-9 pr-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-[#0284C7]"
                      />
                    </div>
                    {showSuggestions && suggestions.length > 0 && (
                      <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg z-30 divide-y divide-slate-100">
                        {suggestions.map((s) => (
                          <button
                            key={s.dest.id}
                            type="button"
                            onClick={() => {
                              setSearchQuery(s.label);
                              setShowSuggestions(false);
                              navigateToDestination(s.dest);
                            }}
                            className="w-full text-left px-3 py-2.5 hover:bg-slate-50 text-xs cursor-pointer"
                          >
                            <p className="font-semibold text-slate-900">{s.label}</p>
                            <p className="text-slate-500">{s.sub}</p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">{t.checkIn}</label>
                    <input
                      type="date"
                      value={checkIn}
                      onChange={(e) => setCheckIn(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">{t.checkOut}</label>
                    <input
                      type="date"
                      value={checkOut}
                      onChange={(e) => setCheckOut(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>

                  <div className="lg:col-span-2 grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{t.adults}</label>
                      <input
                        type="number"
                        min={1}
                        max={16}
                        value={adults}
                        onChange={(e) => setAdults(Number(e.target.value))}
                        className="w-full px-2.5 py-2.5 text-sm border border-slate-200 rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">{t.children}</label>
                      <input
                        type="number"
                        min={0}
                        max={12}
                        value={children}
                        onChange={(e) => setChildren(Number(e.target.value))}
                        className="w-full px-2.5 py-2.5 text-sm border border-slate-200 rounded-lg tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="lg:col-span-2">
                    <button
                      type="submit"
                      className="w-full py-2.5 px-4 bg-[#0284C7] hover:bg-[#0369A1] text-white text-sm font-semibold rounded-lg inline-flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Search className="w-4 h-4" />
                      <span>{t.searchBtn}</span>
                    </button>
                  </div>
                </form>
              </div>
            </section>

            {/* Compact Workspace Toolbar: Language, Currency & Reference Destination Shortcut */}
            <div className="bg-white border-b border-slate-200">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div className="flex flex-wrap items-center gap-4 text-slate-600">
                  {saintFrancoisDest && (
                    <button
                      type="button"
                      onClick={() => navigateToDestination(saintFrancoisDest)}
                      className="font-semibold text-[#0284C7] hover:underline cursor-pointer"
                    >
                      Réserver à Saint-François (Guadeloupe) →
                    </button>
                  )}
                  <span className="hidden sm:inline text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => {
                      setFilterAmenities(['piscine']);
                      setView('catalog');
                      window.history.pushState({}, '', '/catalogue');
                    }}
                    className="hover:text-[#0284C7] font-medium cursor-pointer"
                  >
                    Villas avec piscine
                  </button>
                  <span className="hidden sm:inline text-slate-300">|</span>
                  <button
                    type="button"
                    onClick={() => {
                      setView('traveler');
                    }}
                    className="hover:text-slate-900 cursor-pointer"
                  >
                    Suivre une réservation
                  </button>
                  <span className="hidden sm:inline text-slate-300">|</span>
                  <a
                    href={`mailto:${boot.settings.contactEmail || 'solearesvationa@gmail.com'}`}
                    className="inline-flex items-center gap-1.5 text-slate-700 hover:text-[#0284C7] font-medium"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#0284C7]" />
                    {boot.settings.contactEmail || 'solearesvationa@gmail.com'}
                  </a>
                </div>

                <div className="flex items-center gap-3">
                  <label className="inline-flex items-center gap-1.5 text-slate-600">
                    <Globe className="w-3.5 h-3.5" />
                    <select
                      aria-label="Langue"
                      value={language}
                      onChange={(e) => setLanguage(e.target.value as LanguageCode)}
                      className="bg-transparent font-semibold text-slate-900 focus:outline-none cursor-pointer"
                    >
                      <option value="fr">FR</option>
                      <option value="en">EN</option>
                      <option value="es">ES</option>
                      <option value="pt">PT</option>
                    </select>
                  </label>
                  <span className="text-slate-300">·</span>
                  <select
                    aria-label="Devise"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="bg-transparent font-semibold text-slate-900 focus:outline-none cursor-pointer tabular-nums"
                  >
                    <option value="EUR">EUR (€)</option>
                    <option value="USD">USD ($)</option>
                    <option value="XOF">XOF (FCFA)</option>
                    <option value="XAF">XAF (FCFA)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* SECTION 1: POPULAR DESTINATIONS */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
              <div className="flex items-end justify-between gap-4">
                <div>
                  <h2 className="text-2xl sm:text-3xl font-semibold text-slate-900">{t.popularDestinations}</h2>
                  <p className="text-sm text-slate-600 mt-1">
                    France métropolitaine, Antilles françaises, Espagne et Méditerranée.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setView('catalog')}
                  className="text-xs font-semibold text-[#0284C7] hover:underline whitespace-nowrap cursor-pointer"
                >
                  Explorer tout le catalogue →
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                {boot.destinations
                  .filter((d) => ['saint-francois', 'provence-alpes-cote-d-azur', 'corse', 'costa-brava', 'martinique'].includes(d.slug))
                  .map((dest) => {
                    const count = boot.properties.filter(
                      (p) => p.cityId === dest.cityId || p.regionId === dest.regionId
                    ).length;
                    return (
                      <button
                        key={dest.id}
                        type="button"
                        onClick={() => navigateToDestination(dest)}
                        className="group relative aspect-[4/3] rounded-xl overflow-hidden text-left border border-slate-200 cursor-pointer"
                      >
                        <img
                          src={dest.heroImage}
                          alt={dest.titleFr}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/30 to-transparent" />
                        <div className="absolute bottom-3 left-3 right-3 text-white">
                          <p className="text-sm font-semibold">{dest.titleFr}</p>
                          <p className="text-[11px] text-slate-200 tabular-nums">{count} logement(s)</p>
                        </div>
                      </button>
                    );
                  })}
              </div>
            </section>

            {/* SECTION 2: CURATED COLLECTIONS (All 9 categories via real DB) */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
              <div className="space-y-4">
                <h2 className="text-2xl sm:text-3xl font-semibold text-slate-900">{t.recommendedStays}</h2>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    ['recommended', 'Recommandées'],
                    ['pool_villas', 'Villas avec piscine'],
                    ['beachfront', 'Bord de mer'],
                    ['houses', 'Maisons de vacances'],
                    ['apartments', 'Appartements & Studios'],
                    ['budget', 'Locations économiques'],
                    ['luxury', 'Hébergements de luxe'],
                    ['newest', 'Nouveautés'],
                    ['promos', 'Offres promotionnelles'],
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setHomeTab(id as typeof homeTab)}
                      className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                        homeTab === id
                          ? 'bg-[#0F172A] text-white border-[#0F172A]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {homeProperties.map((prop) => (
                  <PropertyCard
                    key={prop.id}
                    property={prop}
                    currency={currency}
                    rates={rates}
                    isFavorite={user?.favorites.includes(prop.id)}
                    onToggleFavorite={handleToggleFavorite}
                    onSelect={navigateToProperty}
                  />
                ))}
              </div>
            </section>

            {/* SECTION 3: PLATFORM ADVANTAGES, OWNER CTA & TOURIST SERVICES */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8">
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between space-y-6">
                <div className="space-y-2">
                  <p className="text-xs font-semibold text-[#0284C7]">Engagements SoleaVacances</p>
                  <h2 className="text-2xl font-semibold text-slate-900">
                    Une plateforme conçue pour réserver en toute sérénité
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-xs">
                  <div>
                    <p className="font-semibold text-slate-900 text-sm">Disponibilité garantie</p>
                    <p className="text-slate-600 mt-1 leading-relaxed">
                      Prévention automatique des doubles réservations et calendriers synchronisés en temps réel.
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900 text-sm">Paiement sécurisé PCS</p>
                    <p className="text-slate-600 mt-1 leading-relaxed">
                      Acompte de 35 % par PCS pour confirmer et solde de 65 % au plus tard 15 jours avant l’arrivée.
                    </p>
                  </div>
                  <div>
                    <p className="font-semibold text-slate-900 text-sm">Services touristiques</p>
                    <p className="text-slate-600 mt-1 leading-relaxed">
                      Transferts aéroport, location de voitures, excursions et conciergerie réservables en ligne.
                    </p>
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
                  <div className="text-xs text-slate-600">
                    Vous gérez une villa, un gîte ou une agence immobilière ?
                  </div>
                  <button
                    type="button"
                    onClick={() => setView('owner')}
                    className="px-4 py-2 bg-[#0F172A] hover:bg-[#0284C7] text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Accéder à l’espace propriétaire
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between space-y-4">
                <div>
                  <p className="text-xs font-semibold text-[#0284C7] flex items-center gap-1.5">
                    <Compass className="w-4 h-4" />
                    {t.touristServices}
                  </p>
                  <h3 className="text-xl font-semibold text-slate-900 mt-1">
                    Complétez votre séjour sur place
                  </h3>
                  <div className="mt-4 space-y-3">
                    {boot.touristServices.slice(0, 3).map((srv) => (
                      <div key={srv.id} className="flex items-center justify-between text-xs border-b border-slate-100 pb-2">
                        <div className="min-w-0 pr-3">
                          <p className="font-semibold text-slate-900 truncate">{srv.nameFr}</p>
                          <p className="text-slate-500">{srv.destinationName}</p>
                        </div>
                        <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                          {formatMoney(srv.priceEur, currency, rates)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setView('services')}
                  className="w-full py-2.5 border border-slate-300 hover:border-[#0284C7] text-slate-900 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Découvrir les services &amp; guides touristiques
                </button>
              </div>
            </section>

            {/* SECTION 3B: CONDITIONS DE RÉSERVATION ET DE PAIEMENT (A L'ACCUEIL) */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12 space-y-6">
              <div className="border-b border-slate-200 pb-4 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-[#0284C7]">Règlement officiel de la plateforme</p>
                  <h2 className="text-2xl sm:text-3xl font-semibold text-slate-900 mt-1">
                    Conditions de réservation et de paiement
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setLegalModal('cancellation')}
                  className="px-4 py-2 border border-slate-300 hover:border-[#0284C7] text-slate-900 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer"
                >
                  Politique d’annulation, remboursement &amp; modification
                </button>
              </div>

              <PcsRibCard
                account={boot.settings.pcsBankAccount}
                showSteps
                onOpenAdminSettings={() => {
                  setAdminInitialTab('settings');
                  setView('admin');
                }}
              />

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 text-xs text-slate-700">
                {/* 1. Réservation du logement */}
                <article className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">1. Réservation du logement</h3>
                  <p className="leading-relaxed">
                    Le client peut effectuer une demande de réservation directement sur notre plateforme en sélectionnant :
                  </p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600">
                    <li>La destination et le logement souhaités ;</li>
                    <li>Les dates d’arrivée et de départ ;</li>
                    <li>Le nombre de voyageurs ;</li>
                    <li>Les éventuelles prestations complémentaires proposées.</li>
                  </ul>
                  <p className="leading-relaxed text-slate-600 pt-1 border-t border-slate-100">
                    Le montant total du séjour est calculé en fonction du prix de location du logement, de la durée du séjour et des éventuels frais ou services complémentaires indiqués avant la validation de la réservation.
                  </p>
                </article>

                {/* 2. Moyen de paiement accepté */}
                <article className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">2. Moyen de paiement accepté</h3>
                  <p className="leading-relaxed font-semibold text-slate-900 bg-sky-50 border border-sky-200 rounded-lg p-3">
                    Le seul moyen de paiement accepté pour le règlement des réservations est le virement bancaire (PCS).
                  </p>
                  <p className="leading-relaxed text-slate-600">
                    Les coordonnées RIB du compte PCS ci-dessus et les informations nécessaires au paiement sont communiquées au client dès l’accueil et lors de la procédure de réservation.
                  </p>
                </article>

                {/* 3. Modalités de paiement */}
                <article className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">3. Modalités de paiement</h3>
                  <p className="leading-relaxed">Le règlement du séjour s’effectue en deux étapes :</p>
                  <div className="space-y-2 tabular-nums">
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                      <p className="font-semibold text-slate-900">Premier versement : acompte de 35 %</p>
                      <p className="text-slate-600 mt-0.5">
                        Un acompte correspondant à 35 % du montant total de la location est exigé pour confirmer la réservation.
                      </p>
                    </div>
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                      <p className="font-semibold text-slate-900">Deuxième versement : solde de 65 %</p>
                      <p className="text-slate-600 mt-0.5">
                        Le solde restant (65 % du montant total) doit être réglé au plus tard 15 jours avant la date prévue d’arrivée du client.
                      </p>
                    </div>
                  </div>
                  <p className="text-[11px] font-medium text-slate-700">
                    Le paiement intégral doit être effectué avant la remise des clés et la prise de possession du logement.
                  </p>
                </article>

                {/* 4. Confirmation de la réservation */}
                <article className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">4. Confirmation de la réservation</h3>
                  <p className="leading-relaxed">La réservation est considérée comme confirmée après :</p>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600">
                    <li>La réception de l’acompte de 35 % ;</li>
                    <li>La vérification et la validation du paiement ;</li>
                    <li>L’envoi d’une confirmation de réservation au client par e-mail.</li>
                  </ul>
                  <p className="leading-relaxed text-slate-600 pt-1 border-t border-slate-100">
                    Un récapitulatif de réservation est alors mis à disposition dans l’espace personnel du client.
                  </p>
                </article>

                {/* 5. Suivi du paiement */}
                <article className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 flex flex-col justify-between">
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900">5. Suivi du paiement</h3>
                    <p className="leading-relaxed">Le client peut consulter depuis son espace personnel :</p>
                    <ul className="list-disc pl-4 space-y-1 text-slate-600">
                      <li>Le montant total de sa réservation ;</li>
                      <li>Le montant de l’acompte versé ;</li>
                      <li>Le solde restant à payer ;</li>
                      <li>La date limite de règlement du solde ;</li>
                      <li>Le statut de son paiement.</li>
                    </ul>
                    <p className="leading-relaxed text-slate-600">
                      Une notification peut être envoyée avant la date limite de paiement afin de rappeler au client le règlement du solde.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setView('traveler')}
                    className="w-full py-2 px-3 bg-[#0F172A] hover:bg-[#0284C7] text-white font-semibold rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    Accéder au suivi dans l’espace personnel
                  </button>
                </article>

                {/* 6. Conditions obligatoires */}
                <article className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 flex flex-col justify-between">
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-semibold text-slate-900">6. Conditions obligatoires</h3>
                    <p className="leading-relaxed text-slate-700">
                      Le respect des modalités de paiement indiquées ci-dessus est obligatoire pour finaliser et maintenir la réservation.
                    </p>
                    <p className="leading-relaxed text-slate-600">
                      Toute réservation reste soumise à la vérification effective des paiements et à la disponibilité du logement.
                    </p>
                    <p className="leading-relaxed text-slate-600">
                      Les conditions d’annulation, de remboursement et de modification sont précisées dans une politique distincte, accessible avant la validation définitive de la réservation.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLegalModal('cancellation')}
                    className="w-full py-2 px-3 border border-slate-300 hover:border-[#0284C7] text-slate-900 font-semibold rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    Lire la politique d’annulation
                  </button>
                </article>
              </div>
            </section>

            {/* SECTION 4: REVIEWS & NEWSLETTER */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-14 space-y-10">
              <div className="space-y-4">
                <h2 className="text-2xl font-semibold text-slate-900">Avis vérifiés de nos voyageurs</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {boot.reviews.slice(0, 3).map((rev) => (
                    <div key={rev.id} className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-900">{rev.authorName}</span>
                        <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          {rev.overallRating.toFixed(2)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Newsletter */}
              <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
                <div>
                  <h3 className="text-lg font-semibold text-slate-900">Recevez nos offres saisonnières &amp; nouvelles villas</h3>
                  <p className="text-xs text-slate-600 mt-1">
                    Sélections exclusives à Saint-François, en Provence et sur la Costa Brava.
                  </p>
                </div>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await apiRequest('/api/newsletter', {
                      method: 'POST',
                      body: JSON.stringify({ email: newsletterEmail, language }),
                    });
                    setNewsletterOk(true);
                    setNewsletterEmail('');
                  }}
                  className="flex w-full md:w-auto gap-2"
                >
                  <input
                    type="email"
                    required
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    placeholder="votre@email.fr"
                    className="flex-1 md:w-64 px-3 py-2 text-sm border border-slate-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    className="px-4 py-2 bg-[#0284C7] text-white text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    {newsletterOk ? 'Inscrit' : 'S’inscrire'}
                  </button>
                </form>
              </div>
            </section>
          </div>
        )}

        {/* CATALOG VIEW WITH ADVANCED FILTERS & RADIUS SEARCH */}
        {view === 'catalog' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900">Catalogue des locations</h1>
                <p className="text-xs text-slate-600 mt-1 tabular-nums">
                  {catalogResults.length} hébergement(s) trouvé(s)
                </p>
              </div>
              <div className="flex items-center gap-3">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                  className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-lg"
                >
                  <option value="relevance">Trier : Pertinence</option>
                  <option value="price_asc">Prix croissant</option>
                  <option value="price_desc">Prix décroissant</option>
                  <option value="rating">Meilleures évaluations</option>
                  <option value="newest">Nouveautés</option>
                </select>
                <button
                  type="button"
                  onClick={() => setShowCatalogMap((v) => !v)}
                  className="px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <MapIcon className="w-3.5 h-3.5 text-[#0284C7]" />
                  {showCatalogMap ? 'Masquer la carte' : 'Afficher la carte'}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Filters Sidebar */}
              <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-5 space-y-5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-slate-900 flex items-center gap-1.5">
                    <SlidersHorizontal className="w-4 h-4 text-[#0284C7]" />
                    Filtres avancés
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setFilterCountry('');
                      setFilterRegion('');
                      setFilterCity('');
                      setFilterRadiusKm(0);
                      setFilterType('');
                      setFilterMinPrice(0);
                      setFilterMaxPrice(1000);
                      setFilterMinBedrooms(0);
                      setFilterMinBathrooms(0);
                      setFilterMaxBeachM(0);
                      setFilterMaxCenterM(0);
                      setFilterAmenities([]);
                    }}
                    className="text-[#0284C7] hover:underline cursor-pointer"
                  >
                    Réinitialiser
                  </button>
                </div>

                {/* Geo Cascade + Radius */}
                <div className="space-y-2.5">
                  <label className="block font-semibold text-slate-700">Pays</label>
                  <select
                    value={filterCountry}
                    onChange={(e) => {
                      setFilterCountry(e.target.value);
                      setFilterRegion('');
                      setFilterCity('');
                    }}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Tous les pays</option>
                    {boot.countries.map((c) => (
                      <option key={c.id} value={c.slug}>{c.nameFr}</option>
                    ))}
                  </select>

                  <label className="block font-semibold text-slate-700">Région</label>
                  <select
                    value={filterRegion}
                    onChange={(e) => {
                      setFilterRegion(e.target.value);
                      setFilterCity('');
                    }}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Toutes les régions</option>
                    {boot.regions
                      .filter((r) => !filterCountry || boot.countries.find((c) => c.slug === filterCountry)?.id === r.countryId)
                      .map((r) => (
                        <option key={r.id} value={r.slug}>{r.nameFr}</option>
                      ))}
                  </select>

                  <label className="block font-semibold text-slate-700">Ville / Destination</label>
                  <select
                    value={filterCity}
                    onChange={(e) => setFilterCity(e.target.value)}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Toutes les villes</option>
                    {boot.cities
                      .filter((c) => !filterRegion || boot.regions.find((r) => r.slug === filterRegion)?.id === c.regionId)
                      .map((c) => (
                        <option key={c.id} value={c.slug}>{c.nameFr}</option>
                      ))}
                  </select>

                  {filterCity && (
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Rayon géographique</label>
                      <select
                        value={filterRadiusKm}
                        onChange={(e) => setFilterRadiusKm(Number(e.target.value))}
                        className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                      >
                        <option value={0}>Ville uniquement</option>
                        <option value={3}>Dans un rayon de 3 km</option>
                        <option value={7}>Dans un rayon de 7 km</option>
                        <option value={15}>Dans un rayon de 15 km</option>
                        <option value={30}>Dans un rayon de 30 km</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* Type & Budget */}
                <div className="space-y-2.5 pt-3 border-t border-slate-100">
                  <label className="block font-semibold text-slate-700">Type de logement</label>
                  <select
                    value={filterType}
                    onChange={(e) => setFilterType(e.target.value as PropertyType | '')}
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Tous types</option>
                    {Object.entries(PROPERTY_TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-600 mb-1">Prix min (€)</label>
                      <input type="number" value={filterMinPrice} onChange={(e) => setFilterMinPrice(Number(e.target.value))} className="w-full px-2 py-1.5 border border-slate-300 rounded-lg tabular-nums" />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">Prix max (€)</label>
                      <input type="number" value={filterMaxPrice} onChange={(e) => setFilterMaxPrice(Number(e.target.value))} className="w-full px-2 py-1.5 border border-slate-300 rounded-lg tabular-nums" />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-600 mb-1">Chambres min.</label>
                      <input type="number" min={0} value={filterMinBedrooms} onChange={(e) => setFilterMinBedrooms(Number(e.target.value))} className="w-full px-2 py-1.5 border border-slate-300 rounded-lg tabular-nums" />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">Sdb min.</label>
                      <input type="number" min={0} value={filterMinBathrooms} onChange={(e) => setFilterMinBathrooms(Number(e.target.value))} className="w-full px-2 py-1.5 border border-slate-300 rounded-lg tabular-nums" />
                    </div>
                  </div>

                  <div>
                    <label className="block text-slate-600 mb-1">Distance plage max.</label>
                    <select value={filterMaxBeachM} onChange={(e) => setFilterMaxBeachM(Number(e.target.value))} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white">
                      <option value={0}>Indifférent</option>
                      <option value={250}>Moins de 250 m</option>
                      <option value={500}>Moins de 500 m</option>
                      <option value={1500}>Moins de 1,5 km</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-600 mb-1">Proximité centre-ville</label>
                    <select value={filterMaxCenterM} onChange={(e) => setFilterMaxCenterM(Number(e.target.value))} className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white">
                      <option value={0}>Indifférent</option>
                      <option value={500}>Moins de 500 m</option>
                      <option value={2000}>Moins de 2 km</option>
                    </select>
                  </div>
                </div>

                {/* All 14 Amenities */}
                <div className="space-y-2 pt-3 border-t border-slate-100">
                  <p className="font-semibold text-slate-700">Équipements</p>
                  <div className="space-y-1.5 max-h-60 overflow-y-auto">
                    {(Object.keys(AMENITY_LABELS) as AmenityCode[]).map((code) => (
                      <label key={code} className="flex items-center gap-2 text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={filterAmenities.includes(code)}
                          onChange={(e) => {
                            setFilterAmenities((prev) =>
                              e.target.checked ? [...prev, code] : prev.filter((x) => x !== code)
                            );
                          }}
                        />
                        <span>{AMENITY_LABELS[code]}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </aside>

              {/* Results + Map */}
              <div className="lg:col-span-9 space-y-6">
                {showCatalogMap && activeAnchorCity && (
                  <InteractiveGeoMap
                    properties={catalogResults}
                    centerLat={activeAnchorCity.latitude}
                    centerLng={activeAnchorCity.longitude}
                    centerLabel={activeAnchorCity.nameFr}
                    radiusKm={filterCity ? filterRadiusKm : 0}
                    currency={currency}
                    rates={rates}
                    onSelectProperty={navigateToProperty}
                    heightClass="h-[320px]"
                  />
                )}

                {catalogResults.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
                    <p className="text-sm font-semibold text-slate-900">Aucun logement ne correspond à vos filtres.</p>
                    <p className="text-xs text-slate-500 mt-1">Essayez d’élargir le rayon géographique ou de retirer certains équipements.</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                    {catalogResults.map((prop) => (
                      <PropertyCard
                        key={prop.id}
                        property={prop}
                        currency={currency}
                        rates={rates}
                        isFavorite={user?.favorites.includes(prop.id)}
                        onToggleFavorite={handleToggleFavorite}
                        onSelect={navigateToProperty}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {view === 'destination' && activeDestination && (
          <DestinationPage
            destination={activeDestination}
            allDestinations={boot.destinations}
            countries={boot.countries}
            regions={boot.regions}
            cities={boot.cities}
            properties={boot.properties}
            currency={currency}
            rates={rates}
            favorites={user?.favorites || []}
            onToggleFavorite={handleToggleFavorite}
            onSelectProperty={navigateToProperty}
            onNavigateDestination={navigateToDestination}
            onBackHome={navigateHome}
          />
        )}

        {view === 'property' && activeProperty && (
          <PropertyDetailAndBooking
            property={activeProperty}
            currency={currency}
            rates={rates}
            paymentMethods={boot.paymentMethods}
            touristServices={boot.touristServices}
            whatsappNumber={boot.settings.whatsappNumber}
            depositPct={boot.settings.defaultDepositPct}
            pcsBankAccount={boot.settings.pcsBankAccount}
            user={user}
            initialCheckIn={checkIn}
            initialCheckOut={checkOut}
            initialAdults={adults}
            initialChildren={children}
            onBack={() => {
              setView(previousView);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onBookingCompleted={() => fetchBootstrap().catch(() => {})}
            onOpenAuth={() => setShowAuthModal(true)}
            onOpenCancellationPolicy={() => setLegalModal('cancellation')}
            onOpenTravelerPortal={(reference, email) => {
              setGuestLookupPrefill({ reference, email });
              setView('traveler');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {view === 'services' && (
          <ServicesAndBlogPage
            services={boot.touristServices}
            blogArticles={boot.blogArticles}
            currency={currency}
            rates={rates}
            paymentMethods={boot.paymentMethods}
            whatsappNumber={boot.settings.whatsappNumber}
            user={user}
          />
        )}

        {view === 'traveler' && (
          <TravelerPortal
            user={user}
            properties={boot.properties}
            currency={currency}
            rates={rates}
            paymentMethods={boot.paymentMethods}
            pcsBankAccount={boot.settings.pcsBankAccount}
            initialLookup={guestLookupPrefill}
            onBrowseCatalog={() => {
              setView('catalog');
              window.history.pushState({}, '', '/catalogue');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onSelectProperty={navigateToProperty}
            onToggleFavorite={handleToggleFavorite}
            onUserUpdated={setUser}
            onOpenAuth={() => setShowAuthModal(true)}
          />
        )}

        {view === 'owner' && (
          <OwnerPortal
            user={user}
            cities={boot.cities}
            currency={currency}
            rates={rates}
            onOpenAuth={() => setShowAuthModal(true)}
            onDemoOwnerLogin={handleDemoOwnerLogin}
            onRefreshBootstrap={() => fetchBootstrap().catch(() => {})}
          />
        )}

        {view === 'admin' && (
          <AdminPortal
            user={user}
            currency={currency}
            rates={rates}
            initialTab={adminInitialTab}
            onUserAuthenticated={setUser}
            onRefreshBootstrap={() => fetchBootstrap().catch(() => {})}
          />
        )}
      </main>

      {/* COMPLETE FOOTER */}
      <footer className="bg-white border-t border-slate-200 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-2 md:grid-cols-4 gap-8 text-xs">
          <div className="col-span-2 md:col-span-1 space-y-2">
            <p className="font-editorial text-base font-bold text-slate-900">SoleaVacances</p>
            <p className="text-slate-500 leading-relaxed">
              Plateforme indépendante de locations de vacances, réservations sécurisées et services touristiques.
            </p>
            {user && (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-1.5 text-slate-600 hover:text-rose-700 pt-2 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Se déconnecter ({user.email})
              </button>
            )}
          </div>

          <div className="space-y-2">
            <p className="font-semibold text-slate-900">Destinations France &amp; Outre-mer</p>
            <ul className="space-y-1.5 text-slate-600">
              <li><button type="button" onClick={() => navigateToDestinationSlug('saint-francois')} className="hover:text-[#0284C7] cursor-pointer">Saint-François (Guadeloupe)</button></li>
              <li><button type="button" onClick={() => navigateToDestinationSlug('guadeloupe')} className="hover:text-[#0284C7] cursor-pointer">Guadeloupe</button></li>
              <li><button type="button" onClick={() => navigateToDestinationSlug('martinique')} className="hover:text-[#0284C7] cursor-pointer">Martinique</button></li>
              <li><button type="button" onClick={() => navigateToDestinationSlug('provence-alpes-cote-d-azur')} className="hover:text-[#0284C7] cursor-pointer">Provence-Alpes-Côte d&apos;Azur</button></li>
              <li><button type="button" onClick={() => navigateToDestinationSlug('corse')} className="hover:text-[#0284C7] cursor-pointer">Corse</button></li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="font-semibold text-slate-900">Europe &amp; Méditerranée</p>
            <ul className="space-y-1.5 text-slate-600">
              <li><button type="button" onClick={() => navigateToDestinationSlug('costa-brava')} className="hover:text-[#0284C7] cursor-pointer">Costa Brava</button></li>
              <li><button type="button" onClick={() => navigateToDestinationSlug('costa-blanca')} className="hover:text-[#0284C7] cursor-pointer">Costa Blanca</button></li>
              <li><button type="button" onClick={() => navigateToDestinationSlug('andalousie')} className="hover:text-[#0284C7] cursor-pointer">Andalousie</button></li>
              <li><button type="button" onClick={() => navigateToDestinationSlug('italie')} className="hover:text-[#0284C7] cursor-pointer">Italie</button></li>
              <li><button type="button" onClick={() => navigateToDestinationSlug('portugal')} className="hover:text-[#0284C7] cursor-pointer">Portugal</button></li>
            </ul>
          </div>

          <div className="space-y-2">
            <p className="font-semibold text-slate-900">Conformité &amp; Espaces</p>
            <ul className="space-y-1.5 text-slate-600">
              <li><button type="button" onClick={() => setView('owner')} className="hover:text-[#0284C7] cursor-pointer">Publier un logement</button></li>
              <li><button type="button" onClick={() => setView('traveler')} className="hover:text-[#0284C7] cursor-pointer">Suivi de réservation</button></li>
              <li><button type="button" onClick={() => setLegalModal('cgu')} className="hover:text-[#0284C7] cursor-pointer">Conditions générales</button></li>
              <li><button type="button" onClick={() => setLegalModal('cancellation')} className="hover:text-[#0284C7] cursor-pointer">Politique d’annulation &amp; modification</button></li>
              <li><button type="button" onClick={() => setLegalModal('privacy')} className="hover:text-[#0284C7] cursor-pointer">Politique de confidentialité</button></li>
              <li className="pt-1">
                <a
                  href={`mailto:${boot.settings.contactEmail || 'solearesvationa@gmail.com'}`}
                  className="inline-flex items-center gap-1.5 font-semibold text-[#0284C7] hover:underline"
                >
                  <Mail className="w-3.5 h-3.5 shrink-0" />
                  {boot.settings.contactEmail || 'solearesvationa@gmail.com'}
                </a>
              </li>
              {(() => {
                const footerWaUrl = buildWhatsAppUrl(
                  boot.settings.whatsappNumber,
                  'Bonjour SoleaVacances, je souhaite des informations pour réserver un séjour.'
                );
                if (!footerWaUrl) return null;
                return (
                  <li className="pt-1">
                    <a
                      href={footerWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 hover:text-emerald-800"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      WhatsApp ({boot.settings.whatsappNumber})
                    </a>
                  </li>
                );
              })()}
            </ul>
          </div>
        </div>
        <div className="border-t border-slate-100 py-4 px-4 text-center text-[11px] text-slate-500">
          © 2026 SoleaVacances · Tous droits réservés · Paiements sécurisés PCS &amp; conformité RGPD
        </div>
      </footer>

      {/* AUTH MODAL */}
      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onAuthenticated={(u) => setUser(u)}
        />
      )}

      {/* LEGAL MODAL */}
      {legalModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 space-y-3 text-xs text-slate-700">
            <div className="flex justify-between items-center border-b border-slate-100 pb-2">
              <h3 className="text-base font-semibold text-slate-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#0284C7]" />
                {legalModal === 'cgu'
                  ? 'Conditions Générales d’Utilisation'
                  : legalModal === 'cancellation'
                  ? 'Politique d’annulation, remboursement et modification'
                  : 'Politique de Confidentialité'}
              </h3>
              <button type="button" onClick={() => setLegalModal(null)} className="text-slate-500 cursor-pointer">Fermer</button>
            </div>
            {legalModal === 'cgu' ? (
              <p className="leading-relaxed">
                SoleaVacances met en relation des propriétaires, agences immobilières et voyageurs. Chaque réservation est protégée contre les doubles réservations par contrôle serveur et réglée par PCS (acompte de 35 % à la réservation puis solde de 65 % au plus tard 15 jours avant l’arrivée).
              </p>
            ) : legalModal === 'cancellation' ? (
              <div className="space-y-2 leading-relaxed">
                <p>
                  <span className="font-semibold text-slate-900">Annulation &amp; Remboursement :</span> Toute demande d’annulation doit être effectuée depuis votre espace personnel avant l’échéance du solde (15 jours avant l’arrivée). Selon la politique du logement (flexible, modérée ou stricte), les remboursements sont calculés sur les sommes effectivement vérifiées et encaissées via PCS.
                </p>
                <p>
                  <span className="font-semibold text-slate-900">Modification de séjour :</span> Les modifications de dates ou du nombre de voyageurs restent soumises à la disponibilité réelle du logement et à l’ajustement tarifaire éventuel avant le paiement intégral.
                </p>
                <p>
                  <span className="font-semibold text-slate-900">Défaut de paiement du solde :</span> À défaut de règlement des 65 % restants au plus tard 15 jours avant l’arrivée, la réservation ne pourra être maintenue et la remise des clés ne pourra avoir lieu.
                </p>
              </div>
            ) : (
              <p className="leading-relaxed">
                Les données personnelles collectées servent uniquement au traitement des réservations, à la facturation et à la messagerie entre voyageurs et propriétaires. Aucune donnée complète de paiement n’est conservée sur les serveurs de la plateforme.
              </p>
            )}
          </div>
        </div>
      )}
      {/* FLOATING WHATSAPP ASSISTANT (HOMEPAGE & ALL VIEWS) */}
      <WhatsAppAssistant
        whatsappNumber={
          view === 'property' && activeProperty
            ? activeProperty.ownerWhatsapp || boot.settings.whatsappNumber
            : boot.settings.whatsappNumber
        }
        contactEmail={boot.settings.contactEmail || 'solearesvationa@gmail.com'}
        contextTitle={
          view === 'property' && activeProperty
            ? `${activeProperty.title} (${activeProperty.cityName})`
            : view === 'destination' && activeDestination
            ? activeDestination.titleFr
            : undefined
        }
        isAdmin={Boolean(
          user &&
            user.roles.some((r) =>
              ['super_admin', 'admin', 'manager'].includes(r)
            )
        )}
        onOpenAdminSettings={() => {
          setAdminInitialTab('settings');
          setView('admin');
        }}
      />
    </div>
  );
}
