export function sanitizePhoneDigits(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return '';
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00') && digits.length > 2) {
    digits = digits.slice(2);
  }
  return digits;
}

export function isValidWhatsAppInput(raw?: string | null): boolean {
  if (!raw || typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (!trimmed) return false;
  if (!/^[+\d\s().-]+$/.test(trimmed)) return false;
  const digits = sanitizePhoneDigits(trimmed);
  return digits.length >= 8 && digits.length <= 15;
}

export function buildWhatsAppUrl(phone?: string | null, prefillText?: string): string | null {
  if (!isValidWhatsAppInput(phone)) return null;
  const digits = sanitizePhoneDigits(phone);
  const base = `https://wa.me/${digits}`;
  if (prefillText && prefillText.trim()) {
    return `${base}?text=${encodeURIComponent(prefillText.trim())}`;
  }
  return base;
}
