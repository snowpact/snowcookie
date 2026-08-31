// Best-effort removal of tracker cookies after a refusal. document.cookie cannot reveal a
// cookie's domain, so each matching name is expired against no domain, the hostname and every
// dotted parent domain (a `_ga` set on `.example.com` is only deleted by the parent variant).
export const purgeCookies = (prefixes: string[]): void => {
  if (typeof document === 'undefined') return;
  const names = document.cookie
    .split('; ')
    .map(part => part.split('=')[0])
    .filter(name => name && prefixes.some(prefix => name.startsWith(prefix)));
  if (names.length === 0) return;

  // Walk the hostname and its dotted parents, never a bare TLD ('com').
  const segments = window.location.hostname.split('.');
  const domains = [''];
  for (let i = 0; i < segments.length; i++) {
    const candidate = segments.slice(i).join('.');
    if (i === 0 || candidate.includes('.')) domains.push(candidate);
  }

  for (const name of names) {
    for (const domain of domains) {
      const domainPart = domain ? `; domain=${domain}` : '';
      document.cookie = `${name}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT${domainPart}`;
    }
  }
};
