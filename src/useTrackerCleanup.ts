import { useEffect, useRef } from 'react';

import { purgeCookies } from './purgeCookies';
import { useSnowCookie } from './react';

// Makes a refusal effective: purges the tracker cookies, and reloads the page when trackers already ran in it (a loaded
// script only stops with the page). Trackers can rewrite their cookies until then, hence a purge on every refused visit.
export const useTrackerCleanup = (cookiePrefixes: string[]): void => {
  const { status } = useSnowCookie();
  const wasGranted = useRef(false);

  // Callers may pass a new array on every render.
  const prefixesRef = useRef(cookiePrefixes);
  prefixesRef.current = cookiePrefixes;

  useEffect(() => {
    if (status === 'granted') {
      wasGranted.current = true;
    }
    if (status === 'denied') {
      purgeCookies(prefixesRef.current);
      if (wasGranted.current) {
        window.location.reload();
      }
    }
  }, [status]);
};
