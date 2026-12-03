import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Globe,
  Landmark,
  Lock,
  Mail,
  MessageCircle,
  Settings,
  Shield,
} from 'lucide-react';
import type {
  AuditLog,
  Booking,
  Country,
  Coupon,
  CurrencyCode,
  Destination,
  PaymentMethodConfig,
  PaymentRecord,
  PayoutRequest,
  PcsBankAccount,
  Property,
  PublicUser,
  Region,
} from '../types/domain.ts';
import { apiRequest, setAuthToken } from '../lib/api.ts';
import { ADMIN_ROLE_LABELS } from '../lib/roles.ts';
import {
  BOOKING_STATUS_LABELS,
  formatMoney,
  MODERATION_STATUS_LABELS,
  PAYMENT_STAGE_LABELS,
  PAYMENT_STATUS_LABELS,
} from '../lib/i18n.ts';
import { buildWhatsAppUrl } from '../lib/whatsapp.ts';

interface AdminPortalProps {
  user: PublicUser | null;
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  initialTab?: 'overview' | 'moderation' | 'geography' | 'payments' | 'settings';
  onUserAuthenticated: (u: PublicUser) => void;
  onRefreshBootstrap: () => void;
}

export const AdminPortal: React.FC<AdminPortalProps> = ({
  user,
  currency,
  rates,
  initialTab,
  onUserAuthenticated,
  onRefreshBootstrap,
}) => {
  const [adminStatus, setAdminStatus] = useState<{ envConfigured: boolean; claimed: boolean } | null>(null);
  const [adminEmail, setAdminEmail] = useState('solearesvationa@gmail.com');
  const [adminPassword, setAdminPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);

  const [tab, setTab] = useState<'overview' | 'moderation' | 'geography' | 'payments' | 'settings'>(
    initialTab || 'overview'
  );

  useEffect(() => {
    if (initialTab) {
      setTab(initialTab);
    }
  }, [initialTab]);
  const [overview, setOverview] = useState<{
    kpis: {
      totalRevenueEur: number;
      totalCommissionEur: number;
      bookingsCount: number;
      propertiesCount: number;
      pendingPropertiesCount: number;
      ownersCount: number;
      travelersCount: number;
    };
    users: PublicUser[];
    properties: Property[];
    bookings: Booking[];
    payments: PaymentRecord[];
    paymentMethods: PaymentMethodConfig[];
    payouts: PayoutRequest[];
    countries: Country[];
    regions: Region[];
    destinations: Destination[];
    coupons: Coupon[];
    auditLogs: AuditLog[];
    settings: {
      contactEmail?: string;
      whatsappNumber?: string;
      pcsBankAccount?: PcsBankAccount;
      defaultCommissionPct: number;
      serviceFeePct: number;
      defaultDepositPct: number;
    };
  } | null>(null);

  // Add destination form
  const [destForm, setDestForm] = useState({
    level: 'city' as 'city' | 'region',
    countryId: 'country-fr',
    regionId: 'reg-guadeloupe',
    titleFr: '',
    subtitleFr: '',
    tourismOverview: '',
    latitude: 16.3,
    longitude: -61.3,
  });

  // Coupon form
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponPct, setNewCouponPct] = useState(10);

  // Settings form
  const [commissionPct, setCommissionPct] = useState(12);
  const [serviceFeePct, setServiceFeePct] = useState(5);
  const [depositPct, setDepositPct] = useState(35);
  const [contactEmail, setContactEmail] = useState('solearesvationa@gmail.com');
  const [whatsappNumber, setWhatsappNumber] = useState('+33 7 80 88 54 52');
  const [pcsBank, setPcsBank] = useState<PcsBankAccount>({
    accountHolder: 'HICHAM OUHARDA',
    bankName: 'Compte PCS',
    iban: 'FR76 1723 8000 0100 4709 0620 995',
    bic: 'SCSYFRP2',
    paymentType: 'INSTANTANÉ',
    bankCode: '17238',
    branchCode: '00001',
    accountNumber: '00470906209',
    ribKey: '95',
    domiciliation: 'France',
  });
  const [settingsFeedback, setSettingsFeedback] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  const isAdmin = Boolean(
    user &&
      user.roles.some((r) =>
        ['super_admin', 'admin', 'manager', 'accountant', 'customer_service', 'moderator'].includes(r)
      )
  );

  const loadOverview = async () => {
    if (!isAdmin) return;
    const data = await apiRequest<NonNullable<typeof overview>>('/api/admin/overview');
    setOverview(data);
    setCommissionPct(data.settings.defaultCommissionPct);
    setServiceFeePct(data.settings.serviceFeePct);
    setDepositPct(data.settings.defaultDepositPct);
    setContactEmail(data.settings.contactEmail || 'solearesvationa@gmail.com');
    setWhatsappNumber(data.settings.whatsappNumber || '');
    if (data.settings.pcsBankAccount) {
      setPcsBank({
        accountHolder: data.settings.pcsBankAccount.accountHolder || '',
        bankName: data.settings.pcsBankAccount.bankName || 'Compte PCS',
        iban: data.settings.pcsBankAccount.iban || '',
        bic: data.settings.pcsBankAccount.bic || '',
        paymentType: data.settings.pcsBankAccount.paymentType || 'INSTANTANÉ',
        bankCode: data.settings.pcsBankAccount.bankCode || '',
        branchCode: data.settings.pcsBankAccount.branchCode || '',
        accountNumber: data.settings.pcsBankAccount.accountNumber || '',
        ribKey: data.settings.pcsBankAccount.ribKey || '',
        domiciliation: data.settings.pcsBankAccount.domiciliation || '',
      });
    }
  };

  useEffect(() => {
    apiRequest<{ envConfigured: boolean; claimed: boolean }>('/api/auth/admin-status')
      .then(setAdminStatus)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (isAdmin) {
      loadOverview().catch(() => {});
    }
  }, [isAdmin, user?.id]);

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    try {
      const endpoint =
        adminStatus && !adminStatus.envConfigured && !adminStatus.claimed
          ? '/api/auth/claim-admin'
          : '/api/auth/login';
      const res = await apiRequest<{ token: string; user: PublicUser }>(endpoint, {
        method: 'POST',
        body: JSON.stringify({ email: adminEmail, password: adminPassword }),
      });
      setAuthToken(res.token);
      onUserAuthenticated(res.user);
      setAdminPassword('');
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Authentification échouée.');
    }
  };

  if (!isAdmin) {
    const needsClaim = adminStatus && !adminStatus.envConfigured && !adminStatus.claimed;
    return (
      <div className="max-w-md mx-auto px-4 py-14">
        <form onSubmit={handleAdminSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#0284C7] text-xs font-semibold">
            <Lock className="w-4 h-4" />
            <span>Super Administration · Accès sécurisé</span>
          </div>
          <h1 className="text-xl font-semibold text-slate-900">
            {needsClaim ? 'Activer le compte Super Administrateur' : 'Connexion Super Administrateur'}
          </h1>
          <p className="text-xs text-slate-600">
            {needsClaim
              ? 'Définissez le mot de passe initial (min. 8 caractères) du Super Administrateur ou configurez ADMIN_PASSCODE dans les variables serveur.'
              : 'Saisissez vos identifiants administrateur pour accéder à la gouvernance complète de la plateforme.'}
          </p>
          <div>
            <label className="block text-xs text-slate-600 mb-1">E-mail administrateur</label>
            <input
              type="email"
              required
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-600 mb-1">Mot de passe</label>
            <input
              type="password"
              required
              minLength={needsClaim ? 8 : 1}
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              placeholder={needsClaim ? 'Choisir un mot de passe (8+ car.)' : 'Mot de passe'}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          {authError && <p className="text-xs text-rose-700 bg-rose-50 p-2 rounded-lg">{authError}</p>}
          <button
            type="submit"
            className="w-full py-2.5 bg-[#0F172A] hover:bg-[#0284C7] text-white text-sm font-semibold rounded-lg cursor-pointer"
          >
            {needsClaim ? 'Activer et accéder au tableau de bord' : 'Se connecter'}
          </button>
        </form>
      </div>
    );
  }

  if (!overview) {
    return <div className="max-w-7xl mx-auto px-6 py-10 text-sm text-slate-500">Chargement de l’administration...</div>;
  }

  const handleModerate = async (propId: string, status: 'approved' | 'rejected' | 'inactive') => {
    await apiRequest(`/api/admin/properties/${propId}/moderate`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    await loadOverview();
    onRefreshBootstrap();
  };

  const handleTogglePaymentMethod = async (code: string) => {
    await apiRequest(`/api/admin/payment-methods/${code}/toggle`, { method: 'POST' });
    await loadOverview();
    onRefreshBootstrap();
  };

  const handleValidatePayment = async (paymentId: string) => {
    await apiRequest(`/api/admin/payments/${paymentId}/validate`, { method: 'POST' });
    await loadOverview();
  };

  const handlePayoutStatus = async (payoutId: string, status: 'approved' | 'paid' | 'rejected') => {
    await apiRequest(`/api/admin/payouts/${payoutId}/status`, {
      method: 'POST',
      body: JSON.stringify({ status }),
    });
    await loadOverview();
  };

  const handleCreateDestination = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/admin/destinations', {
      method: 'POST',
      body: JSON.stringify(destForm),
    });
    setDestForm((prev) => ({ ...prev, titleFr: '', subtitleFr: '', tourismOverview: '' }));
    await loadOverview();
    onRefreshBootstrap();
  };

  const handleToggleDestination = async (id: string) => {
    await apiRequest(`/api/admin/destinations/${id}/toggle`, { method: 'POST' });
    await loadOverview();
    onRefreshBootstrap();
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsFeedback(null);
    setSettingsError(null);
    try {
      await apiRequest('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          defaultCommissionPct: commissionPct,
          serviceFeePct,
          defaultDepositPct: depositPct,
          contactEmail,
          whatsappNumber,
          pcsBankAccount: pcsBank,
        }),
      });
      await loadOverview();
      onRefreshBootstrap();
      setSettingsFeedback('Paramètres commerciaux, RIB du compte PCS et contact WhatsApp enregistrés.');
    } catch (err: unknown) {
      setSettingsError(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiRequest('/api/admin/coupons', {
      method: 'POST',
      body: JSON.stringify({ code: newCouponCode, discountPct: newCouponPct }),
    });
    setNewCouponCode('');
    await loadOverview();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      <div className="border-b border-slate-200 pb-5">
        <p className="text-xs font-semibold text-[#0284C7] flex items-center gap-1.5">
          <Shield className="w-3.5 h-3.5" />
          Super Administration · Rôles : {user?.roles.map((r) => ADMIN_ROLE_LABELS[r] || r).join(', ')}
        </p>
        <h1 className="text-2xl sm:text-3xl font-semibold text-slate-900 mt-1">Gouvernance &amp; Pilotage Commercial</h1>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Volume d’affaires encaissé</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{formatMoney(overview.kpis.totalRevenueEur, currency, rates, true)}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Commissions plateforme</p>
          <p className="text-2xl font-bold text-emerald-700 tabular-nums mt-1">{formatMoney(overview.kpis.totalCommissionEur, currency, rates, true)}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Annonces en attente</p>
          <p className="text-2xl font-bold text-amber-700 tabular-nums mt-1">{overview.kpis.pendingPropertiesCount} / {overview.kpis.propertiesCount}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Réservations / Comptes</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums mt-1">{overview.kpis.bookingsCount} · {overview.users.length} util.</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'overview', label: 'Finances, Reversements & Journal', icon: CreditCard },
          { id: 'moderation', label: `Modération Annonces (${overview.kpis.pendingPropertiesCount})`, icon: CheckCircle2 },
          { id: 'geography', label: 'Administration Géographique', icon: Globe },
          { id: 'payments', label: 'Passerelles de Paiement & Promos', icon: CreditCard },
          { id: 'settings', label: 'Commissions, Rôles & Paramètres', icon: Settings },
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

      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-semibold text-slate-900">
                Réservations clients ({overview.bookings.length})
              </h2>
              {overview.bookings.length === 0 ? (
                <p className="text-xs text-slate-500">Aucune réservation enregistrée pour le moment.</p>
              ) : (
                <div className="space-y-2.5 max-h-80 overflow-y-auto text-xs">
                  {overview.bookings.map((b) => (
                    <div key={b.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2 tabular-nums">
                      <div>
                        <p className="font-mono font-semibold text-[#0284C7]">
                          {b.referenceCode} · {BOOKING_STATUS_LABELS[b.status] || b.status}
                        </p>
                        <p className="font-semibold text-slate-900 mt-0.5">{b.propertyTitle}</p>
                        <p className="text-slate-600">
                          {b.guestFirstName} {b.guestLastName} ({b.guestEmail}) · {b.checkIn} → {b.checkOut}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold text-slate-900">{formatMoney(b.totalEur, currency, rates, true)}</p>
                        <p className="text-[11px] text-slate-500">
                          Payé : {formatMoney(b.amountPaidEur, currency, rates, true)} · Solde :{' '}
                          {formatMoney(b.balanceDueEur, currency, rates, true)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-semibold text-slate-900">Transactions PCS &amp; Validations manuelles</h2>
              <div className="space-y-2 text-xs">
                {overview.payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between border-b border-slate-100 pb-2 tabular-nums">
                    <div>
                      <p className="font-mono font-semibold text-slate-900">
                        {p.externalTxRef} ({p.provider === 'pcs' ? 'Virement PCS' : p.provider} ·{' '}
                        {PAYMENT_STAGE_LABELS[p.paymentStage] || p.paymentStage})
                      </p>
                      <p className="text-slate-500">
                        {p.amountCharged} {p.currency} · {PAYMENT_STATUS_LABELS[p.status] || p.status}
                      </p>
                    </div>
                    {p.status === 'awaiting_verification' && (
                      <button
                        type="button"
                        onClick={() => handleValidatePayment(p.id)}
                        className="px-3 py-1.5 bg-emerald-600 text-white font-semibold rounded-lg cursor-pointer"
                      >
                        Valider encaissement
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
              <h2 className="text-base font-semibold text-slate-900">Demandes de reversement propriétaires</h2>
              {overview.payouts.map((py) => (
                <div key={py.id} className="flex items-center justify-between border-b border-slate-100 pb-2 text-xs tabular-nums">
                  <div>
                    <p className="font-semibold text-slate-900">{py.ownerName} ({py.reference})</p>
                    <p className="text-slate-500">
                      {formatMoney(py.amountEur, currency, rates, true)} · {py.method} ·{' '}
                      {py.status === 'paid'
                        ? 'Payé'
                        : py.status === 'approved'
                        ? 'Approuvé'
                        : py.status === 'rejected'
                        ? 'Refusé'
                        : 'Demandé'}
                    </p>
                  </div>
                  {py.status === 'requested' && (
                    <div className="flex gap-1.5">
                      <button type="button" onClick={() => handlePayoutStatus(py.id, 'paid')} className="px-3 py-1.5 bg-[#0284C7] text-white rounded-lg cursor-pointer">
                        Marquer payé
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">Journal d’audit sécurité &amp; opérations</h2>
            <div className="space-y-2 max-h-96 overflow-y-auto text-xs">
              {overview.auditLogs.map((log) => (
                <div key={log.id} className="border-b border-slate-100 pb-2">
                  <p className="font-semibold text-slate-900">{log.action} · <span className="font-normal text-slate-500">{log.actorEmail}</span></p>
                  <p className="text-slate-600">{log.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'moderation' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500 bg-slate-50">
                <th className="py-3 px-4">Logement</th>
                <th className="py-3 px-4">Propriétaire</th>
                <th className="py-3 px-4">Destination</th>
                <th className="py-3 px-4">Statut</th>
                <th className="py-3 px-4">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {overview.properties.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 px-4 font-semibold text-slate-900">{p.title}</td>
                  <td className="py-3 px-4 text-slate-600">{p.ownerName}</td>
                  <td className="py-3 px-4 text-slate-600">{p.cityName}</td>
                  <td className="py-3 px-4 font-semibold">{MODERATION_STATUS_LABELS[p.moderationStatus] || p.moderationStatus}</td>
                  <td className="py-3 px-4 flex gap-2">
                    <button type="button" onClick={() => handleModerate(p.id, 'approved')} className="px-2.5 py-1 bg-emerald-600 text-white rounded cursor-pointer">
                      Approuver
                    </button>
                    <button type="button" onClick={() => handleModerate(p.id, 'inactive')} className="px-2.5 py-1 bg-slate-100 text-slate-700 rounded cursor-pointer">
                      Désactiver
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'geography' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleCreateDestination} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
            <h2 className="text-base font-semibold text-slate-900">Ajouter une destination sans modifier le code</h2>
            <div className="grid grid-cols-2 gap-2">
              <select value={destForm.level} onChange={(e) => setDestForm({ ...destForm, level: e.target.value as 'city' | 'region' })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
                <option value="city">Ville / Commune</option>
                <option value="region">Région</option>
              </select>
              <select value={destForm.countryId} onChange={(e) => setDestForm({ ...destForm, countryId: e.target.value })} className="px-3 py-2 border border-slate-300 rounded-lg bg-white">
                {overview.countries.map((c) => (
                  <option key={c.id} value={c.id}>{c.nameFr}</option>
                ))}
              </select>
            </div>
            {destForm.level === 'city' && (
              <select value={destForm.regionId} onChange={(e) => setDestForm({ ...destForm, regionId: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                {overview.regions.map((r) => (
                  <option key={r.id} value={r.id}>{r.nameFr}</option>
                ))}
              </select>
            )}
            <input required value={destForm.titleFr} onChange={(e) => setDestForm({ ...destForm, titleFr: e.target.value })} placeholder="Nom (ex : Le Moule)" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            <input value={destForm.subtitleFr} onChange={(e) => setDestForm({ ...destForm, subtitleFr: e.target.value })} placeholder="Sous-titre (ex : Guadeloupe · Grande-Terre)" className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            <div className="grid grid-cols-2 gap-2">
              <input type="number" step="0.0001" value={destForm.latitude} onChange={(e) => setDestForm({ ...destForm, latitude: Number(e.target.value) })} placeholder="Latitude" className="px-3 py-2 border border-slate-300 rounded-lg tabular-nums" />
              <input type="number" step="0.0001" value={destForm.longitude} onChange={(e) => setDestForm({ ...destForm, longitude: Number(e.target.value) })} placeholder="Longitude" className="px-3 py-2 border border-slate-300 rounded-lg tabular-nums" />
            </div>
            <textarea rows={2} value={destForm.tourismOverview} onChange={(e) => setDestForm({ ...destForm, tourismOverview: e.target.value })} placeholder="Présentation touristique SEO..." className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
            <button type="submit" className="w-full py-2.5 bg-[#0284C7] text-white font-semibold rounded-lg cursor-pointer">
              Créer la destination
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-2 max-h-[440px] overflow-y-auto text-xs">
            <h2 className="text-base font-semibold text-slate-900 mb-2">Destinations actives ({overview.destinations.length})</h2>
            {overview.destinations.map((d) => (
              <div key={d.id} className="flex items-center justify-between border-b border-slate-100 pb-2">
                <div>
                  <p className="font-semibold text-slate-900">
                    {d.titleFr}{' '}
                    <span className="font-normal text-slate-500">
                      ({d.level === 'city' ? 'Ville' : d.level === 'region' ? 'Région' : d.level === 'country' ? 'Pays' : d.level})
                    </span>
                  </p>
                  <p className="font-mono text-[11px] text-slate-500">{d.urlPath}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleDestination(d.id)}
                  className={`px-3 py-1 rounded font-semibold cursor-pointer ${d.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}
                >
                  {d.isActive ? 'Active' : 'Désactivée'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'payments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
            <h2 className="text-base font-semibold text-slate-900">Activation des moyens de paiement</h2>
            {overview.paymentMethods.map((m) => (
              <div key={m.code} className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <div>
                  <p className="font-semibold text-slate-900">{m.label}</p>
                  <p className="text-slate-500">Devises : {m.supportedCurrencies.join(', ')}</p>
                </div>
                <button
                  type="button"
                  onClick={() => handleTogglePaymentMethod(m.code)}
                  className={`px-3 py-1.5 rounded-lg font-semibold cursor-pointer ${
                    m.enabled ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {m.enabled ? 'Activé' : 'Désactivé'}
                </button>
              </div>
            ))}
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
            <h2 className="text-base font-semibold text-slate-900">Codes promotionnels</h2>
            <form onSubmit={handleCreateCoupon} className="flex gap-2">
              <input required value={newCouponCode} onChange={(e) => setNewCouponCode(e.target.value)} placeholder="CODE20" className="flex-1 px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase" />
              <input type="number" min={1} max={90} value={newCouponPct} onChange={(e) => setNewCouponPct(Number(e.target.value))} className="w-20 px-3 py-2 border border-slate-300 rounded-lg tabular-nums" />
              <button type="submit" className="px-3.5 py-2 bg-[#0F172A] text-white font-semibold rounded-lg cursor-pointer">Ajouter</button>
            </form>
            <div className="space-y-1.5 pt-2 border-t border-slate-100 tabular-nums">
              {overview.coupons.map((c) => (
                <p key={c.id}>
                  <span className="font-mono font-semibold text-[#0284C7]">{c.code}</span> · -{c.discountPct}% · {c.currentUses}/{c.maxUses} util.
                </p>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'settings' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form onSubmit={handleSaveSettings} className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
            <h2 className="text-base font-semibold text-slate-900">Paramètres commerciaux &amp; Contact</h2>
            <div>
              <label className="block text-slate-600 mb-1 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#0284C7]" />
                E-mail officiel de la plateforme
              </label>
              <input
                type="email"
                required
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="solearesvationa@gmail.com"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-slate-600 mb-1 flex items-center gap-1.5">
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                Numéro WhatsApp officiel (avec indicatif pays)
              </label>
              <input
                type="tel"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="Ex : +590 690 00 00 00 ou +33 6 00 00 00 00"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Affiché dans le pied de page, les fiches logements (par défaut) et l’assistance services touristiques.
              </p>
              {whatsappNumber.trim() && buildWhatsAppUrl(whatsappNumber) && (
                <a
                  href={buildWhatsAppUrl(whatsappNumber)!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline mt-1"
                >
                  <MessageCircle className="w-3 h-3" />
                  Tester le lien WhatsApp
                </a>
              )}
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Commission plateforme par défaut (%)</label>
              <input type="number" step="0.5" value={commissionPct} onChange={(e) => setCommissionPct(Number(e.target.value))} className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums" />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Frais de service voyageur (%)</label>
              <input type="number" step="0.5" value={serviceFeePct} onChange={(e) => setServiceFeePct(Number(e.target.value))} className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums" />
            </div>
            <div>
              <label className="block text-slate-600 mb-1">Acompte standard (%)</label>
              <input type="number" value={depositPct} onChange={(e) => setDepositPct(Number(e.target.value))} className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums" />
            </div>

            <div className="pt-3 border-t border-slate-200 space-y-3">
              <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Landmark className="w-3.5 h-3.5 text-[#0284C7]" />
                RIB du compte bancaire (Virement bancaire PCS)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-slate-600 mb-1">Titulaire du compte</label>
                  <input
                    type="text"
                    value={pcsBank.accountHolder}
                    onChange={(e) => setPcsBank({ ...pcsBank, accountHolder: e.target.value })}
                    placeholder="Nom / Raison sociale"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Établissement / Banque</label>
                  <input
                    type="text"
                    value={pcsBank.bankName}
                    onChange={(e) => setPcsBank({ ...pcsBank, bankName: e.target.value })}
                    placeholder="Compte PCS"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">IBAN</label>
                <input
                  type="text"
                  value={pcsBank.iban}
                  onChange={(e) => setPcsBank({ ...pcsBank, iban: e.target.value })}
                  placeholder="FR76 XXXX XXXX XXXX XXXX XXXX XXX"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase tabular-nums"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-slate-600 mb-1">Code BIC / SWIFT</label>
                  <input
                    type="text"
                    value={pcsBank.bic}
                    onChange={(e) => setPcsBank({ ...pcsBank, bic: e.target.value })}
                    placeholder="SCSYFRP2"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Type de paiement</label>
                  <input
                    type="text"
                    value={pcsBank.paymentType || ''}
                    onChange={(e) => setPcsBank({ ...pcsBank, paymentType: e.target.value })}
                    placeholder="INSTANTANÉ"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg uppercase"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Domiciliation</label>
                  <input
                    type="text"
                    value={pcsBank.domiciliation || ''}
                    onChange={(e) => setPcsBank({ ...pcsBank, domiciliation: e.target.value })}
                    placeholder="France"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div>
                  <label className="block text-slate-600 mb-1">Code Banque</label>
                  <input
                    type="text"
                    value={pcsBank.bankCode || ''}
                    onChange={(e) => setPcsBank({ ...pcsBank, bankCode: e.target.value })}
                    placeholder="5 chiffres"
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Guichet</label>
                  <input
                    type="text"
                    value={pcsBank.branchCode || ''}
                    onChange={(e) => setPcsBank({ ...pcsBank, branchCode: e.target.value })}
                    placeholder="5 chiffres"
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">N° Compte</label>
                  <input
                    type="text"
                    value={pcsBank.accountNumber || ''}
                    onChange={(e) => setPcsBank({ ...pcsBank, accountNumber: e.target.value })}
                    placeholder="11 car."
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">Clé RIB</label>
                  <input
                    type="text"
                    value={pcsBank.ribKey || ''}
                    onChange={(e) => setPcsBank({ ...pcsBank, ribKey: e.target.value })}
                    placeholder="2 chiffres"
                    className="w-full px-2.5 py-2 border border-slate-300 rounded-lg font-mono tabular-nums"
                  />
                </div>
              </div>
            </div>

            {settingsError && <p className="text-xs text-rose-700 bg-rose-50 p-2 rounded-lg">{settingsError}</p>}
            {settingsFeedback && <p className="text-xs text-emerald-700 bg-emerald-50 p-2 rounded-lg">{settingsFeedback}</p>}
            <button type="submit" className="px-4 py-2 bg-[#0284C7] text-white font-semibold rounded-lg whitespace-nowrap cursor-pointer">
              Enregistrer
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
            <h2 className="text-base font-semibold text-slate-900">Utilisateurs &amp; Matrice des rôles</h2>
            <div className="space-y-2">
              {overview.users.map((u) => (
                <div key={u.id} className="flex justify-between items-center border-b border-slate-100 pb-2">
                  <div>
                    <p className="font-semibold text-slate-900">{u.firstName} {u.lastName}</p>
                    <p className="text-slate-500">{u.email}</p>
                  </div>
                  <span className="text-slate-700 font-medium">{u.roles.map((r) => ADMIN_ROLE_LABELS[r] || r).join(' · ')}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
