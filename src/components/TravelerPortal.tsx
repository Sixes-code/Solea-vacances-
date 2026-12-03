import React, { useEffect, useState } from 'react';
import {
  Bell,
  Calendar,
  CreditCard,
  FileText,
  Heart,
  MessageSquare,
  Search,
  Star,
  User,
} from 'lucide-react';
import type {
  Booking,
  Conversation,
  CurrencyCode,
  NotificationItem,
  PaymentMethodConfig,
  PaymentRecord,
  PcsBankAccount,
  Property,
  PublicUser,
  ServiceBooking,
} from '../types/domain.ts';
import { apiRequest } from '../lib/api.ts';
import {
  BOOKING_STATUS_LABELS,
  formatMoney,
  PAYMENT_STAGE_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../lib/i18n.ts';
import { PcsRibCard } from './PcsRibCard.tsx';
import { PropertyCard } from './PropertyCard.tsx';

interface TravelerPortalProps {
  user: PublicUser | null;
  properties: Property[];
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  paymentMethods: PaymentMethodConfig[];
  pcsBankAccount?: PcsBankAccount;
  initialLookup?: { reference: string; email: string } | null;
  onBrowseCatalog?: () => void;
  onSelectProperty: (p: Property) => void;
  onToggleFavorite: (id: string) => void;
  onUserUpdated: (u: PublicUser) => void;
  onOpenAuth: () => void;
}

export const TravelerPortal: React.FC<TravelerPortalProps> = ({
  user,
  properties,
  currency,
  rates,
  paymentMethods,
  pcsBankAccount,
  initialLookup,
  onBrowseCatalog,
  onSelectProperty,
  onToggleFavorite,
  onUserUpdated,
  onOpenAuth,
}) => {
  const [tab, setTab] = useState<'bookings' | 'favorites' | 'messages' | 'profile' | 'lookup'>(
    initialLookup ? 'lookup' : user ? 'bookings' : 'lookup'
  );
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [serviceBookings, setServiceBookings] = useState<ServiceBooking[]>([]);
  const [reviewedIds, setReviewedIds] = useState<string[]>([]);

  // Lookup state (for guest bookings without account)
  const [lookupRef, setLookupRef] = useState(initialLookup?.reference || 'SV-2026-0102');
  const [lookupEmail, setLookupEmail] = useState(initialLookup?.email || 'camille.laurent@exemple.fr');
  const [lookupResult, setLookupResult] = useState<{ booking: Booking; payments: PaymentRecord[] } | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  // Active PCS balance payment feedback (shows RIB + reference after clicking "Régler le solde")
  const [activeBalancePayment, setActiveBalancePayment] = useState<{
    booking: Booking;
    payment: PaymentRecord;
  } | null>(null);
  const [balanceError, setBalanceError] = useState<string | null>(null);

  // Profile form
  const [firstName, setFirstName] = useState(user?.firstName || '');
  const [lastName, setLastName] = useState(user?.lastName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [profileSaved, setProfileSaved] = useState(false);

  // Reply message
  const [replyByConv, setReplyByConv] = useState<Record<string, string>>({});

  // Review modal state
  const [reviewBooking, setReviewBooking] = useState<Booking | null>(null);
  const [reviewScores, setReviewScores] = useState({
    cleanliness: 5,
    comfort: 5,
    location: 5,
    hospitality: 5,
    valueForMoney: 5,
    servicesScore: 5,
  });
  const [reviewComment, setReviewComment] = useState('');

  // Invoice print modal
  const [invoiceBooking, setInvoiceBooking] = useState<Booking | null>(null);

  const loadDashboard = async () => {
    if (!user) return;
    const data = await apiRequest<{
      bookings: Booking[];
      payments: PaymentRecord[];
      conversations: Conversation[];
      notifications: NotificationItem[];
      serviceBookings: ServiceBooking[];
      reviewedBookingIds: string[];
    }>('/api/traveler/dashboard');
    setBookings(data.bookings);
    setPayments(data.payments);
    setConversations(data.conversations);
    setNotifications(data.notifications);
    setServiceBookings(data.serviceBookings);
    setReviewedIds(data.reviewedBookingIds);
  };

  useEffect(() => {
    if (user) {
      setFirstName(user.firstName);
      setLastName(user.lastName);
      setPhone(user.phone || '');
      if (tab === 'lookup' && !initialLookup) setTab('bookings');
      loadDashboard().catch(() => {});
    }
  }, [user?.id]);

  useEffect(() => {
    if (!initialLookup?.reference || !initialLookup?.email) return;
    setLookupRef(initialLookup.reference);
    setLookupEmail(initialLookup.email);
    setTab('lookup');
    setLookupError(null);
    apiRequest<{ booking: Booking; payments: PaymentRecord[] }>(
      `/api/bookings/lookup?reference=${encodeURIComponent(initialLookup.reference)}&email=${encodeURIComponent(initialLookup.email)}`
    )
      .then((data) => setLookupResult(data))
      .catch((err: unknown) => {
        setLookupResult(null);
        setLookupError(err instanceof Error ? err.message : 'Introuvable.');
      });
  }, [initialLookup?.reference, initialLookup?.email]);

  const handlePayBalance = async (booking: Booking, fromLookup = false) => {
    setBalanceError(null);
    try {
      const provider = paymentMethods.find((m) => m.enabled && m.supportedCurrencies.includes(currency))?.code || 'pcs';
      const init = await apiRequest<{ payment: PaymentRecord }>('/api/payments/initiate', {
        method: 'POST',
        body: JSON.stringify({
          bookingId: booking.id,
          provider,
          paymentStage: 'balance',
          currency,
        }),
      });
      if (!init.payment.status.includes('awaiting')) {
        await apiRequest('/api/payments/verify-webhook', {
          method: 'POST',
          body: JSON.stringify({
            paymentId: init.payment.id,
            externalTxRef: init.payment.externalTxRef,
          }),
        });
      }
      setActiveBalancePayment({ booking, payment: init.payment });
      if (user) {
        await loadDashboard();
      }
      if (fromLookup && lookupRef && lookupEmail) {
        const refreshed = await apiRequest<{ booking: Booking; payments: PaymentRecord[] }>(
          `/api/bookings/lookup?reference=${encodeURIComponent(lookupRef)}&email=${encodeURIComponent(lookupEmail)}`
        );
        setLookupResult(refreshed);
      }
    } catch (err: unknown) {
      setBalanceError(err instanceof Error ? err.message : 'Impossible d’initier le règlement du solde.');
    }
  };

  const handleCancelBooking = async (bookingId: string) => {
    await apiRequest(`/api/bookings/${bookingId}/request-change`, {
      method: 'POST',
      body: JSON.stringify({ action: 'cancel', reason: 'Annulation demandée depuis l’espace voyageur.' }),
    });
    await loadDashboard();
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest<{ user: PublicUser }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ firstName, lastName, phone }),
    });
    onUserUpdated(res.user);
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 3000);
  };

  const handleReply = async (convId: string) => {
    const body = replyByConv[convId];
    if (!body?.trim()) return;
    await apiRequest(`/api/conversations/${convId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
    setReplyByConv((prev) => ({ ...prev, [convId]: '' }));
    await loadDashboard();
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewBooking) return;
    await apiRequest('/api/reviews', {
      method: 'POST',
      body: JSON.stringify({
        bookingId: reviewBooking.id,
        ...reviewScores,
        comment: reviewComment,
      }),
    });
    setReviewBooking(null);
    setReviewComment('');
    await loadDashboard();
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError(null);
    setActiveBalancePayment(null);
    try {
      const data = await apiRequest<{ booking: Booking; payments: PaymentRecord[] }>(
        `/api/bookings/lookup?reference=${encodeURIComponent(lookupRef)}&email=${encodeURIComponent(lookupEmail)}`
      );
      setLookupResult(data);
    } catch (err: unknown) {
      setLookupResult(null);
      setLookupError(err instanceof Error ? err.message : 'Introuvable.');
    }
  };

  const favoriteProperties = properties.filter((p) => user?.favorites.includes(p.id));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-semibold text-[#0284C7]">Espace Voyageur</p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900 mt-1">
            {user ? `Bonjour ${user.firstName} ${user.lastName}` : 'Suivi de réservation & Espace client'}
          </h1>
          {user && (
            <p className="text-xs text-slate-600 mt-1 tabular-nums">
              Programme fidélité : <span className="font-semibold text-slate-900">{user.loyaltyPoints} pts</span> · Code parrainage :{' '}
              <span className="font-mono font-semibold text-[#0284C7]">{user.referralCode}</span>
            </p>
          )}
        </div>

        {!user && (
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-4 py-2 bg-[#0284C7] text-white text-xs font-semibold rounded-lg cursor-pointer"
          >
            Se connecter / Créer un compte
          </button>
        )}
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {user && (
          <>
            <button
              type="button"
              onClick={() => setTab('bookings')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'bookings' ? 'bg-[#0F172A] text-white' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              Mes réservations ({bookings.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('favorites')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'favorites' ? 'bg-[#0F172A] text-white' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              <Heart className="w-3.5 h-3.5" />
              Favoris ({favoriteProperties.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('messages')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'messages' ? 'bg-[#0F172A] text-white' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" />
              Messagerie &amp; Notifications ({conversations.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('profile')}
              className={`px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${
                tab === 'profile' ? 'bg-[#0F172A] text-white' : 'bg-white border border-slate-200 text-slate-700'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              Mon profil
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => setTab('lookup')}
          className={`px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${
            tab === 'lookup' ? 'bg-[#0F172A] text-white' : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          <Search className="w-3.5 h-3.5" />
          Suivi sans compte
        </button>
      </div>

      {balanceError && (
        <div className="bg-rose-50 border border-rose-200 rounded-xl p-3 text-xs text-rose-800">{balanceError}</div>
      )}

      {activeBalancePayment && (
        <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[#0284C7]">
                Règlement du solde initié pour {activeBalancePayment.booking.referenceCode}
              </p>
              <p className="text-xs text-slate-700 mt-0.5 tabular-nums">
                Effectuez un virement instantané de{' '}
                <span className="font-bold text-slate-900">
                  {activeBalancePayment.payment.amountCharged} {activeBalancePayment.payment.currency}
                </span>{' '}
                avec le motif <span className="font-mono font-semibold">{activeBalancePayment.payment.externalTxRef}</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveBalancePayment(null)}
              className="text-xs text-slate-600 hover:text-slate-900 underline cursor-pointer"
            >
              Masquer
            </button>
          </div>
          <PcsRibCard
            account={pcsBankAccount}
            referenceCode={activeBalancePayment.payment.externalTxRef}
            amountLabel={`${activeBalancePayment.payment.amountCharged} ${activeBalancePayment.payment.currency} — Solde 65 %`}
            dueDateLabel={`Date limite de règlement : ${activeBalancePayment.booking.balanceDueDate || activeBalancePayment.booking.checkIn}`}
            compact
            showSteps={false}
          />
        </div>
      )}

      {/* TAB: BOOKINGS */}
      {tab === 'bookings' && user && (
        <div className="space-y-6">
          {bookings.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-900">Vous n’avez pas encore de réservation enregistrée sur ce compte.</p>
              <p className="text-xs text-slate-600">
                Choisissez une villa ou un appartement dans notre catalogue ou consultez une réservation effectuée sans compte.
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {onBrowseCatalog && (
                  <button
                    type="button"
                    onClick={onBrowseCatalog}
                    className="px-4 py-2 bg-[#0284C7] text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Explorer les logements à réserver
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTab('lookup')}
                  className="px-4 py-2 bg-slate-100 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
                >
                  Rechercher par référence
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {bookings.map((b) => {
                const canReview = (b.status === 'completed' || b.status === 'confirmed') && !reviewedIds.includes(b.id);
                return (
                  <div
                    key={b.id}
                    className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5"
                  >
                    <div className="flex items-start gap-4">
                      <img
                        src={b.propertyPhoto}
                        alt={b.propertyTitle}
                        referrerPolicy="no-referrer"
                        className="w-24 h-20 rounded-lg object-cover shrink-0 bg-slate-100"
                      />
                      <div>
                        <p className="text-xs font-mono text-[#0284C7] font-semibold">
                          {b.referenceCode} · {BOOKING_STATUS_LABELS[b.status] || b.status}
                        </p>
                        <h3 className="text-base font-semibold text-slate-900 mt-0.5">{b.propertyTitle}</h3>
                        <p className="text-xs text-slate-600 mt-1 tabular-nums">
                          {b.propertyCity} · {b.checkIn} → {b.checkOut} ({b.nights} nuits) · {b.adults} adulte(s), {b.children} enfant(s)
                        </p>
                        <div className="mt-2 grid grid-cols-2 sm:grid-cols-5 gap-2.5 bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-[11px] tabular-nums">
                          <div>
                            <p className="text-slate-500">Montant total</p>
                            <p className="font-semibold text-slate-900">{formatMoney(b.totalEur, currency, rates, true)}</p>
                          </div>
                          <div>
                            <p className="text-slate-500">Acompte versé</p>
                            <p className="font-semibold text-emerald-700">{formatMoney(b.amountPaidEur, currency, rates, true)}</p>
                          </div>
                          <div>
                            <p className="text-slate-500">Solde restant</p>
                            <p className={`font-semibold ${b.balanceDueEur > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                              {formatMoney(b.balanceDueEur, currency, rates, true)}
                            </p>
                          </div>
                          <div>
                            <p className="text-slate-500">Date limite solde</p>
                            <p className="font-semibold text-slate-900">{b.balanceDueEur > 0 ? (b.balanceDueDate || b.checkIn) : 'Soldé'}</p>
                          </div>
                          <div>
                            <p className="text-slate-500">Statut paiement (PCS)</p>
                            <p className="font-semibold text-slate-900">
                              {b.balanceDueEur === 0
                                ? 'Payé intégralement'
                                : b.amountPaidEur > 0
                                ? 'Acompte 35 % validé'
                                : 'En attente de validation'}
                            </p>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {b.balanceDueEur > 0 && b.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => handlePayBalance(b)}
                          className="px-3.5 py-2 bg-[#0284C7] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          Régler le solde
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setInvoiceBooking(b)}
                        className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        Facture / Reçu
                      </button>
                      {canReview && (
                        <button
                          type="button"
                          onClick={() => setReviewBooking(b)}
                          className="px-3.5 py-2 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5" />
                          Publier un avis
                        </button>
                      )}
                      {b.status !== 'cancelled' && b.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => handleCancelBooking(b.id)}
                          className="px-3 py-2 text-xs text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
                        >
                          Annuler
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Payments History Table */}
          {payments.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-semibold text-slate-900">Historique de vos paiements</h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-4">Référence</th>
                      <th className="py-2 pr-4">Moyen</th>
                      <th className="py-2 pr-4">Étape</th>
                      <th className="py-2 pr-4">Montant</th>
                      <th className="py-2">Statut</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 tabular-nums">
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-4 font-mono">{p.externalTxRef}</td>
                        <td className="py-2.5 pr-4">{p.provider === 'pcs' ? 'Virement bancaire (PCS)' : p.provider}</td>
                        <td className="py-2.5 pr-4">{PAYMENT_STAGE_LABELS[p.paymentStage] || p.paymentStage}</td>
                        <td className="py-2.5 pr-4 font-semibold">
                          {p.amountCharged} {p.currency}
                        </td>
                        <td className="py-2.5">{PAYMENT_STATUS_LABELS[p.status] || p.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {serviceBookings.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
              <h2 className="text-base font-semibold text-slate-900">Services touristiques réservés</h2>
              {serviceBookings.map((sb) => (
                <p key={sb.id} className="text-xs text-slate-700 tabular-nums">
                  {sb.serviceDate} — <span className="font-semibold">{sb.serviceName}</span> ({sb.participants} pers.) · {sb.totalEur} EUR ·{' '}
                  {BOOKING_STATUS_LABELS[sb.status] || sb.status}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB: FAVORITES */}
      {tab === 'favorites' && user && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {favoriteProperties.length === 0 ? (
            <p className="text-sm text-slate-500 col-span-full">Aucun logement en favori pour le moment.</p>
          ) : (
            favoriteProperties.map((p) => (
              <PropertyCard
                key={p.id}
                property={p}
                currency={currency}
                rates={rates}
                isFavorite
                onToggleFavorite={onToggleFavorite}
                onSelect={onSelectProperty}
              />
            ))
          )}
        </div>
      )}

      {/* TAB: MESSAGES & NOTIFICATIONS */}
      {tab === 'messages' && user && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">Conversations avec les propriétaires</h2>
            {conversations.length === 0 ? (
              <p className="text-sm text-slate-500">Aucune conversation en cours.</p>
            ) : (
              conversations.map((c) => (
                <div key={c.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3">
                  <div>
                    <p className="text-xs font-semibold text-[#0284C7]">{c.ownerName}</p>
                    <p className="text-sm font-semibold text-slate-900">{c.subject}</p>
                  </div>
                  <div className="space-y-2 max-h-48 overflow-y-auto border-t border-b border-slate-100 py-3">
                    {c.messages.map((m) => (
                      <div key={m.id} className={`text-xs ${m.senderRole === 'traveler' ? 'text-right' : 'text-left'}`}>
                        <p className="text-[11px] text-slate-400">{m.senderName}</p>
                        <p
                          className={`inline-block mt-0.5 px-3 py-2 rounded-lg max-w-[85%] ${
                            m.senderRole === 'traveler' ? 'bg-[#0F172A] text-white' : 'bg-slate-100 text-slate-800'
                          }`}
                        >
                          {m.body}
                        </p>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={replyByConv[c.id] || ''}
                      onChange={(e) => setReplyByConv((prev) => ({ ...prev, [c.id]: e.target.value }))}
                      placeholder="Répondre au propriétaire..."
                      className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => handleReply(c.id)}
                      className="px-3.5 py-2 bg-[#0284C7] text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      Envoyer
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="lg:col-span-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#0284C7]" />
              Notifications ({notifications.length})
            </h2>
            <div className="space-y-2">
              {notifications.map((n) => (
                <div key={n.id} className="bg-white border border-slate-200 rounded-xl p-3.5 text-xs">
                  <p className="font-semibold text-slate-900">{n.title}</p>
                  <p className="text-slate-600 mt-1">{n.body}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: PROFILE */}
      {tab === 'profile' && user && (
        <form onSubmit={handleSaveProfile} className="max-w-lg bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-base font-semibold text-slate-900">Informations personnelles</h2>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-600 mb-1">Prénom</label>
              <input value={firstName} onChange={(e) => setFirstName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
            <div>
              <label className="block text-xs text-slate-600 mb-1">Nom</label>
              <input value={lastName} onChange={(e) => setLastName(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">Téléphone</label>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg" />
          </div>
          <button type="submit" className="px-4 py-2 bg-[#0F172A] text-white text-xs font-semibold rounded-lg cursor-pointer">
            Enregistrer les modifications
          </button>
          {profileSaved && <p className="text-xs text-emerald-700">Profil mis à jour.</p>}
        </form>
      )}

      {/* TAB: GUEST LOOKUP */}
      {tab === 'lookup' && (
        <div className="max-w-3xl bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Consulter et suivre une réservation</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Saisissez votre référence (ex : SV-2026-0102) et votre adresse e-mail pour suivre vos paiements PCS et télécharger votre justificatif.
            </p>
          </div>
          <form onSubmit={handleLookup} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            <div className="sm:col-span-4">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">Référence</label>
              <input
                required
                value={lookupRef}
                onChange={(e) => setLookupRef(e.target.value)}
                placeholder="SV-2026-0102"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div className="sm:col-span-5">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">E-mail de réservation</label>
              <input
                required
                type="email"
                value={lookupEmail}
                onChange={(e) => setLookupEmail(e.target.value)}
                placeholder="client@exemple.fr"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="sm:col-span-3">
              <button type="submit" className="w-full px-4 py-2 bg-[#0284C7] text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap">
                Rechercher
              </button>
            </div>
          </form>
          {lookupError && <p className="text-xs text-rose-700">{lookupError}</p>}
          {lookupResult && (
            <div className="border-t border-slate-200 pt-4 space-y-4 text-xs">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono font-semibold text-[#0284C7]">
                    {lookupResult.booking.referenceCode} · {BOOKING_STATUS_LABELS[lookupResult.booking.status] || lookupResult.booking.status}
                  </p>
                  <p className="text-base font-semibold text-slate-900 mt-0.5">{lookupResult.booking.propertyTitle}</p>
                  <p className="text-slate-600 tabular-nums mt-0.5">
                    {lookupResult.booking.propertyCity} · Du {lookupResult.booking.checkIn} au {lookupResult.booking.checkOut} ({lookupResult.booking.nights} nuits)
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {lookupResult.booking.balanceDueEur > 0 && lookupResult.booking.status !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => handlePayBalance(lookupResult.booking, true)}
                      className="px-3.5 py-2 bg-[#0284C7] text-white font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" />
                      Régler le solde (PCS)
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setInvoiceBooking(lookupResult.booking)}
                    className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    Reçu
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 bg-slate-50 border border-slate-200 rounded-lg p-3 text-[11px] tabular-nums">
                <div>
                  <p className="text-slate-500">Montant total</p>
                  <p className="font-semibold text-slate-900">{formatMoney(lookupResult.booking.totalEur, currency, rates, true)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Acompte versé</p>
                  <p className="font-semibold text-emerald-700">{formatMoney(lookupResult.booking.amountPaidEur, currency, rates, true)}</p>
                </div>
                <div>
                  <p className="text-slate-500">Solde restant</p>
                  <p className={`font-semibold ${lookupResult.booking.balanceDueEur > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                    {formatMoney(lookupResult.booking.balanceDueEur, currency, rates, true)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Date limite solde</p>
                  <p className="font-semibold text-slate-900">
                    {lookupResult.booking.balanceDueEur > 0 ? (lookupResult.booking.balanceDueDate || lookupResult.booking.checkIn) : 'Soldé'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Statut paiement (PCS)</p>
                  <p className="font-semibold text-slate-900">
                    {lookupResult.booking.balanceDueEur === 0
                      ? 'Payé intégralement'
                      : lookupResult.booking.amountPaidEur > 0
                      ? 'Acompte 35 % validé'
                      : 'En attente de validation'}
                  </p>
                </div>
              </div>

              {lookupResult.payments.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="font-semibold text-slate-900">Transactions enregistrées</p>
                  {lookupResult.payments.map((p) => (
                    <div key={p.id} className="flex flex-wrap justify-between border-b border-slate-100 pb-1.5 tabular-nums">
                      <span className="font-mono text-slate-700">
                        {p.externalTxRef} · {PAYMENT_STAGE_LABELS[p.paymentStage] || p.paymentStage}
                      </span>
                      <span className="text-slate-900 font-semibold">
                        {p.amountCharged} {p.currency} — {PAYMENT_STATUS_LABELS[p.status] || p.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* MODAL: WRITE REVIEW */}
      {reviewBooking && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form onSubmit={handleSubmitReview} className="bg-white rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-lg font-semibold text-slate-900">Évaluer votre séjour ({reviewBooking.referenceCode})</h3>
            <div className="grid grid-cols-2 gap-3 text-xs">
              {(
                [
                  ['cleanliness', 'Propreté'],
                  ['comfort', 'Confort'],
                  ['location', 'Emplacement'],
                  ['hospitality', 'Accueil'],
                  ['valueForMoney', 'Rapport qualité-prix'],
                  ['servicesScore', 'Services'],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <label className="block text-slate-600 mb-1">{label} (1-5)</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={reviewScores[key]}
                    onChange={(e) => setReviewScores((prev) => ({ ...prev, [key]: Number(e.target.value) }))}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg tabular-nums"
                  />
                </div>
              ))}
            </div>
            <textarea
              required
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Partagez votre expérience avec les futurs voyageurs..."
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReviewBooking(null)} className="px-3 py-2 text-xs text-slate-600 cursor-pointer">
                Fermer
              </button>
              <button type="submit" className="px-4 py-2 bg-[#0284C7] text-white text-xs font-semibold rounded-lg cursor-pointer">
                Publier l’avis
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL: INVOICE / RECEIPT */}
      {invoiceBooking && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 space-y-4">
            <div className="flex justify-between items-start border-b border-slate-200 pb-3">
              <div>
                <p className="text-xs font-semibold text-[#0284C7]">SoleaVacances — Justificatif de réservation</p>
                <h3 className="text-lg font-semibold text-slate-900 font-mono">{invoiceBooking.referenceCode}</h3>
              </div>
              <button type="button" onClick={() => setInvoiceBooking(null)} className="text-xs text-slate-500 cursor-pointer">
                Fermer
              </button>
            </div>
            <div className="text-xs space-y-1.5 text-slate-700 tabular-nums">
              <p><span className="font-semibold">Voyageur :</span> {invoiceBooking.guestFirstName} {invoiceBooking.guestLastName} ({invoiceBooking.guestEmail})</p>
              <p><span className="font-semibold">Hébergement :</span> {invoiceBooking.propertyTitle} ({invoiceBooking.propertyCity})</p>
              <p><span className="font-semibold">Dates :</span> {invoiceBooking.checkIn} → {invoiceBooking.checkOut} ({invoiceBooking.nights} nuits)</p>
              <div className="border-t border-slate-100 pt-2 mt-2 space-y-1">
                <p>Sous-total nuitées : {formatMoney(invoiceBooking.nightlySubtotalEur, currency, rates, true)}</p>
                <p>Ménage : {formatMoney(invoiceBooking.cleaningFeeEur, currency, rates, true)}</p>
                <p>Taxe de séjour : {formatMoney(invoiceBooking.touristTaxEur, currency, rates, true)}</p>
                <p>Frais de service : {formatMoney(invoiceBooking.serviceFeeEur, currency, rates, true)}</p>
                <p className="font-bold text-slate-900 pt-1">Total TTC : {formatMoney(invoiceBooking.totalEur, currency, rates, true)}</p>
                <p className="text-emerald-700">Montant réglé : {formatMoney(invoiceBooking.amountPaidEur, currency, rates, true)}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2 bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                Imprimer / Enregistrer PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
