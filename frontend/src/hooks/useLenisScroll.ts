import { useEffect, useRef } from 'react';
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

/**
 * useLenisScroll — Coordinated Lenis smooth-scrolling with GSAP ScrollTrigger ticker.
 *
 * Requirements:
 * - Desktop wheel/trackpad smoothed gently (lerp: 0.1, wheelMultiplier: 1.0)
 * - Mobile touch scrolling remains 100% native (syncTouch: false)
 * - GSAP ticker drives lenis.raf(time * 1000)
 * - In-page anchor link support with -76px sticky header offset
 * - Respects prefers-reduced-motion: reduce
 * - Strict Mode safe with clean teardown
 */
export function useLenisScroll(enabled: boolean = true) {
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !enabled) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const lenis = new Lenis({
      lerp: prefersReducedMotion ? 1 : 0.1,
      smoothWheel: !prefersReducedMotion,
      wheelMultiplier: 1.0,
      touchMultiplier: 1.0,
      syncTouch: false, // 100% native touch on phones & tablets
      autoRaf: false,   // Driven exclusively by GSAP ticker
      anchors: {
        offset: -76,
      },
    });

    lenisRef.current = lenis;

    // Sync Lenis scroll events to ScrollTrigger
    const onScroll = () => {
      ScrollTrigger.update();
    };
    lenis.on('scroll', onScroll);

    // Drive Lenis from GSAP ticker with seconds-to-milliseconds conversion
    const updateTicker = (time: number) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(updateTicker);
    gsap.ticker.lagSmoothing(0);

    // Initial ScrollTrigger refresh once DOM has settled
    ScrollTrigger.refresh();

    return () => {
      gsap.ticker.remove(updateTicker);
      lenis.off('scroll', onScroll);
      lenis.destroy();
      lenisRef.current = null;
      ScrollTrigger.refresh();
    };
  }, [enabled]);

  return lenisRef;
}
