-- SoleaVacances — PostgreSQL Complete Relational Schema
-- Covers all 32 required domain tables with strict referential integrity & anti-double-booking constraints.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- 1. USERS & RBAC
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'fr',
  preferred_currency TEXT NOT NULL DEFAULT 'EUR',
  loyalty_points INTEGER NOT NULL DEFAULT 0,
  referral_code TEXT UNIQUE,
  referred_by UUID REFERENCES users(id),
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN (
    'traveler', 'owner', 'agency', 'provider',
    'super_admin', 'admin', 'manager', 'accountant', 'customer_service', 'moderator'
  )),
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, role)
);

-- 2. OWNERS & AGENCIES
CREATE TABLE owners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  entity_type TEXT NOT NULL CHECK (entity_type IN ('individual', 'agency')),
  company_name TEXT,
  siret_or_reg TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  custom_commission_rate NUMERIC(5,2),
  iban_masked TEXT,
  payout_mobile_money TEXT,
  country_code TEXT NOT NULL DEFAULT 'FR',
  bio TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. GEOGRAPHIC HIERARCHY: PAYS -> TERRITOIRE -> REGION -> DEPARTEMENT -> VILLE -> QUARTIER -> DESTINATION
CREATE TABLE countries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_fr TEXT NOT NULL,
  name_en TEXT,
  name_es TEXT,
  iso_code CHAR(2) NOT NULL UNIQUE,
  default_currency CHAR(3) NOT NULL DEFAULT 'EUR',
  seo_title TEXT,
  seo_description TEXT,
  hero_image TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE territories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_id UUID NOT NULL REFERENCES countries(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  name_fr TEXT NOT NULL,
  territory_type TEXT NOT NULL CHECK (territory_type IN ('metropolitan', 'overseas', 'peninsula', 'islands')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE regions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  country_id UUID NOT NULL REFERENCES countries(id) ON DELETE CASCADE,
  territory_id UUID REFERENCES territories(id) ON DELETE SET NULL,
  slug TEXT NOT NULL UNIQUE,
  name_fr TEXT NOT NULL,
  latitude NUMERIC(9,6) NOT NULL,
  longitude NUMERIC(9,6) NOT NULL,
  seo_title TEXT,
  seo_description TEXT,
  hero_image TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  region_id UUID NOT NULL REFERENCES regions(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  name_fr TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE cities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id UUID NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
  region_id UUID NOT NULL REFERENCES regions(id) ON DELETE CASCADE,
  country_id UUID NOT NULL REFERENCES countries(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  name_fr TEXT NOT NULL,
  postal_code TEXT,
  latitude NUMERIC(9,6) NOT NULL,
  longitude NUMERIC(9,6) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE neighborhoods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id UUID NOT NULL REFERENCES cities(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  latitude NUMERIC(9,6),
  longitude NUMERIC(9,6),
  UNIQUE (city_id, slug)
);

CREATE TABLE destinations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  url_path TEXT NOT NULL UNIQUE,
  level TEXT NOT NULL CHECK (level IN ('country', 'region', 'city')),
  country_id UUID NOT NULL REFERENCES countries(id),
  territory_id UUID REFERENCES territories(id),
  region_id UUID REFERENCES regions(id),
  department_id UUID REFERENCES departments(id),
  city_id UUID REFERENCES cities(id),
  title_fr TEXT NOT NULL,
  subtitle_fr TEXT,
  tourism_overview TEXT NOT NULL,
  travel_tips TEXT,
  seo_title TEXT,
  seo_description TEXT,
  hero_image TEXT,
  latitude NUMERIC(9,6) NOT NULL,
  longitude NUMERIC(9,6) NOT NULL,
  is_popular BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

-- 4. PROPERTIES, PHOTOS, AMENITIES, AVAILABILITY, PRICING
CREATE TABLE properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES owners(id) ON DELETE CASCADE,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  property_type TEXT NOT NULL CHECK (property_type IN (
    'villa', 'maison', 'appartement', 'studio', 'bungalow', 'chalet', 'residence', 'maison_hotes', 'hebergement_touristique'
  )),
  country_id UUID NOT NULL REFERENCES countries(id),
  territory_id UUID REFERENCES territories(id),
  region_id UUID NOT NULL REFERENCES regions(id),
  department_id UUID REFERENCES departments(id),
  city_id UUID NOT NULL REFERENCES cities(id),
  neighborhood_id UUID REFERENCES neighborhoods(id),
  destination_id UUID REFERENCES destinations(id),
  description TEXT NOT NULL,
  address_zone TEXT NOT NULL,
  latitude NUMERIC(9,6) NOT NULL,
  longitude NUMERIC(9,6) NOT NULL,
  max_guests INTEGER NOT NULL CHECK (max_guests > 0),
  bedrooms INTEGER NOT NULL CHECK (bedrooms >= 0),
  beds INTEGER NOT NULL CHECK (beds > 0),
  bathrooms INTEGER NOT NULL CHECK (bathrooms > 0),
  nightly_rate_eur NUMERIC(10,2) NOT NULL CHECK (nightly_rate_eur > 0),
  cleaning_fee_eur NUMERIC(10,2) NOT NULL DEFAULT 0,
  tourist_tax_per_night_eur NUMERIC(10,2) NOT NULL DEFAULT 0,
  security_deposit_eur NUMERIC(10,2) NOT NULL DEFAULT 0,
  distance_beach_m INTEGER,
  distance_center_m INTEGER,
  booking_mode TEXT NOT NULL DEFAULT 'instant' CHECK (booking_mode IN ('instant', 'request')),
  cancellation_policy TEXT NOT NULL DEFAULT 'flexible',
  house_rules TEXT,
  video_url TEXT,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_luxury BOOLEAN NOT NULL DEFAULT FALSE,
  is_budget BOOLEAN NOT NULL DEFAULT FALSE,
  is_promo BOOLEAN NOT NULL DEFAULT FALSE,
  promo_discount_pct INTEGER DEFAULT 0,
  moderation_status TEXT NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending', 'approved', 'rejected', 'inactive')),
  average_rating NUMERIC(3,2) NOT NULL DEFAULT 0,
  review_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE property_photos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  caption TEXT,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE amenities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  label_fr TEXT NOT NULL,
  category TEXT NOT NULL
);

CREATE TABLE property_amenities (
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  amenity_id UUID NOT NULL REFERENCES amenities(id) ON DELETE CASCADE,
  PRIMARY KEY (property_id, amenity_id)
);

CREATE TABLE availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  date_start DATE NOT NULL,
  date_end DATE NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('available', 'blocked', 'booked')),
  booking_id UUID,
  note TEXT,
  CHECK (date_end > date_start)
);

CREATE TABLE pricing_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  date_start DATE NOT NULL,
  date_end DATE NOT NULL,
  nightly_rate_eur NUMERIC(10,2) NOT NULL,
  min_nights INTEGER NOT NULL DEFAULT 2
);

