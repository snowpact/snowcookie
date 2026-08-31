import { useEffect, useRef, useState } from 'react';

import { clearConsent, purgeCookies, SnowCookie, SnowCookieProvider, useSnowCookie } from '@snowpact/snowcookie';

import { CookieJar, DEMO_COOKIE_NAME, ScenarioCard, TrackerGate, TRACKER_PREFIXES } from './components';

const THEMES = [
  { name: 'Neutral (default)', accent: '#1f2937', accentFg: '#ffffff' },
  { name: 'Snowpact indigo', accent: '#140b7c', accentFg: '#ffffff' },
  { name: 'Ruby', accent: '#b3261e', accentFg: '#ffffff' },
  { name: 'Forest', accent: '#166534', accentFg: '#ffffff' },
];

const readRawConsentCookie = (): string | null => {
  const entry = document.cookie.split('; ').find(part => part.startsWith(`${DEMO_COOKIE_NAME}=`));
  return entry ? decodeURIComponent(entry.slice(DEMO_COOKIE_NAME.length + 1)) : null;
};

const STATUS_STYLES: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800',
  granted: 'bg-emerald-100 text-emerald-800',
  denied: 'bg-rose-100 text-rose-800',
};

const Playground = ({ version, setVersion }: { version: number; setVersion: (v: number) => void }) => {
  const { status, isGranted, reopen } = useSnowCookie();
  const [rawCookie, setRawCookie] = useState<string | null>(null);
  const [theme, setTheme] = useState(THEMES[0]);

  useEffect(() => {
    const read = () => setRawCookie(readRawConsentCookie());
    read();
    const interval = setInterval(read, 1000);
    return () => clearInterval(interval);
  }, []);

  // The full refusal recipe from the README: latch whether a tracker ran this session,
  // re-purge on every denied visit (trackers rewrite cookies), reload when needed.
  const wasGranted = useRef(false);
  useEffect(() => {
    if (isGranted) wasGranted.current = true;
  }, [isGranted]);

  useEffect(() => {
    if (status === 'denied') purgeCookies(TRACKER_PREFIXES);
  }, [status]);

  const handleRefuse = () => {
    purgeCookies(TRACKER_PREFIXES);
    if (wasGranted.current) window.location.reload();
  };

  const applyTheme = (nextTheme: (typeof THEMES)[number]) => {
    setTheme(nextTheme);
    document.documentElement.style.setProperty('--snow-cookie-accent', nextTheme.accent);
    document.documentElement.style.setProperty('--snow-cookie-accent-fg', nextTheme.accentFg);
  };

  const resetDemo = () => {
    clearConsent(DEMO_COOKIE_NAME);
    purgeCookies(TRACKER_PREFIXES);
    localStorage.removeItem('snowcookie_demo_version');
    window.location.reload();
  };

  return (
    <div className="mx-auto max-w-5xl px-4 pb-56 pt-10">
      <header className="mb-10">
        <h1 className="text-3xl font-bold text-slate-900">
          🍪 @snowpact/snowcookie <span className="align-middle text-sm font-normal text-slate-400">demo</span>
        </h1>
        <p className="mt-2 max-w-2xl text-slate-500">
          Minimal, CNIL-friendly cookie consent for React. One category, accept/refuse, versioned 6-month persistence
          — 1.8 kB gzip, zero dependency. Everything below is live: the banner at the bottom is the real component.
        </p>
      </header>

      <section className="mb-8 grid gap-4 md:grid-cols-2">
        <ScenarioCard step={1} title="No tracker before consent">
          The tracker panel is grey and the cookie jar holds no <code>📡 _demo_*</code> cookie. Click{' '}
          <strong>Accept</strong>: the tracker mounts, starts writing cookies, and the 🔒 consent cookie is stored for
          182 days. Reload the page — you are not re-prompted.
        </ScenarioCard>
        <ScenarioCard step={2} title="Refusal actually stops tracking">
          After accepting, click <strong>Manage cookies</strong> (the stored choice is kept until you decide), then{' '}
          <strong>Refuse</strong>: tracker cookies are purged and the page reloads — because a script that already ran
          keeps tracking until the page dies. After reload, leftovers are re-purged automatically.
        </ScenarioCard>
        <ScenarioCard step={3} title="Version bump re-prompts everyone">
          Your tracker roster changed? Bump the consent version: the stored choice for v{version} instantly stops
          matching and the banner comes back. Try switching between v1 and v2 below.
        </ScenarioCard>
        <ScenarioCard step={4} title="Theming from :root">
          Pick a swatch: it sets <code>--snow-cookie-accent</code> on <code>:root</code>. Defaults live in{' '}
          <code>var()</code> fallbacks, so a consumer override always wins — no specificity games, any import order.
        </ScenarioCard>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 font-semibold text-slate-800">Consent state</h2>
          <p className="mb-3">
            <span className={`rounded-full px-3 py-1 text-sm font-semibold ${STATUS_STYLES[status]}`}>{status}</span>
            <span className="ml-2 text-sm text-slate-400">consent version: v{version}</span>
          </p>
          <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-slate-100">
            {rawCookie ?? '(no consent cookie stored)'}
          </pre>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={reopen}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Manage cookies
            </button>
            <button
              type="button"
              onClick={() => setVersion(version === 1 ? 2 : 1)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Switch to v{version === 1 ? 2 : 1}
            </button>
            <button
              type="button"
              onClick={resetDemo}
              className="rounded-lg border border-rose-200 px-3 py-1.5 text-sm font-medium text-rose-600 hover:bg-rose-50"
            >
              Reset demo
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="mb-3 font-semibold text-slate-800">Gated tracker</h2>
          <TrackerGate isGranted={isGranted} />
          <h2 className="mb-3 mt-5 font-semibold text-slate-800">Theming</h2>
          <div className="flex flex-wrap gap-2">
            {THEMES.map(t => (
              <button
                key={t.name}
                type="button"
                onClick={() => applyTheme(t)}
                className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium ${
                  theme.name === t.name ? 'border-slate-800 text-slate-900' : 'border-slate-200 text-slate-500'
                }`}
              >
                <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: t.accent }} />
                {t.name}
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 md:col-span-2">
          <h2 className="mb-3 font-semibold text-slate-800">
            Live cookie jar <span className="text-sm font-normal text-slate-400">(refreshed every second)</span>
          </h2>
          <CookieJar />
        </div>
      </section>

      <SnowCookie
        title="Cookies & audience measurement"
        description="This demo uses a simulated audience-measurement tracker to show how consent gating works. Your choice is stored for 6 months and can be changed anytime via “Manage cookies”."
        acceptLabel="Accept"
        refuseLabel="Refuse"
        policyHref="https://github.com/snowpact/snowcookie#readme"
        policyLabel="Learn more"
        onRefuse={handleRefuse}
      />
    </div>
  );
};

export const App = () => {
  // Persisted so a refusal made under v2 still reads as v2 (hence 'denied') after the reload.
  const [version, setVersion] = useState(() => Number(localStorage.getItem('snowcookie_demo_version')) || 1);

  const switchVersion = (next: number) => {
    localStorage.setItem('snowcookie_demo_version', String(next));
    setVersion(next);
  };

  return (
    <SnowCookieProvider version={version} cookieName={DEMO_COOKIE_NAME}>
      <Playground version={version} setVersion={switchVersion} />
    </SnowCookieProvider>
  );
};
