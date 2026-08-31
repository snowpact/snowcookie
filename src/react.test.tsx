import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { renderToString } from 'react-dom/server';

import { readConsent, writeConsent } from './consent';
import { SnowCookie, SnowCookieProvider, useSnowCookie } from './react';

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

const StatusProbe = () => {
  const { status, reopen } = useSnowCookie();
  return (
    <>
      <span data-testid="probe-status">{status}</span>
      <button type="button" data-testid="probe-reopen" onClick={reopen}>
        reopen
      </button>
    </>
  );
};

const renderBanner = (props: Partial<Parameters<typeof SnowCookie>[0]> = {}) =>
  render(
    <SnowCookieProvider version={1} cookieName={COOKIE_NAME}>
      <StatusProbe />
      <SnowCookie description="On mesure l'audience" acceptLabel="Accepter" refuseLabel="Refuser" {...props} />
    </SnowCookieProvider>
  );

describe('useSnowCookie', () => {
  it('throws outside the provider', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(<StatusProbe />)).toThrow('useSnowCookie must be used within a SnowCookieProvider');
    consoleError.mockRestore();
  });
});

describe('SnowCookie', () => {
  it('shows the banner when no choice was made', async () => {
    renderBanner();
    expect(await screen.findByTestId('snow-cookie-banner')).toBeInTheDocument();
  });

  it('renders nothing when consent was already granted', async () => {
    writeConsent(COOKIE_NAME, 1, 'granted');
    renderBanner();
    await waitFor(() => expect(screen.getByTestId('probe-status')).toHaveTextContent('granted'));
    expect(screen.queryByTestId('snow-cookie-banner')).not.toBeInTheDocument();
  });

  it('renders nothing when consent was already refused', async () => {
    writeConsent(COOKIE_NAME, 1, 'denied');
    renderBanner();
    await waitFor(() => expect(screen.getByTestId('probe-status')).toHaveTextContent('denied'));
    expect(screen.queryByTestId('snow-cookie-banner')).not.toBeInTheDocument();
  });

  it('re-prompts when the consent version was bumped', async () => {
    writeConsent(COOKIE_NAME, 1, 'granted');
    render(
      <SnowCookieProvider version={2} cookieName={COOKIE_NAME}>
        <SnowCookie description="d" acceptLabel="a" refuseLabel="r" />
      </SnowCookieProvider>
    );
    expect(await screen.findByTestId('snow-cookie-banner')).toBeInTheDocument();
  });

  it('accept persists the choice, hides the banner and fires onAccept', async () => {
    const onAccept = vi.fn();
    renderBanner({ onAccept });
    fireEvent.click(await screen.findByTestId('snow-cookie-accept'));

    expect(screen.queryByTestId('snow-cookie-banner')).not.toBeInTheDocument();
    expect(screen.getByTestId('probe-status')).toHaveTextContent('granted');
    expect(readConsent(COOKIE_NAME, 1)).toBe('granted');
    expect(onAccept).toHaveBeenCalledTimes(1);
  });

  it('refuse persists the choice, hides the banner and fires onRefuse', async () => {
    const onRefuse = vi.fn();
    renderBanner({ onRefuse });
    fireEvent.click(await screen.findByTestId('snow-cookie-refuse'));

    expect(screen.queryByTestId('snow-cookie-banner')).not.toBeInTheDocument();
    expect(readConsent(COOKIE_NAME, 1)).toBe('denied');
    expect(onRefuse).toHaveBeenCalledTimes(1);
  });

  it('reopen shows the banner again but keeps the stored choice until a new one is made', async () => {
    renderBanner();
    fireEvent.click(await screen.findByTestId('snow-cookie-accept'));
    fireEvent.click(screen.getByTestId('probe-reopen'));

    expect(await screen.findByTestId('snow-cookie-banner')).toBeInTheDocument();
    expect(readConsent(COOKIE_NAME, 1)).toBe('granted');

    fireEvent.click(screen.getByTestId('snow-cookie-refuse'));
    expect(readConsent(COOKIE_NAME, 1)).toBe('denied');
  });

  it('renders nothing in server HTML even when a choice is pending (hydration safety)', () => {
    const pendingHtml = renderToString(
      <SnowCookieProvider version={1} cookieName={COOKIE_NAME}>
        <SnowCookie description="d" acceptLabel="a" refuseLabel="r" />
      </SnowCookieProvider>
    );
    writeConsent(COOKIE_NAME, 1, 'granted');
    const grantedHtml = renderToString(
      <SnowCookieProvider version={1} cookieName={COOKIE_NAME}>
        <SnowCookie description="d" acceptLabel="a" refuseLabel="r" />
      </SnowCookieProvider>
    );

    expect(pendingHtml).not.toContain('snow-cookie-banner');
    expect(grantedHtml).not.toContain('snow-cookie-banner');
  });

  it('is a non-blocking dialog with two real buttons and a policy link', async () => {
    renderBanner({ title: 'Cookies', policyHref: '/donnees-personnelles', policyLabel: 'En savoir plus' });
    const banner = await screen.findByTestId('snow-cookie-banner');

    expect(banner).toHaveAttribute('role', 'dialog');
    expect(banner).toHaveAttribute('aria-modal', 'false');
    expect(banner).toHaveAttribute('aria-label', 'Cookies');
    expect(screen.getByTestId('snow-cookie-accept').tagName).toBe('BUTTON');
    expect(screen.getByTestId('snow-cookie-refuse').tagName).toBe('BUTTON');
    expect(screen.getByTestId('snow-cookie-policy-link')).toHaveAttribute('href', '/donnees-personnelles');
  });
});
