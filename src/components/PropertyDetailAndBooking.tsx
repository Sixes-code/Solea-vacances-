import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  CreditCard,
  MapPin,
  MessageCircle,
  MessageSquare,
  ShieldCheck,
  Star,
  Video,
} from 'lucide-react';
import type {
  Booking,
  CurrencyCode,
  PaymentMethodConfig,
  PaymentProviderCode,
  PaymentRecord,
  PcsBankAccount,
  PricingRule,
  Property,
  PublicUser,
  Review,
  TouristService,
} from '../types/domain.ts';
import { apiRequest } from '../lib/api.ts';
import {
  AMENITY_LABELS,
  BOOKING_STATUS_LABELS,
  formatMoney,
  PROPERTY_TYPE_LABELS,
} from '../lib/i18n.ts';
import { buildWhatsAppUrl } from '../lib/whatsapp.ts';
import { InteractiveGeoMap } from './InteractiveGeoMap.tsx';
import { PcsRibCard } from './PcsRibCard.tsx';

interface PropertyDetailProps {
  property: Property;
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  paymentMethods: PaymentMethodConfig[];
  touristServices?: TouristService[];
  whatsappNumber?: string;
  depositPct?: number;
  pcsBankAccount?: PcsBankAccount;
  user: PublicUser | null;
  initialCheckIn: string;
  initialCheckOut: string;
  initialAdults: number;
  initialChildren: number;
  onBack: () => void;
  onBookingCompleted?: () => void;
  onOpenAuth: () => void;
  onOpenCancellationPolicy?: () => void;
  onOpenTravelerPortal?: (referenceCode: string, email: string) => void;
}

interface AvailabilityRange {
  start: string;
  end: string;
  type: 'booked' | 'blocked';
  label: string;
}

const CALENDAR_MONTHS = [
  { id: '2026-12', label: 'Déc. 2026' },
  { id: '2027-01', label: 'Jan. 2027' },
  { id: '2027-02', label: 'Fév. 2027' },
  { id: '2027-03', label: 'Mar. 2027' },
];