-- 5. BOOKINGS & GUESTS (WITH DOUBLE-BOOKING PREVENTION)
CREATE TABLE bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code TEXT NOT NULL UNIQUE,
  property_id UUID NOT NULL REFERENCES properties(id),
  traveler_user_id UUID REFERENCES users(id),
  guest_first_name TEXT NOT NULL,
  guest_last_name TEXT NOT NULL,
  guest_email TEXT NOT NULL,
  guest_phone TEXT NOT NULL,
  check_in DATE NOT NULL,
  check_out DATE NOT NULL,
  adults INTEGER NOT NULL CHECK (adults >= 1),
  children INTEGER NOT NULL DEFAULT 0 CHECK (children >= 0),
  nights INTEGER NOT NULL CHECK (nights >= 1),
  nightly_subtotal_eur NUMERIC(10,2) NOT NULL,
  cleaning_fee_eur NUMERIC(10,2) NOT NULL DEFAULT 0,
  tourist_tax_eur NUMERIC(10,2) NOT NULL DEFAULT 0,
  service_fee_eur NUMERIC(10,2) NOT NULL DEFAULT 0,
  discount_eur NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_eur NUMERIC(10,2) NOT NULL,
  deposit_due_eur NUMERIC(10,2) NOT NULL,
  balance_due_eur NUMERIC(10,2) NOT NULL,
  balance_due_date DATE,
  transaction_currency CHAR(3) NOT NULL DEFAULT 'EUR',
  conversion_rate NUMERIC(12,6) NOT NULL DEFAULT 1.0,
  amount_charged_tx_currency NUMERIC(12,2) NOT NULL,
  booking_mode TEXT NOT NULL CHECK (booking_mode IN ('instant', 'request')),
  status TEXT NOT NULL CHECK (status IN (
    'pending_owner', 'pending_payment', 'deposit_paid', 'confirmed',
    'modification_requested', 'cancelled', 'completed', 'refunded'
  )),
  coupon_code TEXT,
  special_requests TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  EXCLUDE USING gist (
    property_id WITH =,
    daterange(check_in, check_out, '[)') WITH &&
  ) WHERE (status NOT IN ('cancelled', 'refunded'))
);

CREATE TABLE booking_guests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  guest_type TEXT NOT NULL CHECK (guest_type IN ('adult', 'child')),
  age INTEGER
);

