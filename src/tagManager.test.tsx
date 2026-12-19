import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';

import { writeConsent } from './consent';
import { SnowCookie, SnowCookieProvider, useSnowCookie } from './react';
import { gtag, SnowCookieTagManager } from './tagManager';
import type { SnowCookieTagManagerProps } from './tagManager';

const COOKIE_NAME = 'test_consent';
const dataLayerWindow = window as unknown as { dataLayer?: unknown[] };

const ReopenProbe = () => {
  const { reopen } = useSnowCookie();
  return <button type="button" data-testid="probe-reopen" onClick={reopen} />;
};

const tree = (props: SnowCookieTagManagerProps) => (
  <SnowCookieProvider version={1} cookieName={COOKIE_NAME}>
    <SnowCookieTagManager gtmId="GTM-TEST" {...props} />
    <SnowCookie description="d" acceptLabel="a" refuseLabel="r" />
    <ReopenProbe />
  </SnowCookieProvider>
);

const getScripts = () => document.querySelectorAll('script[src*="googletagmanager"]');
const getDataLayer = () => dataLayerWindow.dataLayer ?? [];
const isCommand = (item: unknown) => Object.prototype.toString.call(item) === '[object Arguments]';
const getConsents = () =>
  getDataLayer()
    .filter(isCommand)
    .map(item => Array.from(item as ArrayLike<unknown>))
    .filter(([command]) => command === 'consent')
    .map(([, kind, types]) => [kind, (types as Record<string, string>).analytics_storage]);
const getStartIndex = () => getDataLayer().findIndex(item => 'gtm.start' in (item as object));
const isBlockingOtherTags = () => getDataLayer().some(item => 'gtm.blocklist' in (item as object));
const getCommands = () =>
  getDataLayer()
    .filter(isCommand)
    .map(item => Array.from(item as ArrayLike<unknown>));

