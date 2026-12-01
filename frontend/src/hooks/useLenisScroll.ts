import { useEffect, useRef } from 'react';
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { registerLenis, unregisterLenis } from '../utils/scroll';

gsap.registerPlugin(ScrollTrigger);

/**
 * useLenisScroll — Coordinated Lenis smooth-scrolling with GSAP ScrollTrigger ticker.
 *
 * Requirements:
 * - Desktop wheel/trackpad smoothed gently (lerp: 0.1, wheelMultiplier: 1.0)
 * - Mobile touch scrolling remains 100% native (syncTouch: false)
 * - GSAP ticker drives lenis.raf(time * 1000)
 * - Explicit chapter scrolling (anchors: false so internal anchor clicks don't bypass router transitions)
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
      anchors: false,   // Chapter scroll is handled explicitly
    });

    lenisRef.current = lenis;
    registerLenis(lenis);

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

    // Ensure Lenis starts synced at current (top) scroll position and refresh ScrollTrigger
    const rafId = window.requestAnimationFrame(() => {
      lenis.resize();
      ScrollTrigger.refresh();
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      gsap.ticker.remove(updateTicker);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.off('scroll', onScroll);
      unregisterLenis(lenis);
      lenis.destroy();
      lenisRef.current = null;
      ScrollTrigger.refresh();
    };
  }, [enabled]);

  return lenisRef;
}
