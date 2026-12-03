import type { AmenityCode, CurrencyCode, LanguageCode, PropertyType } from '../types/domain.ts';

export const CURRENCY_META: Record<CurrencyCode, { symbol: string; label: string; decimals: number }> = {
  EUR: { symbol: '€', label: 'EUR (€)', decimals: 0 },
  USD: { symbol: '$', label: 'USD ($)', decimals: 0 },
  XOF: { symbol: 'FCFA', label: 'XOF (FCFA)', decimals: 0 },
  XAF: { symbol: 'FCFA', label: 'XAF (FCFA)', decimals: 0 },
};

export function formatMoney(
  amountEur: number,
  currency: CurrencyCode,
  rates: Record<CurrencyCode, number>,
  forceDecimals = false
): string {
  const rate = rates[currency] ?? 1;
  const converted = amountEur * rate;
  const meta = CURRENCY_META[currency];
  const digits = forceDecimals && currency !== 'XOF' && currency !== 'XAF' ? 2 : meta.decimals;
  const formatted = new Intl.NumberFormat('fr-FR', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(converted);

  if (currency === 'USD') return `$${formatted}`;
  if (currency === 'EUR') return `${formatted} €`;
  return `${formatted} ${meta.symbol}`;
}

export const PROPERTY_TYPE_LABELS: Record<PropertyType, string> = {
  villa: 'Villa',
  maison: 'Maison de vacances',
  appartement: 'Appartement',
  studio: 'Studio',
  bungalow: 'Bungalow',
  chalet: 'Chalet',
  residence: 'Résidence',
  maison_hotes: "Maison d'hôtes",
  hebergement_touristique: 'Hébergement touristique',
};

export const AMENITY_LABELS: Record<AmenityCode, string> = {
  piscine: 'Piscine',
  piscine_privee: 'Piscine privée',
  piscine_partagee: 'Piscine partagée',
  piscine_chauffee: 'Piscine chauffée',
  climatisation: 'Climatisation',
  wifi: 'Wi-Fi haut débit',
  jardin: 'Jardin',
  terrasse: 'Terrasse',
  balcon: 'Balcon',
  vue_mer: 'Vue sur mer',
  jacuzzi: 'Jacuzzi',
  parking: 'Parking privé',
  animaux_acceptes: 'Animaux acceptés',
  cuisine_equipee: 'Cuisine équipée',
};

export const BOOKING_STATUS_LABELS: Record<string, string> = {
  pending_owner: 'En attente de validation propriétaire',
  pending_payment: 'En attente du virement PCS',
  deposit_paid: 'Acompte 35 % validé',
  confirmed: 'Réservation confirmée',
  modification_requested: 'Modification demandée',
  cancelled: 'Annulée',
  completed: 'Séjour terminé',
  refunded: 'Remboursée',
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: 'En attente',
  awaiting_verification: 'Virement PCS à valider',
  succeeded: 'Validé & encaissé',
  failed: 'Échoué',
  refunded: 'Remboursé',
};

export const PAYMENT_STAGE_LABELS: Record<string, string> = {
  deposit: 'Acompte (35 %)',
  balance: 'Solde (65 %)',
  full: 'Paiement intégral',
  subscription: 'Abonnement',
  service: 'Prestation touristique',
};

export const MODERATION_STATUS_LABELS: Record<string, string> = {
  approved: 'Publiée',
  pending: 'En attente de validation',
  rejected: 'Refusée',
  inactive: 'Désactivée',
};

export const UI_TRANSLATIONS: Record<
  LanguageCode,
  {
    heroKicker: string;
    heroTitle: string;
    heroSubtitle: string;
    searchBtn: string;
    destinationPlaceholder: string;
    checkIn: string;
    checkOut: string;
    adults: string;
    children: string;
    perNight: string;
    bookNow: string;
    viewProperty: string;
    popularDestinations: string;
    recommendedStays: string;
    ownerSpace: string;
    touristServices: string;
  }
> = {
  fr: {
    heroKicker: 'France · Antilles · Espagne · Méditerranée',
    heroTitle: 'Villas avec piscine, maisons côtières et séjours vérifiés',
    heroSubtitle:
      'De Saint-François en Guadeloupe aux bastides de Provence et criques de Costa Brava, réservez en direct auprès de propriétaires et agences sélectionnés.',
    searchBtn: 'Rechercher',
    destinationPlaceholder: 'Saint-François, Guadeloupe, Costa Brava...',
    checkIn: 'Arrivée',
    checkOut: 'Départ',
    adults: 'Adultes',
    children: 'Enfants',
    perNight: '/ nuit',
    bookNow: 'Réserver',
    viewProperty: 'Consulter',
    popularDestinations: 'Destinations populaires',
    recommendedStays: 'Locations recommandées',
    ownerSpace: 'Espace propriétaire',
    touristServices: 'Services touristiques',
  },
  en: {
    heroKicker: 'France · Caribbean · Spain · Mediterranean',
    heroTitle: 'Pool villas, coastal homes and verified holiday rentals',
    heroSubtitle:
      'From Saint-François in Guadeloupe to Provence estates and Costa Brava coves, book directly with verified owners and local agencies.',
    searchBtn: 'Search',
    destinationPlaceholder: 'Saint-François, Guadeloupe, Costa Brava...',
    checkIn: 'Check-in',
    checkOut: 'Check-out',
    adults: 'Adults',
    children: 'Children',
    perNight: '/ night',
    bookNow: 'Book stay',
    viewProperty: 'View details',
    popularDestinations: 'Popular destinations',
    recommendedStays: 'Recommended rentals',
    ownerSpace: 'Owner portal',
    touristServices: 'Tourist services',
  },
  es: {
    heroKicker: 'Francia · Caribe · España · Mediterráneo',
    heroTitle: 'Villas con piscina, casas costeras y estancias verificadas',
    heroSubtitle:
      'Desde Saint-François en Guadalupe hasta Provenza y la Costa Brava, reserve con propietarios y agencias locales verificadas.',
    searchBtn: 'Buscar',
    destinationPlaceholder: 'Saint-François, Guadalupe, Costa Brava...',
    checkIn: 'Llegada',
    checkOut: 'Salida',
    adults: 'Adultos',
    children: 'Niños',
    perNight: '/ noche',
    bookNow: 'Reservar',
    viewProperty: 'Ver alojamiento',
    popularDestinations: 'Destinos populares',
    recommendedStays: 'Alojamientos recomendados',
    ownerSpace: 'Espacio propietario',
    touristServices: 'Servicios turísticos',
  },
  pt: {
    heroKicker: 'França · Caribe · Espanha · Mediterrâneo',
    heroTitle: 'Villas com piscina, casas costeiras e estadias verificadas',
    heroSubtitle:
      'De Saint-François em Guadalupe à Provença e Algarve, reserve diretamente com proprietários e agências verificadas.',
    searchBtn: 'Pesquisar',
    destinationPlaceholder: 'Saint-François, Guadalupe, Algarve...',
    checkIn: 'Chegada',
    checkOut: 'Partida',
    adults: 'Adultos',
    children: 'Crianças',
    perNight: '/ noite',
    bookNow: 'Reservar',
    viewProperty: 'Consultar',
    popularDestinations: 'Destinos populares',
    recommendedStays: 'Alojamentos recomendados',
    ownerSpace: 'Área do proprietário',
    touristServices: 'Serviços turísticos',
  },
};
