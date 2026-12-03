import express from 'express';
import path from 'node:path';
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import {
  ADMIN_ROLES,
  AuthenticatedRequest,
  hashPassword,
  haversineKm,
  optionalAuth,
  requireAnyRole,
  requireAuth,
  signSessionToken,
  verifyPassword,
} from './server/security.ts';
import { store } from './server/store.ts';
import type {
  AvailabilityBlock,
  Conversation,
  Coupon,
  CurrencyCode,
  PaymentProviderCode,
  PaymentRecord,
  PayoutRequest,
  Property,
  ServiceBooking,
  UserRole,
} from './src/types/domain.ts';
import { IMG_BEACH_HOUSE } from './server/seedData.ts';
import { isValidWhatsAppInput } from './src/lib/whatsapp.ts';

dotenv.config();

const app = express();
app.use(express.json({ limit: '2mb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ---------------------------------------------------------------------------
// 1. BOOTSTRAP & CONFIGURATION ROUTES
// ---------------------------------------------------------------------------

app.get('/api/bootstrap', optionalAuth, (req: AuthenticatedRequest, res) => {
  const db = store.db;
  const activeProperties = db.properties.filter((p) => p.moderationStatus === 'approved');
  const currentUser = req.session
    ? db.users.find((u) => u.id === req.session!.uid)
    : undefined;

  res.json({
    settings: {
      brandName: db.settings.brandName,
      contactEmail: db.settings.contactEmail || 'solearesvationa@gmail.com',
      whatsappNumber: db.settings.whatsappNumber || '',
      pcsBankAccount: db.settings.pcsBankAccount,
      defaultCommissionPct: db.settings.defaultCommissionPct,
      serviceFeePct: db.settings.serviceFeePct,
      defaultDepositPct: db.settings.defaultDepositPct,
      enabledLanguages: db.settings.enabledLanguages,
      enabledCurrencies: db.settings.enabledCurrencies,
      currencyRatesFromEur: db.settings.currencyRatesFromEur,
    },
    countries: db.countries.filter((c) => c.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
    territories: db.territories.filter((t) => t.isActive),
    regions: db.regions.filter((r) => r.isActive),
    departments: db.departments.filter((d) => d.isActive),
    cities: db.cities.filter((c) => c.isActive),
    neighborhoods: db.neighborhoods,
    destinations: db.destinations.filter((d) => d.isActive),
    properties: activeProperties,
    reviews: db.reviews.filter((r) => r.isPublished),
    touristServices: db.touristServices.filter((s) => s.isAvailable),
    paymentMethods: db.paymentMethods.filter((m) => m.enabled),
    subscriptionPlans: db.subscriptionPlans.filter((p) => p.isActive),
    blogArticles: db.blogArticles,
    user: currentUser ? store.toPublicUser(currentUser) : null,
  });
});

// ---------------------------------------------------------------------------
// 2. AUTHENTICATION & FIRST-RUN ADMIN CLAIM
// ---------------------------------------------------------------------------

app.get('/api/auth/admin-status', (_req, res) => {
  const envPass = process.env.ADMIN_PASSCODE;
  const claimed = Boolean(store.db.settings.adminPasscodeHash);
  res.json({
    envConfigured: Boolean(envPass && envPass.length > 0),
    claimed,
  });
});

app.post('/api/auth/claim-admin', (req, res) => {
  const { email, password } = req.body ?? {};
  const envPass = process.env.ADMIN_PASSCODE;
  if (envPass && envPass.length > 0) {
    res.status(409).json({ error: 'Le mot de passe administrateur est déjà configuré via les variables serveur.' });
    return;
  }
  if (store.db.settings.adminPasscodeHash) {
    res.status(409).json({ error: 'Le compte Super Administrateur a déjà été activé.' });
    return;
  }
  if (typeof password !== 'string' || password.length < 8) {
    res.status(400).json({ error: 'Le mot de passe doit contenir au moins 8 caractères.' });
    return;
  }
  const adminUser = store.db.users.find(
    (u) => u.roles.includes('super_admin') && (!email || u.email.toLowerCase() === String(email).trim().toLowerCase())
  );
  if (!adminUser) {
    res.status(404).json({ error: 'Compte Super Administrateur introuvable.' });
    return;
  }
  const hashed = hashPassword(password);
  store.db.settings.adminPasscodeHash = hashed;
  adminUser.passwordHash = hashed;
  store.addAudit(adminUser.email, 'super_admin', 'CLAIM_ADMIN', 'user', adminUser.id, 'Activation initiale du mot de passe Super Administrateur.');
  store.commit();

  const token = signSessionToken({
    uid: adminUser.id,
    email: adminUser.email,
    roles: adminUser.roles,
  });
  res.json({ token, user: store.toPublicUser(adminUser) });
});

app.post('/api/auth/register', (req, res) => {
  const { email, password, firstName, lastName, phone, accountType, companyName } = req.body ?? {};
  if (
    typeof email !== 'string' ||
    !email.includes('@') ||
    typeof password !== 'string' ||
    password.length < 6 ||
    typeof firstName !== 'string' ||
    !firstName.trim() ||
    typeof lastName !== 'string' ||
    !lastName.trim()
  ) {
    res.status(400).json({ error: 'Veuillez renseigner un e-mail valide, un nom, un prénom et un mot de passe (6 caractères min.).' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  if (store.db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    res.status(409).json({ error: 'Un compte existe déjà avec cette adresse e-mail.' });
    return;
  }

  const userId = `user-${crypto.randomUUID()}`;
  const roles: UserRole[] = ['traveler'];
  let ownerId: string | undefined;

  if (accountType === 'owner' || accountType === 'agency') {
    ownerId = `owner-${crypto.randomUUID()}`;
    roles.push('owner');
    if (accountType === 'agency') roles.push('agency');

    store.db.owners.push({
      id: ownerId,
      userId,
      entityType: accountType === 'agency' ? 'agency' : 'individual',
      companyName: typeof companyName === 'string' && companyName.trim() ? companyName.trim() : `${firstName.trim()} ${lastName.trim()}`,
      verificationStatus: 'pending',
      subscriptionPlanCode: 'STARTER',
      countryCode: 'FR',
      createdAt: new Date().toISOString(),
    });
  }

  const newUser = {
    id: userId,
    email: normalizedEmail,
    passwordHash: hashPassword(password),
    firstName: firstName.trim(),
    lastName: lastName.trim(),
    phone: typeof phone === 'string' ? phone.trim() : undefined,
    roles,
    ownerId,
    loyaltyPoints: 50,
    referralCode: `${firstName.trim().slice(0, 4).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`,
    favorites: [],
    isActive: true,
    createdAt: new Date().toISOString(),
  };

  store.db.users.push(newUser);
  store.addAudit(normalizedEmail, roles.join(','), 'REGISTER', 'user', userId, 'Création de compte.');
  store.addNotification(normalizedEmail, 'welcome', 'Bienvenue sur SoleaVacances', 'Votre compte personnel a été créé avec 50 points fidélité.');
  store.commit();

  const token = signSessionToken({ uid: newUser.id, email: newUser.email, roles: newUser.roles, ownerId });
  res.status(201).json({ token, user: store.toPublicUser(newUser) });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body ?? {};
  if (typeof email !== 'string' || typeof password !== 'string') {
    res.status(400).json({ error: 'Identifiants requis.' });
    return;
  }
  const normalizedEmail = email.trim().toLowerCase();
  const user = store.db.users.find((u) => u.email.toLowerCase() === normalizedEmail && u.isActive);
  if (!user) {
    res.status(401).json({ error: 'Identifiants invalides.' });
    return;
  }

  let valid = false;
  if (user.roles.includes('super_admin')) {
    const envPass = process.env.ADMIN_PASSCODE;
    if (envPass && envPass.length > 0) {
      valid = password === envPass;
    } else if (store.db.settings.adminPasscodeHash) {
      valid = verifyPassword(password, store.db.settings.adminPasscodeHash);
    }
  } else {
    valid = verifyPassword(password, user.passwordHash);
  }

  if (!valid) {
    res.status(401).json({ error: 'Identifiants invalides.' });
    return;
  }

  const token = signSessionToken({ uid: user.id, email: user.email, roles: user.roles, ownerId: user.ownerId });
  res.json({ token, user: store.toPublicUser(user) });
});

// Non-privileged demo session for exploring traveler or owner portals immediately
app.post('/api/auth/demo-session', (req, res) => {
  const { profile } = req.body ?? {};
  let user = undefined;
  if (profile === 'traveler') {
    user = store.db.users.find((u) => u.id === 'user-traveler-1');
  } else if (profile === 'owner') {
    user = store.db.users.find((u) => u.id === 'user-owner-agency');
  }
  if (!user || user.roles.some((r) => ADMIN_ROLES.includes(r))) {
    res.status(400).json({ error: 'Profil de démonstration non autorisé.' });
    return;
  }
  const token = signSessionToken({ uid: user.id, email: user.email, roles: user.roles, ownerId: user.ownerId });
  res.json({ token, user: store.toPublicUser(user) });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = store.db.users.find((u) => u.id === req.session!.uid);
  if (!user) {
    res.status(404).json({ error: 'Utilisateur introuvable.' });
    return;
  }
  res.json({ user: store.toPublicUser(user) });
});

app.patch('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = store.db.users.find((u) => u.id === req.session!.uid);
  if (!user) {
    res.status(404).json({ error: 'Utilisateur introuvable.' });
    return;
  }
  const { firstName, lastName, phone } = req.body ?? {};
  if (typeof firstName === 'string' && firstName.trim()) user.firstName = firstName.trim();
  if (typeof lastName === 'string' && lastName.trim()) user.lastName = lastName.trim();
  if (typeof phone === 'string') user.phone = phone.trim();
  store.commit();
  res.json({ user: store.toPublicUser(user) });
});

app.post('/api/auth/favorites/:propertyId', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = store.db.users.find((u) => u.id === req.session!.uid);
  if (!user) {
    res.status(404).json({ error: 'Utilisateur introuvable.' });
    return;
  }
  const propertyId = String(req.params.propertyId);
  const idx = user.favorites.indexOf(propertyId);
  if (idx >= 0) {
    user.favorites.splice(idx, 1);
  } else {
    user.favorites.push(propertyId);
  }
  store.commit();
  res.json({ favorites: user.favorites });
});

// ---------------------------------------------------------------------------
// 3. SEARCH, SUGGESTIONS, DESTINATION PAGES & AVAILABILITY
// ---------------------------------------------------------------------------

app.get('/api/search', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const countrySlug = typeof req.query.country === 'string' ? req.query.country : '';
  const regionSlug = typeof req.query.region === 'string' ? req.query.region : '';
  const citySlug = typeof req.query.city === 'string' ? req.query.city : '';
  const neighborhoodId = typeof req.query.neighborhoodId === 'string' ? req.query.neighborhoodId : '';
  const checkIn = typeof req.query.checkIn === 'string' ? req.query.checkIn : '';
  const checkOut = typeof req.query.checkOut === 'string' ? req.query.checkOut : '';
  const guests = Number(req.query.guests || 0);
  const minPrice = Number(req.query.minPrice || 0);
  const maxPrice = Number(req.query.maxPrice || 100000);
  const propertyType = typeof req.query.propertyType === 'string' ? req.query.propertyType : '';
  const minBedrooms = Number(req.query.minBedrooms || 0);
  const minBathrooms = Number(req.query.minBathrooms || 0);
  const maxBeachM = Number(req.query.maxBeachM || 0);
  const maxCenterM = Number(req.query.maxCenterM || 0);
  const radiusKm = req.query.radiusKm !== undefined ? Number(req.query.radiusKm) : null;
  const sort = typeof req.query.sort === 'string' ? req.query.sort : 'relevance';
  const amenitiesParam = typeof req.query.amenities === 'string' ? req.query.amenities.split(',').filter(Boolean) : [];

  const db = store.db;
  let results = db.properties.filter((p) => p.moderationStatus === 'approved');

  // Determine anchor coordinates for radius search if a city or region is selected
  let anchorCoords: { lat: number; lng: number } | null = null;
  const matchedCity = citySlug ? db.cities.find((c) => c.slug === citySlug) : undefined;
  const matchedRegion = regionSlug ? db.regions.find((r) => r.slug === regionSlug) : undefined;
  const matchedCountry = countrySlug ? db.countries.find((c) => c.slug === countrySlug) : undefined;

  if (matchedCity) {
    anchorCoords = { lat: matchedCity.latitude, lng: matchedCity.longitude };
  } else if (matchedRegion) {
    anchorCoords = { lat: matchedRegion.latitude, lng: matchedRegion.longitude };
  }

  // If radiusKm > 0 and city is selected, filter by Haversine distance from anchor city
  if (matchedCity && radiusKm !== null && radiusKm > 0) {
    results = results.filter((p) => haversineKm(matchedCity.latitude, matchedCity.longitude, p.latitude, p.longitude) <= radiusKm);
  } else {
    if (matchedCountry) {
      results = results.filter((p) => p.countryId === matchedCountry.id);
    }
    if (matchedRegion) {
      results = results.filter((p) => p.regionId === matchedRegion.id);
    }
    if (matchedCity) {
      results = results.filter((p) => p.cityId === matchedCity.id);
    }
  }

  if (neighborhoodId) {
    results = results.filter((p) => p.neighborhoodId === neighborhoodId);
  }

  if (q) {
    results = results.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        p.cityName.toLowerCase().includes(q) ||
        p.regionName.toLowerCase().includes(q) ||
        p.countryName.toLowerCase().includes(q) ||
        (p.neighborhoodName && p.neighborhoodName.toLowerCase().includes(q)) ||
        p.description.toLowerCase().includes(q)
    );
  }

  if (guests > 0) {
    results = results.filter((p) => p.maxGuests >= guests);
  }
  if (minPrice > 0) {
    results = results.filter((p) => p.nightlyRateEur >= minPrice);
  }
  if (maxPrice > 0 && maxPrice < 100000) {
    results = results.filter((p) => p.nightlyRateEur <= maxPrice);
  }
  if (propertyType) {
    results = results.filter((p) => p.propertyType === propertyType);
  }
  if (minBedrooms > 0) {
    results = results.filter((p) => p.bedrooms >= minBedrooms);
  }
  if (minBathrooms > 0) {
    results = results.filter((p) => p.bathrooms >= minBathrooms);
  }
  if (maxBeachM > 0) {
    results = results.filter((p) => p.distanceBeachM <= maxBeachM);
  }
  if (maxCenterM > 0) {
    results = results.filter((p) => p.distanceCenterM <= maxCenterM);
  }
  if (amenitiesParam.length > 0) {
    results = results.filter((p) =>
      amenitiesParam.every((a) => p.amenities.includes(a as Property['amenities'][number]))
    );
  }
  if (checkIn && checkOut && checkOut > checkIn) {
    results = results.filter((p) => !store.hasDateOverlap(p.id, checkIn, checkOut));
  }

  const enriched = results.map((p) => ({
    ...p,
    distanceFromAnchorKm: anchorCoords
      ? Number(haversineKm(anchorCoords.lat, anchorCoords.lng, p.latitude, p.longitude).toFixed(1))
      : undefined,
  }));

  if (sort === 'price_asc') {
    enriched.sort((a, b) => a.nightlyRateEur - b.nightlyRateEur);
  } else if (sort === 'price_desc') {
    enriched.sort((a, b) => b.nightlyRateEur - a.nightlyRateEur);
  } else if (sort === 'rating') {
    enriched.sort((a, b) => b.averageRating - a.averageRating);
  } else if (sort === 'newest') {
    enriched.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } else {
    enriched.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || b.averageRating - a.averageRating);
  }

  res.json({ total: enriched.length, properties: enriched });
});

app.get('/api/properties/:id/availability', (req, res) => {
  const propertyId = String(req.params.id);
  const property = store.db.properties.find((p) => p.id === propertyId || p.slug === propertyId);
  if (!property) {
    res.status(404).json({ error: 'Logement introuvable.' });
    return;
  }
  const bookedRanges = store.db.bookings
    .filter((b) => b.propertyId === property.id && b.status !== 'cancelled' && b.status !== 'refunded')
    .map((b) => ({ start: b.checkIn, end: b.checkOut, type: 'booked', label: 'Réservé' }));

  const blockedRanges = store.db.availability
    .filter((a) => a.propertyId === property.id && a.status === 'blocked')
    .map((a) => ({ start: a.dateStart, end: a.dateEnd, type: 'blocked', label: a.note || 'Indisponible' }));

  const pricingRules = store.db.pricingRules.filter((r) => r.propertyId === property.id);
  const reviews = store.db.reviews.filter((r) => r.propertyId === property.id && r.isPublished);

  res.json({
    property,
    unavailableRanges: [...bookedRanges, ...blockedRanges],
    pricingRules,
    reviews,
  });
});

app.post('/api/bookings/quote', (req, res) => {
  const { propertyId, checkIn, checkOut, couponCode, currency, selectedServiceIds } = req.body ?? {};
  const property = store.db.properties.find((p) => p.id === propertyId);
  if (!property) {
    res.status(404).json({ error: 'Logement introuvable.' });
    return;
  }
  if (!checkIn || !checkOut || checkOut <= checkIn) {
    res.status(400).json({ error: 'Dates de séjour invalides.' });
    return;
  }
  const available = !store.hasDateOverlap(property.id, checkIn, checkOut);
  try {
    const quote = store.calculateStayQuote(
      property,
      checkIn,
      checkOut,
      couponCode,
      (currency as CurrencyCode) || 'EUR',
      Array.isArray(selectedServiceIds) ? selectedServiceIds : []
    );
    res.json({ available, quote });
  } catch (err: unknown) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Calcul impossible.' });
  }
});

// ---------------------------------------------------------------------------
// 4. BOOKINGS & PAYMENT ENGINE (GUEST OR AUTHENTICATED)
// ---------------------------------------------------------------------------

app.post('/api/bookings', optionalAuth, (req: AuthenticatedRequest, res) => {
  const {
    propertyId,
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
  } = req.body ?? {};

  const property = store.db.properties.find((p) => p.id === propertyId && p.moderationStatus === 'approved');
  if (!property) {
    res.status(404).json({ error: 'Logement indisponible.' });
    return;
  }

  const numAdults = Number(adults || 1);
  const numChildren = Number(children || 0);
  if (numAdults < 1 || numAdults + numChildren > property.maxGuests) {
    res.status(400).json({ error: `Capacité maximale dépassée (${property.maxGuests} voyageurs max.).` });
    return;
  }

  if (!guestFirstName || !guestLastName || !guestEmail || !guestPhone) {
    res.status(400).json({ error: 'Veuillez renseigner vos coordonnées complètes (nom, prénom, e-mail, téléphone).' });
    return;
  }

  if (store.hasDateOverlap(property.id, checkIn, checkOut)) {
    res.status(409).json({ error: 'Ces dates ne sont plus disponibles (prévention double réservation).' });
    return;
  }

  const txCurrency: CurrencyCode = ['EUR', 'USD', 'XOF', 'XAF'].includes(currency) ? currency : 'EUR';
  const quote = store.calculateStayQuote(
    property,
    checkIn,
    checkOut,
    couponCode,
    txCurrency,
    Array.isArray(selectedServiceIds) ? selectedServiceIds : []
  );

  if (quote.appliedCoupon) {
    const cpn = store.db.coupons.find((c) => c.code === quote.appliedCoupon);
    if (cpn) cpn.currentUses += 1;
  }

  const bookingId = `bkg-${crypto.randomUUID()}`;
  const maxRefSeq = store.db.bookings.reduce((max, b) => {
    const m = b.referenceCode.match(/(\d+)$/);
    return m ? Math.max(max, Number(m[1])) : max;
  }, 100);
  const referenceCode = `SV-2026-${String(maxRefSeq + 1).padStart(4, '0')}`;
  const isDeposit = paymentOption === 'deposit';
  const targetChargeEur = isDeposit ? quote.depositDueEur : quote.totalEur;

  const owner = store.db.owners.find((o) => o.id === property.ownerId);
  const commissionRate = owner?.customCommissionRatePct ?? store.db.settings.defaultCommissionPct;
  const grossForCommission = Number((quote.nightlySubtotalEur - quote.discountEur).toFixed(2));
  const commissionAmountEur = Number(((grossForCommission * commissionRate) / 100).toFixed(2));

  const checkInMs = Date.parse(`${checkIn}T00:00:00Z`);
  const balanceDeadlineIso = Number.isFinite(checkInMs)
    ? new Date(checkInMs - 15 * 86400000).toISOString().slice(0, 10)
    : checkIn;

  const newBooking = {
    id: bookingId,
    referenceCode,
    propertyId: property.id,
    propertyTitle: property.title,
    propertyCity: property.cityName,
    propertyPhoto: property.photos[0] || IMG_BEACH_HOUSE,
    ownerId: property.ownerId,
    travelerUserId: req.session?.uid,
    guestFirstName: String(guestFirstName).trim(),
    guestLastName: String(guestLastName).trim(),
    guestEmail: String(guestEmail).trim().toLowerCase(),
    guestPhone: String(guestPhone).trim(),
    checkIn,
    checkOut,
    adults: numAdults,
    children: numChildren,
    nights: quote.nights,
    nightlySubtotalEur: quote.nightlySubtotalEur,
    cleaningFeeEur: quote.cleaningFeeEur,
    touristTaxEur: quote.touristTaxEur,
    serviceFeeEur: quote.serviceFeeEur,
    servicesSubtotalEur: quote.servicesSubtotalEur,
    selectedServiceIds: quote.selectedServiceIds,
    discountEur: quote.discountEur,
    totalEur: quote.totalEur,
    depositDueEur: quote.depositDueEur,
    amountPaidEur: 0,
    balanceDueEur: quote.totalEur,
    balanceDueDate: balanceDeadlineIso,
    transactionCurrency: txCurrency,
    conversionRate: quote.conversionRate,
    amountChargedTxCurrency: Number((targetChargeEur * quote.conversionRate).toFixed(2)),
    bookingMode: property.bookingMode,
    status: (property.bookingMode === 'request' ? 'pending_owner' : 'pending_payment') as 'pending_owner' | 'pending_payment',
    couponCode: quote.appliedCoupon,
    specialRequests: typeof specialRequests === 'string' ? specialRequests.trim() : undefined,
    history: [
      {
        timestamp: new Date().toISOString(),
        actor: `${guestFirstName} ${guestLastName}`,
        event: 'Création',
        detail:
          property.bookingMode === 'instant'
            ? `Réservation enregistrée (${quote.nights} nuits). En attente de réception du virement PCS.`
            : `Demande de réservation envoyée au propriétaire (${quote.nights} nuits).`,
      },
    ],
    createdAt: new Date().toISOString(),
  };

  store.db.bookings.unshift(newBooking);
  store.db.availability.push({
    id: `avail-${crypto.randomUUID()}`,
    propertyId: property.id,
    dateStart: checkIn,
    dateEnd: checkOut,
    status: 'booked',
    bookingId,
    note: `Réservation ${referenceCode}`,
  });

  store.db.commissions.unshift({
    id: `com-${crypto.randomUUID()}`,
    bookingId,
    bookingReference: referenceCode,
    ownerId: property.ownerId,
    ownerName: property.ownerName,
    grossAmountEur: grossForCommission,
    commissionRatePct: commissionRate,
    commissionAmountEur,
    ownerNetEur: Number((grossForCommission - commissionAmountEur).toFixed(2)),
    status: 'accrued',
    createdAt: new Date().toISOString(),
  });

  store.addNotification(
    newBooking.guestEmail,
    'booking_created',
    `Réservation ${referenceCode} enregistrée`,
    `Votre dossier pour ${property.title} (${checkIn} → ${checkOut}) a été créé.`
  );
  const ownerUser = store.db.users.find((u) => u.ownerId === property.ownerId);
  if (ownerUser) {
    store.addNotification(
      ownerUser.email,
      'new_booking',
      `Nouvelle réservation ${referenceCode}`,
      `${newBooking.guestFirstName} ${newBooking.guestLastName} souhaite séjourner du ${checkIn} au ${checkOut}.`
    );
  }
  store.addAudit(newBooking.guestEmail, 'traveler', 'CREATE_BOOKING', 'booking', bookingId, `Réservation ${referenceCode} créée.`);
  store.commit();

  res.status(201).json({ booking: newBooking, targetChargeEur });
});

app.get('/api/bookings/lookup', optionalAuth, (req: AuthenticatedRequest, res) => {
  const ref = typeof req.query.reference === 'string' ? req.query.reference.trim().toUpperCase() : '';
  const email = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';
  if (!ref || !email) {
    res.status(400).json({ error: 'Référence et e-mail requis.' });
    return;
  }
  const booking = store.db.bookings.find(
    (b) => b.referenceCode.toUpperCase() === ref && b.guestEmail.toLowerCase() === email
  );
  if (!booking) {
    res.status(404).json({ error: 'Réservation introuvable.' });
    return;
  }
  const payments = store.db.payments.filter((p) => p.bookingId === booking.id);
  res.json({ booking, payments });
});

// Independent Payment Gateway Abstraction (Never confirms on browser redirect; verifies via server API/webhook or Admin)
app.post('/api/payments/initiate', (req, res) => {
  const { bookingId, provider, paymentStage, currency } = req.body ?? {};
  const booking = store.db.bookings.find((b) => b.id === bookingId);
  if (!booking) {
    res.status(404).json({ error: 'Réservation introuvable.' });
    return;
  }
  const method = store.db.paymentMethods.find((m) => m.code === provider && m.enabled);
  if (!method) {
    res.status(400).json({ error: 'Moyen de paiement désactivé ou non pris en charge.' });
    return;
  }

  const txCurrency: CurrencyCode = ['EUR', 'USD', 'XOF', 'XAF'].includes(currency) ? currency : booking.transactionCurrency;
  if (!method.supportedCurrencies.includes(txCurrency)) {
    res.status(400).json({ error: `${method.label} ne supporte pas la devise ${txCurrency}.` });
    return;
  }

  const stage: 'deposit' | 'balance' | 'full' = ['deposit', 'balance', 'full'].includes(paymentStage)
    ? paymentStage
    : 'full';

  let amountEur = booking.balanceDueEur;
  if (stage === 'deposit' && booking.amountPaidEur === 0) {
    amountEur = booking.depositDueEur;
  }

  if (amountEur <= 0) {
    res.status(400).json({ error: 'Aucun montant restant dû sur cette réservation.' });
    return;
  }

  const rate = store.db.settings.currencyRatesFromEur[txCurrency] ?? 1;
  const amountCharged = Number((amountEur * rate).toFixed(2));
  const externalTxRef = `${String(provider).toUpperCase().slice(0, 4)}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const payment: PaymentRecord = {
    id: `pay-${crypto.randomUUID()}`,
    bookingId: booking.id,
    provider: provider as PaymentProviderCode,
    paymentStage: stage,
    amountEur,
    currency: txCurrency,
    conversionRate: rate,
    amountCharged,
    externalTxRef,
    webhookVerified: false,
    status: method.requiresAdminValidation ? 'awaiting_verification' : 'pending',
    createdAt: new Date().toISOString(),
  };

  store.db.payments.unshift(payment);
  booking.history.push({
    timestamp: new Date().toISOString(),
    actor: 'Passerelle Paiement',
    event: 'Transaction initiée',
    detail: `${method.label} · ${amountCharged} ${txCurrency} (réf. ${externalTxRef}) — en attente de vérification serveur.`,
  });
  store.commit();

  res.status(201).json({
    payment,
    verificationToken: crypto.createHmac('sha256', externalTxRef).update(payment.id).digest('hex').slice(0, 16),
    requiresAdminValidation: method.requiresAdminValidation,
  });
});

app.post('/api/payments/verify-webhook', (req, res) => {
  const { paymentId, externalTxRef } = req.body ?? {};
  const payment = store.db.payments.find((p) => p.id === paymentId && p.externalTxRef === externalTxRef);
  if (!payment) {
    res.status(404).json({ error: 'Transaction introuvable ou référence invalide.' });
    return;
  }
  const method = store.db.paymentMethods.find((m) => m.code === payment.provider);
  if (method?.requiresAdminValidation) {
    res.status(403).json({
      error: 'Ce moyen de paiement exige une validation manuelle par le service comptable / administrateur.',
    });
    return;
  }
  if (payment.status === 'succeeded') {
    res.json({ payment });
    return;
  }

  payment.status = 'succeeded';
  payment.webhookVerified = true;
  payment.verifiedAt = new Date().toISOString();

  const booking = store.db.bookings.find((b) => b.id === payment.bookingId);
  if (booking) {
    booking.amountPaidEur = Number((booking.amountPaidEur + payment.amountEur).toFixed(2));
    booking.balanceDueEur = Number(Math.max(0, booking.totalEur - booking.amountPaidEur).toFixed(2));
    if (booking.balanceDueEur === 0) {
      booking.status = booking.bookingMode === 'request' && booking.status === 'pending_owner' ? 'pending_owner' : 'confirmed';
    } else {
      booking.status = 'deposit_paid';
    }
    booking.history.push({
      timestamp: new Date().toISOString(),
      actor: 'Webhook Prestataire',
      event: 'Paiement vérifié par API',
      detail: `${payment.amountCharged} ${payment.currency} encaissés (${payment.externalTxRef}).`,
    });

    const commission = store.db.commissions.find((c) => c.bookingId === booking.id);
    if (commission && booking.balanceDueEur === 0) {
      commission.status = 'payable';
    }

    store.addNotification(
      booking.guestEmail,
      booking.balanceDueEur > 0 ? 'deposit_confirmed_and_reminder' : 'payment_confirmed',
      booking.balanceDueEur > 0
        ? `Confirmation de réservation ${booking.referenceCode} — Acompte 35 % validé`
        : `Paiement intégral confirmé (${booking.referenceCode})`,
      booking.balanceDueEur > 0
        ? `Votre acompte de ${payment.amountCharged} ${payment.currency} via PCS est validé et votre confirmation a été envoyée par e-mail. Solde de 65 % (${booking.balanceDueEur} EUR) à régler au plus tard le ${booking.balanceDueDate || booking.checkIn} (15 jours avant l’arrivée).`
        : `Votre paiement intégral de ${payment.amountCharged} ${payment.currency} a été vérifié. Votre séjour est 100 % soldé avant la remise des clés.`
    );
  }

  store.addAudit('webhook', 'payment_provider', 'VERIFY_PAYMENT', 'payment', payment.id, `Paiement ${payment.externalTxRef} validé.`);
  store.commit();
  res.json({ payment, booking });
});

// ---------------------------------------------------------------------------
// 5. TRAVELER PORTAL ROUTES
// ---------------------------------------------------------------------------

app.get('/api/traveler/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = store.db.users.find((u) => u.id === req.session!.uid);
  if (!user) {
    res.status(404).json({ error: 'Utilisateur introuvable.' });
    return;
  }
  const bookings = store.db.bookings.filter(
    (b) => b.travelerUserId === user.id || b.guestEmail.toLowerCase() === user.email.toLowerCase()
  );
  const bookingIds = new Set(bookings.map((b) => b.id));
  const payments = store.db.payments.filter((p) => p.bookingId && bookingIds.has(p.bookingId));
  const conversations = store.db.conversations.filter(
    (c) => c.travelerEmail.toLowerCase() === user.email.toLowerCase()
  );
  const notifications = store.db.notifications.filter(
    (n) => n.recipientEmail.toLowerCase() === user.email.toLowerCase()
  );
  const serviceBookings = store.db.serviceBookings.filter(
    (sb) => sb.customerEmail.toLowerCase() === user.email.toLowerCase()
  );
  const reviewedBookingIds = new Set(store.db.reviews.map((r) => r.bookingId));

  res.json({
    bookings,
    payments,
    conversations,
    notifications,
    serviceBookings,
    reviewedBookingIds: Array.from(reviewedBookingIds),
  });
});

app.post('/api/bookings/:id/request-change', requireAuth, (req: AuthenticatedRequest, res) => {
  const booking = store.db.bookings.find((b) => b.id === req.params.id);
  if (!booking) {
    res.status(404).json({ error: 'Réservation introuvable.' });
    return;
  }
  if (
    booking.travelerUserId !== req.session!.uid &&
    booking.guestEmail.toLowerCase() !== req.session!.email.toLowerCase()
  ) {
    res.status(403).json({ error: 'Accès non autorisé.' });
    return;
  }
  const { action, newCheckIn, newCheckOut, reason } = req.body ?? {};
  if (action === 'cancel') {
    booking.status = 'cancelled';
    store.db.availability = store.db.availability.filter((a) => a.bookingId !== booking.id);
    booking.history.push({
      timestamp: new Date().toISOString(),
      actor: req.session!.email,
      event: 'Annulation demandée',
      detail: reason ? String(reason) : 'Réservation annulée par le voyageur.',
    });
  } else if (action === 'modify' && newCheckIn && newCheckOut && newCheckOut > newCheckIn) {
    if (store.hasDateOverlap(booking.propertyId, newCheckIn, newCheckOut, booking.id)) {
      res.status(409).json({ error: 'Les nouvelles dates demandées ne sont pas disponibles.' });
      return;
    }
    booking.status = 'modification_requested';
    booking.history.push({
      timestamp: new Date().toISOString(),
      actor: req.session!.email,
      event: 'Demande de modification',
      detail: `Souhait : ${newCheckIn} → ${newCheckOut}. ${reason || ''}`,
    });
  } else {
    res.status(400).json({ error: 'Action invalide.' });
    return;
  }
  store.commit();
  res.json({ booking });
});

app.post('/api/reviews', requireAuth, (req: AuthenticatedRequest, res) => {
  const { bookingId, cleanliness, comfort, location, hospitality, valueForMoney, servicesScore, comment } = req.body ?? {};
  const booking = store.db.bookings.find((b) => b.id === bookingId);
  if (!booking) {
    res.status(404).json({ error: 'Réservation introuvable.' });
    return;
  }
  if (booking.travelerUserId !== req.session!.uid && booking.guestEmail.toLowerCase() !== req.session!.email.toLowerCase()) {
    res.status(403).json({ error: 'Seul le voyageur ayant séjourné peut publier un avis.' });
    return;
  }
  if (booking.status !== 'completed' && booking.status !== 'confirmed') {
    res.status(400).json({ error: 'Séjour non éligible à un avis.' });
    return;
  }
  if (store.db.reviews.some((r) => r.bookingId === booking.id)) {
    res.status(409).json({ error: 'Un avis a déjà été publié pour ce séjour.' });
    return;
  }

  const scores = [cleanliness, comfort, location, hospitality, valueForMoney, servicesScore].map(Number);
  if (scores.some((s) => !Number.isFinite(s) || s < 1 || s > 5)) {
    res.status(400).json({ error: 'Chaque critère doit être noté entre 1 et 5.' });
    return;
  }

  const overallRating = Number((scores.reduce((acc, s) => acc + s, 0) / scores.length).toFixed(2));
  const review = {
    id: `rev-${crypto.randomUUID()}`,
    bookingId: booking.id,
    propertyId: booking.propertyId,
    authorName: `${booking.guestFirstName} ${booking.guestLastName.charAt(0)}.`,
    cleanliness: scores[0],
    comfort: scores[1],
    location: scores[2],
    hospitality: scores[3],
    valueForMoney: scores[4],
    servicesScore: scores[5],
    overallRating,
    comment: String(comment || '').trim() || 'Séjour conforme aux attentes.',
    isPublished: true,
    createdAt: new Date().toISOString(),
  };

  store.db.reviews.unshift(review);

  // Recalculate property average rating
  const prop = store.db.properties.find((p) => p.id === booking.propertyId);
  if (prop) {
    const propReviews = store.db.reviews.filter((r) => r.propertyId === prop.id && r.isPublished);
    prop.reviewCount = propReviews.length;
    prop.averageRating = Number(
      (propReviews.reduce((acc, r) => acc + r.overallRating, 0) / propReviews.length).toFixed(2)
    );
  }

  store.commit();
  res.status(201).json({ review });
});

// ---------------------------------------------------------------------------
// 6. OWNER / AGENCY PORTAL ROUTES (ISOLATED BY OWNER ID)
// ---------------------------------------------------------------------------

app.get('/api/owner/dashboard', requireAuth, requireAnyRole(['owner', 'agency', 'super_admin']), (req: AuthenticatedRequest, res) => {
  const user = store.db.users.find((u) => u.id === req.session!.uid);
  const ownerId = user?.ownerId;
  if (!ownerId) {
    res.status(403).json({ error: 'Profil propriétaire requis.' });
    return;
  }
  const owner = store.db.owners.find((o) => o.id === ownerId);
  const properties = store.db.properties.filter((p) => p.ownerId === ownerId);
  const propIds = new Set(properties.map((p) => p.id));
  const availability = store.db.availability.filter((a) => propIds.has(a.propertyId));
  const pricingRules = store.db.pricingRules.filter((r) => propIds.has(r.propertyId));
  const bookings = store.db.bookings.filter((b) => b.ownerId === ownerId);
  const commissions = store.db.commissions.filter((c) => c.ownerId === ownerId);
  const payouts = store.db.payouts.filter((p) => p.ownerId === ownerId);
  const conversations = store.db.conversations.filter((c) => c.ownerId === ownerId);

  res.json({
    owner,
    properties,
    availability,
    pricingRules,
    bookings,
    commissions,
    payouts,
    conversations,
    subscriptionPlans: store.db.subscriptionPlans,
  });
});

app.post('/api/owner/properties', requireAuth, requireAnyRole(['owner', 'agency']), (req: AuthenticatedRequest, res) => {
  const user = store.db.users.find((u) => u.id === req.session!.uid);
  const owner = user?.ownerId ? store.db.owners.find((o) => o.id === user.ownerId) : undefined;
  if (!owner) {
    res.status(403).json({ error: 'Profil propriétaire requis.' });
    return;
  }

  const plan = store.db.subscriptionPlans.find((p) => p.code === owner.subscriptionPlanCode);
  const currentCount = store.db.properties.filter((p) => p.ownerId === owner.id).length;
  if (plan && currentCount >= plan.maxProperties) {
    res.status(403).json({ error: `Limite de votre formule ${plan.nameFr} atteinte (${plan.maxProperties} biens max.).` });
    return;
  }

  const {
    title,
    propertyType,
    cityId,
    description,
    addressZone,
    maxGuests,
    bedrooms,
    beds,
    bathrooms,
    nightlyRateEur,
    cleaningFeeEur,
    securityDepositEur,
    distanceBeachM,
    distanceCenterM,
    bookingMode,
    amenities,
    photos,
    ownerWhatsapp,
  } = req.body ?? {};

  const city = store.db.cities.find((c) => c.id === cityId);
  if (!city || !title || !description || Number(nightlyRateEur) <= 0) {
    res.status(400).json({ error: 'Veuillez compléter les champs obligatoires (titre, ville, description, tarif).' });
    return;
  }

  let validatedWhatsapp: string | undefined = owner.whatsappNumber;
  if (typeof ownerWhatsapp === 'string' && ownerWhatsapp.trim()) {
    if (!isValidWhatsAppInput(ownerWhatsapp)) {
      res.status(400).json({ error: 'Numéro WhatsApp invalide (8 à 15 chiffres avec indicatif pays, ex: +590 690 00 00 00).' });
      return;
    }
    validatedWhatsapp = ownerWhatsapp.trim();
  }

  const region = store.db.regions.find((r) => r.id === city.regionId);
  const country = store.db.countries.find((c) => c.id === city.countryId);
  const dest = store.db.destinations.find((d) => d.cityId === city.id || d.regionId === city.regionId);

  const newProp: Property = {
    id: `prop-${crypto.randomUUID().slice(0, 8)}`,
    ownerId: owner.id,
    ownerName: owner.companyName || `${user!.firstName} ${user!.lastName}`,
    ownerType: owner.entityType,
    ownerVerified: owner.verificationStatus === 'verified',
    ownerWhatsapp: validatedWhatsapp,
    slug: `${String(title).toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-4)}`,
    title: String(title).trim(),
    propertyType: propertyType || 'villa',
    countryId: city.countryId,
    territoryId: region?.territoryId,
    regionId: city.regionId,
    departmentId: city.departmentId,
    cityId: city.id,
    destinationId: dest?.id || 'dest-saint-francois',
    cityName: city.nameFr,
    regionName: region?.nameFr || '',
    countryName: country?.nameFr || 'France',
    description: String(description).trim(),
    addressZone: String(addressZone || city.nameFr).trim(),
    latitude: city.latitude + (Math.random() - 0.5) * 0.01,
    longitude: city.longitude + (Math.random() - 0.5) * 0.01,
    maxGuests: Number(maxGuests || 4),
    bedrooms: Number(bedrooms || 2),
    beds: Number(beds || 2),
    bathrooms: Number(bathrooms || 1),
    nightlyRateEur: Number(nightlyRateEur),
    cleaningFeeEur: Number(cleaningFeeEur || 60),
    touristTaxPerNightEur: 1.8,
    securityDepositEur: Number(securityDepositEur || 500),
    distanceBeachM: Number(distanceBeachM || 400),
    distanceCenterM: Number(distanceCenterM || 800),
    bookingMode: bookingMode === 'request' ? 'request' : 'instant',
    cancellationPolicy: 'moderate',
    houseRules: 'Non-fumeur à l’intérieur.',
    photos: Array.isArray(photos) && photos.length > 0 ? photos : [IMG_BEACH_HOUSE],
    amenities: Array.isArray(amenities) ? amenities : ['wifi', 'climatisation', 'cuisine_equipee'],
    servicesIncluded: ['Linge de maison fourni'],
    isFeatured: false,
    isLuxury: Number(nightlyRateEur) >= 320,
    isBudget: Number(nightlyRateEur) <= 125,
    isPromo: false,
    promoDiscountPct: 0,
    isNew: true,
    moderationStatus: 'pending', // Must be validated by admin before publication!
    averageRating: 0,
    reviewCount: 0,
    createdAt: new Date().toISOString(),
  };

  store.db.properties.unshift(newProp);
  store.addAudit(user!.email, 'owner', 'SUBMIT_PROPERTY', 'property', newProp.id, `Annonce "${newProp.title}" soumise pour validation.`);
  store.commit();
  res.status(201).json({ property: newProp });
});

app.patch('/api/owner/properties/:id', requireAuth, requireAnyRole(['owner', 'agency']), (req: AuthenticatedRequest, res) => {
  const user = store.db.users.find((u) => u.id === req.session!.uid);
  const prop = store.db.properties.find((p) => p.id === req.params.id);
  if (!prop || prop.ownerId !== user?.ownerId) {
    res.status(404).json({ error: 'Annonce introuvable ou non autorisée.' });
    return;
  }
  const { title, nightlyRateEur, cleaningFeeEur, description } = req.body ?? {};
  if (typeof title === 'string' && title.trim()) prop.title = title.trim();
  if (Number(nightlyRateEur) > 0) prop.nightlyRateEur = Number(nightlyRateEur);
  if (Number(cleaningFeeEur) >= 0) prop.cleaningFeeEur = Number(cleaningFeeEur);
  if (typeof description === 'string' && description.trim()) prop.description = description.trim();
  store.commit();
  res.json({ property: prop });
});

app.patch('/api/owner/whatsapp', requireAuth, requireAnyRole(['owner', 'agency']), (req: AuthenticatedRequest, res) => {
  const user = store.db.users.find((u) => u.id === req.session!.uid);
  const owner = user?.ownerId ? store.db.owners.find((o) => o.id === user.ownerId) : undefined;
  if (!owner) {
    res.status(403).json({ error: 'Profil propriétaire requis.' });
    return;
  }
  const { whatsappNumber } = req.body ?? {};
  const trimmed = typeof whatsappNumber === 'string' ? whatsappNumber.trim() : '';
  if (trimmed && !isValidWhatsAppInput(trimmed)) {
    res.status(400).json({ error: 'Numéro WhatsApp invalide (8 à 15 chiffres avec indicatif pays, ex: +590 690 00 00 00).' });
    return;
  }
  owner.whatsappNumber = trimmed || undefined;
  store.db.properties.forEach((p) => {
    if (p.ownerId === owner.id) {
      p.ownerWhatsapp = owner.whatsappNumber;
    }
  });
  store.addAudit(user!.email, 'owner', 'UPDATE_WHATSAPP', 'owner', owner.id, owner.whatsappNumber ? 'Numéro WhatsApp mis à jour.' : 'Numéro WhatsApp supprimé.');
  store.commit();
  res.json({ owner: store.toPublicUser(user!).ownerProfile });
});

app.post('/api/owner/availability', requireAuth, requireAnyRole(['owner', 'agency']), (req: AuthenticatedRequest, res) => {
  const user = store.db.users.find((u) => u.id === req.session!.uid);
  const { propertyId, dateStart, dateEnd, note } = req.body ?? {};
  const prop = store.db.properties.find((p) => p.id === propertyId && p.ownerId === user?.ownerId);
  if (!prop) {
    res.status(404).json({ error: 'Logement introuvable.' });
    return;
  }
  if (!dateStart || !dateEnd || dateEnd <= dateStart) {
    res.status(400).json({ error: 'Période invalide.' });
    return;
  }
  if (store.hasDateOverlap(prop.id, dateStart, dateEnd)) {
    res.status(409).json({ error: 'Cette période chevauche déjà une réservation ou un blocage.' });
    return;
  }
  const block: AvailabilityBlock = {
    id: `avail-${crypto.randomUUID()}`,
    propertyId: prop.id,
    dateStart,
    dateEnd,
    status: 'blocked',
    note: note || 'Blocage propriétaire',
  };
  store.db.availability.push(block);
  store.commit();
  res.status(201).json({ block });
});

app.post('/api/owner/bookings/:id/decision', requireAuth, requireAnyRole(['owner', 'agency']), (req: AuthenticatedRequest, res) => {
  const user = store.db.users.find((u) => u.id === req.session!.uid);
  const booking = store.db.bookings.find((b) => b.id === req.params.id && b.ownerId === user?.ownerId);
  if (!booking) {
    res.status(404).json({ error: 'Réservation introuvable.' });
    return;
  }
  const { decision } = req.body ?? {};
  if (decision === 'accept') {
    booking.status = booking.balanceDueEur === 0 ? 'confirmed' : 'pending_payment';
    booking.history.push({
      timestamp: new Date().toISOString(),
      actor: user!.email,
      event: 'Validation propriétaire',
      detail: 'Demande acceptée par le propriétaire.',
    });
  } else if (decision === 'decline') {
    booking.status = 'cancelled';
    store.db.availability = store.db.availability.filter((a) => a.bookingId !== booking.id);
    booking.history.push({
      timestamp: new Date().toISOString(),
      actor: user!.email,
      event: 'Refus propriétaire',
      detail: 'Demande refusée ; dates libérées.',
    });
  }
  store.commit();
  res.json({ booking });
});

app.post('/api/owner/subscription', requireAuth, requireAnyRole(['owner', 'agency']), (req: AuthenticatedRequest, res) => {
  const user = store.db.users.find((u) => u.id === req.session!.uid);
  const owner = store.db.owners.find((o) => o.id === user?.ownerId);
  const { planCode } = req.body ?? {};
  const plan = store.db.subscriptionPlans.find((p) => p.code === planCode);
  if (!owner || !plan) {
    res.status(400).json({ error: 'Formule invalide.' });
    return;
  }
  owner.subscriptionPlanCode = plan.code;
  owner.customCommissionRatePct = plan.commissionRatePct;
  store.addAudit(user!.email, 'owner', 'CHANGE_SUBSCRIPTION', 'owner', owner.id, `Passage à l’abonnement ${plan.nameFr}.`);
  store.commit();
  res.json({ owner });
});

app.post('/api/owner/payouts', requireAuth, requireAnyRole(['owner', 'agency']), (req: AuthenticatedRequest, res) => {
  const user = store.db.users.find((u) => u.id === req.session!.uid);
  const owner = store.db.owners.find((o) => o.id === user?.ownerId);
  if (!owner) {
    res.status(403).json({ error: 'Profil propriétaire requis.' });
    return;
  }
  const { amountEur, method } = req.body ?? {};
  if (Number(amountEur) <= 0) {
    res.status(400).json({ error: 'Montant invalide.' });
    return;
  }
  const payout: PayoutRequest = {
    id: `payout-${crypto.randomUUID()}`,
    ownerId: owner.id,
    ownerName: owner.companyName || `${user!.firstName} ${user!.lastName}`,
    amountEur: Number(amountEur),
    method: String(method || owner.ibanMasked || 'Virement SEPA'),
    status: 'requested',
    reference: `REV-${Date.now().toString().slice(-6)}`,
    requestedAt: new Date().toISOString(),
  };
  store.db.payouts.unshift(payout);
  store.commit();
  res.status(201).json({ payout });
});

// ---------------------------------------------------------------------------
// 7. MESSAGING & TOURIST SERVICES
// ---------------------------------------------------------------------------

app.post('/api/conversations', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = store.db.users.find((u) => u.id === req.session!.uid);
  const { propertyId, subject, body } = req.body ?? {};
  const prop = store.db.properties.find((p) => p.id === propertyId);
  if (!user || !prop || !body) {
    res.status(400).json({ error: 'Message et logement requis.' });
    return;
  }
  const conv: Conversation = {
    id: `conv-${crypto.randomUUID()}`,
    propertyId: prop.id,
    propertyTitle: prop.title,
    travelerEmail: user.email,
    travelerName: `${user.firstName} ${user.lastName}`,
    ownerId: prop.ownerId,
    ownerName: prop.ownerName,
    subject: String(subject || `Renseignement — ${prop.title}`).trim(),
    createdAt: new Date().toISOString(),
    messages: [
      {
        id: `msg-${crypto.randomUUID()}`,
        senderRole: 'traveler',
        senderName: `${user.firstName} ${user.lastName}`,
        body: String(body).trim(),
        isRead: false,
        createdAt: new Date().toISOString(),
      },
    ],
  };
  store.db.conversations.unshift(conv);
  store.commit();
  res.status(201).json({ conversation: conv });
});

app.post('/api/conversations/:id/messages', requireAuth, (req: AuthenticatedRequest, res) => {
  const user = store.db.users.find((u) => u.id === req.session!.uid);
  const conv = store.db.conversations.find((c) => c.id === req.params.id);
  if (!user || !conv) {
    res.status(404).json({ error: 'Conversation introuvable.' });
    return;
  }
  const isOwner = user.ownerId && user.ownerId === conv.ownerId;
  const isTraveler = user.email.toLowerCase() === conv.travelerEmail.toLowerCase();
  const isAdmin = user.roles.some((r) => ADMIN_ROLES.includes(r));
  if (!isOwner && !isTraveler && !isAdmin) {
    res.status(403).json({ error: 'Accès interdit.' });
    return;
  }
  const { body } = req.body ?? {};
  if (!body || !String(body).trim()) {
    res.status(400).json({ error: 'Message vide.' });
    return;
  }
  conv.messages.push({
    id: `msg-${crypto.randomUUID()}`,
    senderRole: isAdmin ? 'admin' : isOwner ? 'owner' : 'traveler',
    senderName: `${user.firstName} ${user.lastName}`,
    body: String(body).trim(),
    isRead: false,
    createdAt: new Date().toISOString(),
  });
  store.commit();
  res.status(201).json({ conversation: conv });
});

app.post('/api/services/book', (req, res) => {
  const { serviceId, customerName, customerEmail, serviceDate, participants, paymentProvider, bookingId } = req.body ?? {};
  const service = store.db.touristServices.find((s) => s.id === serviceId && s.isAvailable);
  if (!service || !customerName || !customerEmail || !serviceDate) {
    res.status(400).json({ error: 'Veuillez compléter les informations du service.' });
    return;
  }
  const qty = Math.max(1, Number(participants || 1));
  const totalEur = Number((service.priceEur * qty).toFixed(2));
  const sb: ServiceBooking = {
    id: `srvb-${crypto.randomUUID()}`,
    serviceId: service.id,
    serviceName: service.nameFr,
    bookingId: bookingId || undefined,
    customerName: String(customerName).trim(),
    customerEmail: String(customerEmail).trim().toLowerCase(),
    serviceDate: String(serviceDate),
    participants: qty,
    totalEur,
    paymentProvider: (paymentProvider as PaymentProviderCode) || 'pcs',
    status: 'confirmed',
    createdAt: new Date().toISOString(),
  };
  store.db.serviceBookings.unshift(sb);
  store.addNotification(sb.customerEmail, 'service_confirmed', `Service réservé : ${service.nameFr}`, `Date : ${sb.serviceDate} · Total : ${totalEur} EUR.`);
  store.commit();
  res.status(201).json({ serviceBooking: sb });
});

app.post('/api/newsletter', (req, res) => {
  const { email, language } = req.body ?? {};
  if (typeof email !== 'string' || !email.includes('@')) {
    res.status(400).json({ error: 'Adresse e-mail invalide.' });
    return;
  }
  const normalized = email.trim().toLowerCase();
  if (!store.db.newsletter.some((n) => n.email === normalized)) {
    store.db.newsletter.push({
      id: `nl-${crypto.randomUUID()}`,
      email: normalized,
      language: language || 'fr',
      subscribedAt: new Date().toISOString(),
    });
    store.commit();
  }
  res.status(201).json({ ok: true });
});

// ---------------------------------------------------------------------------
// 8. SUPER ADMINISTRATION & RBAC ROUTES
// ---------------------------------------------------------------------------

app.get('/api/admin/overview', requireAuth, requireAnyRole(ADMIN_ROLES), (_req, res) => {
  const db = store.db;
  const totalRevenueEur = db.payments
    .filter((p) => p.status === 'succeeded')
    .reduce((acc, p) => acc + p.amountEur, 0);
  const totalCommissionEur = db.commissions.reduce((acc, c) => acc + c.commissionAmountEur, 0);

  res.json({
    kpis: {
      totalRevenueEur: Number(totalRevenueEur.toFixed(2)),
      totalCommissionEur: Number(totalCommissionEur.toFixed(2)),
      bookingsCount: db.bookings.length,
      propertiesCount: db.properties.length,
      pendingPropertiesCount: db.properties.filter((p) => p.moderationStatus === 'pending').length,
      ownersCount: db.owners.length,
      travelersCount: db.users.filter((u) => u.roles.includes('traveler')).length,
    },
    users: db.users.map((u) => store.toPublicUser(u)),
    owners: db.owners,
    properties: db.properties,
    bookings: db.bookings,
    payments: db.payments,
    paymentMethods: db.paymentMethods,
    commissions: db.commissions,
    payouts: db.payouts,
    subscriptionPlans: db.subscriptionPlans,
    countries: db.countries,
    regions: db.regions,
    cities: db.cities,
    destinations: db.destinations,
    touristServices: db.touristServices,
    coupons: db.coupons,
    reviews: db.reviews,
    complaints: db.complaints,
    auditLogs: db.auditLogs,
    settings: {
      brandName: db.settings.brandName,
      contactEmail: db.settings.contactEmail || 'solearesvationa@gmail.com',
      whatsappNumber: db.settings.whatsappNumber || '',
      pcsBankAccount: db.settings.pcsBankAccount,
      defaultCommissionPct: db.settings.defaultCommissionPct,
      serviceFeePct: db.settings.serviceFeePct,
      defaultDepositPct: db.settings.defaultDepositPct,
      enabledLanguages: db.settings.enabledLanguages,
      enabledCurrencies: db.settings.enabledCurrencies,
    },
  });
});

app.post('/api/admin/properties/:id/moderate', requireAuth, requireAnyRole(['super_admin', 'admin', 'moderator']), (req: AuthenticatedRequest, res) => {
  const prop = store.db.properties.find((p) => p.id === req.params.id);
  if (!prop) {
    res.status(404).json({ error: 'Annonce introuvable.' });
    return;
  }
  const { status } = req.body ?? {};
  if (!['approved', 'rejected', 'inactive', 'pending'].includes(status)) {
    res.status(400).json({ error: 'Statut invalide.' });
    return;
  }
  prop.moderationStatus = status;
  store.addAudit(req.session!.email, 'admin', 'MODERATE_PROPERTY', 'property', prop.id, `Statut modifié : ${status}.`);
  store.commit();
  res.json({ property: prop });
});

app.post('/api/admin/payment-methods/:code/toggle', requireAuth, requireAnyRole(['super_admin', 'admin', 'accountant']), (req: AuthenticatedRequest, res) => {
  const method = store.db.paymentMethods.find((m) => m.code === req.params.code);
  if (!method) {
    res.status(404).json({ error: 'Moyen de paiement introuvable.' });
    return;
  }
  method.enabled = !method.enabled;
  store.addAudit(req.session!.email, 'admin', 'TOGGLE_PAYMENT_METHOD', 'payment_method', method.code, `Activé = ${method.enabled}.`);
  store.commit();
  res.json({ method });
});

app.post('/api/admin/payments/:id/validate', requireAuth, requireAnyRole(['super_admin', 'admin', 'accountant']), (req: AuthenticatedRequest, res) => {
  const payment = store.db.payments.find((p) => p.id === req.params.id);
  if (!payment) {
    res.status(404).json({ error: 'Paiement introuvable.' });
    return;
  }
  payment.status = 'succeeded';
  payment.webhookVerified = true;
  payment.verifiedAt = new Date().toISOString();
  const booking = store.db.bookings.find((b) => b.id === payment.bookingId);
  if (booking) {
    booking.amountPaidEur = Number((booking.amountPaidEur + payment.amountEur).toFixed(2));
    booking.balanceDueEur = Number(Math.max(0, booking.totalEur - booking.amountPaidEur).toFixed(2));
    booking.status = booking.balanceDueEur === 0 ? 'confirmed' : 'deposit_paid';
    booking.history.push({
      timestamp: new Date().toISOString(),
      actor: req.session!.email,
      event: 'Validation comptable',
      detail: `Paiement ${payment.externalTxRef} vérifié et validé.`,
    });
    store.addNotification(
      booking.guestEmail,
      booking.balanceDueEur > 0 ? 'deposit_confirmed_and_reminder' : 'payment_confirmed',
      booking.balanceDueEur > 0
        ? `Confirmation de réservation ${booking.referenceCode} — Acompte 35 % validé`
        : `Paiement intégral confirmé (${booking.referenceCode})`,
      booking.balanceDueEur > 0
        ? `Votre acompte a été validé et votre confirmation envoyée par e-mail. Solde restant (${booking.balanceDueEur} EUR) à régler au plus tard le ${booking.balanceDueDate || booking.checkIn} (15 jours avant l’arrivée).`
        : `Votre séjour est intégralement réglé avant la remise des clés.`
    );
  }
  store.addAudit(req.session!.email, 'accountant', 'VALIDATE_PAYMENT', 'payment', payment.id, `Validation manuelle ${payment.externalTxRef}.`);
  store.commit();
  res.json({ payment });
});

app.post('/api/admin/payouts/:id/status', requireAuth, requireAnyRole(['super_admin', 'admin', 'accountant']), (req: AuthenticatedRequest, res) => {
  const payout = store.db.payouts.find((p) => p.id === req.params.id);
  if (!payout) {
    res.status(404).json({ error: 'Reversement introuvable.' });
    return;
  }
  const { status } = req.body ?? {};
  if (!['approved', 'paid', 'rejected'].includes(status)) {
    res.status(400).json({ error: 'Statut invalide.' });
    return;
  }
  payout.status = status;
  payout.processedAt = new Date().toISOString();
  store.addAudit(req.session!.email, 'accountant', 'PROCESS_PAYOUT', 'payout', payout.id, `Reversement ${payout.reference} → ${status}.`);
  store.commit();
  res.json({ payout });
});

app.post('/api/admin/destinations', requireAuth, requireAnyRole(['super_admin', 'admin', 'manager']), (req: AuthenticatedRequest, res) => {
  const { level, countryId, regionId, titleFr, subtitleFr, tourismOverview, travelTips, latitude, longitude } = req.body ?? {};
  if (!titleFr || !countryId) {
    res.status(400).json({ error: 'Nom et pays requis.' });
    return;
  }
  const slug = String(titleFr)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  const country = store.db.countries.find((c) => c.id === countryId);
  const region = regionId ? store.db.regions.find((r) => r.id === regionId) : undefined;
  const lat = Number(latitude || region?.latitude || 43.5);
  const lng = Number(longitude || region?.longitude || 5.5);

  let cityId: string | undefined;
  let newRegionId = regionId || undefined;
  let urlPath = `/locations/${country?.slug || 'monde'}/${slug}`;

  if (level === 'region') {
    newRegionId = `reg-${slug}`;
    store.db.regions.push({
      id: newRegionId,
      countryId,
      slug,
      nameFr: titleFr,
      latitude: lat,
      longitude: lng,
      seoTitle: `Locations de vacances ${titleFr}`,
      seoDescription: tourismOverview || `Découvrez nos hébergements à ${titleFr}.`,
      heroImage: IMG_BEACH_HOUSE,
      isActive: true,
    });
  } else if (level === 'city' && newRegionId) {
    cityId = `city-${slug}`;
    const dept = store.db.departments.find((d) => d.regionId === newRegionId);
    store.db.cities.push({
      id: cityId,
      departmentId: dept?.id || 'dept-971',
      regionId: newRegionId,
      countryId,
      slug,
      nameFr: titleFr,
      latitude: lat,
      longitude: lng,
      isActive: true,
    });
    urlPath = `/locations/${region?.slug || country?.slug || 'france'}/${slug}`;
  }

  const dest = {
    id: `dest-${slug}-${Date.now().toString().slice(-3)}`,
    slug,
    urlPath,
    level: level === 'region' || level === 'city' ? level : ('city' as const),
    countryId,
    regionId: newRegionId,
    cityId,
    titleFr: String(titleFr).trim(),
    subtitleFr: String(subtitleFr || country?.nameFr || '').trim(),
    tourismOverview: String(tourismOverview || `Destination touristique ${titleFr} ajoutée via le gestionnaire géographique.`),
    travelTips: String(travelTips || 'Réservez votre séjour à l’avance pour bénéficier des meilleurs emplacements.'),
    seoTitle: `Location vacances ${titleFr} | SoleaVacances`,
    seoDescription: `Villas, maisons et appartements de vacances à ${titleFr}.`,
    heroImage: IMG_BEACH_HOUSE,
    latitude: lat,
    longitude: lng,
    isPopular: false,
    isActive: true,
  };

  store.db.destinations.push(dest);
  store.addAudit(req.session!.email, 'admin', 'CREATE_DESTINATION', 'destination', dest.id, `Destination "${dest.titleFr}" (${dest.urlPath}) créée.`);
  store.commit();
  res.status(201).json({ destination: dest });
});

app.post('/api/admin/destinations/:id/toggle', requireAuth, requireAnyRole(['super_admin', 'admin', 'manager']), (req: AuthenticatedRequest, res) => {
  const dest = store.db.destinations.find((d) => d.id === req.params.id);
  if (!dest) {
    res.status(404).json({ error: 'Destination introuvable.' });
    return;
  }
  dest.isActive = !dest.isActive;
  store.addAudit(req.session!.email, 'admin', 'TOGGLE_DESTINATION', 'destination', dest.id, `Active = ${dest.isActive}.`);
  store.commit();
  res.json({ destination: dest });
});

app.post('/api/admin/coupons', requireAuth, requireAnyRole(['super_admin', 'admin', 'manager']), (req: AuthenticatedRequest, res) => {
  const { code, discountPct, validUntil } = req.body ?? {};
  if (!code || Number(discountPct) < 1 || Number(discountPct) > 90) {
    res.status(400).json({ error: 'Code et pourcentage (1-90%) requis.' });
    return;
  }
  const cpn: Coupon = {
    id: `cpn-${crypto.randomUUID()}`,
    code: String(code).trim().toUpperCase(),
    discountPct: Number(discountPct),
    validUntil: validUntil || '2027-12-31',
    maxUses: 200,
    currentUses: 0,
    isActive: true,
  };
  store.db.coupons.unshift(cpn);
  store.commit();
  res.status(201).json({ coupon: cpn });
});

app.patch('/api/admin/settings', requireAuth, requireAnyRole(['super_admin', 'admin']), (req: AuthenticatedRequest, res) => {
  const { defaultCommissionPct, serviceFeePct, defaultDepositPct, contactEmail, whatsappNumber, pcsBankAccount } = req.body ?? {};
  if (contactEmail !== undefined) {
    const trimmedEmail = typeof contactEmail === 'string' ? contactEmail.trim().toLowerCase() : '';
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      res.status(400).json({ error: 'Adresse e-mail de contact invalide.' });
      return;
    }
    if (trimmedEmail) {
      store.db.settings.contactEmail = trimmedEmail;
    }
  }
  if (whatsappNumber !== undefined) {
    const trimmed = typeof whatsappNumber === 'string' ? whatsappNumber.trim() : '';
    if (trimmed && !isValidWhatsAppInput(trimmed)) {
      res.status(400).json({ error: 'Numéro WhatsApp invalide (8 à 15 chiffres avec indicatif pays, ex: +590 690 00 00 00).' });
      return;
    }
    store.db.settings.whatsappNumber = trimmed;
  }
  if (pcsBankAccount && typeof pcsBankAccount === 'object') {
    const ibanRaw = typeof pcsBankAccount.iban === 'string' ? pcsBankAccount.iban.replace(/\s+/g, '').toUpperCase() : '';
    if (ibanRaw && !/^[A-Z]{2}[0-9A-Z]{13,32}$/.test(ibanRaw)) {
      res.status(400).json({ error: 'Format IBAN invalide (ex : FR76...).' });
      return;
    }
    const bicRaw = typeof pcsBankAccount.bic === 'string' ? pcsBankAccount.bic.replace(/\s+/g, '').toUpperCase() : '';
    if (bicRaw && !/^[A-Z0-9]{8,11}$/.test(bicRaw)) {
      res.status(400).json({ error: 'Code BIC / SWIFT invalide (8 ou 11 caractères).' });
      return;
    }
    const formattedIban = ibanRaw ? ibanRaw.replace(/(.{4})/g, '$1 ').trim() : '';
    store.db.settings.pcsBankAccount = {
      accountHolder: typeof pcsBankAccount.accountHolder === 'string' ? pcsBankAccount.accountHolder.trim() : '',
      bankName: typeof pcsBankAccount.bankName === 'string' && pcsBankAccount.bankName.trim() ? pcsBankAccount.bankName.trim() : 'Compte PCS',
      iban: formattedIban,
      bic: bicRaw,
      paymentType: typeof pcsBankAccount.paymentType === 'string' && pcsBankAccount.paymentType.trim() ? pcsBankAccount.paymentType.trim().toUpperCase() : 'INSTANTANÉ',
      bankCode: typeof pcsBankAccount.bankCode === 'string' ? pcsBankAccount.bankCode.trim() : '',
      branchCode: typeof pcsBankAccount.branchCode === 'string' ? pcsBankAccount.branchCode.trim() : '',
      accountNumber: typeof pcsBankAccount.accountNumber === 'string' ? pcsBankAccount.accountNumber.trim() : '',
      ribKey: typeof pcsBankAccount.ribKey === 'string' ? pcsBankAccount.ribKey.trim() : '',
      domiciliation: typeof pcsBankAccount.domiciliation === 'string' ? pcsBankAccount.domiciliation.trim() : '',
    };
  }
  if (Number(defaultCommissionPct) >= 0 && Number(defaultCommissionPct) <= 40) {
    store.db.settings.defaultCommissionPct = Number(defaultCommissionPct);
  }
  if (Number(serviceFeePct) >= 0 && Number(serviceFeePct) <= 25) {
    store.db.settings.serviceFeePct = Number(serviceFeePct);
  }
  if (Number(defaultDepositPct) >= 10 && Number(defaultDepositPct) <= 100) {
    store.db.settings.defaultDepositPct = Number(defaultDepositPct);
  }
  store.addAudit(req.session!.email, 'super_admin', 'UPDATE_SETTINGS', 'settings', 'global', 'Mise à jour des paramètres commerciaux, RIB PCS et contact WhatsApp.');
  store.commit();
  res.json({ settings: store.db.settings });
});

// ---------------------------------------------------------------------------
// 9. VITE DEV MIDDLEWARE / PRODUCTION STATIC HOSTING (PORT 3000)
// ---------------------------------------------------------------------------

async function startServer() {
  const PORT = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SoleaVacances server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