-- 6. PAYMENTS, REFUNDS, COMMISSIONS, SUBSCRIPTIONS, PAYOUTS
CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID REFERENCES bookings(id) ON DELETE SET NULL,
  subscription_id UUID,
  service_booking_id UUID,
  provider TEXT NOT NULL CHECK (provider IN (
    'pcs', 'visa_mastercard', 'cb_france', 'ancv_connect', 'wero_france', 'alma_3x',
    'mtn_mobile_money', 'moov_money', 'fedapay', 'kkiapay', 'bank_transfer', 'admin_manual'
  )),
  payment_stage TEXT NOT NULL CHECK (payment_stage IN ('deposit', 'balance', 'full', 'subscription', 'service')),
  amount_eur NUMERIC(10,2) NOT NULL,
  currency CHAR(3) NOT NULL,
  conversion_rate NUMERIC(12,6) NOT NULL DEFAULT 1.0,
  amount_charged NUMERIC(12,2) NOT NULL,
  external_tx_ref TEXT,
  webhook_verified BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL CHECK (status IN ('pending', 'awaiting_verification', 'succeeded', 'failed', 'refunded')),
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id),
  payment_id UUID NOT NULL REFERENCES payments(id),
  amount_eur NUMERIC(10,2) NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('requested', 'approved', 'processed', 'rejected')),
  processed_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE commissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL UNIQUE REFERENCES bookings(id),
  owner_id UUID NOT NULL REFERENCES owners(id),
  gross_amount_eur NUMERIC(10,2) NOT NULL,
  commission_rate_pct NUMERIC(5,2) NOT NULL,
  commission_amount_eur NUMERIC(10,2) NOT NULL,
  owner_net_eur NUMERIC(10,2) NOT NULL,
  status TEXT NOT NULL DEFAULT 'accrued' CHECK (status IN ('accrued', 'payable', 'paid_out')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE subscription_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code IN ('STARTER', 'PROFESSIONNEL', 'BUSINESS')),
  name_fr TEXT NOT NULL,
  monthly_price_eur NUMERIC(10,2) NOT NULL,
  max_properties INTEGER NOT NULL,
  commission_rate_pct NUMERIC(5,2) NOT NULL,
  features JSONB NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES owners(id),
  plan_id UUID NOT NULL REFERENCES subscription_plans(id),
  status TEXT NOT NULL CHECK (status IN ('active', 'past_due', 'cancelled')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  current_period_end TIMESTAMPTZ NOT NULL
);

CREATE TABLE payouts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES owners(id),
  amount_eur NUMERIC(10,2) NOT NULL,
  method TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('requested', 'approved', 'paid', 'rejected')),
  reference TEXT,
  requested_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  processed_at TIMESTAMPTZ
);

-- 7. REVIEWS, MESSAGING, TOURIST SERVICES, COUPONS, NOTIFICATIONS, AUDIT
CREATE TABLE reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL UNIQUE REFERENCES bookings(id),
  property_id UUID NOT NULL REFERENCES properties(id),
  author_name TEXT NOT NULL,
  cleanliness INTEGER NOT NULL CHECK (cleanliness BETWEEN 1 AND 5),
  comfort INTEGER NOT NULL CHECK (comfort BETWEEN 1 AND 5),
  location INTEGER NOT NULL CHECK (location BETWEEN 1 AND 5),
  hospitality INTEGER NOT NULL CHECK (hospitality BETWEEN 1 AND 5),
  value_for_money INTEGER NOT NULL CHECK (value_for_money BETWEEN 1 AND 5),
  services_score INTEGER NOT NULL CHECK (services_score BETWEEN 1 AND 5),
  overall_rating NUMERIC(3,2) NOT NULL,
  comment TEXT NOT NULL,
  is_published BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID REFERENCES properties(id),
  booking_id UUID REFERENCES bookings(id),
  traveler_email TEXT NOT NULL,
  owner_id UUID NOT NULL REFERENCES owners(id),
  subject TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_role TEXT NOT NULL CHECK (sender_role IN ('traveler', 'owner', 'admin')),
  sender_name TEXT NOT NULL,
  body TEXT NOT NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE tourist_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name_fr TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('transfer', 'car_rental', 'excursion', 'guided_tour', 'concierge', 'custom')),
  destination_id UUID REFERENCES destinations(id),
  provider_name TEXT NOT NULL,
  description TEXT NOT NULL,
  conditions TEXT NOT NULL,
  price_eur NUMERIC(10,2) NOT NULL,
  photo_url TEXT,
  is_available BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE service_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  service_id UUID NOT NULL REFERENCES tourist_services(id),
  booking_id UUID REFERENCES bookings(id),
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  service_date DATE NOT NULL,
  participants INTEGER NOT NULL DEFAULT 1,
  total_eur NUMERIC(10,2) NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'confirmed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  discount_pct INTEGER NOT NULL CHECK (discount_pct BETWEEN 1 AND 90),
  valid_until DATE NOT NULL,
  max_uses INTEGER NOT NULL DEFAULT 100,
  current_uses INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_email TEXT NOT NULL,
  notification_type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  channel TEXT NOT NULL CHECK (channel IN ('in_app', 'email', 'both')),
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