export const PropertyDetailAndBooking: React.FC<PropertyDetailProps> = ({
  property,
  currency,
  rates,
  paymentMethods,
  touristServices = [],
  whatsappNumber,
  depositPct = 35,
  pcsBankAccount,
  user,
  initialCheckIn,
  initialCheckOut,
  initialAdults,
  initialChildren,
  onBack,
  onBookingCompleted,
  onOpenAuth,
  onOpenCancellationPolicy,
  onOpenTravelerPortal,
}) => {
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [showVideo, setShowVideo] = useState(false);

  const [unavailable, setUnavailable] = useState<AvailabilityRange[]>([]);
  const [pricingRules, setPricingRules] = useState<PricingRule[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);

  // Booking workflow states
  const [checkIn, setCheckIn] = useState(initialCheckIn || '2026-12-10');
  const [checkOut, setCheckOut] = useState(initialCheckOut || '2026-12-15');
  const [adults, setAdults] = useState(Math.min(initialAdults || 2, property.maxGuests));
  const [children, setChildren] = useState(Math.max(0, Math.min(initialChildren || 0, property.maxGuests - 1)));
  const [selectedServiceIds, setSelectedServiceIds] = useState<string[]>([]);
  const [couponCode, setCouponCode] = useState('');
  const [paymentOption, setPaymentOption] = useState<'full' | 'deposit'>('deposit');

  const [quoteData, setQuoteData] = useState<{
    available: boolean;
    quote: {
      nights: number;
      nightlySubtotalEur: number;
      cleaningFeeEur: number;
      touristTaxEur: number;
      serviceFeeEur: number;
      servicesSubtotalEur?: number;
      discountEur: number;
      appliedCoupon?: string;
      totalEur: number;
      depositDueEur: number;
    };
  } | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);

  // Step 2 & 3 checkout
  const [step, setStep] = useState<'configure' | 'guest_info' | 'payment' | 'confirmed'>('configure');
  const [guestFirstName, setGuestFirstName] = useState(user?.firstName || '');
  const [guestLastName, setGuestLastName] = useState(user?.lastName || '');
  const [guestEmail, setGuestEmail] = useState(user?.email || '');
  const [guestPhone, setGuestPhone] = useState(user?.phone || '');
  const [specialRequests, setSpecialRequests] = useState('');
  const [selectedProvider, setSelectedProvider] = useState<PaymentProviderCode>(
    paymentMethods[0]?.code || 'pcs'
  );

  const [createdBooking, setCreatedBooking] = useState<Booking | null>(null);
  const [initiatedPayment, setInitiatedPayment] = useState<PaymentRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Contact owner
  const [msgText, setMsgText] = useState('');
  const [msgSent, setMsgSent] = useState(false);

  // Calendar visual month starting at current month (2026-12)
  const [calMonth, setCalMonth] = useState('2026-12');
  const [pickingCheckout, setPickingCheckout] = useState(false);
  const [calendarHint, setCalendarHint] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setGuestFirstName((prev) => prev || user.firstName);
      setGuestLastName((prev) => prev || user.lastName);
      setGuestEmail((prev) => prev || user.email);
      if (user.phone) setGuestPhone((prev) => prev || user.phone || '');
    }
  }, [user]);

  useEffect(() => {
    setSelectedServiceIds([]);
    setStep('configure');
    setCreatedBooking(null);
    setInitiatedPayment(null);
    apiRequest<{
      unavailableRanges: AvailabilityRange[];
      pricingRules: PricingRule[];
      reviews: Review[];
    }>(`/api/properties/${property.id}/availability`)
      .then((res) => {
        setUnavailable(res.unavailableRanges);
        setPricingRules(res.pricingRules);
        setReviews(res.reviews);
      })
      .catch(() => {});
  }, [property.id]);

  useEffect(() => {
    if (!checkIn || !checkOut || checkOut <= checkIn) {
      setQuoteData(null);
      return;
    }
    setQuoteError(null);
    apiRequest<{
      available: boolean;
      quote: {
        nights: number;
        nightlySubtotalEur: number;
        cleaningFeeEur: number;
        touristTaxEur: number;
        serviceFeeEur: number;
        servicesSubtotalEur?: number;
        discountEur: number;
        appliedCoupon?: string;
        totalEur: number;
        depositDueEur: number;
      };
    }>('/api/bookings/quote', {
      method: 'POST',
      body: JSON.stringify({
        propertyId: property.id,
        checkIn,
        checkOut,
        couponCode,
        currency,
        selectedServiceIds,
      }),
    })
      .then((res) => setQuoteData(res))
      .catch((err) => setQuoteError(err.message));
  }, [property.id, checkIn, checkOut, couponCode, currency, selectedServiceIds]);

  const relevantServices = useMemo(() => {
    const destMatched = touristServices.filter(
      (s) => s.destinationId === property.destinationId || property.countryId === 'country-fr' && s.destinationId === 'dest-saint-francois' && property.regionId === 'reg-guadeloupe'
    );
    return destMatched.length > 0 ? destMatched : touristServices.slice(0, 3);
  }, [touristServices, property]);

  const calendarGrid = useMemo(() => {
    const [yearStr, monthStr] = calMonth.split('-');
    const year = Number(yearStr);
    const month = Number(monthStr);
    const daysInMonth = new Date(year, month, 0).getDate();
    // JS getDay(): 0=Sun..6=Sat -> Monday-first offset: 0=Mon..6=Sun
    const firstDayJs = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    const leadingEmpty = (firstDayJs + 6) % 7;

    const days: { date: string; day: number; status: 'free' | 'booked' | 'blocked' | 'selected' }[] = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${calMonth}-${String(d).padStart(2, '0')}`;
      const match = unavailable.find((r) => iso >= r.start && iso < r.end);
      let status: 'free' | 'booked' | 'blocked' | 'selected' = match ? match.type : 'free';
      if (status === 'free' && checkIn && ((checkOut && iso >= checkIn && iso < checkOut) || (!checkOut && iso === checkIn))) {
        status = 'selected';
      }
      days.push({ date: iso, day: d, status });
    }
    return { leadingEmpty, days };
  }, [calMonth, unavailable, checkIn, checkOut]);

  const handleCalendarDayClick = (iso: string, status: 'free' | 'booked' | 'blocked' | 'selected') => {
    if (status === 'booked' || status === 'blocked') {
      setCalendarHint('Cette date est déjà réservée ou bloquée.');
      return;
    }
    setCalendarHint(null);
    if (!pickingCheckout || !checkIn || iso <= checkIn) {
      setCheckIn(iso);
      // Automatically propose +3 nights if free, otherwise wait for checkout click
      const nextMs = Date.parse(`${iso}T00:00:00Z`) + 3 * 86400000;
      const defaultOut = new Date(nextMs).toISOString().slice(0, 10);
      const overlaps = unavailable.some((r) => iso < r.end && defaultOut > r.start);
      if (!overlaps) {
        setCheckOut(defaultOut);
      } else {
        setCheckOut('');
      }
      setPickingCheckout(true);
      setStep('configure');
    } else {
      const overlaps = unavailable.some((r) => checkIn < r.end && iso > r.start);
      if (overlaps) {
        setCalendarHint('La période sélectionnée contient des nuits indisponibles. Choisissez une date de départ plus proche.');
        return;
      }
      setCheckOut(iso);
      setPickingCheckout(false);
      setStep('configure');
    }
  };

  const compatibleMethods = useMemo(
    () => paymentMethods.filter((m) => m.enabled && m.supportedCurrencies.includes(currency)),
    [paymentMethods, currency]
  );

  useEffect(() => {
    if (compatibleMethods.length > 0 && !compatibleMethods.some((m) => m.code === selectedProvider)) {
      setSelectedProvider(compatibleMethods[0].code);
    }
  }, [compatibleMethods, selectedProvider]);

  const handleCreateBookingAndInitiatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ booking: Booking }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          propertyId: property.id,
          checkIn,
          checkOut,
          adults,
          children,
          guestFirstName,
          guestLastName,
          guestEmail,
          guestPhone,
          couponCode,
          specialRequests,
          currency,
          paymentOption,
          selectedServiceIds,
        }),
      });
      setCreatedBooking(res.booking);

      const payRes = await apiRequest<{ payment: PaymentRecord; requiresAdminValidation: boolean }>(
        '/api/payments/initiate',
        {
          method: 'POST',
          body: JSON.stringify({
            bookingId: res.booking.id,
            provider: selectedProvider,
            paymentStage: paymentOption === 'deposit' ? 'deposit' : 'full',
            currency,
          }),
        }
      );
      setInitiatedPayment(payRes.payment);
      setStep('payment');
      onBookingCompleted?.();
    } catch (err: unknown) {
      setCheckoutError(err instanceof Error ? err.message : 'Erreur lors de la réservation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleServerWebhookVerify = async () => {
    if (!initiatedPayment) return;
    setSubmitting(true);
    setCheckoutError(null);
    try {
      const res = await apiRequest<{ payment: PaymentRecord; booking: Booking }>(
        '/api/payments/verify-webhook',
        {
          method: 'POST',
          body: JSON.stringify({
            paymentId: initiatedPayment.id,
            externalTxRef: initiatedPayment.externalTxRef,
          }),
        }
      );
      setInitiatedPayment(res.payment);
      setCreatedBooking(res.booking);
      setStep('confirmed');
      onBookingCompleted?.();
    } catch (err: unknown) {
      setCheckoutError(err instanceof Error ? err.message : 'Vérification impossible.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onOpenAuth();
      return;
    }
    if (!msgText.trim()) return;
    await apiRequest('/api/conversations', {
      method: 'POST',
      body: JSON.stringify({
        propertyId: property.id,
        subject: `Demande d'information — ${property.title}`,
        body: msgText,
      }),
    });
    setMsgText('');
    setMsgSent(true);
  };

  const stepIndex = step === 'configure' ? 1 : step === 'guest_info' ? 2 : 3;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      {/* Top breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour aux résultats
        </button>
        <div className="text-xs text-slate-500">
          {property.countryName} · {property.regionName} · {property.cityName}
          {property.neighborhoodName ? ` · ${property.neighborhoodName}` : ''}
        </div>
      </div>

      {/* Title & Key Stats */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-[#0284C7]">
          {PROPERTY_TYPE_LABELS[property.propertyType]} · {property.ownerVerified ? 'Propriétaire vérifié' : 'Partenaire'}
        </p>
        <h1 className="text-2xl sm:text-4xl font-semibold text-slate-900 leading-tight">{property.title}</h1>
        <div className="flex flex-wrap items-center gap-3 text-sm text-slate-600 tabular-nums">
          <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
            <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
            {property.averageRating > 0 ? property.averageRating.toFixed(2) : 'Nouveau'} ({property.reviewCount} avis)
          </span>
          <span>·</span>
          <span>{property.addressZone}</span>
          <span>·</span>
          <span>{property.maxGuests} voyageurs · {property.bedrooms} chambres · {property.beds} lits · {property.bathrooms} sdb</span>
        </div>
      </div>

      {/* Main 2-column layout: Left Gallery & Details / Right Sticky Booking Engine */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 space-y-8">
          {/* Photo Gallery + Video Toggle */}
          <div className="space-y-3">
            <div className="relative aspect-[16/10] rounded-xl overflow-hidden bg-slate-100 border border-slate-200">
              {showVideo && property.videoUrl ? (
                <iframe
                  src={property.videoUrl}
                  title={property.title}
                  className="w-full h-full"
                  allowFullScreen
                />
              ) : (
                <img
                  src={property.photos[activePhotoIdx] || property.photos[0]}
                  alt={property.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              )}
              {property.videoUrl && (
                <button
                  type="button"
                  onClick={() => setShowVideo((v) => !v)}
                  className="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-slate-900/85 text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-900"
                >
                  <Video className="w-3.5 h-3.5" />
                  {showVideo ? 'Voir les photos' : 'Visite vidéo'}
                </button>
              )}
            </div>

            {property.photos.length > 1 && (
              <div className="grid grid-cols-4 gap-3">
                {property.photos.map((photo, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      setShowVideo(false);
                      setActivePhotoIdx(idx);
                    }}
                    className={`aspect-[4/3] rounded-lg overflow-hidden border-2 cursor-pointer ${
                      !showVideo && activePhotoIdx === idx ? 'border-[#0284C7]' : 'border-transparent opacity-80 hover:opacity-100'
                    }`}
                  >
                    <img src={photo} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Description */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-xl font-semibold text-slate-900">Présentation du logement</h2>
            <p className="text-sm text-slate-700 leading-relaxed">{property.description}</p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4 border-t border-slate-100 text-xs">
              <div>
                <p className="text-slate-500">Capacité</p>
                <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">{property.maxGuests} personnes</p>
              </div>
              <div>
                <p className="text-slate-500">Chambres / Lits</p>
                <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">{property.bedrooms} ch. · {property.beds} lits</p>
              </div>
              <div>
                <p className="text-slate-500">Plage</p>
                <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">{property.distanceBeachM} m</p>
              </div>
              <div>
                <p className="text-slate-500">Centre-ville</p>
                <p className="font-semibold text-slate-900 mt-0.5 tabular-nums">{property.distanceCenterM} m</p>
              </div>
            </div>
          </section>

          {/* Équipements & Services inclus */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <h2 className="text-xl font-semibold text-slate-900">Équipements &amp; Services inclus</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {property.amenities.map((a) => (
                <div key={a} className="flex items-center gap-2 text-sm text-slate-700">
                  <Check className="w-4 h-4 text-[#0284C7] shrink-0" />
                  <span>{AMENITY_LABELS[a]}</span>
                </div>
              ))}
            </div>
            {property.servicesIncluded.length > 0 && (
              <div className="pt-4 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-500 mb-2">Services inclus dans la location</p>
                <ul className="space-y-1.5 text-sm text-slate-700">
                  {property.servicesIncluded.map((srv, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>{srv}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Interactive Clickable Availability Calendar */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-[#0284C7]" />
                  Calendrier des disponibilités
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {pickingCheckout
                    ? 'Cliquez maintenant sur votre date de départ.'
                    : 'Cliquez sur une date libre pour choisir votre arrivée.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {CALENDAR_MONTHS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setCalMonth(m.id)}
                    className={`px-3 py-1 text-xs font-medium rounded-lg border cursor-pointer tabular-nums ${
                      calMonth === m.id ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold text-slate-500">
              {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((wd) => (
                <div key={wd} className="py-1">{wd}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center">
              {Array.from({ length: calendarGrid.leadingEmpty }).map((_, idx) => (
                <div key={`empty-${idx}`} />
              ))}
              {calendarGrid.days.map((d) => (
                <button
                  key={d.date}
                  type="button"
                  disabled={d.status === 'booked' || d.status === 'blocked'}
                  onClick={() => handleCalendarDayClick(d.date, d.status)}
                  className={`py-2 rounded-lg text-xs tabular-nums border transition-colors ${
                    d.status === 'booked'
                      ? 'bg-rose-50 text-rose-700 border-rose-200 line-through cursor-not-allowed'
                      : d.status === 'blocked'
                      ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                      : d.status === 'selected'
                      ? 'bg-[#0284C7] text-white border-[#0284C7] font-semibold cursor-pointer'
                      : 'bg-white text-slate-800 border-slate-200 hover:border-[#0284C7] hover:bg-sky-50 cursor-pointer'
                  }`}
                >
                  {d.day}
                </button>
              ))}
            </div>

            {calendarHint && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                {calendarHint}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 pt-2">
              <span>Disponible (cliquable)</span>
              <span>·</span>
              <span className="text-rose-700">Réservé / Indisponible</span>
              <span>·</span>
              <span className="text-[#0284C7] font-medium">Votre sélection</span>
            </div>

            {pricingRules.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-1.5">
                <p className="text-xs font-semibold text-slate-700">Tarifs saisonniers appliqués :</p>
                {pricingRules.map((pr) => (
                  <p key={pr.id} className="text-xs text-slate-600 tabular-nums">
                    {pr.label} ({pr.dateStart} → {pr.dateEnd}) :{' '}
                    <span className="font-semibold text-slate-900">{formatMoney(pr.nightlyRateEur, currency, rates)} / nuit</span> · Min. {pr.minNights} nuits
                  </p>
                ))}
              </div>
            )}
          </section>

          {/* Conditions, Frais, Taxes & Règles */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-xl font-semibold text-slate-900">Tarifs annexes, caution &amp; conditions</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
              <div>
                <p className="text-xs text-slate-500">Frais de ménage</p>
                <p className="font-semibold text-slate-900 tabular-nums mt-0.5">{formatMoney(property.cleaningFeeEur, currency, rates)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Taxe de séjour</p>
                <p className="font-semibold text-slate-900 tabular-nums mt-0.5">{formatMoney(property.touristTaxPerNightEur, currency, rates, true)} / nuit</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Caution</p>
                <p className="font-semibold text-slate-900 tabular-nums mt-0.5">{formatMoney(property.securityDepositEur, currency, rates)}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Annulation</p>
                <p className="font-semibold text-slate-900 capitalize mt-0.5">{property.cancellationPolicy}</p>
              </div>
            </div>
            <p className="text-xs text-slate-600 pt-3 border-t border-slate-100">{property.houseRules}</p>
          </section>

          {/* Localisation & Carte */}
          <section className="space-y-3">
            <h2 className="text-xl font-semibold text-slate-900 flex items-center gap-2">
              <MapPin className="w-5 h-5 text-[#0284C7]" />
              Localisation ({property.addressZone})
            </h2>
            <InteractiveGeoMap
              properties={[property]}
              centerLat={property.latitude}
              centerLng={property.longitude}
              centerLabel={property.cityName}
              currency={currency}
              rates={rates}
              onSelectProperty={() => {}}
              heightClass="h-[280px]"
            />
          </section>

          {/* Propriétaire & Messagerie directe */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500">
                  {property.ownerType === 'agency' ? 'Agence partenaire' : 'Propriétaire particulier'}
                </p>
                <h3 className="text-lg font-semibold text-slate-900">{property.ownerName}</h3>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                {property.ownerVerified && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                    <ShieldCheck className="w-4 h-4" />
                    Identité vérifiée
                  </span>
                )}
                {(() => {
                  const waUrl = buildWhatsAppUrl(
                    property.ownerWhatsapp || whatsappNumber,
                    `Bonjour, je souhaite des informations concernant "${property.title}" à ${property.cityName} sur SoleaVacances.`
                  );
                  if (!waUrl) return null;
                  return (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Contacter sur WhatsApp
                    </a>
                  );
                })()}
              </div>
            </div>

            <form onSubmit={handleSendMessage} className="space-y-3 pt-2 border-t border-slate-100">
              <label className="block text-xs font-medium text-slate-700">
                Poser une question au propriétaire avant de réserver
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder="Ex : Horaires d’arrivée, piscine chauffée, transfert aéroport..."
                  className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-[#0284C7]"
                />
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-slate-900 text-white rounded-lg hover:bg-[#0284C7] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Contacter
                </button>
              </div>
              {msgSent && (
                <p className="text-xs text-emerald-700">
                  Message envoyé dans votre espace messagerie. Le propriétaire vous répondra rapidement.
                </p>
              )}
            </form>
          </section>

          {/* Avis clients */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-xl font-semibold text-slate-900">Avis vérifiés des voyageurs ({reviews.length})</h2>
            {reviews.length === 0 ? (
              <p className="text-sm text-slate-500">Aucun avis publié pour le moment sur ce logement.</p>
            ) : (
              <div className="space-y-4">
                {reviews.map((rev) => (
                  <div key={rev.id} className="border-t border-slate-100 pt-4 first:border-t-0 first:pt-0">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-900">{rev.authorName}</span>
                      <span className="tabular-nums font-semibold text-slate-900 flex items-center gap-1">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        {rev.overallRating.toFixed(2)} / 5
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 tabular-nums">
                      Propreté {rev.cleanliness}/5 · Confort {rev.comfort}/5 · Emplacement {rev.location}/5 · Accueil {rev.hospitality}/5 · Qualité-prix {rev.valueForMoney}/5 · Services {rev.servicesScore}/5
                    </p>
                    <p className="text-sm text-slate-700 mt-2">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Sticky Booking & Payment Engine */}
        <aside className="lg:col-span-5 lg:sticky lg:top-20 bg-white border border-slate-200 rounded-xl p-6 space-y-5 shadow-sm">
          <div className="flex items-baseline justify-between border-b border-slate-100 pb-4">
            <div>
              <span className="text-2xl font-bold text-slate-900 tabular-nums">
                {formatMoney(property.nightlyRateEur, currency, rates)}
              </span>
              <span className="text-xs text-slate-500"> / nuit</span>
            </div>
            <span className="text-xs font-medium text-[#0284C7]">
              {property.bookingMode === 'instant' ? 'Réservation directe' : 'Validation propriétaire'}
            </span>
          </div>

          {/* 3-Step Visual Stepper */}
          <div className="grid grid-cols-3 gap-1.5 text-[11px] font-semibold">
            {[
              { idx: 1, label: '1. Séjour' },
              { idx: 2, label: '2. Coordonnées' },
              { idx: 3, label: '3. Paiement PCS' },
            ].map((s) => (
              <div
                key={s.idx}
                className={`py-1.5 px-2 rounded-md text-center truncate ${
                  stepIndex === s.idx
                    ? 'bg-[#0F172A] text-white'
                    : stepIndex > s.idx
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {s.label}
              </div>
            ))}
          </div>

          {step === 'configure' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Arrivée</label>
                  <input
                    type="date"
                    value={checkIn}
                    onChange={(e) => setCheckIn(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Départ</label>
                  <input
                    type="date"
                    value={checkOut}
                    onChange={(e) => setCheckOut(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Adultes</label>
                  <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setAdults((a) => Math.max(1, a - 1))}
                      className="px-3 py-2 text-sm bg-slate-50 hover:bg-slate-100 cursor-pointer"
                    >
                      -
                    </button>
                    <span className="flex-1 text-center text-sm font-semibold tabular-nums">{adults}</span>
                    <button
                      type="button"
                      onClick={() => setAdults((a) => Math.min(property.maxGuests - children, a + 1))}
                      className="px-3 py-2 text-sm bg-slate-50 hover:bg-slate-100 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Enfants</label>
                  <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setChildren((c) => Math.max(0, c - 1))}
                      className="px-3 py-2 text-sm bg-slate-50 hover:bg-slate-100 cursor-pointer"
                    >
                      -
                    </button>
                    <span className="flex-1 text-center text-sm font-semibold tabular-nums">{children}</span>
                    <button
                      type="button"
                      onClick={() => setChildren((c) => Math.min(property.maxGuests - adults, c + 1))}
                      className="px-3 py-2 text-sm bg-slate-50 hover:bg-slate-100 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {/* Optional Tourist Services */}
              {relevantServices.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-xs font-medium text-slate-600">Prestations complémentaires (optionnel)</p>
                  <div className="space-y-1.5">
                    {relevantServices.slice(0, 3).map((srv) => {
                      const checked = selectedServiceIds.includes(srv.id);
                      return (
                        <label
                          key={srv.id}
                          className={`flex items-center justify-between gap-2 p-2.5 rounded-lg border text-xs cursor-pointer ${
                            checked ? 'border-[#0284C7] bg-sky-50/50' : 'border-slate-200 hover:bg-slate-50'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setSelectedServiceIds((prev) =>
                                  e.target.checked ? [...prev, srv.id] : prev.filter((id) => id !== srv.id)
                                );
                              }}
                            />
                            <span className="truncate text-slate-800">{srv.nameFr}</span>
                          </span>
                          <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                            +{formatMoney(srv.priceEur, currency, rates)}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Code promo (ex : SOLEA10)</label>
                <input
                  type="text"
                  value={couponCode}
                  onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                  placeholder="Code promotionnel"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono uppercase"
                />
              </div>

              {quoteError && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">{quoteError}</p>
              )}

              {quoteData && !quoteData.available && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">
                  Ces dates chevauchent une réservation existante ou un blocage propriétaire. Choisissez d’autres dates dans le calendrier ci-contre.
                </p>
              )}

              {quoteData && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600">Séjour ({quoteData.quote.nights} nuits)</span>
                    <span className="font-medium text-slate-900 tabular-nums">
                      {formatMoney(quoteData.quote.nightlySubtotalEur, currency, rates, true)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Frais de ménage</span>
                    <span className="font-medium text-slate-900 tabular-nums">
                      {formatMoney(quoteData.quote.cleaningFeeEur, currency, rates, true)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Taxe de séjour</span>
                    <span className="font-medium text-slate-900 tabular-nums">
                      {formatMoney(quoteData.quote.touristTaxEur, currency, rates, true)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600">Frais de service</span>
                    <span className="font-medium text-slate-900 tabular-nums">
                      {formatMoney(quoteData.quote.serviceFeeEur, currency, rates, true)}
                    </span>
                  </div>
                  {(quoteData.quote.servicesSubtotalEur ?? 0) > 0 && (
                    <div className="flex justify-between">
                      <span className="text-slate-600">Prestations complémentaires</span>
                      <span className="font-medium text-slate-900 tabular-nums">
                        {formatMoney(quoteData.quote.servicesSubtotalEur!, currency, rates, true)}
                      </span>
                    </div>
                  )}
                  {quoteData.quote.discountEur > 0 && (
                    <div className="flex justify-between text-emerald-700 font-medium">
                      <span>Réduction ({quoteData.quote.appliedCoupon})</span>
                      <span className="tabular-nums">-{formatMoney(quoteData.quote.discountEur, currency, rates, true)}</span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-bold text-slate-900">
                    <span>Total TTC</span>
                    <span className="tabular-nums">{formatMoney(quoteData.quote.totalEur, currency, rates, true)}</span>
                  </div>
                </div>
              )}

              {/* Deposit vs Full selector */}
              {quoteData && quoteData.available && (
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setPaymentOption('deposit')}
                      className={`p-3 rounded-lg border text-left cursor-pointer ${
                        paymentOption === 'deposit' ? 'border-[#0284C7] bg-sky-50/70' : 'border-slate-200 bg-white'
                      }`}
                    >
                      <p className="text-xs font-semibold text-slate-900">Acompte {depositPct}%</p>
                      <p className="text-xs text-slate-600 tabular-nums mt-0.5">
                        {formatMoney(quoteData.quote.depositDueEur, currency, rates, true)} maintenant
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentOption('full')}
                      className={`p-3 rounded-lg border text-left cursor-pointer ${
                        paymentOption === 'full' ? 'border-[#0284C7] bg-sky-50/70' : 'border-slate-200 bg-white'
                      }`}
                    >
                      <p className="text-xs font-semibold text-slate-900">Paiement intégral</p>
                      <p className="text-xs text-slate-600 tabular-nums mt-0.5">
                        {formatMoney(quoteData.quote.totalEur, currency, rates, true)}
                      </p>
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed tabular-nums">
                    Moyen accepté : <span className="font-semibold text-slate-900">Virement bancaire (PCS) uniquement</span>. Solde de {100 - depositPct}% au plus tard <span className="font-semibold text-slate-900">15 jours avant l’arrivée</span>.
                  </p>
                </div>
              )}

              <button
                type="button"
                disabled={!quoteData?.available}
                onClick={() => setStep('guest_info')}
                className="w-full py-3 px-4 bg-[#0284C7] hover:bg-[#0369A1] disabled:bg-slate-300 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                Réserver ce logement →
              </button>
              <p className="text-[11px] text-center text-slate-500">
                Réservation immédiate possible avec ou sans création de compte.
              </p>
            </div>
          )}

          {step === 'guest_info' && (
            <form onSubmit={handleCreateBookingAndInitiatePayment} className="space-y-3.5">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-900">Vos coordonnées</p>
                <button
                  type="button"
                  onClick={() => setStep('configure')}
                  className="text-xs text-[#0284C7] hover:underline cursor-pointer"
                >
                  ← Modifier dates
                </button>
              </div>

              {quoteData && (
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 flex items-center justify-between text-xs tabular-nums">
                  <span className="text-slate-600">
                    {checkIn} → {checkOut} ({quoteData.quote.nights} nuits)
                  </span>
                  <span className="font-bold text-slate-900">
                    {paymentOption === 'deposit'
                      ? `Acompte ${depositPct}% : ${formatMoney(quoteData.quote.depositDueEur, currency, rates, true)}`
                      : `Total : ${formatMoney(quoteData.quote.totalEur, currency, rates, true)}`}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <input
                  required
                  value={guestFirstName}
                  onChange={(e) => setGuestFirstName(e.target.value)}
                  placeholder="Prénom"
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
                <input
                  required
                  value={guestLastName}
                  onChange={(e) => setGuestLastName(e.target.value)}
                  placeholder="Nom"
                  className="px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <input
                required
                type="email"
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
                placeholder="Adresse e-mail (pour la confirmation)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <input
                required
                type="tel"
                value={guestPhone}
                onChange={(e) => setGuestPhone(e.target.value)}
                placeholder="Téléphone (ex : +33 6 12 34 56 78)"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <textarea
                rows={2}
                value={specialRequests}
                onChange={(e) => setSpecialRequests(e.target.value)}
                placeholder="Précisions d'arrivée ou demandes particulières (optionnel)..."
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />

              <div className="space-y-2 pt-2 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-[#0284C7]" />
                  Mode de règlement ({currency})
                </p>

                {compatibleMethods.length === 1 ? (
                  <div className="p-3 rounded-lg border border-[#0284C7] bg-sky-50/50 text-xs">
                    <p className="font-semibold text-slate-900">{compatibleMethods[0].label}</p>
                    <p className="text-slate-600 mt-0.5">{compatibleMethods[0].description}</p>
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {compatibleMethods.map((m) => (
                      <label
                        key={m.code}
                        className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer text-xs ${
                          selectedProvider === m.code ? 'border-[#0284C7] bg-sky-50/50' : 'border-slate-200'
                        }`}
                      >
                        <input
                          type="radio"
                          name="provider"
                          checked={selectedProvider === m.code}
                          onChange={() => setSelectedProvider(m.code)}
                          className="mt-0.5"
                        />
                        <div>
                          <p className="font-semibold text-slate-900">{m.label}</p>
                          <p className="text-slate-500 mt-0.5">{m.description}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                )}

                {onOpenCancellationPolicy && (
                  <button
                    type="button"
                    onClick={onOpenCancellationPolicy}
                    className="text-[11px] text-[#0284C7] font-semibold hover:underline cursor-pointer"
                  >
                    Consulter la politique d’annulation, remboursement et modification →
                  </button>
                )}
              </div>

              {checkoutError && (
                <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2.5">{checkoutError}</p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 px-4 bg-[#0F172A] hover:bg-[#0284C7] text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
              >
                {submitting ? 'Enregistrement en cours...' : 'Confirmer et afficher le RIB PCS'}
              </button>
            </form>
          )}

          {step === 'payment' && createdBooking && initiatedPayment && (
            <div className="space-y-4">
              <PcsRibCard
                account={pcsBankAccount}
                referenceCode={createdBooking.referenceCode}
                amountLabel={`${initiatedPayment.amountCharged} ${initiatedPayment.currency}`}
                dueDateLabel={
                  createdBooking.balanceDueDate
                    ? `Solde de 65 % à régler avant le ${createdBooking.balanceDueDate} (15 jours avant l’arrivée)`
                    : undefined
                }
                compact
                showSteps={false}
              />

              {initiatedPayment.status === 'awaiting_verification' ? (
                <div className="space-y-2.5 text-xs text-slate-700">
                  <p className="font-medium text-slate-900">
                    Votre réservation <span className="font-mono font-bold">{createdBooking.referenceCode}</span> est enregistrée.
                  </p>
                  <p>
                    Effectuez votre virement instantané PCS avec la référence <span className="font-mono font-semibold">{createdBooking.referenceCode}</span>. Votre confirmation par e-mail est envoyée dès réception et validation.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('confirmed');
                      onBookingCompleted?.();
                    }}
                    className="w-full py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-lg font-semibold cursor-pointer"
                  >
                    J’ai noté le RIB — Voir mon récapitulatif
                  </button>
                  {onOpenTravelerPortal && (
                    <button
                      type="button"
                      onClick={() => onOpenTravelerPortal(createdBooking.referenceCode, createdBooking.guestEmail)}
                      className="w-full py-2 border border-slate-300 hover:border-[#0284C7] text-slate-800 rounded-lg font-semibold cursor-pointer"
                    >
                      Suivre ma réservation dans l’espace client
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3 text-xs text-slate-700">
                  <p>
                    Réglez via <span className="font-semibold text-slate-900">PCS</span> avec la référence <span className="font-mono font-semibold">{initiatedPayment.externalTxRef}</span>.
                  </p>
                  {checkoutError && (
                    <p className="text-rose-700 bg-rose-50 border border-rose-200 rounded-lg p-2">{checkoutError}</p>
                  )}
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleServerWebhookVerify}
                    className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-sm font-semibold cursor-pointer"
                  >
                    {submitting ? 'Vérification PCS en cours...' : 'Confirmer et valider le paiement PCS'}
                  </button>
                </div>
              )}
            </div>
          )}

          {step === 'confirmed' && createdBooking && (
            <div className="space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2">
                <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm">
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>
                    {createdBooking.status === 'pending_payment'
                      ? `Dossier enregistré (${createdBooking.referenceCode})`
                      : `Réservation confirmée (${createdBooking.referenceCode})`}
                  </span>
                </div>
                <p className="text-xs text-emerald-800 leading-relaxed">
                  E-mail du dossier : <span className="font-semibold">{createdBooking.guestEmail}</span> · Statut :{' '}
                  <span className="font-semibold">
                    {BOOKING_STATUS_LABELS[createdBooking.status] || createdBooking.status}
                  </span>{' '}
                  · Réglé :{' '}
                  <span className="tabular-nums font-semibold">{formatMoney(createdBooking.amountPaidEur, currency, rates, true)}</span>
                  {createdBooking.balanceDueEur > 0 && (
                    <>
                      {' '}
                      · Restant dû : <span className="tabular-nums font-semibold">{formatMoney(createdBooking.balanceDueEur, currency, rates, true)}</span>
                      {createdBooking.balanceDueDate && <> (solde avant le {createdBooking.balanceDueDate})</>}
                    </>
                  )}
                </p>
              </div>
              <div className="text-xs text-slate-600 space-y-1">
                <p className="font-semibold text-slate-900">Historique du dossier :</p>
                {createdBooking.history.map((h, i) => (
                  <p key={i}>
                    {new Date(h.timestamp).toLocaleDateString('fr-FR')} — {h.event} : {h.detail}
                  </p>
                ))}
              </div>
              <div className="space-y-2">
                {onOpenTravelerPortal && (
                  <button
                    type="button"
                    onClick={() => onOpenTravelerPortal(createdBooking.referenceCode, createdBooking.guestEmail)}
                    className="w-full py-2.5 bg-[#0284C7] hover:bg-[#0369A1] text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Suivre ma réservation dans l’espace client
                  </button>
                )}
                <button
                  type="button"
                  onClick={onBack}
                  className="w-full py-2.5 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Retour aux logements
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
