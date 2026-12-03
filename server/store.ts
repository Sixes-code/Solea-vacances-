import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  AuditLog,
  AvailabilityBlock,
  BlogArticle,
  Booking,
  City,
  CommissionRecord,
  Conversation,
  Country,
  Coupon,
  CurrencyCode,
  Department,
  Destination,
  LanguageCode,
  Neighborhood,
  NotificationItem,
  PaymentMethodConfig,
  PaymentRecord,
  PayoutRequest,
  PcsBankAccount,
  PricingRule,
  Property,
  PublicUser,
  Region,
  Review,
  ServiceBooking,
  SubscriptionPlan,
  Territory,
  TouristService,
  UserRole,
} from '../src/types/domain.ts';
import {
  SEED_AVAILABILITY,
  SEED_BLOG_ARTICLES,
  SEED_BOOKINGS,
  SEED_CITIES,
  SEED_COMMISSIONS,
  SEED_CONVERSATIONS,
  SEED_COUNTRIES,
  SEED_COUPONS,
  SEED_DEPARTMENTS,
  SEED_DESTINATIONS,
  SEED_NEIGHBORHOODS,
  SEED_NOTIFICATIONS,
  SEED_PAYMENT_METHODS,
  SEED_PAYMENTS,
  SEED_PAYOUTS,
  SEED_PRICING_RULES,
  SEED_PROPERTIES,
  SEED_REGIONS,
  SEED_REVIEWS,
  SEED_SERVICE_BOOKINGS,
  SEED_SUBSCRIPTION_PLANS,
  SEED_TERRITORIES,
  SEED_TOURIST_SERVICES,
} from './seedData.ts';
import { hashPassword } from './security.ts';

export interface StoredUser {
  id: string;
  email: string;
  passwordHash: string;
  firstName: string;
  lastName: string;
  phone?: string;
  roles: UserRole[];
  ownerId?: string;
  loyaltyPoints: number;
  referralCode: string;
  referredBy?: string;
  favorites: string[];
  isActive: boolean;
  createdAt: string;
}

export interface StoredOwner {
  id: string;
  userId: string;
  entityType: 'individual' | 'agency';
  companyName?: string;
  siretOrReg?: string;
  verificationStatus: 'pending' | 'verified' | 'rejected';
  customCommissionRatePct?: number;
  subscriptionPlanCode: 'STARTER' | 'PROFESSIONNEL' | 'BUSINESS';
  ibanMasked?: string;
  payoutMobileMoney?: string;
  whatsappNumber?: string;
  countryCode: string;
  bio?: string;
  createdAt: string;
}

export interface SiteSettings {
  brandName: string;
  contactEmail: string;
  whatsappNumber: string;
  pcsBankAccount: PcsBankAccount;
  defaultCommissionPct: number;
  serviceFeePct: number;
  defaultDepositPct: number;
  enabledLanguages: LanguageCode[];
  enabledCurrencies: CurrencyCode[];
  currencyRatesFromEur: Record<CurrencyCode, number>;
  adminPasscodeHash?: string | null;
}

export interface NewsletterSubscriber {
  id: string;
  email: string;
  language: LanguageCode;
  subscribedAt: string;
}

export interface ComplaintTicket {
  id: string;
  bookingReference: string;
  customerEmail: string;
  subject: string;
  description: string;
  status: 'open' | 'in_review' | 'resolved';
  createdAt: string;
}

export interface DatabaseState {
  users: StoredUser[];
  owners: StoredOwner[];
  countries: Country[];
  territories: Territory[];
  regions: Region[];
  departments: Department[];
  cities: City[];
  neighborhoods: Neighborhood[];
  destinations: Destination[];
  properties: Property[];
  availability: AvailabilityBlock[];
  pricingRules: PricingRule[];
  bookings: Booking[];
  paymentMethods: PaymentMethodConfig[];
  payments: PaymentRecord[];
  commissions: CommissionRecord[];
  subscriptionPlans: SubscriptionPlan[];
  payouts: PayoutRequest[];
  reviews: Review[];
  touristServices: TouristService[];
  serviceBookings: ServiceBooking[];
  conversations: Conversation[];
  coupons: Coupon[];
  notifications: NotificationItem[];
  auditLogs: AuditLog[];
  blogArticles: BlogArticle[];
  newsletter: NewsletterSubscriber[];
  complaints: ComplaintTicket[];
  settings: SiteSettings;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'soleavacances.db.json');

