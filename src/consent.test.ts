import { clearConsent, readConsent, writeConsent } from './consent';

const COOKIE_NAME = 'test_consent';

const clearAllCookies = () => {
  document.cookie
    .split('; ')
    .filter(Boolean)
    .forEach((part) => {
      document.cookie = `${part.split('=')[0]}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
    });
};

beforeEach(clearAllCookies);

describe('readConsent', () => {
  it('returns pending when no cookie is set', () => {
    expect(readConsent(COOKIE_NAME, 1)).toBe('pending');
  });

  it('returns pending on a corrupted value without throwing', () => {
    document.cookie = `${COOKIE_NAME}=not-json; path=/`;
    expect(readConsent(COOKIE_NAME, 1)).toBe('pending');
  });

  it('returns pending on an unknown stored status', () => {
    document.cookie = `${COOKIE_NAME}=${encodeURIComponent(JSON.stringify({ v: 1, s: 'weird' }))}; path=/`;
    expect(readConsent(COOKIE_NAME, 1)).toBe('pending');
  });

  it('returns pending when the stored version differs (re-prompt on bump)', () => {
    writeConsent(COOKIE_NAME, 1, 'granted');
    expect(readConsent(COOKIE_NAME, 2)).toBe('pending');
  });
});

describe('writeConsent', () => {
  it('round-trips granted', () => {
    writeConsent(COOKIE_NAME, 1, 'granted');
    expect(readConsent(COOKIE_NAME, 1)).toBe('granted');
  });

  it('round-trips denied (refusal is persisted too)', () => {
    writeConsent(COOKIE_NAME, 1, 'denied');
    expect(readConsent(COOKIE_NAME, 1)).toBe('denied');
  });

  it('stores the choice for 182 days', () => {
    const setCookie = vi.spyOn(document, 'cookie', 'set');
    writeConsent(COOKIE_NAME, 1, 'granted');
    expect(setCookie).toHaveBeenCalledWith(expect.stringContaining(`max-age=${182 * 24 * 60 * 60}`));
    setCookie.mockRestore();
  });

  it('stores the decision date', () => {
    writeConsent(COOKIE_NAME, 1, 'granted');
    const raw = document.cookie.split('; ').find((part) => part.startsWith(`${COOKIE_NAME}=`));
    const stored = JSON.parse(decodeURIComponent(raw!.split('=').slice(1).join('=')));
    expect(new Date(stored.d).getTime()).not.toBeNaN();
  });
});

describe('clearConsent', () => {
  it('resets to pending', () => {
    writeConsent(COOKIE_NAME, 1, 'granted');
    clearConsent(COOKIE_NAME);
    expect(readConsent(COOKIE_NAME, 1)).toBe('pending');
  });
});
