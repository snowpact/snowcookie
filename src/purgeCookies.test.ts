import { purgeCookies } from './purgeCookies';

const clearAllCookies = () => {
  document.cookie
    .split('; ')
    .filter(Boolean)
    .forEach((part) => {
      document.cookie = `${part.split('=')[0]}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT`;
    });
};

beforeEach(clearAllCookies);

describe('purgeCookies', () => {
  it('removes cookies matching a prefix and keeps the rest', () => {
    document.cookie = '_ga=GA1.1; path=/';
    document.cookie = '_ga_ABC123=GS1.1; path=/';
    document.cookie = '_clck=abc; path=/';
    document.cookie = '_pk_id.2.abc=xyz; path=/';
    document.cookie = 'token=keep-me; path=/';

    purgeCookies(['_ga', '_clck', '_pk_']);

    expect(document.cookie).toContain('token=keep-me');
    expect(document.cookie).not.toContain('_ga');
    expect(document.cookie).not.toContain('_clck');
    expect(document.cookie).not.toContain('_pk_');
  });

  it('does not throw on an empty cookie jar', () => {
    expect(() => purgeCookies(['_ga'])).not.toThrow();
  });

  it('does nothing when no cookie matches', () => {
    document.cookie = 'token=keep-me; path=/';
    purgeCookies(['_ga']);
    expect(document.cookie).toContain('token=keep-me');
  });
});
