import React, { useEffect, useRef } from 'react';
import './BoundaryPressure.css';

interface ScrollMetrics {
  scrollTop: number;
  clientHeight: number;
  scrollHeight: number;
}

function normalizeWheelDeltaY(event: WheelEvent): number {
  if (event.deltaMode === 1) return event.deltaY * 32;
  if (event.deltaMode === 2) return event.deltaY * (window.innerHeight || 800);
  return event.deltaY;
}

function isScrollableY(el: HTMLElement): boolean {
  if (el.scrollHeight <= el.clientHeight + 1) return false;
  const style = window.getComputedStyle(el);
  return (
    style.overflowY === 'auto' ||
    style.overflowY === 'scroll' ||
    style.overflowY === 'overlay'
  );
}

function hasInnerScrollRoom(target: EventTarget | null, deltaY: number): boolean {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== document.body && node !== document.documentElement) {
    if (node.classList.contains('workspace-canvas-column')) {
      return false;
    }
    if (isScrollableY(node)) {
      if (deltaY < 0 && node.scrollTop > 1) return true;
      if (deltaY > 0 && node.scrollTop + node.clientHeight < node.scrollHeight - 1) return true;
    }
    node = node.parentElement;
  }
  return false;
}

function getPrimaryScrollMetrics(target: EventTarget | null): ScrollMetrics {
  const targetEl = target instanceof HTMLElement ? target : null;
  const workspaceCanvas =
    targetEl?.closest<HTMLElement>('.workspace-canvas-column') ??
    document.querySelector<HTMLElement>('.workspace-canvas-column');

  if (workspaceCanvas) {
    return {
      scrollTop: workspaceCanvas.scrollTop,
      clientHeight: workspaceCanvas.clientHeight,
      scrollHeight: workspaceCanvas.scrollHeight,
    };
  }

  const doc = document.documentElement;
  const scrollTop = window.scrollY || doc.scrollTop || document.body.scrollTop || 0;
  const clientHeight = window.innerHeight || doc.clientHeight || 0;
  const scrollHeight = Math.max(doc.scrollHeight || 0, document.body?.scrollHeight || 0);
  return { scrollTop, clientHeight, scrollHeight };
}

function clampOriginPercent(clientX: number): string {
  const width = window.innerWidth || 1280;
  if (!width || !Number.isFinite(clientX)) return '50%';
  const pct = Math.min(82, Math.max(18, (clientX / width) * 100));
  return `${pct.toFixed(1)}%`;
}

/**
 * Global viewport boundary tension feedback.
 * Locks overscroll at page boundaries in CSS while rendering a quiet radial meniscus
 * and edge compression beam whenever the user pushes past top or bottom bounds.
 */
export const BoundaryPressure: React.FC = () => {
  const layerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;

    let rawTop = 0;
    let rawBottom = 0;
    let originX = '50%';
    let releaseTimer: number | null = null;
    let rafId: number | null = null;
    let lastTouchY: number | null = null;
    let isTouchActive = false;

    const syncStyles = () => {
      const layer = layerRef.current;
      if (!layer) return;

      const topStrength = rawTop > 0.5 ? 1 - Math.exp(-rawTop / 185) : 0;
      const bottomStrength = rawBottom > 0.5 ? 1 - Math.exp(-rawBottom / 185) : 0;

      layer.style.setProperty('--bp-top', topStrength.toFixed(3));
      layer.style.setProperty('--bp-bottom', bottomStrength.toFixed(3));
      layer.style.setProperty('--bp-x', originX);

      const edge =
        topStrength >= bottomStrength && topStrength > 0.01
          ? 'top'
          : bottomStrength > 0.01
            ? 'bottom'
            : 'none';
      layer.setAttribute('data-pressure-edge', edge);
    };

    const stepDecay = () => {
      rawTop *= 0.82;
      rawBottom *= 0.82;
      if (rawTop < 1) rawTop = 0;
      if (rawBottom < 1) rawBottom = 0;

      syncStyles();

      if (rawTop > 0 || rawBottom > 0) {
        rafId = window.requestAnimationFrame(stepDecay);
      } else {
        rafId = null;
      }
    };

    const startDecay = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(stepDecay);
    };

    const cancelDecay = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const scheduleWheelRelease = () => {
      if (releaseTimer !== null) {
        window.clearTimeout(releaseTimer);
      }
      releaseTimer = window.setTimeout(() => {
        releaseTimer = null;
        startDecay();
      }, 115);
    };

    const applyPush = (target: EventTarget | null, deltaY: number, clientX: number) => {
      if (!deltaY || hasInnerScrollRoom(target, deltaY)) {
        if (rawTop > 0 || rawBottom > 0) startDecay();
        return;
      }

      // Moving back away from an already-pushed edge releases to neutral before engaging the opposite edge
      if ((rawTop > 0 && deltaY > 0) || (rawBottom > 0 && deltaY < 0)) {
        cancelDecay();
        rawTop = 0;
        rawBottom = 0;
        syncStyles();
        return;
      }

      const { scrollTop, clientHeight, scrollHeight } = getPrimaryScrollMetrics(target);
      const atTop = scrollTop <= 1;
      const atBottom = scrollTop + clientHeight >= scrollHeight - 1;

      if (deltaY < 0 && atTop) {
        cancelDecay();
        rawBottom = 0;
        rawTop = Math.min(900, rawTop + Math.min(85, Math.abs(deltaY)));
        originX = clampOriginPercent(clientX);
        syncStyles();
        if (!isTouchActive) scheduleWheelRelease();
        return;
      }

      if (deltaY > 0 && atBottom) {
        cancelDecay();
        rawTop = 0;
        rawBottom = Math.min(900, rawBottom + Math.min(85, Math.abs(deltaY)));
        originX = clampOriginPercent(clientX);
        syncStyles();
        if (!isTouchActive) scheduleWheelRelease();
        return;
      }
    };

    const handleWheel = (event: WheelEvent) => {
      if (event.ctrlKey) return;
      const deltaY = normalizeWheelDeltaY(event);
      applyPush(event.target, deltaY, event.clientX);
    };

    const handleTouchStart = (event: TouchEvent) => {
      if (event.touches.length !== 1) return;
      isTouchActive = true;
      lastTouchY = event.touches[0].clientY;
    };

    const handleTouchMove = (event: TouchEvent) => {
      if (!isTouchActive || event.touches.length !== 1 || lastTouchY === null) return;
      const currentY = event.touches[0].clientY;
      const scrollDeltaY = lastTouchY - currentY;
      lastTouchY = currentY;
      applyPush(event.target, scrollDeltaY, event.touches[0].clientX);
    };

    const handleTouchEnd = () => {
      isTouchActive = false;
      lastTouchY = null;
      if (rawTop > 0 || rawBottom > 0) {
        startDecay();
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: true });
    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchmove', handleTouchMove, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });
    window.addEventListener('touchcancel', handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('wheel', handleWheel);
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      window.removeEventListener('touchcancel', handleTouchEnd);
      if (releaseTimer !== null) window.clearTimeout(releaseTimer);
      cancelDecay();
    };
  }, []);

  return (
    <div
      ref={layerRef}
      className="boundary-pressure-layer"
      data-pressure-edge="none"
      aria-hidden="true"
    >
      <div className="boundary-pressure-edge boundary-pressure-top">
        <div className="boundary-pressure-meniscus" />
        <div className="boundary-pressure-beam" />
      </div>
      <div className="boundary-pressure-edge boundary-pressure-bottom">
        <div className="boundary-pressure-meniscus" />
        <div className="boundary-pressure-beam" />
      </div>
    </div>
  );
};
