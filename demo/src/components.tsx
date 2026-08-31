import { useEffect, useState } from 'react';

export const DEMO_COOKIE_NAME = 'snowcookie_demo_consent';
export const TRACKER_PREFIXES = ['_demo_'];

// Simulated analytics script: gated by consent, and — like GA4 — keeps rewriting its
// session cookie while it runs. This is what the README refusal recipe exists for.
const FakeTracker = () => {
  const [events, setEvents] = useState(0);

  useEffect(() => {
    document.cookie = '_demo_ga=GA1.1.demo; path=/';
    const interval = setInterval(() => {
      document.cookie = `_demo_ga_SC123=session.${Date.now()}; path=/`;
      setEvents(e => e + 1);
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-4">
      <p className="font-semibold text-emerald-800">🟢 Tracker script loaded</p>
      <p className="mt-1 text-sm text-emerald-700">
        {events} event{events === 1 ? '' : 's'} sent — rewriting <code>_demo_ga_SC123</code> every 2s, exactly like
        GA4 does. Refusing now must purge <em>and reload</em> to actually stop it.
      </p>
    </div>
  );
};

export const TrackerGate = ({ isGranted }: { isGranted: boolean }) =>
  isGranted ? (
    <FakeTracker />
  ) : (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
      <p className="font-semibold text-slate-500">⚪ Tracker script not loaded</p>
      <p className="mt-1 text-sm text-slate-400">Nothing runs, nothing is written, until you click Accept.</p>
    </div>
  );

export const CookieJar = () => {
  const [cookies, setCookies] = useState<string[]>([]);

  useEffect(() => {
    const read = () => setCookies(document.cookie.split('; ').filter(Boolean));
    read();
    const interval = setInterval(read, 1000);
    return () => clearInterval(interval);
  }, []);

  if (cookies.length === 0) {
    return <p className="text-sm italic text-slate-400">document.cookie is empty.</p>;
  }

  return (
    <ul className="space-y-1 font-mono text-xs">
      {cookies.map(cookie => {
        const name = cookie.split('=')[0];
        const isTracker = TRACKER_PREFIXES.some(prefix => name.startsWith(prefix));
        const isConsent = name === DEMO_COOKIE_NAME;
        return (
          <li
            key={name}
            className={`truncate rounded px-2 py-1 ${
              isConsent
                ? 'bg-indigo-50 text-indigo-700'
                : isTracker
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-slate-50 text-slate-500'
            }`}
          >
            {isConsent ? '🔒 ' : isTracker ? '📡 ' : ''}
            {cookie}
          </li>
        );
      })}
    </ul>
  );
};

export const ScenarioCard = ({ step, title, children }: { step: number; title: string; children: React.ReactNode }) => (
  <div className="rounded-xl border border-slate-200 bg-white p-4">
    <p className="font-semibold text-slate-800">
      <span className="mr-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-800 text-xs text-white">
        {step}
      </span>
      {title}
    </p>
    <div className="mt-2 text-sm leading-relaxed text-slate-500">{children}</div>
  </div>
);
