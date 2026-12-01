import type Lenis from 'lenis';

let activeLenis: Lenis | null = null;

export function registerLenis(instance: Lenis): void {
  activeLenis = instance;
}

export function unregisterLenis(instance: Lenis): void {
  if (activeLenis === instance) {
    activeLenis = null;
  }
}

/**
 * Reset scroll position to the top across Lenis, window/document, and workspace scroll containers.
 * Use 'auto' on route transitions so new pages always land immediately at (0, 0),
 * and 'smooth' when clicking same-route logo/nav links or pagination controls.
 */
export function scrollPageToTop(behavior: 'auto' | 'smooth' = 'auto'): void {
  if (typeof window === 'undefined') return;

  if (activeLenis) {
    activeLenis.scrollTo(0, {
      immediate: behavior === 'auto',
      force: true,
    });
  }

  if (behavior === 'auto') {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  } else if (!activeLenis) {
    window.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
  }

  const workspaceCanvas = document.querySelector<HTMLElement>('.workspace-canvas-column');
  if (workspaceCanvas) {
    if (behavior === 'auto' || typeof workspaceCanvas.scrollTo !== 'function') {
      workspaceCanvas.scrollTop = 0;
    } else {
      workspaceCanvas.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }
}
