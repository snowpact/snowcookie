export type ConsentStatus = 'pending' | 'granted' | 'denied';

// CNIL guideline: remember the choice (acceptance AND refusal) for ~6 months, then re-ask.
const CONSENT_MAX_AGE_DAYS = 182;

// `d` (decision timestamp) is never read by code: it is the proof-of-consent record,
// kept for human inspection (GDPR accountability).
type StoredConsent = { v: number; s: 'granted' | 'denied'; d: string };

const readRawCookie = (cookieName: string): string | null => {
  if (typeof document === 'undefined') return null;
  const entry = document.cookie.split('; ').find(part => part.startsWith(`${cookieName}=`));
  return entry ? entry.slice(cookieName.length + 1) : null;
};

export const readConsent = (cookieName: string, version: number): ConsentStatus => {
  const raw = readRawCookie(cookieName);
  if (!raw) return 'pending';
  try {
    const stored = JSON.parse(decodeURIComponent(raw)) as Partial<StoredConsent>;
    if (stored.v !== version) return 'pending';
    return stored.s === 'granted' || stored.s === 'denied' ? stored.s : 'pending';
  } catch {
    return 'pending';
  }
};

export const writeConsent = (cookieName: string, version: number, status: 'granted' | 'denied'): void => {
  if (typeof document === 'undefined') return;
  const stored: StoredConsent = { v: version, s: status, d: new Date().toISOString() };
  const value = encodeURIComponent(JSON.stringify(stored));
  const maxAge = CONSENT_MAX_AGE_DAYS * 24 * 60 * 60;
  document.cookie = `${cookieName}=${value}; path=/; max-age=${maxAge}; SameSite=Lax`;
};

export const clearConsent = (cookieName: string): void => {
  if (typeof document === 'undefined') return;
  // Both attributes: some DOM implementations (happy-dom) only honor `expires` for deletion.
  document.cookie = `${cookieName}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax`;
};
