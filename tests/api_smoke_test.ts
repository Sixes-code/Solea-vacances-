import assert from 'node:assert/strict';
import { haversineKm } from '../server/security.ts';
import { store } from '../server/store.ts';
import { buildWhatsAppUrl, isValidWhatsAppInput } from '../src/lib/whatsapp.ts';

// 1. Verify Saint-Francois geographic hierarchy & distance calculation
const sfCity = store.db.cities.find((c) => c.slug === 'saint-francois');
assert(sfCity, 'Saint-François must exist in cities');
const saCity = store.db.cities.find((c) => c.slug === 'sainte-anne');
assert(saCity, 'Sainte-Anne must exist in cities');

const distKm = haversineKm(sfCity.latitude, sfCity.longitude, saCity.latitude, saCity.longitude);
assert(distKm > 10 && distKm < 16, `Expected ~12km between Saint-François and Sainte-Anne, got ${distKm}`);

// 2. Verify double-booking overlap prevention
const sfProp = store.db.properties.find((p) => p.id === 'prop-sf-01');
assert(sfProp, 'Reference villa prop-sf-01 must exist');
assert.equal(store.hasDateOverlap('prop-sf-01', '2026-12-22', '2026-12-25'), true, 'Overlapping dates must be blocked');
assert.equal(store.hasDateOverlap('prop-sf-01', '2027-04-10', '2027-04-15'), false, 'Free dates must be open');

// 3. Verify server-side quote calculation with coupon
const quote = store.calculateStayQuote(sfProp, '2027-04-10', '2027-04-15', 'SOLEA10', 'EUR');
assert.equal(quote.nights, 5);
assert(quote.discountEur > 0, 'Coupon SOLEA10 must apply discount');
assert(quote.totalEur > 0 && quote.depositDueEur > 0, 'Total and deposit must be positive');

// 4. Verify WhatsApp phone sanitization & safe wa.me link generation
assert.equal(isValidWhatsAppInput('+590 690 44 21 80'), true);
assert.equal(isValidWhatsAppInput('javascript:alert(1)'), false);
assert.equal(isValidWhatsAppInput('123'), false);
assert.equal(
  buildWhatsAppUrl('+590 690 44 21 80', 'Bonjour'),
  'https://wa.me/590690442180?text=Bonjour'
);
assert.equal(buildWhatsAppUrl('javascript:alert(1)'), null);

// 5. Verify PCS is the sole enabled payment method and 35% deposit applies
const enabledMethods = store.db.paymentMethods.filter((m) => m.enabled);
assert.equal(enabledMethods.length, 1, 'Only PCS must be enabled by default');
assert.equal(enabledMethods[0].code, 'pcs', 'Sole enabled payment method must be pcs');
assert.equal(store.db.settings.defaultDepositPct, 35, 'Default deposit percentage must be 35%');
assert.equal(quote.depositDueEur, Number(((quote.totalEur * 35) / 100).toFixed(2)), 'Deposit must be 35% of totalEur');

// 6. Verify optional tourist services are included in quote total & 35% deposit
const quoteWithService = store.calculateStayQuote(sfProp, '2027-04-10', '2027-04-15', 'SOLEA10', 'EUR', ['srv-transfer-gp']);
assert(quoteWithService.servicesSubtotalEur > 0, 'Optional service subtotal must be positive');
assert.equal(
  quoteWithService.totalEur,
  Number((quote.totalEur + quoteWithService.servicesSubtotalEur).toFixed(2)),
  'Total with optional service must equal base total plus service subtotal'
);
assert.equal(
  quoteWithService.depositDueEur,
  Number(((quoteWithService.totalEur * 35) / 100).toFixed(2)),
  'Deposit must remain 35% of updated total'
);

// 7. Verify PCS RIB details & official Gmail contact
assert.equal(store.db.settings.pcsBankAccount.accountHolder, 'HICHAM OUHARDA');
assert.equal(store.db.settings.pcsBankAccount.iban.replace(/\s+/g, ''), 'FR7617238000010047090620995');
assert.equal(store.db.settings.pcsBankAccount.bic, 'SCSYFRP2');
assert.equal(store.db.settings.pcsBankAccount.paymentType, 'INSTANTANÉ');
assert.equal(store.db.settings.contactEmail, 'solearesvationa@gmail.com');
assert.equal(store.db.settings.whatsappNumber, '+33 7 80 88 54 52');
assert.equal(buildWhatsAppUrl(store.db.settings.whatsappNumber), 'https://wa.me/33780885452');
assert.equal(
  store.db.users.find((u) => u.id === 'user-admin-1')?.email,
  'solearesvationa@gmail.com'
);

console.log('All SoleaVacances domain & booking logic checks passed.');