beforeEach(() => {
  document.cookie = `${COOKIE_NAME}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  dataLayerWindow.dataLayer = undefined;
  getScripts().forEach(script => script.remove());
});

describe('SnowCookieTagManager, after consent', () => {
  it('loads nothing until the visitor accepts', async () => {
    render(tree({}));
    expect(getScripts()).toHaveLength(0);
    expect(dataLayerWindow.dataLayer).toBeUndefined();

    fireEvent.click(await screen.findByTestId('snow-cookie-accept'));
    expect(getScripts()).toHaveLength(1);
    expect(getScripts()[0]).toHaveAttribute('src', 'https://www.googletagmanager.com/gtm.js?id=GTM-TEST');
    expect(getDataLayer()).toEqual([expect.objectContaining({ event: 'gtm.js' })]);
  });

  it('loads nothing after a refusal', async () => {
    render(tree({}));
    fireEvent.click(await screen.findByTestId('snow-cookie-refuse'));
    expect(getScripts()).toHaveLength(0);
  });

  it('loads at once for a visitor who already accepted', () => {
    writeConsent(COOKIE_NAME, 1, 'granted');
    render(tree({}));
    expect(getScripts()).toHaveLength(1);
  });
});

describe('SnowCookieTagManager, consent mode', () => {
  it('loads without consent, the other tags being blocked, while no choice is made', () => {
    render(tree({ mode: 'consent-mode' }));
    expect(getScripts()).toHaveLength(1);
    expect(getConsents()).toEqual([['default', 'denied']]);
    expect(isBlockingOtherTags()).toBe(true);
  });

  it('denies the four consent types by default', () => {
    render(tree({ mode: 'consent-mode' }));
    expect(Array.from(getDataLayer()[0] as ArrayLike<unknown>)[2]).toEqual({
      analytics_storage: 'denied',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied',
    });
  });

  it("blocks every class of tag that is not Google's own", () => {
    render(tree({ mode: 'consent-mode' }));
    expect(getDataLayer()).toContainEqual({
      'gtm.blocklist': [
        'nonGoogleScripts',
        'nonGooglePixels',
        'nonGoogleIframes',
        'customScripts',
        'customPixels',
        'sandboxedScripts',
      ],
    });
  });

  it('redacts the ad identifiers without consent', () => {
    render(tree({ mode: 'consent-mode' }));
    expect(getCommands()).toContainEqual(['set', 'ads_data_redaction', true]);
  });

  it('gives a stored refusal, the other tags staying blocked', () => {
    writeConsent(COOKIE_NAME, 1, 'denied');
    render(tree({ mode: 'consent-mode' }));
    expect(getConsents()).toEqual([
      ['default', 'denied'],
      ['update', 'denied'],
    ]);
    expect(isBlockingOtherTags()).toBe(true);
  });

  it('gives a stored acceptance before the container starts', () => {
    writeConsent(COOKIE_NAME, 1, 'granted');
    render(tree({ mode: 'consent-mode' }));
    expect(getConsents()).toEqual([
      ['default', 'denied'],
      ['update', 'granted'],
    ]);
    expect(isBlockingOtherTags()).toBe(false);
    expect(getStartIndex()).toBe(getDataLayer().length - 1);
  });

  it('asks for the choice again after a version bump', () => {
    writeConsent(COOKIE_NAME, 0, 'granted');
    render(tree({ mode: 'consent-mode' }));
    expect(getConsents()).toEqual([['default', 'denied']]);
  });

  it('states the consent before the events the page already queued', () => {
    const event = { event: 'EARLY' };
    dataLayerWindow.dataLayer = [event];
    render(tree({ mode: 'consent-mode' }));
    expect(getConsents()[0]).toEqual(['default', 'denied']);
    expect(isCommand(getDataLayer()[0])).toBe(true);
    expect(getDataLayer().indexOf(event)).toBeLessThan(getStartIndex());
  });

  it('follows each new choice, and keeps the previous one while the banner is reopened', async () => {
    render(tree({ mode: 'consent-mode' }));
    fireEvent.click(await screen.findByTestId('snow-cookie-accept'));
    expect(getConsents().at(-1)).toEqual(['update', 'granted']);

    fireEvent.click(screen.getByTestId('probe-reopen'));
    expect(getConsents()).toHaveLength(2);

    fireEvent.click(screen.getByTestId('snow-cookie-refuse'));
    expect(getConsents().at(-1)).toEqual(['update', 'denied']);
    expect(getScripts()).toHaveLength(1);
  });

  it('calls onBeforeStart with the stored choice, between the consent and the start', () => {
    writeConsent(COOKIE_NAME, 1, 'denied');
    const onBeforeStart = vi.fn(() => gtag('set', { page_location: 'https://a.fr/' }));
    render(tree({ mode: 'consent-mode', onBeforeStart }));

    expect(onBeforeStart).toHaveBeenCalledExactlyOnceWith('denied');
    const setIndex = getDataLayer().findIndex(
      item => isCommand(item) && typeof (item as ArrayLike<unknown>)[1] === 'object'
    );
    expect(setIndex).toBe(getStartIndex() - 1);
  });

  it('starts once in strict mode and after a remount', () => {
    const { unmount } = render(<StrictMode>{tree({ mode: 'consent-mode' })}</StrictMode>);
    unmount();
    render(tree({ mode: 'consent-mode' }));
    expect(getScripts()).toHaveLength(1);
    expect(getConsents()).toEqual([['default', 'denied']]);
  });
});

describe.each(['after-consent', 'consent-mode'] as const)('SnowCookieTagManager without container (%s)', mode => {
  it('touches nothing', async () => {
    render(tree({ mode, gtmId: '' }));
    await act(async () => fireEvent.click(screen.getByTestId('snow-cookie-accept')));
    expect(getScripts()).toHaveLength(0);
    expect(dataLayerWindow.dataLayer).toBeUndefined();
  });

  it('renders nothing on the server', () => {
    expect(renderToString(tree({ mode }))).not.toContain('googletagmanager');
  });
});