function createInitialState(): DatabaseState {
  const placeholderHash = hashPassword(crypto.randomBytes(24).toString('hex'));
  const users: StoredUser[] = [
    {
      id: 'user-traveler-1',
      email: 'camille.laurent@exemple.fr',
      passwordHash: placeholderHash,
      firstName: 'Camille',
      lastName: 'Laurent',
      phone: '+33 6 42 18 90 12',
      roles: ['traveler'],
      loyaltyPoints: 420,
      referralCode: 'CAMILLE-SV26',
      favorites: ['prop-sf-01', 'prop-paca-01'],
      isActive: true,
      createdAt: '2026-06-01T10:00:00Z',
    },
    {
      id: 'user-owner-agency',
      email: 'contact@lagon-caraibes.fr',
      passwordHash: placeholderHash,
      firstName: 'Olivier',
      lastName: 'Bélanger',
      phone: '+590 690 44 21 80',
      roles: ['owner', 'agency'],
      ownerId: 'owner-caribbean-1',
      loyaltyPoints: 0,
      referralCode: 'LAGON-PRO',
      favorites: [],
      isActive: true,
      createdAt: '2026-05-01T09:00:00Z',
    },
    {
      id: 'user-owner-ind',
      email: 'claire.deschamps@exemple.fr',
      passwordHash: placeholderHash,
      firstName: 'Claire',
      lastName: 'Deschamps',
      phone: '+33 6 11 22 33 44',
      roles: ['owner'],
      ownerId: 'owner-ind-1',
      loyaltyPoints: 0,
      referralCode: 'CLAIRE-SV',
      favorites: [],
      isActive: true,
      createdAt: '2026-05-15T09:00:00Z',
    },
    {
      id: 'user-owner-med',
      email: 'riviera@maison-collections.fr',
      passwordHash: placeholderHash,
      firstName: 'Sophie',
      lastName: 'Rousseau',
      phone: '+33 4 94 55 12 00',
      roles: ['owner', 'agency'],
      ownerId: 'owner-med-1',
      loyaltyPoints: 0,
      referralCode: 'RIVIERA-PRO',
      favorites: [],
      isActive: true,
      createdAt: '2026-04-01T09:00:00Z',
    },
    {
      id: 'user-admin-1',
      email: 'solearesvationa@gmail.com',
      passwordHash: placeholderHash,
      firstName: 'Georges',
      lastName: 'Atchou',
      roles: ['super_admin', 'admin', 'manager', 'accountant', 'customer_service', 'moderator'],
      loyaltyPoints: 0,
      referralCode: 'ADMIN-SOLEA',
      favorites: [],
      isActive: true,
      createdAt: '2026-01-01T08:00:00Z',
    },
  ];

  const owners: StoredOwner[] = [
    {
      id: 'owner-caribbean-1',
      userId: 'user-owner-agency',
      entityType: 'agency',
      companyName: 'Agence Lagon Caraïbes',
      siretOrReg: 'RCS Pointe-à-Pitre 892 310 442',
      verificationStatus: 'verified',
      customCommissionRatePct: 10,
      subscriptionPlanCode: 'PROFESSIONNEL',
      ibanMasked: 'FR76 •••• •••• 4910',
      countryCode: 'FR',
      bio: 'Agence immobilière spécialisée dans les villas de standing à Saint-François, Sainte-Anne et Le Gosier.',
      createdAt: '2026-05-01T09:00:00Z',
    },
    {
      id: 'owner-ind-1',
      userId: 'user-owner-ind',
      entityType: 'individual',
      companyName: 'Claire & Marc Deschamps',
      verificationStatus: 'verified',
      subscriptionPlanCode: 'STARTER',
      ibanMasked: 'FR76 •••• •••• 8821',
      countryCode: 'FR',
      bio: 'Propriétaires particuliers en Guadeloupe (Raisins Clairs & Anse à la Gourde) et en Bretagne.',
      createdAt: '2026-05-15T09:00:00Z',
    },
    {
      id: 'owner-med-1',
      userId: 'user-owner-med',
      entityType: 'agency',
      companyName: 'Maison Riviera Collections',
      siretOrReg: 'RCS Fréjus 811 490 218',
      verificationStatus: 'verified',
      customCommissionRatePct: 8,
      subscriptionPlanCode: 'BUSINESS',
      ibanMasked: 'FR76 •••• •••• 1190',
      countryCode: 'FR',
      bio: 'Portefeuille méditerranéen : Provence, Corse, Costa Brava, Andalousie, Italie, Portugal et Croatie.',
      createdAt: '2026-04-01T09:00:00Z',
    },
  ];

  return {
    users,
    owners,
    countries: SEED_COUNTRIES,
    territories: SEED_TERRITORIES,
    regions: SEED_REGIONS,
    departments: SEED_DEPARTMENTS,
    cities: SEED_CITIES,
    neighborhoods: SEED_NEIGHBORHOODS,
    destinations: SEED_DESTINATIONS,
    properties: SEED_PROPERTIES,
    availability: SEED_AVAILABILITY,
    pricingRules: SEED_PRICING_RULES,
    bookings: SEED_BOOKINGS,
    paymentMethods: SEED_PAYMENT_METHODS,
    payments: SEED_PAYMENTS,
    commissions: SEED_COMMISSIONS,
    subscriptionPlans: SEED_SUBSCRIPTION_PLANS,
    payouts: SEED_PAYOUTS,
    reviews: SEED_REVIEWS,
    touristServices: SEED_TOURIST_SERVICES,
    serviceBookings: SEED_SERVICE_BOOKINGS,
    conversations: SEED_CONVERSATIONS,
    coupons: SEED_COUPONS,
    notifications: SEED_NOTIFICATIONS,
    auditLogs: [
      {
        id: 'audit-init-1',
        actorEmail: 'system@soleavacances.fr',
        actorRole: 'system',
        action: 'SEED_DATABASE',
        entityType: 'system',
        entityId: 'init',
        detail: 'Initialisation du catalogue de référence Saint-François et des destinations Europe/Antilles.',
        createdAt: '2026-11-01T08:00:00Z',
      },
    ],
    blogArticles: SEED_BLOG_ARTICLES,
    newsletter: [],
    complaints: [],
    settings: {
      brandName: 'SoleaVacances',
      contactEmail: 'solearesvationa@gmail.com',
      whatsappNumber: '+33 7 80 88 54 52',
      pcsBankAccount: {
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
      },
      defaultCommissionPct: 12,
      serviceFeePct: 5,
      defaultDepositPct: 35,
      enabledLanguages: ['fr', 'en', 'es', 'pt'],
      enabledCurrencies: ['EUR', 'USD', 'XOF', 'XAF'],
      currencyRatesFromEur: {
        EUR: 1,
        USD: 1.09,
        XOF: 655.957,
        XAF: 655.957,
      },
      adminPasscodeHash: null,
    },
  };
}

