import { fireEvent, render, screen, waitFor } from '@testing-library/react';

import { writeConsent } from './consent';
import { SnowCookie, SnowCookieProvider, useSnowCookie } from './react';
import { SnowCookieTagManager } from './tagManager';
import { useTrackerCleanup } from './useTrackerCleanup';

const COOKIE_NAME = 'test_consent';
const reload = vi.fn();

const Cleanup = () => {
  const { reopen } = useSnowCookie();
  useTrackerCleanup(['_ga']);
  return <button type="button" data-testid="probe-reopen" onClick={reopen} />;
};

const tree = (layout = 'a') => (
  <SnowCookieProvider version={1} cookieName={COOKIE_NAME}>
    <Cleanup key={layout} />
    <SnowCookie description="d" acceptLabel="a" refuseLabel="r" />
  </SnowCookieProvider>
);

const renderCleanup = () => render(tree());

beforeEach(() => {
  document.cookie = `${COOKIE_NAME}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
  document.cookie = '_ga=GA1.1; path=/';
  document.cookie = 'token=keep-me; path=/';
  reload.mockReset();
  vi.stubGlobal('location', { ...window.location, hostname: 'localhost', reload });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('useTrackerCleanup', () => {
  it('purges the tracker cookies without reloading after a first refusal', async () => {
    renderCleanup();
    expect(document.cookie).toContain('_ga');
    fireEvent.click(await screen.findByTestId('snow-cookie-refuse'));

    expect(document.cookie).not.toContain('_ga');
    expect(document.cookie).toContain('token=keep-me');
    expect(reload).not.toHaveBeenCalled();
  });

  it('reloads the page when the refusal follows an acceptance', async () => {
    writeConsent(COOKIE_NAME, 1, 'granted');
    renderCleanup();
    fireEvent.click(screen.getByTestId('probe-reopen'));
    expect(document.cookie).toContain('_ga');
    fireEvent.click(await screen.findByTestId('snow-cookie-refuse'));

    expect(document.cookie).not.toContain('_ga');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('purges before reloading', async () => {
    let cookiesAtReload = '';
    reload.mockImplementation(() => {
      cookiesAtReload = document.cookie;
    });
    writeConsent(COOKIE_NAME, 1, 'granted');
    renderCleanup();
    fireEvent.click(screen.getByTestId('probe-reopen'));
    fireEvent.click(await screen.findByTestId('snow-cookie-refuse'));

    expect(cookiesAtReload).toContain('token=keep-me');
    expect(cookiesAtReload).not.toContain('_ga');
  });

  it('still reloads when the component was remounted since the acceptance (page change)', async () => {
    const { rerender } = renderCleanup();
    fireEvent.click(await screen.findByTestId('snow-cookie-accept'));
    fireEvent.click(screen.getByTestId('probe-reopen'));
    rerender(tree('b'));
    fireEvent.click(await screen.findByTestId('snow-cookie-refuse'));

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('reloads when the container started late, on a choice accepted in another tab', async () => {
    const withContainer = (gtmId?: string) => (
      <SnowCookieProvider version={1} cookieName={COOKIE_NAME}>
        <SnowCookieTagManager gtmId={gtmId} mode="consent-mode" />
        <Cleanup />
        <SnowCookie description="d" acceptLabel="a" refuseLabel="r" />
      </SnowCookieProvider>
    );
    const { rerender } = render(withContainer());
    writeConsent(COOKIE_NAME, 1, 'granted');
    rerender(withContainer('GTM-TEST'));
    fireEvent.click(await screen.findByTestId('snow-cookie-refuse'));

    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('purges the leftovers on a visit with a refused consent', async () => {
    writeConsent(COOKIE_NAME, 1, 'denied');
    renderCleanup();
    await waitFor(() => expect(document.cookie).not.toContain('_ga'));
    expect(reload).not.toHaveBeenCalled();
  });
});
