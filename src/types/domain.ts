export type LanguageCode = 'fr' | 'en' | 'es' | 'pt';
export type CurrencyCode = 'EUR' | 'USD' | 'XOF' | 'XAF';

export type UserRole =
  | 'traveler'
  | 'owner'
  | 'agency'
  | 'provider'
  | 'super_admin'
  | 'admin'
  | 'manager'
  | 'accountant'
  | 'customer_service'
  | 'moderator';

export type PropertyType =
  | 'villa'
  | 'maison'
  | 'appartement'
  | 'studio'
  | 'bungalow'
  | 'chalet'
  | 'residence'
  | 'maison_hotes'
  | 'hebergement_touristique';

export type PaymentProviderCode =
  | 'pcs'
  | 'visa_mastercard'
  | 'cb_france'
  | 'ancv_connect'
  | 'wero_france'
  | 'alma_3x'
  | 'mtn_mobile_money'
  | 'moov_money'
  | 'fedapay'
  | 'kkiapay'
  | 'bank_transfer'
  | 'admin_manual';

export interface Country {
  id: string;
  slug: string;
  nameFr: string;
  isoCode: string;
  defaultCurrency: CurrencyCode;
  seoTitle: string;
  seoDescription: string;
  heroImage: string;
  isActive: boolean;
  sortOrder: number;
}

export interface Territory {
  id: string;
  countryId: string;
  slug: string;
  nameFr: string;
  territoryType: 'metropolitan' | 'overseas' | 'peninsula' | 'islands';
  isActive: boolean;
}

export interface Region {
  id: string;
  countryId: string;
  territoryId?: string;
  slug: string;
  nameFr: string;
  latitude: number;
  longitude: number;
  seoTitle: string;
  seoDescription: string;
  heroImage: string;
  isActive: boolean;
}

export interface Department {
  id: string;
  regionId: string;
  code: string;
  slug: string;
  nameFr: string;
  isActive: boolean;
}

export interface City {
  id: string;
  departmentId: string;
  regionId: string;
  countryId: string;
  slug: string;
  nameFr: string;
  postalCode?: string;
  latitude: number;
  longitude: number;
  isActive: boolean;
}

export interface Neighborhood {
  id: string;
  cityId: string;
  slug: string;
  nameFr: string;
  latitude: number;
  longitude: number;
}

export interface Destination {
  id: string;
  slug: string;
  urlPath: string;
  level: 'country' | 'region' | 'city';
  countryId: string;
  territoryId?: string;
  regionId?: string;
  departmentId?: string;
  cityId?: string;
  titleFr: string;
  subtitleFr: string;
  tourismOverview: string;
  travelTips: string;
  seoTitle: string;
  seoDescription: string;
  heroImage: string;
  latitude: number;
  longitude: number;
  isPopular: boolean;
  isActive: boolean;
}

export type AmenityCode =
  | 'piscine'
  | 'piscine_privee'
  | 'piscine_partagee'
  | 'piscine_chauffee'
  | 'climatisation'
  | 'wifi'
  | 'jardin'
  | 'terrasse'
  | 'balcon'
  | 'vue_mer'
  | 'jacuzzi'
  | 'parking'
  | 'animaux_acceptes'
  | 'cuisine_equipee';

export interface Property {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerType: 'individual' | 'agency';
  ownerVerified: boolean;
  ownerWhatsapp?: string;
  slug: string;
  title: string;
  propertyType: PropertyType;
  countryId: string;
  territoryId?: string;
  regionId: string;
  departmentId?: string;
  cityId: string;
  neighborhoodId?: string;
  destinationId: string;
  cityName: string;
  regionName: string;
  countryName: string;
  neighborhoodName?: string;
  description: string;
  addressZone: string;
  latitude: number;
  longitude: number;
  maxGuests: number;
  bedrooms: number;
  beds: number;
  bathrooms: number;
  nightlyRateEur: number;
  cleaningFeeEur: number;
  touristTaxPerNightEur: number;
  securityDepositEur: number;
  distanceBeachM: number;
  distanceCenterM: number;
  bookingMode: 'instant' | 'request';
  cancellationPolicy: 'flexible' | 'moderate' | 'strict';
  houseRules: string;
  videoUrl?: string;
  photos: string[];
  amenities: AmenityCode[];
  servicesIncluded: string[];
  isFeatured: boolean;
  isLuxury: boolean;
  isBudget: boolean;
  isPromo: boolean;
  promoDiscountPct: number;
  isNew: boolean;
  moderationStatus: 'pending' | 'approved' | 'rejected' | 'inactive';
  averageRating: number;
  reviewCount: number;
  createdAt: string;
}

export interface AvailabilityBlock {
  id: string;
  propertyId: string;
  dateStart: string; // YYYY-MM-DD
  dateEnd: string;   // YYYY-MM-DD (checkout exclusive)
  status: 'blocked' | 'booked';
  bookingId?: string;
  note?: string;
}

export interface PricingRule {
  id: string;
  propertyId: string;
  label: string;
  dateStart: string;
  dateEnd: string;
  nightlyRateEur: number;
  minNights: number;
}

export interface BookingHistoryEvent {
  timestamp: string;
  actor: string;
  event: string;
  detail: string;
}

