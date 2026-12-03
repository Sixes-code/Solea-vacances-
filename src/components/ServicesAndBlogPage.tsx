import React, { useState } from 'react';
import { Calendar, CheckCircle2, Compass, MessageCircle } from 'lucide-react';
import type {
  BlogArticle,
  CurrencyCode,
  PaymentMethodConfig,
  PaymentProviderCode,
  PublicUser,
  ServiceBooking,
  TouristService,
} from '../types/domain.ts';
import { apiRequest } from '../lib/api.ts';
import { formatMoney } from '../lib/i18n.ts';
import { buildWhatsAppUrl } from '../lib/whatsapp.ts';

interface ServicesAndBlogProps {
  services: TouristService[];
  blogArticles: BlogArticle[];
  currency: CurrencyCode;
  rates: Record<CurrencyCode, number>;
  paymentMethods: PaymentMethodConfig[];
  whatsappNumber?: string;
  user: PublicUser | null;
}

const CATEGORY_LABELS: Record<TouristService['category'], string> = {
  transfer: 'Transfert aéroport',
  car_rental: 'Location de voiture',
  excursion: 'Excursion nautique',
  guided_tour: 'Visite touristique',
  concierge: 'Conciergerie privée',
  custom: 'Service personnalisé',
};

export const ServicesAndBlogPage: React.FC<ServicesAndBlogProps> = ({
  services,
  blogArticles,
  currency,
  rates,
  paymentMethods,
  whatsappNumber,
  user,
}) => {
  const [selectedService, setSelectedService] = useState<TouristService | null>(null);
  const [customerName, setCustomerName] = useState(user ? `${user.firstName} ${user.lastName}` : '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');
  const [serviceDate, setServiceDate] = useState('2027-01-14');
  const [participants, setParticipants] = useState(2);
  const [provider, setProvider] = useState<PaymentProviderCode>(paymentMethods[0]?.code || 'pcs');
  const [confirmation, setConfirmation] = useState<ServiceBooking | null>(null);
  const [activeArticle, setActiveArticle] = useState<BlogArticle | null>(null);

  const waUrl = buildWhatsAppUrl(
    whatsappNumber,
    'Bonjour SoleaVacances, je souhaite organiser un service touristique (transfert, excursion ou conciergerie).'
  );

  const handleBookService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedService) return;
    const res = await apiRequest<{ serviceBooking: ServiceBooking }>('/api/services/book', {
      method: 'POST',
      body: JSON.stringify({
        serviceId: selectedService.id,
        customerName,
        customerEmail,
        serviceDate,
        participants,
        paymentProvider: provider,
      }),
    });
    setConfirmation(res.serviceBooking);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-12">
      <section className="space-y-6">
        <div className="border-b border-slate-200 pb-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-[#0284C7]">Prestataires locaux vérifiés</p>
            <h1 className="text-3xl font-semibold text-slate-900 mt-1">Services touristiques complémentaires</h1>
            <p className="text-sm text-slate-600 mt-1">
              Transferts aéroport, locations de véhicules, excursions vers Petite-Terre, visites et conciergerie à domicile.
            </p>
          </div>
          {waUrl && (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Assistance WhatsApp
            </a>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {services.map((srv) => (
            <article key={srv.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[16/10] bg-slate-100">
                <img
                  src={srv.photoUrl}
                  alt={srv.nameFr}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div>
                  <p className="text-xs text-[#0284C7] font-medium">
                    {CATEGORY_LABELS[srv.category]} · {srv.destinationName}
                  </p>
                  <h2 className="text-base font-semibold text-slate-900 mt-1">{srv.nameFr}</h2>
                  <p className="text-xs text-slate-600 mt-2 leading-relaxed">{srv.description}</p>
                  <p className="text-[11px] text-slate-500 mt-2">
                    Prestataire : {srv.providerName} · {srv.conditions}
                  </p>
                </div>
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between">
                  <span className="text-base font-bold text-slate-900 tabular-nums">
                    {formatMoney(srv.priceEur, currency, rates)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedService(srv);
                      setConfirmation(null);
                    }}
                    className="px-4 py-2 bg-[#0F172A] hover:bg-[#0284C7] text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    Réserver
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Guides & Blog Touristique */}
      <section className="space-y-6 pt-4 border-t border-slate-200">
        <div className="flex items-center gap-2">
          <Compass className="w-5 h-5 text-[#0284C7]" />
          <h2 className="text-2xl font-semibold text-slate-900">Carnets de destination &amp; Guides pratiques</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {blogArticles.map((art) => (
            <article key={art.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between">
              <div>
                <p className="text-xs text-slate-500 tabular-nums">{art.publishedAt}</p>
                <h3 className="text-base font-semibold text-slate-900 mt-1">{art.title}</h3>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">{art.excerpt}</p>
              </div>
              <button
                type="button"
                onClick={() => setActiveArticle(art)}
                className="mt-4 text-left text-xs font-semibold text-[#0284C7] hover:underline cursor-pointer"
              >
                Lire l’article →
              </button>
            </article>
          ))}
        </div>
      </section>

      {/* Modal Service Booking */}
      {selectedService && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex justify-between items-start">
              <div>
                <p className="text-xs font-semibold text-[#0284C7]">{selectedService.providerName}</p>
                <h3 className="text-lg font-semibold text-slate-900">{selectedService.nameFr}</h3>
              </div>
              <button type="button" onClick={() => setSelectedService(null)} className="text-xs text-slate-500 cursor-pointer">
                Fermer
              </button>
            </div>

            {confirmation ? (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 space-y-2 text-xs text-emerald-900">
                <div className="flex items-center gap-2 font-semibold text-sm">
                  <CheckCircle2 className="w-4 h-4" />
                  Prestation confirmée
                </div>
                <p className="tabular-nums">
                  {confirmation.serviceDate} · {confirmation.participants} participant(s) ·{' '}
                  {formatMoney(confirmation.totalEur, currency, rates, true)}
                </p>
              </div>
            ) : (
              <form onSubmit={handleBookService} className="space-y-3 text-xs">
                <input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Nom complet" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
                <input required type="email" value={customerEmail} onChange={(e) => setCustomerEmail(e.target.value)} placeholder="Adresse e-mail" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-slate-600 mb-1 flex items-center gap-1"><Calendar className="w-3 h-3" /> Date</label>
                    <input type="date" required value={serviceDate} onChange={(e) => setServiceDate(e.target.value)} className="w-full px-3 py-2 border border-slate-300 rounded-lg" />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">Participants</label>
                    <input type="number" min={1} max={15} value={participants} onChange={(e) => setParticipants(Number(e.target.value))} className="w-full px-3 py-2 border border-slate-300 rounded-lg tabular-nums" />
                  </div>
                </div>
                <select value={provider} onChange={(e) => setProvider(e.target.value as PaymentProviderCode)} className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white">
                  {paymentMethods.map((m) => (
                    <option key={m.code} value={m.code}>{m.label}</option>
                  ))}
                </select>
                <div className="flex items-center justify-between pt-2 border-t border-slate-100 font-semibold text-sm">
                  <span>Total</span>
                  <span className="tabular-nums">{formatMoney(selectedService.priceEur * participants, currency, rates, true)}</span>
                </div>
                <button type="submit" className="w-full py-2.5 bg-[#0284C7] text-white font-semibold rounded-lg cursor-pointer">
                  Confirmer la prestation
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal Article */}
      {activeArticle && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 space-y-3">
            <div className="flex justify-between items-start">
              <h3 className="text-xl font-semibold text-slate-900">{activeArticle.title}</h3>
              <button type="button" onClick={() => setActiveArticle(null)} className="text-xs text-slate-500 cursor-pointer">Fermer</button>
            </div>
            <p className="text-xs text-slate-500 tabular-nums">{activeArticle.publishedAt}</p>
            <p className="text-sm text-slate-700 leading-relaxed">{activeArticle.content}</p>
          </div>
        </div>
      )}
    </div>
  );
};