class StoreManager {
  private state: DatabaseState;

  constructor() {
    this.state = this.loadFromDisk();
  }

  private loadFromDisk(): DatabaseState {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf8');
        const parsed = JSON.parse(raw) as DatabaseState;
        if (parsed && Array.isArray(parsed.properties) && Array.isArray(parsed.countries)) {
          let settingsMutated = false;
          if (parsed.settings && (typeof parsed.settings.whatsappNumber !== 'string' || !parsed.settings.whatsappNumber.trim())) {
            parsed.settings.whatsappNumber = '+33 7 80 88 54 52';
            settingsMutated = true;
          }
          if (parsed.settings && (!parsed.settings.contactEmail || parsed.settings.contactEmail === 'atchougeorges80@gmail.com')) {
            parsed.settings.contactEmail = 'solearesvationa@gmail.com';
            settingsMutated = true;
          }
          if (Array.isArray(parsed.users)) {
            const adminUser = parsed.users.find((u) => u.id === 'user-admin-1');
            if (adminUser && adminUser.email === 'atchougeorges80@gmail.com') {
              adminUser.email = 'solearesvationa@gmail.com';
              settingsMutated = true;
            }
          }
          if (parsed.settings && (!parsed.settings.pcsBankAccount || !parsed.settings.pcsBankAccount.iban?.trim())) {
            parsed.settings.pcsBankAccount = {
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
            };
            settingsMutated = true;
          } else if (parsed.settings?.pcsBankAccount && !parsed.settings.pcsBankAccount.paymentType) {
            parsed.settings.pcsBankAccount.paymentType = 'INSTANTANÉ';
            settingsMutated = true;
          }
          if (parsed.settings && parsed.settings.defaultDepositPct === 30) {
            parsed.settings.defaultDepositPct = 35;
            settingsMutated = true;
          }
          if (Array.isArray(parsed.paymentMethods)) {
            const hasPcs = parsed.paymentMethods.some((m) => m.code === 'pcs');
            const pcsSeed = SEED_PAYMENT_METHODS.find((m) => m.code === 'pcs');
            let mutated = settingsMutated;
            if (!hasPcs) {
              parsed.paymentMethods = parsed.paymentMethods.map((m) => ({ ...m, enabled: false }));
              if (pcsSeed) parsed.paymentMethods.unshift(pcsSeed);
              mutated = true;
            } else if (pcsSeed) {
              parsed.paymentMethods = parsed.paymentMethods.map((m) =>
                m.code === 'pcs'
                  ? {
                      ...m,
                      label: pcsSeed.label,
                      description: pcsSeed.description,
                      requiresAdminValidation: pcsSeed.requiresAdminValidation,
                      webhookVerificationRequired: pcsSeed.webhookVerificationRequired,
                    }
                  : m
              );
            }
            const existingCodes = new Set(parsed.paymentMethods.map((m) => m.code));
            const missingMethods = SEED_PAYMENT_METHODS.filter((m) => !existingCodes.has(m.code));
            if (missingMethods.length > 0) {
              parsed.paymentMethods.push(...missingMethods);
              mutated = true;
            }
            if (mutated) {
              this.persistSync(parsed);
            }
          } else {
            parsed.paymentMethods = SEED_PAYMENT_METHODS;
            this.persistSync(parsed);
          }
          return parsed;
        }
      }
    } catch (err) {
      console.error('Failed to read persisted store, re-seeding:', err);
    }
    const fresh = createInitialState();
    this.persistSync(fresh);
    return fresh;
  }

  private persistSync(state: DatabaseState) {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmp = `${DATA_FILE}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, DATA_FILE);
  }

  get db(): DatabaseState {
    return this.state;
  }

  commit() {
    this.persistSync(this.state);
  }

  toPublicUser(user: StoredUser): PublicUser {
    const owner = user.ownerId
      ? this.state.owners.find((o) => o.id === user.ownerId)
      : undefined;
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      roles: user.roles,
      ownerId: user.ownerId,
      ownerProfile: owner
        ? {
            id: owner.id,
            entityType: owner.entityType,
            companyName: owner.companyName,
            verificationStatus: owner.verificationStatus,
            subscriptionPlanCode: owner.subscriptionPlanCode,
            customCommissionRatePct: owner.customCommissionRatePct,
            whatsappNumber: owner.whatsappNumber,
          }
        : undefined,
      loyaltyPoints: user.loyaltyPoints,
      referralCode: user.referralCode,
      favorites: user.favorites,
    };
  }

  addAudit(actorEmail: string, actorRole: string, action: string, entityType: string, entityId: string, detail: string) {
    this.state.auditLogs.unshift({
      id: `audit-${crypto.randomUUID()}`,
      actorEmail,
      actorRole,
      action,
      entityType,
      entityId,
      detail,
      createdAt: new Date().toISOString(),
    });
    if (this.state.auditLogs.length > 300) {
      this.state.auditLogs = this.state.auditLogs.slice(0, 300);
    }
  }

  addNotification(recipientEmail: string, notificationType: string, title: string, body: string, channel: 'in_app' | 'email' | 'both' = 'both') {
    this.state.notifications.unshift({
      id: `notif-${crypto.randomUUID()}`,
      recipientEmail,
      notificationType,
      title,
      body,
      channel,
      isRead: false,
      createdAt: new Date().toISOString(),
    });
  }

  hasDateOverlap(propertyId: string, checkIn: string, checkOut: string, excludeBookingId?: string): boolean {
    const activeBookingOverlap = this.state.bookings.some((b) => {
      if (b.propertyId !== propertyId) return false;
      if (b.id === excludeBookingId) return false;
      if (b.status === 'cancelled' || b.status === 'refunded') return false;
      return b.checkIn < checkOut && b.checkOut > checkIn;
    });
    if (activeBookingOverlap) return true;

    const availOverlap = this.state.availability.some((a) => {
      if (a.propertyId !== propertyId) return false;
      if (a.bookingId && a.bookingId === excludeBookingId) return false;
      return a.dateStart < checkOut && a.dateEnd > checkIn;
    });
    return availOverlap;
  }

  calculateStayQuote(
    property: Property,
    checkIn: string,
    checkOut: string,
    couponCode?: string,
    currency: CurrencyCode = 'EUR',
    selectedServiceIds: string[] = []
  ) {
    const startMs = Date.parse(`${checkIn}T00:00:00Z`);
    const endMs = Date.parse(`${checkOut}T00:00:00Z`);
    const nights = Math.round((endMs - startMs) / (1000 * 60 * 60 * 24));
    if (!Number.isFinite(nights) || nights < 1 || nights > 90) {
      throw new Error('Plage de dates invalide (1 à 90 nuits).');
    }

    const rules = this.state.pricingRules.filter((r) => r.propertyId === property.id);
    let nightlySubtotalEur = 0;

    for (let i = 0; i < nights; i++) {
      const d = new Date(startMs + i * 86400000).toISOString().slice(0, 10);
      const matchedRule = rules.find((r) => d >= r.dateStart && d < r.dateEnd);
      let rate = matchedRule ? matchedRule.nightlyRateEur : property.nightlyRateEur;
      if (property.isPromo && property.promoDiscountPct > 0) {
        rate = Number((rate * (1 - property.promoDiscountPct / 100)).toFixed(2));
      }
      nightlySubtotalEur += rate;
    }

    nightlySubtotalEur = Number(nightlySubtotalEur.toFixed(2));
    const cleaningFeeEur = property.cleaningFeeEur;
    const touristTaxEur = Number((property.touristTaxPerNightEur * nights).toFixed(2));
    const serviceFeeEur = Number(((nightlySubtotalEur * this.state.settings.serviceFeePct) / 100).toFixed(2));

    const validServiceIds = Array.isArray(selectedServiceIds)
      ? Array.from(new Set(selectedServiceIds.filter((id) => typeof id === 'string')))
      : [];
    const matchedServices = this.state.touristServices.filter(
      (s) => s.isAvailable && validServiceIds.includes(s.id)
    );
    const servicesSubtotalEur = Number(
      matchedServices.reduce((acc, s) => acc + s.priceEur, 0).toFixed(2)
    );

    let discountEur = 0;
    let appliedCoupon: string | undefined;
    if (couponCode && couponCode.trim()) {
      const code = couponCode.trim().toUpperCase();
      const cpn = this.state.coupons.find(
        (c) => c.code === code && c.isActive && c.currentUses < c.maxUses && c.validUntil >= new Date().toISOString().slice(0, 10)
      );
      if (cpn) {
        discountEur = Number(((nightlySubtotalEur * cpn.discountPct) / 100).toFixed(2));
        appliedCoupon = cpn.code;
      }
    }

    const totalEur = Number(
      Math.max(
        0,
        nightlySubtotalEur + cleaningFeeEur + touristTaxEur + serviceFeeEur + servicesSubtotalEur - discountEur
      ).toFixed(2)
    );
    const depositDueEur = Number(((totalEur * this.state.settings.defaultDepositPct) / 100).toFixed(2));
    const conversionRate = this.state.settings.currencyRatesFromEur[currency] ?? 1;
    const totalInCurrency = Number((totalEur * conversionRate).toFixed(2));

    return {
      nights,
      nightlySubtotalEur,
      cleaningFeeEur,
      touristTaxEur,
      serviceFeeEur,
      servicesSubtotalEur,
      selectedServiceIds: matchedServices.map((s) => s.id),
      discountEur,
      appliedCoupon,
      totalEur,
      depositDueEur,
      currency,
      conversionRate,
      totalInCurrency,
    };
  }
}

export const store = new StoreManager();
