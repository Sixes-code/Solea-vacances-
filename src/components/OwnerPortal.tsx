import React, { useEffect, useState } from 'react';
import {
  Building2,
  Calendar,
  Check,
  DollarSign,
  MessageCircle,
  MessageSquare,
  Plus,
  ShieldCheck,
} from 'lucide-react';
import type {
  AvailabilityBlock,
  Booking,
  City,
  CommissionRecord,
  Conversation,
  CurrencyCode,
  PayoutRequest,
  Property,
  PropertyType,
  PublicUser,
  SubscriptionPlan,
} from '../types/domain.ts';
import { apiRequest } from '../lib/api.ts';
import {
  BOOKING_STATUS_LABELS,
  formatMoney,
  MODERATION_STATUS_LABELS,
} from '../lib/i18n.ts';

interface OwnerPortalProps {
  user: PublicUser | null;
  cities: City[];
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  onOpenAuth: () => void;
  onDemoOwnerLogin: () => void;
  onRefreshBootstrap: () => void;
}

export const OwnerPortal: React.FC<OwnerPortalProps> = ({
  user,
  cities,
  currency,
  rates,
  onOpenAuth,
  onDemoOwnerLogin,
  onRefreshBootstrap,
}) => {
  const [tab, setTab] = useState<'properties' | 'bookings' | 'calendar' | 'finances' | 'plans' | 'messages'>('properties');
  const [properties, setProperties] = useState<Property[]>([]);
  const [availability, setAvailability] = useState<AvailabilityBlock[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [commissions, setCommissions] = useState<CommissionRecord[]>([]);
  const [payouts, setPayouts] = useState<PayoutRequest[]>([]);
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [ownerProfile, setOwnerProfile] = useState<PublicUser['ownerProfile'] | null>(null);

  // Add property form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newProp, setNewProp] = useState({
    title: '',
    propertyType: 'villa' as PropertyType,
    cityId: 'city-saint-francois',
    description: '',
    addressZone: '',
    maxGuests: 6,
    bedrooms: 3,
    beds: 3,
    bathrooms: 2,
    nightlyRateEur: 220,
    cleaningFeeEur: 80,
    securityDepositEur: 700,
    bookingMode: 'instant',
  });
  const [formFeedback, setFormFeedback] = useState<string | null>(null);

  // Calendar block form
  const [blockPropId, setBlockPropId] = useState('');
  const [blockStart, setBlockStart] = useState('2027-02-10');
  const [blockEnd, setBlockEnd] = useState('2027-02-15');
  const [blockNote, setBlockNote] = useState('Séjour propriétaire');
  const [blockError, setBlockError] = useState<string | null>(null);

  // Payout request
  const [payoutAmount, setPayoutAmount] = useState(500);
  const [replyText, setReplyText] = useState<Record<string, string>>({});
  const [ownerWhatsapp, setOwnerWhatsapp] = useState('');
  const [whatsappSavedMsg, setWhatsappSavedMsg] = useState<string | null>(null);
  const [whatsappErrorMsg, setWhatsappErrorMsg] = useState<string | null>(null);

  const isOwner = Boolean(user && (user.roles.includes('owner') || user.roles.includes('agency')));

  const loadOwnerData = async () => {
    if (!isOwner) return;
    const data = await apiRequest<{
      owner: PublicUser['ownerProfile'];
      properties: Property[];
      availability: AvailabilityBlock[];
      bookings: Booking[];
      commissions: CommissionRecord[];
      payouts: PayoutRequest[];
      subscriptionPlans: SubscriptionPlan[];
      conversations: Conversation[];
    }>('/api/owner/dashboard');
    setOwnerProfile(data.owner);
    setOwnerWhatsapp(data.owner?.whatsappNumber || '');
    setProperties(data.properties);
    setAvailability(data.availability);
    setBookings(data.bookings);
    setCommissions(data.commissions);
    setPayouts(data.payouts);
    setPlans(data.subscriptionPlans);
    setConversations(data.conversations);
    if (data.properties.length > 0 && !blockPropId) {
      setBlockPropId(data.properties[0].id);
    }
  };

  useEffect(() => {
    if (isOwner) {
      loadOwnerData().catch(() => {});
    }
  }, [isOwner, user?.id]);

  if (!isOwner) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12">
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-5">
          <p className="text-xs font-semibold text-[#0284C7]">Espace Propriétaires &amp; Agences Immobilières</p>
          <h1 className="text-3xl font-semibold text-slate-900">
            Publiez vos logements et pilotez vos réservations en toute autonomie
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Gérez vos annonces, tarifs saisonniers, calendriers synchronisés, commissions transparentes, abonnements (Starter, Professionnel, Business) et demandes de reversement depuis un tableau de bord dédié.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-5 py-2.5 bg-[#0284C7] text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Créer un compte propriétaire / agence
            </button>
            <button
              type="button"
              onClick={onDemoOwnerLogin}
              className="px-5 py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              Tester l’espace Agence Saint-François
            </button>
          </div>
        </div>
      </div>
    );
  }

  const totalNetEur = commissions.reduce((acc, c) => acc + c.ownerNetEur, 0);
  const totalCommissionEur = commissions.reduce((acc, c) => acc + c.commissionAmountEur, 0);

  const handleCreateProperty = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormFeedback(null);
    try {
      await apiRequest('/api/owner/properties', {
        method: 'POST',
        body: JSON.stringify(newProp),
      });
      setShowAddForm(false);
      setFormFeedback('Annonce soumise avec succès. Elle sera visible publiquement après validation par un modérateur.');
      await loadOwnerData();
    } catch (err: unknown) {
      setFormFeedback(err instanceof Error ? err.message : 'Erreur lors de la création.');
    }
  };

  const handleBlockDates = async (e: React.FormEvent) => {
    e.preventDefault();
    setBlockError(null);
    try {
      await apiRequest('/api/owner/availability', {
        method: 'POST',
        body: JSON.stringify({ propertyId: blockPropId, dateStart: blockStart, dateEnd: blockEnd, note: blockNote }),
      });
      await loadOwnerData();
    } catch (err: unknown) {
      setBlockError(err instanceof Error ? err.message : 'Blocage impossible.');
    }
  };

  const handleBookingDecision = async (bookingId: string, decision: 'accept' | 'decline') => {
    await apiRequest(`/api/owner/bookings/${bookingId}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
    await loadOwnerData();
  };

  const handleSwitchPlan = async (planCode: SubscriptionPlan['code']) => {
    await apiRequest('/api/owner/subscription', {
      method: 'POST',
      body: JSON.stringify({ planCode }),
    });
    await loadOwnerData();
    onRefreshBootstrap();
  };

  const handleRequestPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/owner/payouts', {
      method: 'POST',
      body: JSON.stringify({ amountEur: payoutAmount }),
    });
    await loadOwnerData();
  };

  const handleSendReply = async (convId: string) => {
    const body = replyText[convId];
    if (!body?.trim()) return;
    await apiRequest(`/api/conversations/${convId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
    setReplyText((prev) => ({ ...prev, [convId]: '' }));
    await loadOwnerData();
  };

  const handleSaveWhatsapp = async (e: React.FormEvent) => {
    e.preventDefault();
    setWhatsappSavedMsg(null);
    setWhatsappErrorMsg(null);
    try {
      await apiRequest('/api/owner/whatsapp', {
        method: 'PATCH',
        body: JSON.stringify({ whatsappNumber: ownerWhatsapp }),
      });
      await loadOwnerData();
      onRefreshBootstrap();
      setWhatsappSavedMsg('Numéro WhatsApp mis à jour sur vos annonces.');
    } catch (err: unknown) {
      setWhatsappErrorMsg(err instanceof Error ? err.message : 'Numéro WhatsApp invalide.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <p className="text-xs font-semibold text-[#0284C7] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            Espace {ownerProfile?.entityType === 'agency' ? 'Agence' : 'Propriétaire'} · Formule {ownerProfile?.subscriptionPlanCode}
          </p>
          <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900 mt-1">
            {ownerProfile?.companyName || `${user?.firstName} ${user?.lastName}`}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="px-4 py-2 bg-[#0284C7] text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Ajouter un logement
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Logements gérés</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{properties.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Réservations</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{bookings.length}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Revenus nets cumulés</p>
          <p className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">{formatMoney(totalNetEur, currency, rates, true)}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Commissions plateforme</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{formatMoney(totalCommissionEur, currency, rates, true)}</p>
        </div>
      </div>

      {formFeedback && (
        <div className="bg-sky-50 border border-sky-200 rounded-xl p-4 text-xs text-sky-900">{formFeedback}</div>
      )}

      {/* Add Property Form */}
      {showAddForm && (
        <form onSubmit={handleCreateProperty} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">Nouvelle annonce (soumise à validation)</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block text-slate-600 mb-1">Titre de l’annonce</label>
              <input
                required
                value={newProp.title}
                onChange={(e) => setNewProp({ ...newProp, title: e.target.value })}
                placeholder="Ex : Villa Coralie — Piscine à Saint-François"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Ville / Destination</label>
              <select
                value={newProp.cityId}
                onChange={(e) => setNewProp({ ...newProp, cityId: e.target.value })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>{c.nameFr}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Type de bien</label>
              <select
                value={newProp.propertyType}
                onChange={(e) => setNewProp({ ...newProp, propertyType: e.target.value as PropertyType })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
              >
                <option value="villa">Villa</option>
                <option value="maison">Maison</option>
                <option value="appartement">Appartement</option>
                <option value="bungalow">Bungalow</option>
                <option value="studio">Studio</option>
              </select>
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Tarif / nuit (EUR)</label>
              <input
                type="number"
                required
                value={newProp.nightlyRateEur}
                onChange={(e) => setNewProp({ ...newProp, nightlyRateEur: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Voyageurs max</label>
              <input
                type="number"
                required
                value={newProp.maxGuests}
                onChange={(e) => setNewProp({ ...newProp, maxGuests: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Zone / Adresse approximative</label>
              <input
                required
                value={newProp.addressZone}
                onChange={(e) => setNewProp({ ...newProp, addressZone: e.target.value })}
                placeholder="Quartier Raisins Clairs, Saint-François"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">Description détaillée</label>
            <textarea
              required
              rows={3}
              value={newProp.description}
              onChange={(e) => setNewProp({ ...newProp, description: e.target.value })}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAddForm(false)} className="px-4 py-2 text-xs text-slate-600 cursor-pointer">
              Annuler
            </button>
            <button type="submit" className="px-4 py-2 bg-[#0F172A] text-white text-xs font-semibold rounded-lg cursor-pointer">
              Soumettre pour validation
            </button>
          </div>
        </form>
      )}

      {/* Workspace Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'properties', label: `Mes logements (${properties.length})`, icon: Building2 },
          { id: 'bookings', label: `Réservations (${bookings.length})`, icon: Calendar },
          { id: 'calendar', label: 'Calendrier & Blocages', icon: Calendar },
          { id: 'finances', label: 'Revenus, Commissions & Reversements', icon: DollarSign },
          { id: 'plans', label: 'Abonnements', icon: ShieldCheck },
          { id: 'messages', label: `Messages (${conversations.length})`, icon: MessageSquare },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 cursor-pointer ${
              tab === t.id ? 'bg-[#0F172A] text-white' : 'bg-white border border-slate-200 text-slate-700'
            }`}
          >
            <t.icon className="w-3.5 h-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'properties' && (
        <div className="space-y-4">
          <form onSubmit={handleSaveWhatsapp} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-end justify-between gap-3 text-xs">
            <div className="flex-1 min-w-[240px]">
              <label className="block font-medium text-slate-700 mb-1 flex items-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                Numéro WhatsApp pour vos annonces (avec indicatif pays)
              </label>
              <input
                type="tel"
                value={ownerWhatsapp}
                onChange={(e) => setOwnerWhatsapp(e.target.value)}
                placeholder="Ex : +590 690 44 21 80"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm tabular-nums"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg whitespace-nowrap cursor-pointer"
            >
              Enregistrer WhatsApp
            </button>
            {whatsappErrorMsg && <p className="w-full text-rose-700">{whatsappErrorMsg}</p>}
            {whatsappSavedMsg && <p className="w-full text-emerald-700">{whatsappSavedMsg}</p>}
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 bg-slate-50">
                  <th className="py-3 px-4">Logement</th>
                  <th className="py-3 px-4">Destination</th>
                  <th className="py-3 px-4">Tarif / nuit</th>
                  <th className="py-3 px-4">Statut modération</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {properties.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-semibold text-slate-900">{p.title}</td>
                    <td className="py-3 px-4 text-slate-600">{p.cityName}</td>
                    <td className="py-3 px-4 font-semibold">{formatMoney(p.nightlyRateEur, currency, rates)}</td>
                    <td className="py-3 px-4">
                      <span className={p.moderationStatus === 'approved' ? 'text-emerald-700 font-semibold' : 'text-amber-700 font-semibold'}>
                        {MODERATION_STATUS_LABELS[p.moderationStatus] || p.moderationStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'bookings' && (
        <div className="space-y-3">
          {bookings.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-600">
              Aucune réservation enregistrée sur vos logements pour le moment.
            </div>
          ) : (
            bookings.map((b) => (
              <div key={b.id} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                <div>
                  <p className="font-mono font-semibold text-[#0284C7]">
                    {b.referenceCode} · {BOOKING_STATUS_LABELS[b.status] || b.status}
                  </p>
                  <p className="text-sm font-semibold text-slate-900 mt-0.5">{b.propertyTitle}</p>
                  <p className="text-slate-600 tabular-nums mt-0.5">
                    Client : {b.guestFirstName} {b.guestLastName} ({b.guestEmail}) · {b.checkIn} → {b.checkOut} · Total :{' '}
                    {formatMoney(b.totalEur, currency, rates, true)}
                  </p>
                </div>
                {b.status === 'pending_owner' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleBookingDecision(b.id, 'accept')}
                      className="px-3.5 py-2 bg-emerald-600 text-white font-semibold rounded-lg cursor-pointer"
                    >
                      Accepter
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBookingDecision(b.id, 'decline')}
                      className="px-3.5 py-2 bg-rose-50 text-rose-700 font-semibold rounded-lg cursor-pointer"
                    >
                      Refuser
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'calendar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleBlockDates} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
            <h3 className="text-base font-semibold text-slate-900">Bloquer une période</h3>
            <div>
              <label className="block text-slate-600 mb-1">Logement</label>
              <select
                value={blockPropId}
                onChange={(e) => setBlockPropId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white text-sm"
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>{p.title}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input type="date" value={blockStart} onChange={(e) => setBlockStart(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg" />
              <input type="date" value={blockEnd} onChange={(e) => setBlockEnd(e.target.value)} className="px-3 py-2 border border-slate-300 rounded-lg" />
            </div>
            <input value={blockNote} onChange={(e) => setBlockNote(e.target.value)} placeholder="Motif" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            {blockError && <p className="text-rose-700">{blockError}</p>}
            <button type="submit" className="px-4 py-2 bg-[#0F172A] text-white font-semibold rounded-lg cursor-pointer">
              Bloquer ces dates
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-slate-900">Dates occupées ou bloquées</h3>
            <div className="space-y-2 text-xs">
              {availability.map((a) => {
                const prop = properties.find((p) => p.id === a.propertyId);
                return (
                  <div key={a.id} className="flex justify-between items-center border-b border-slate-100 pb-2 tabular-nums">
                    <div>
                      <p className="font-semibold text-slate-900">{prop?.title}</p>
                      <p className="text-slate-500">{a.dateStart} → {a.dateEnd} · {a.note}</p>
                    </div>
                    <span className={a.status === 'booked' ? 'text-[#0284C7] font-semibold' : 'text-slate-600'}>
                      {a.status === 'booked' ? 'Réservé' : 'Bloqué'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'finances' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h3 className="text-base font-semibold text-slate-900">Détail des commissions &amp; revenus nets</h3>
            <table className="w-full text-left text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2">Dossier</th>
                  <th className="py-2">Brut</th>
                  <th className="py-2">Commission</th>
                  <th className="py-2">Net propriétaire</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {commissions.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2 font-mono">{c.bookingReference}</td>
                    <td className="py-2">{formatMoney(c.grossAmountEur, currency, rates, true)}</td>
                    <td className="py-2 text-slate-600">{c.commissionRatePct}% ({formatMoney(c.commissionAmountEur, currency, rates, true)})</td>
                    <td className="py-2 font-semibold text-emerald-700">{formatMoney(c.ownerNetEur, currency, rates, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
            <h3 className="text-base font-semibold text-slate-900">Demander un reversement</h3>
            <form onSubmit={handleRequestPayout} className="flex gap-2">
              <input
                type="number"
                min={50}
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(Number(e.target.value))}
                className="flex-1 px-3 py-2 border border-slate-300 rounded-lg tabular-nums"
              />
              <button type="submit" className="px-4 py-2 bg-[#0284C7] text-white font-semibold rounded-lg cursor-pointer">
                Demander
              </button>
            </form>
            <div className="space-y-2 pt-2 border-t border-slate-100">
              {payouts.map((py) => (
                <div key={py.id} className="flex justify-between tabular-nums">
                  <span>{py.reference} · {py.method}</span>
                  <span className="font-semibold">
                    {formatMoney(py.amountEur, currency, rates, true)} (
                    {py.status === 'paid'
                      ? 'Payé'
                      : py.status === 'approved'
                      ? 'Approuvé'
                      : py.status === 'rejected'
                      ? 'Refusé'
                      : 'Demandé'}
                    )
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'plans' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {plans.map((plan) => {
            const active = ownerProfile?.subscriptionPlanCode === plan.code;
            return (
              <div key={plan.id} className={`bg-white rounded-xl p-6 border flex flex-col justify-between ${active ? 'border-[#0284C7] ring-1 ring-[#0284C7]' : 'border-slate-200'}`}>
                <div>
                  <p className="text-xs font-semibold text-[#0284C7]">{plan.code}</p>
                  <h3 className="text-xl font-semibold text-slate-900 mt-1">{plan.nameFr}</h3>
                  <p className="text-xs text-slate-500 mt-1">{plan.tagline}</p>
                  <p className="text-2xl font-bold text-slate-900 tabular-nums mt-4">
                    {plan.monthlyPriceEur === 0 ? 'Gratuit' : `${formatMoney(plan.monthlyPriceEur, currency, rates)} / mois`}
                  </p>
                  <p className="text-xs text-slate-600 mt-1 tabular-nums">Commission : {plan.commissionRatePct}% · Jusqu’à {plan.maxProperties} biens</p>
                  <ul className="mt-4 space-y-2 text-xs text-slate-700">
                    {plan.features.map((f, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  disabled={active}
                  onClick={() => handleSwitchPlan(plan.code)}
                  className={`mt-6 w-full py-2.5 text-xs font-semibold rounded-lg cursor-pointer ${
                    active ? 'bg-slate-100 text-slate-500' : 'bg-[#0F172A] text-white hover:bg-[#0284C7]'
                  }`}
                >
                  {active ? 'Formule active' : `Choisir ${plan.nameFr}`}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'messages' && (
        <div className="space-y-4">
          {conversations.map((c) => (
            <div key={c.id} className="bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
              <p className="font-semibold text-slate-900">{c.subject} — {c.travelerName}</p>
              <div className="space-y-1.5">
                {c.messages.map((m) => (
                  <p key={m.id} className="text-slate-700">
                    <span className="font-semibold">{m.senderName} :</span> {m.body}
                  </p>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  value={replyText[c.id] || ''}
                  onChange={(e) => setReplyText((prev) => ({ ...prev, [c.id]: e.target.value }))}
                  placeholder="Répondre au voyageur..."
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-lg"
                />
                <button type="button" onClick={() => handleSendReply(c.id)} className="px-4 py-2 bg-[#0284C7] text-white font-semibold rounded-lg cursor-pointer">
                  Répondre
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
