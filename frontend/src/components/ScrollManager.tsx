import { useEffect, useLayoutEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { scrollPageToTop } from '../utils/scroll';

/**
 * Coordinates SPA scroll restoration across BrowserRouter route transitions.
 * Resets scroll to (0, 0) whenever pathname changes (ignoring query param updates
 * like catalog search/filter changes) and refreshes GSAP ScrollTrigger bounds.
 */
export const ScrollManager: React.FC = () => {
  const { pathname } = useLocation();

  useEffect(() => {
    if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  useLayoutEffect(() => {
    scrollPageToTop('auto');

    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      const rafId = window.requestAnimationFrame(() => {
        ScrollTrigger.refresh();
      });
      return () => window.cancelAnimationFrame(rafId);
    }
  }, [pathname]);

  return null;
};
