# SPUTNIK CENTINELA — FRONTEND MOTION SPECIFICATION

## 1. Motion Philosophy

Motion in Sputnik Centinela is **instrumental, bounded, and astrodynamically grounded**. Rather than decorative flash, motion serves three core architectural purposes:
1. **Physical Grounding**: Emulating continuous, bounded orbital mechanics (smooth Keplerian drift, target reticle lock-ons).
2. **Editorial Cadence**: Facilitating high-clarity reading across long-form scientific narratives without disorientation.
3. **Spatial Navigation**: Providing clear chapter progression across distinct visual worlds (dark aerospace hero $\rightarrow$ warm paper archive $\rightarrow$ interactive public catalogue).

---

## 2. Motion Stack Architecture

| Layer | Library / Engine | Primary Function |
| :--- | :--- | :--- |
| **Smooth Scroll** | `lenis` (`@studio-freight/lenis` / `lenis`) | Inertial scrolling on public narrative pages. |
| **Scroll Choreography**| `gsap/ScrollTrigger` | Scroll-linked chapter transitions, element reveals, and rail updates. |
| **Orbital Mechanics** | `gsap` (Core Tween Engine) | Continuous hero satellite trajectory, floating HUD readouts. |
| **Component States** | CSS Custom Properties & Transitions | Fast hover crossfades (`150ms` - `250ms`), modal drawers, tab indicators. |

---

## 3. Lenis & ScrollTrigger Integration

Managed by the custom React hook `useLenisScroll` (`frontend/src/hooks/useLenisScroll.ts`).

### 3.1 Lifecycle & Synchronisation
To prevent synchronization drift, doubled scrollbars, or layout recalculation jitter:
- Lenis runs its inertial loop driven directly by GSAP's internal ticker (`gsap.ticker.add((time) => lenis.raf(time * 1000))`).
- ScrollTrigger listens directly to Lenis scroll events via `lenis.on('scroll', ScrollTrigger.update)`.
- GSAP's ticker lag smoothing is adjusted (`gsap.ticker.lagSmoothing(0)`) to maintain perfect lockstep between scroll position and rendered elements.
- On component unmount, `lenis.destroy()` is called and ticker listeners are cleanly detached.

### 3.2 Selective Scope
- **Enabled**: Public landing page (`HomePage.tsx`), which contains narrative storytelling and multi-surface chapter transitions.
- **Disabled**: Analytical workspace (`MyFleetPage.tsx`, `CatalogPage.tsx`, `SatelliteProfilePage.tsx`), where precision scrolling, rapid data filtering, and native scroll performance in large data tables take precedence.

---

## 4. Reduced-Motion & Accessibility Enforcement

Motion is strictly governed by user preference (`prefers-reduced-motion: reduce`):
- **Hook Detection**: `useLenisScroll` evaluates `window.matchMedia('(prefers-reduced-motion: reduce)').matches`. If true, Lenis initialization is skipped entirely, preserving native browser scrolling.
- **GSAP Timelines**: When reduced motion is detected, GSAP animations skip directly to their terminal states with `duration: 0`.
- **CSS Fallbacks**: All transition times are zeroed and animated transforms are neutralised:
```css
@media (prefers-reduced-motion: reduce) {
  *, ::before, ::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
  .hero-satellite-card,
  .hero-hud-data,
  .science-step-card {
    opacity: 1 !important;
    transform: none !important;
  }
}
```

---

## 5. Animation Sequences & Timelines

### 5.1 Orbital Hero Entry & Continuous Drift
- **Container**: `.hero-stage` in `frontend/src/pages/HomePage.tsx`
- **Initial Reveal**:
  - Satellite Card: Fade in + subtle scale (`opacity: 0 -> 1`, `scale: 0.96 -> 1.0`, `duration: 1.4s`, `ease: "power2.out"`).
  - Telemetry HUD Box: Slide-in with slight delay (`opacity: 0 -> 1`, `x: 30 -> 0`, `duration: 1.0s`, `delay: 0.4s`).
- **Continuous Orbital Drift**:
  - Subtle floating oscillation on the satellite visual representing real-time orbital transit:
    - `y: "+=12px"`, `rotation: "+=0.8deg"`, `duration: 7.5s`, `yoyo: true`, `repeat: -1`, `ease: "sine.inOut"`.
    - Coordinates HUD: Real-time cycling between active ground-track coordinates (`LAT 28.6° N`, `LON 77.2° E`, `ALT 532 KM`).

### 5.2 Chapter 02: Science in Practice (Natural Flow)
- **Design Decision**: In strict accordance with the master prompt, **scroll pinning was rejected**. Technical users reviewing scientific methodology prefer uninhibited natural scrolling over intrusive page locks.
- **Reveal Timings**:
  - 3 Methodology Cards (`Observation`, `Propagation`, `Analysis`): Sequential stagger fade-in (`stagger: 0.2s`, `y: 24 -> 0`, `opacity: 0 -> 1`, `duration: 0.8s`, `ease: "power2.out"`).
  - Orbital Schematic Earth: Subtle counter-clockwise rotation synced to scroll progress (`rotation: -25deg -> 0deg`).

### 5.3 Chapter Wipes & Surface Transitions
- **Chapter 01 $\rightarrow$ 02**: Smooth transition from aerospace navy (`#0B1422`) to warm archival paper (`#F3EFE6`).
- **Chapter 02 $\rightarrow$ 03**: Sharp editorial chapter wipe returning to dark aerospace navy, framing the Public Catalogue Dossier preview card.
- **Chapter 03 $\rightarrow$ 04**: Transition into warm sandstone (`#E5DED0`) framing deep space antenna dishes and private fleet governance.
- **ScrollTrigger Configurations**:
  - `start: "top 75%"`, `toggleActions: "play none none reverse"`.

### 5.4 Chapter Progress Rail
- **Component**: `ChapterProgressRail.tsx`
- **Active Node Highlighting**: Monitored via `IntersectionObserver` observing each chapter boundary (`#hero-chapter`, `#science-chapter`, `#public-chapter`, `#private-chapter`).
- **Indicator Tween**: Active node pill expands with smooth signal cyan indicator dot (`transform: scale(1.15)`, `transition: 0.25s ease`).
- **Smooth Navigation**: Clicking or keyboard activating any node issues `window.scrollTo({ top, behavior: 'smooth' })`, seamlessly intercepted by Lenis.
