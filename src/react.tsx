import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';

import { readConsent, writeConsent } from './consent';
import type { ConsentStatus } from './consent';

type SnowCookieContextValue = {
  status: ConsentStatus;
  isGranted: boolean;
  isPending: boolean;
  accept: () => void;
  refuse: () => void;
  reopen: () => void;
};

const SnowCookieContext = createContext<SnowCookieContextValue | null>(null);

type ConsentInternals = {
  // Where the choice is stored, for what must read it before the provider's first effect.
  cookieName: string;
  version: number;
  // Whether consent was given at any time since the page loaded: trackers may be running.
  wasGranted: { current: boolean };
};

export const ConsentInternalsContext = createContext<ConsentInternals>({
  cookieName: '',
  version: 0,
  wasGranted: { current: false }
});

type SnowCookieProviderProps = {
  version: number;
  cookieName: string;
  children: ReactNode;
};

export const SnowCookieProvider = ({ version, cookieName, children }: SnowCookieProviderProps) => {
  const [status, setStatus] = useState<ConsentStatus>('pending');
  const [isInitialized, setIsInitialized] = useState(false);
  const wasGranted = useRef(false);

  // The cookie is only read after mount: server HTML and first client render both see
  // 'pending' (no banner, no tracker), which keeps hydration mismatch-free.
  useEffect(() => {
    const stored = readConsent(cookieName, version);
    if (stored === 'granted') wasGranted.current = true;
    setStatus(stored);
    setIsInitialized(true);
  }, [cookieName, version]);

  const accept = () => {
    writeConsent(cookieName, version, 'granted');
    wasGranted.current = true;
    setStatus('granted');
  };

  const refuse = () => {
    writeConsent(cookieName, version, 'denied');
    setStatus('denied');
  };

  const reopen = () => {
    // Keep the stored choice until a new one is made: if the user dismisses the reopened
    // banner (navigation, tab close), the previous consent record stays valid.
    setStatus('pending');
  };

  const value: SnowCookieContextValue = {
    status,
    isGranted: status === 'granted',
    // Gated on initialization so a returning visitor never sees a banner flash.
    isPending: isInitialized && status === 'pending',
    accept,
    refuse,
    reopen
  };

  const internals = useMemo(() => ({ cookieName, version, wasGranted }), [cookieName, version]);

  return (
    <ConsentInternalsContext.Provider value={internals}>
      <SnowCookieContext.Provider value={value}>{children}</SnowCookieContext.Provider>
    </ConsentInternalsContext.Provider>
  );
};

export const useSnowCookie = (): SnowCookieContextValue => {
  const context = useContext(SnowCookieContext);
  if (!context) {
    throw new Error('useSnowCookie must be used within a SnowCookieProvider');
  }
  return context;
};

export type SnowCookieProps = {
  description: ReactNode;
  acceptLabel: string;
  refuseLabel: string;
  title?: ReactNode;
  policyHref?: string;
  policyLabel?: string;
  onAccept?: () => void;
  onRefuse?: () => void;
  className?: string;
};

export const SnowCookie = ({
  description,
  acceptLabel,
  refuseLabel,
  title,
  policyHref,
  policyLabel,
  onAccept,
  onRefuse,
  className
}: SnowCookieProps) => {
  const { isPending, accept, refuse } = useSnowCookie();

  if (!isPending) return null;

  const handleAccept = () => {
    accept();
    onAccept?.();
  };

  const handleRefuse = () => {
    refuse();
    onRefuse?.();
  };

  const ariaLabel =
    typeof title === 'string' ? title : typeof description === 'string' ? description : undefined;

  return (
    <section
      role="dialog"
      aria-modal="false"
      aria-label={ariaLabel}
      className={className ? `snow-cookie ${className}` : 'snow-cookie'}
      data-testid="snow-cookie-banner"
    >
      {title ? (
        <p className="snow-cookie-title">
          <svg
            className="snow-cookie-icon"
            aria-hidden="true"
            xmlns="http://www.w3.org/2000/svg"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 2a10 10 0 1 0 10 10 4 4 0 0 1-5-5 4 4 0 0 1-5-5" />
            <path d="M8.5 8.5v.01" />
            <path d="M16 15.5v.01" />
            <path d="M12 12v.01" />
            <path d="M11 17v.01" />
            <path d="M7 14v.01" />
          </svg>
          {title}
        </p>
      ) : null}
      <p className="snow-cookie-description">
        {description}
        {policyHref ? (
          <>
            {' '}
            <a className="snow-cookie-policy-link" href={policyHref} data-testid="snow-cookie-policy-link">
              {policyLabel ?? policyHref}
            </a>
          </>
        ) : null}
      </p>
      <div className="snow-cookie-actions">
        <button
          type="button"
          className="snow-cookie-button snow-cookie-button-refuse"
          onClick={handleRefuse}
          data-testid="snow-cookie-refuse"
        >
          {refuseLabel}
        </button>
        <button
          type="button"
          className="snow-cookie-button snow-cookie-button-accept"
          onClick={handleAccept}
          data-testid="snow-cookie-accept"
        >
          {acceptLabel}
        </button>
      </div>
    </section>
  );
};
