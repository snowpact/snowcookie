import { useContext, useEffect, useRef } from 'react';

import { readConsent } from './consent';
import type { ConsentStatus } from './consent';
import { ConsentInternalsContext, useSnowCookie } from './react';

const SCRIPT_ID = 'snow-cookie-tag-manager';
const CONSENT_TYPES = ['analytics_storage', 'ad_storage', 'ad_user_data', 'ad_personalization'];
// Every class of tag that is not Google's own, listed one by one: blocking a class does not block the wider ones.
// These tags ignore Google's consent.
const NON_GOOGLE_TAGS = [
  'nonGoogleScripts',
  'nonGooglePixels',
  'nonGoogleIframes',
  'customScripts',
  'customPixels',
  'sandboxedScripts',
];

// Cast rather than a global declaration: a consumer may already declare `window.dataLayer` with its own type.
const getDataLayer = (): unknown[] => {
  const dataLayerWindow = window as unknown as { dataLayer?: unknown[] };
  if (!dataLayerWindow.dataLayer) {
    dataLayerWindow.dataLayer = [];
  }
  return dataLayerWindow.dataLayer;
};

// Google only reads its commands from an `arguments` object, an array is ignored.
function toCommand(..._args: unknown[]): IArguments {
  return arguments;
}

export const gtag = (...args: unknown[]): void => {
  if (typeof window === 'undefined') return;
  getDataLayer().push(toCommand(...args));
};

const buildConsent = (status: ConsentStatus) =>
  Object.fromEntries(CONSENT_TYPES.map(type => [type, status === 'granted' ? 'granted' : 'denied']));

const isTagManagerStarted = () => document.getElementById(SCRIPT_ID) !== null;

const startTagManager = (gtmId: string) => {
  getDataLayer().push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  const script = document.createElement('script');
  script.id = SCRIPT_ID;
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(gtmId)}`;
  document.head.appendChild(script);
};

// Put before anything the page already queued: an event read before the default consent would run as if all was granted.
const stateInitialConsent = (choice: ConsentStatus) => {
  const items: unknown[] = [
    toCommand('consent', 'default', buildConsent('pending')),
    toCommand('set', 'ads_data_redaction', true),
  ];
  if (choice !== 'pending') {
    items.push(toCommand('consent', 'update', buildConsent(choice)));
  }
  if (choice !== 'granted') {
    items.push({ 'gtm.blocklist': NON_GOOGLE_TAGS });
  }
  getDataLayer().unshift(...items);
};

export type SnowCookieTagManagerProps = {
  // Container id. Nothing is loaded without it (local, staging).
  gtmId?: string;
  // `after-consent`: the container only loads once the visitor accepts.
  // `consent-mode`: it loads for everyone under Google Consent Mode v2, without cookie until the visitor accepts.
  mode?: 'after-consent' | 'consent-mode';
  // Called once, right before the container starts: the place for `gtag('set', …)`.
  onBeforeStart?: (choice: ConsentStatus) => void;
};

export const SnowCookieTagManager = ({ gtmId, mode = 'after-consent', onBeforeStart }: SnowCookieTagManagerProps) => {
  const { status, isGranted } = useSnowCookie();
  const { cookieName, version, wasGranted } = useContext(ConsentInternalsContext);
  const isConsentMode = mode === 'consent-mode';

  const onBeforeStartRef = useRef(onBeforeStart);
  onBeforeStartRef.current = onBeforeStart;
  // Last choice given to Google.
  const sentChoice = useRef<ConsentStatus>('pending');

  // Straight from the cookie: `status` still says "pending" on the first render, whatever the stored choice.
  useEffect(() => {
    if (!gtmId || !isConsentMode || isTagManagerStarted()) return;
    const choice = readConsent(cookieName, version);
    sentChoice.current = choice;
    // Accepted in another tab since the provider read the cookie: a refusal here must reload the page too.
    if (choice === 'granted') {
      wasGranted.current = true;
    }
    stateInitialConsent(choice);
    onBeforeStartRef.current?.(choice);
    startTagManager(gtmId);
  }, [gtmId, isConsentMode, cookieName, version, wasGranted]);

  // A reopened banner ("pending") keeps the previous choice until a new one is made.
  useEffect(() => {
    if (!gtmId || !isConsentMode || status === 'pending' || status === sentChoice.current) return;
    sentChoice.current = status;
    gtag('consent', 'update', buildConsent(status));
  }, [gtmId, isConsentMode, status]);

  useEffect(() => {
    if (!gtmId || isConsentMode || !isGranted || isTagManagerStarted()) return;
    onBeforeStartRef.current?.('granted');
    startTagManager(gtmId);
  }, [gtmId, isConsentMode, isGranted]);

  return null;
};