export interface Booking {
  id: string;
  referenceCode: string;
  propertyId: string;
  propertyTitle: string;
  propertyCity: string;
  propertyPhoto: string;
  ownerId: string;
  travelerUserId?: string;
  guestFirstName: string;
  guestLastName: string;
  guestEmail: string;
  guestPhone: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  children: number;
  nights: number;
  nightlySubtotalEur: number;
  cleaningFeeEur: number;
  touristTaxEur: number;
  serviceFeeEur: number;
  servicesSubtotalEur?: number;
  selectedServiceIds?: string[];
  discountEur: number;
  totalEur: number;
  depositDueEur: number;
  amountPaidEur: number;
  balanceDueEur: number;
  balanceDueDate?: string;
  transactionCurrency: CurrencyCode;
  conversionRate: number;
  amountChargedTxCurrency: number;
  bookingMode: 'instant' | 'request';
  status:
    | 'pending_owner'
    | 'pending_payment'
    | 'deposit_paid'
    | 'confirmed'
    | 'modification_requested'
    | 'cancelled'
    | 'completed'
    | 'refunded';
  couponCode?: string;
  specialRequests?: string;
  history: BookingHistoryEvent[];
  createdAt: string;
}

export interface PaymentMethodConfig {
  code: PaymentProviderCode;
  label: string;
  description: string;
  supportedCountries: string[];
  supportedCurrencies: CurrencyCode[];
  enabled: boolean;
  requiresAdminValidation: boolean;
  webhookVerificationRequired: boolean;
}

export interface PaymentRecord {
  id: string;
  bookingId?: string;
  subscriptionId?: string;
  serviceBookingId?: string;
  provider: PaymentProviderCode;
  paymentStage: 'deposit' | 'balance' | 'full' | 'subscription' | 'service';
  amountEur: number;
  currency: CurrencyCode;
  conversionRate: number;
  amountCharged: number;
  externalTxRef: string;
  webhookVerified: boolean;
  status: 'pending' | 'awaiting_verification' | 'succeeded' | 'failed' | 'refunded';
  verifiedAt?: string;
  createdAt: string;
}

export interface CommissionRecord {
  id: string;
  bookingId: string;
  bookingReference: string;
  ownerId: string;
  ownerName: string;
  grossAmountEur: number;
  commissionRatePct: number;
  commissionAmountEur: number;
  ownerNetEur: number;
  status: 'accrued' | 'payable' | 'paid_out';
  createdAt: string;
}

export interface SubscriptionPlan {
  id: string;
  code: 'STARTER' | 'PROFESSIONNEL' | 'BUSINESS';
  nameFr: string;
  tagline: string;
  monthlyPriceEur: number;
  maxProperties: number;
  commissionRatePct: number;
  features: string[];
  isActive: boolean;
}

export interface PayoutRequest {
  id: string;
  ownerId: string;
  ownerName: string;
  amountEur: number;
  method: string;
  status: 'requested' | 'approved' | 'paid' | 'rejected';
  reference: string;
  requestedAt: string;
  processedAt?: string;
}

export interface Review {
  id: string;
  bookingId: string;
  propertyId: string;
  authorName: string;
  cleanliness: number;
  comfort: number;
  location: number;
  hospitality: number;
  valueForMoney: number;
  servicesScore: number;
  overallRating: number;
  comment: string;
  isPublished: boolean;
  createdAt: string;
}

export interface TouristService {
  id: string;
  slug: string;
  nameFr: string;
  category: 'transfer' | 'car_rental' | 'excursion' | 'guided_tour' | 'concierge' | 'custom';
  destinationId: string;
  destinationName: string;
  providerName: string;
  description: string;
  conditions: string;
  priceEur: number;
  photoUrl: string;
  isAvailable: boolean;
}

export interface ServiceBooking {
  id: string;
  serviceId: string;
  serviceName: string;
  bookingId?: string;
  customerName: string;
  customerEmail: string;
  serviceDate: string;
  participants: number;
  totalEur: number;
  paymentProvider: PaymentProviderCode;
  status: 'pending' | 'confirmed' | 'cancelled';
  createdAt: string;
}

export interface Conversation {
  id: string;
  propertyId?: string;
  propertyTitle?: string;
  bookingId?: string;
  travelerEmail: string;
  travelerName: string;
  ownerId: string;
  ownerName: string;
  subject: string;
  createdAt: string;
  messages: {
    id: string;
    senderRole: 'traveler' | 'owner' | 'admin';
    senderName: string;
    body: string;
    isRead: boolean;
    createdAt: string;
  }[];
}

export interface Coupon {
  id: string;
  code: string;
  discountPct: number;
  validUntil: string;
  maxUses: number;
  currentUses: number;
  isActive: boolean;
}

export interface NotificationItem {
  id: string;
  recipientEmail: string;
  notificationType: string;
  title: string;
  body: string;
  channel: 'in_app' | 'email' | 'both';
  isRead: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorEmail: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string;
  detail: string;
  createdAt: string;
}

export interface BlogArticle {
  id: string;
  slug: string;
  title: string;
  destinationSlug: string;
  excerpt: string;
  content: string;
  publishedAt: string;
}

export interface PublicUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  roles: UserRole[];
  ownerId?: string;
  ownerProfile?: {
    id: string;
    entityType: 'individual' | 'agency';
    companyName?: string;
    verificationStatus: 'pending' | 'verified' | 'rejected';
    subscriptionPlanCode: 'STARTER' | 'PROFESSIONNEL' | 'BUSINESS';
    customCommissionRatePct?: number;
    whatsappNumber?: string;
  };
  loyaltyPoints: number;
  referralCode: string;
  favorites: string[];
}

export interface PcsBankAccount {
  accountHolder: string;
  bankName: string;
  iban: string;
  bic: string;
  paymentType?: string;
  bankCode?: string;
  branchCode?: string;
  accountNumber?: string;
  ribKey?: string;
  domiciliation?: string;
}
