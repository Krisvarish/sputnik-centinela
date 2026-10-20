import { useEffect } from 'react';

interface ScrollRevealOptions {
  threshold?: number;
  rootMargin?: string;
  selector?: string;
}

/**
 * Custom hook to manage declarative scroll reveals via IntersectionObserver.
 * Elements with [data-reveal] will receive the 'is-revealed' class when scrolled into view.
 * Respects prefers-reduced-motion immediately and unobserves upon reveal to prevent flickering.
 */
export function useScrollReveal(options: ScrollRevealOptions = {}): void {
  const {
    threshold = 0.08,
    rootMargin = '50px 0px 50px 0px',
    selector = '[data-reveal]',
  } = options;

  useEffect(() => {
    // If running in non-browser environment or IntersectionObserver is not available
    if (typeof window === 'undefined') return;

    const elements = document.querySelectorAll(selector);

    // Check for user reduced-motion preference
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion || typeof IntersectionObserver === 'undefined') {
      elements.forEach((el) => el.classList.add('is-revealed'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            obs.unobserve(entry.target);
          }
        });
      },
      {
        threshold,
        rootMargin,
      }
    );

    elements.forEach((el) => {
      observer.observe(el);
    });

    // Passive scroll check for immediate responsiveness
    const handleScroll = () => {
      const windowH = window.innerHeight || document.documentElement.clientHeight;
      elements.forEach((el) => {
        if (!el.classList.contains('is-revealed')) {
          const rect = el.getBoundingClientRect();
          if (rect.top < windowH + 100 && rect.bottom > -100) {
            el.classList.add('is-revealed');
            observer.unobserve(el);
          }
        }
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    // Trigger scroll check once on mount
    handleScroll();

    // Safety timeout: ensure all content reveals gracefully even if scroll events are not emitted
    const safetyTimer = setTimeout(() => {
      elements.forEach((el) => {
        el.classList.add('is-revealed');
      });
    }, 600);

    return () => {
      clearTimeout(safetyTimer);
      observer.disconnect();
      window.removeEventListener('scroll', handleScroll);
    };
  }, [threshold, rootMargin, selector]);
}
