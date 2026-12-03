-- Migration 001: Initial SoleaVacances Schema & Reference Seed Indexes
\i ../schema.sql

CREATE INDEX idx_properties_city ON properties(city_id);
CREATE INDEX idx_properties_region ON properties(region_id);
CREATE INDEX idx_properties_country ON properties(country_id);
CREATE INDEX idx_properties_moderation ON properties(moderation_status);
CREATE INDEX idx_bookings_property_dates ON bookings(property_id, check_in, check_out);
CREATE INDEX idx_availability_property_dates ON availability(property_id, date_start, date_end);
CREATE INDEX idx_destinations_url_path ON destinations(url_path);
CREATE INDEX idx_messages_conversation ON messages(conversation_id, created_at);
CREATE INDEX idx_audit_logs_created ON audit_logs(created_at DESC);
