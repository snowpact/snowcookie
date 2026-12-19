# @snowpact/snowcookie

Minimal, CNIL-friendly cookie-consent for React — one consent category, accept/refuse, re-openable, versioned 6-month persistence. No runtime dependency, no Tailwind: the banner ships its own standalone CSS and inherits your font.

**[Live Demo](https://snowpact.github.io/snowcookie/)**

## What it does

- Stores the choice (acceptance **and** refusal) in a first-party cookie for **182 days** (~6 months, the CNIL ceiling before re-asking).
- `version` bump → every visitor is re-prompted (use it when your tracker roster changes).
- Malformed/unknown cookie → treated as `pending`, never throws.
- SSR-safe: server HTML and first client render both see `pending` (no banner, no tracker), the cookie is read after mount — no hydration mismatch, no banner flash for returning visitors.
- Non-blocking banner (`role="dialog"` `aria-modal="false"`, no overlay, no focus trap), accept and refuse rendered with equal prominence — both CNIL requirements.
- `reopen()` re-prompts **without dropping the stored choice**: the previous consent record stays valid until the user actually decides again.

## Install

```bash
pnpm add @snowpact/snowcookie
```

Peer dependency: `react >= 18`.

## Usage

```tsx
import { SnowCookie, SnowCookieProvider, useSnowCookie } from '@snowpact/snowcookie';
import '@snowpact/snowcookie/styles.css';
```

**CSS import order matters**: import `styles.css` **after** your global/reset stylesheet (Tailwind preflight, normalize…). Resets target `[type='button']` with the same specificity as the banner classes — imported first, the package CSS would lose the button styling coin-flip.

Wrap your **whole app shell** with the provider — including the footer if it hosts the "Manage cookies" button (`reopen` needs the context):

```tsx
<SnowCookieProvider version={1} cookieName="my_app_cookie_consent">
  <App />
</SnowCookieProvider>
```

Gate your trackers and mount the banner anywhere below the provider:

```tsx
const { isGranted } = useSnowCookie();

{isGranted && <MyAnalyticsScript />}
<SnowCookie
  title="Cookies et mesure d'audience"
  description="…"
  acceptLabel="Accepter"
  refuseLabel="Refuser"
  policyHref="/privacy"
  policyLabel="En savoir plus"
/>
```

For Google Tag Manager, use `<SnowCookieTagManager />` (below) rather than your own gate.

Labels are plain props: i18n stays in the host app, the package hardcodes no user-facing text.

"Manage cookies" footer link → re-prompt:

```tsx
const { reopen } = useSnowCookie();
<button type="button" onClick={reopen}>Gérer les cookies</button>
```

## Google Tag Manager

```tsx
<SnowCookieTagManager gtmId="GTM-XXXX" />
```

Render it once below the provider, and load Google (`gtm.js`, `gtag.js`) nowhere else: a container already running on the page would miss the default consent. It renders nothing and only loads the container. Without `gtmId` (local, staging), it does nothing. Two modes:

| `mode` | Before the visitor accepts | After |
|---|---|---|
| `after-consent` (default) | nothing is loaded | the container loads |
| `consent-mode` | the container loads under [Google Consent Mode v2](https://developers.google.com/tag-platform/security/concepts/consent-mode): no cookie, but Google receives cookieless pings | full measurement by Google's tags, the others from the next page load |

In `consent-mode`:

- The four consent types (`analytics_storage`, `ad_storage`, `ad_user_data`, `ad_personalization`) are `denied` by default, then updated with the stored choice and with each new one.
- Everything in the container that is not Google's own is blocked until the visitor accepts, since it ignores Google's consent: third-party tags (LinkedIn, Hotjar…), custom HTML, community templates, and also Custom JavaScript **variables**, which then read `undefined` even in a Google tag.
- Tag Manager freezes that list when it starts: after a first acceptance, the blocked tags and variables work from the next full page load.
- Google receives the address of the page, query string included, **without consent**. If your addresses can hold personal data (e-mail, token, position), clean them in `onBeforeStart`, which runs after the default consent and before the container:

```tsx
<SnowCookieTagManager
  gtmId="GTM-XXXX"
  mode="consent-mode"
  onBeforeStart={choice => {
    if (choice === 'granted') return;
    const withoutQuery = (url: string) => url.split(/[?#]/)[0];
    gtag('set', { page_location: withoutQuery(window.location.href), page_referrer: withoutQuery(document.referrer) });
  }}
/>
```

GA4 ignores both for the page views it sends on client-side navigations: turn those off without consent if it matters to you. They also stay set after an acceptance on the same page: reset them to `undefined` in `onAccept`.

Google's `consent-mode` pings before consent are a legal choice of yours: the default mode sends nothing.

## Refusing after trackers already ran (read this)

Two things every consumer needs, learned the hard way:

1. **A tracker that already loaded keeps tracking until the page dies.** Unmounting the script tag is not enough — reload the page when a refusal follows an acceptance in the same session.
2. **Trackers can rewrite their cookies between your click-time purge and the unload** (GA4 does). Re-purge on every visit where the status is `denied`.

`useTrackerCleanup` does both. Call it once, anywhere below the provider:

```tsx
useTrackerCleanup(['_ga', '_gid', '_clck', '_clsk', '_pk_']);
```

It purges the matching cookies when the visitor refuses and on every later refused visit, and reloads the page when the refusal follows an acceptance. Do not also purge or reload in `onRefuse`. Another tab that had accepted keeps its trackers until it is reloaded.

`purgeCookies` is best-effort by design: it expires each matching cookie against the hostname and every parent domain (the only way to delete a `_ga` set on `.example.com`).

## API

- `readConsent(cookieName, version)` / `writeConsent(cookieName, version, 'granted' | 'denied')` / `clearConsent(cookieName)` — pure cookie semantics, usable without React.
- `purgeCookies(prefixes: string[])` — best-effort deletion of tracker cookies by name prefix.
- `SnowCookieProvider` / `useSnowCookie()` → `{ status, isGranted, isPending, accept, refuse, reopen }`.
- `useTrackerCleanup(prefixes: string[])` — purges the tracker cookies on refusal, reloads the page when trackers already ran.
- `<SnowCookieTagManager />` — loads Google Tag Manager according to the choice. Props: `gtmId?`, `mode?` (`'after-consent'` | `'consent-mode'`), `onBeforeStart?(choice)`.
- `gtag(...args)` — sends a command to Google through the data layer (no-op on the server).
- `<SnowCookie />` — the banner; renders `null` unless the choice is pending. Props: `description`, `acceptLabel`, `refuseLabel`, `title?`, `policyHref?`, `policyLabel?`, `onAccept?`, `onRefuse?`, `className?`.

## Theming

Three CSS custom properties, overridable from **any** scope (defaults live in `var()` fallbacks, so `:root` just works):

```css
:root {
  --snow-cookie-accent: #140b7c; /* buttons, link, icon — default: neutral #1f2937 */
  --snow-cookie-accent-fg: #ffffff; /* accept button text */
  --snow-cookie-z: 60;
}
```

The banner inherits the host font (`font: inherit` — set your font on `body`). Anything else (background, radius, spacing…) is overridable with plain CSS on the flat `.snow-cookie-*` classes — import your override after `styles.css`.

## Next.js note

The package ships built ESM/CJS + types: no `transpilePackages` needed. Import the CSS from `_app` (Pages Router) or the root layout (App Router).

## Browser support & limits

Plain `document.cookie` with `max-age` + `expires` + `SameSite=Lax` — every modern browser. Known limit shared by all client-side consent banners: Safari ITP caps JS-written cookies at ~7 days, so Safari users may be re-prompted weekly (legally harmless — worst case you re-ask).

## Development

```bash
pnpm install
pnpm test
pnpm typecheck
pnpm build          # dist/: index.js (ESM) + index.cjs + index.d.ts + styles.css
```

Release (from `main`, clean tree, npm auth):

```bash
./scripts/release.sh patch|minor|major
```
