# SPUTNIK CENTINELA — FRONTEND DESIGN SYSTEM

## 1. Design Philosophy & Concept Board Alignment

The visual design system of **Sputnik Centinela** is derived directly from the approved multi-panel concept board (`/home/krisvarish/Downloads/a_wide_high_resolution_multi_panel_ui_ux_concept.png`).

Unlike generic SaaS analytics interfaces characterized by flat neon dashboards and endless uniform card grids, Sputnik Centinela embodies an **authoritative, archival astrodynamics intelligence aesthetic**. It bridges two complementary visual registers:
1. **Cinematic Aerospace Navy**: Deep space darkness, low-reflectance surfaces (`#0B1422`), telemetry heads-up displays, target reticles, and luminous cyan orbital accents (`#39BDD5`).
2. **Warm Editorial Paper**: Archival ledger tones (`#F3EFE6`, `#E5DED0`), scholarly serifs, high-density monospace telemetry tabular layouts, and muted ink typography (`#292B27`).

---

## 2. Color Palette & Design Tokens

Defined centrally in `frontend/src/tokens/tokens.css`:

### 2.1 Surface & Background Tokens
| Token | Hex Value | Purpose |
| :--- | :--- | :--- |
| `--color-paper` | `#F3EFE6` | Primary archival paper background for daytime/scholarly pages. |
| `--color-sandstone` | `#E5DED0` | Warm stone tonal layer for section contrast, headers, and active states. |
| `--color-sandstone-light` | `#EAE4D7` | Light stone tint for table headers, active cards, and accordion triggers. |
| `--color-warm-white` | `#FBF9F4` | Elevated card surfaces, inputs, and dossier panel backgrounds. |
| `--color-aerospace-navy`| `#0B1422` | Deep space hero background, chapter wipe backgrounds, and telemetry stages. |
| `--color-navy-surface` | `#111A27` | Elevated aerospace cards, HUD boxes, and dark sidebar containers. |
| `--color-navy-card` | `#182438` | Border accents and interactive hover states on dark surfaces. |

### 2.2 Ink & Accent Tokens
| Token | Hex Value | Purpose |
| :--- | :--- | :--- |
| `--color-primary-ink` | `#292B27` | Deep archival ink for primary titles, headings, and data values. |
| `--color-secondary-ink`| `#6E6B62` | Subdued ink for subtitles, descriptions, and table headers. |
| `--color-mineral-blue` | `#6E8793` | Muted slate blue for links, subtle icons, tags, and category eyebrows. |
| `--color-signal-cyan` | `#39BDD5` | Active orbital paths, maneuver alerts, highlights, and selection rings. |
| `--color-oxide-copper` | `#B16F4A` | Historical markers, burn indicators, and secondary technical highlights. |
| `--color-status-ok` | `#2E7D32` | Nominal spacecraft and sensor statuses. |
| `--color-status-warning` | `#B78103` | Warning thresholds, worker disabled notices. |
| `--color-status-danger` | `#D32F2F` | Critical alerts, decay notifications, deletion triggers. |

---

## 3. Typography System

The typographic hierarchy combines three distinct font families to serve specific cognitive purposes:

### 3.1 Font Families
1. **Editorial Serif (`--font-serif`)**: `Newsreader`, `Playfair Display`, `Georgia`, serif.
   - Used for narrative headlines, chapter titles, spacecraft names, and mission statements.
   - Provides scholarly prestige and humanistic credibility.
2. **Neo-Grotesque Sans (`--font-sans`)**: `Inter`, `-apple-system`, `BlinkMacSystemFont`, `Segoe UI`, sans-serif.
   - Used for editorial body paragraphs, buttons, navigation links, and explanatory prose.
   - Ensures effortless legibility across dense paragraphs.
3. **High-Density Technical Monospace (`--font-mono`)**: `JetBrains Mono`, `Consolas`, `Monaco`, monospace.
   - Used for all numerical metrics, NORAD IDs, orbital regimes, coordinates, timestamps, filter counts, and telemetry HUD readouts.
   - Prevents layout shifting during real-time value updates and aligns tabular data cleanly.

### 3.2 Typographic Hierarchy Scale
| Role | Font Family | Size | Weight | Tracking / Letter-Spacing |
| :--- | :--- | :--- | :--- | :--- |
| **Hero Display** | Editorial Serif | `clamp(2.5rem, 5.5vw, 4.25rem)` | `400` / `500` | `-0.02em` |
| **Chapter Title**| Editorial Serif | `clamp(2.0rem, 4vw, 3.0rem)` | `400` / `500` | `-0.015em` |
| **Section Header**| Editorial Serif | `clamp(1.5rem, 2.5vw, 2.0rem)` | `500` | `-0.01em` |
| **Category Eyebrow**| Monospace | `0.6875rem` - `0.75rem` | `600` | `0.12em` uppercase |
| **Lead Paragraph**| Sans-serif | `1.125rem` - `1.25rem` | `400` | `0.01em`, line-height `1.65` |
| **Body Text** | Sans-serif | `0.9375rem` - `1.0rem` | `400` | normal, line-height `1.55` |
| **Data Metric Large**| Monospace | `2.25rem` - `2.75rem` | `500` | `-0.02em` |
| **Table Data / Badges**| Monospace | `0.75rem` - `0.8125rem` | `500` / `600` | `0.02em` |

---

## 4. Layout Architecture & Spatial Grid

### 4.1 Page Widths & Spacing
- **Container Max-Width**: `1360px` for public editorial pages; `1440px` for analytical tables.
- **Header Height**: `70px` (`--header-height`), sticky with blurred backdrop (`backdrop-filter: blur(8px)`).
- **Inspector Width**: `360px` (`--inspector-width`) on desktop; fixed `360px` slide-over drawer on mobile/tablet.
- **Sidebar Width**: `240px` (`--sidebar-width`) expanded; `68px` collapsed.

### 4.2 Page Archetypes
1. **Cinematic Hero & Editorial Chapters**: Full-bleed navy backdrop transitioning via chapter wipes into warm paper editorial narratives, backed by the 4-node `ChapterProgressRail`.
2. **Split Catalogue Layout**: 260px left filter rail card + 1fr right table card, with responsive mobile drawer filter bar.
3. **Spacecraft Dossier**: Header with action strip (`+ Track`, `Inspector`), 5 horizontal navigation tabs, 2-column overview (Key Information table + Orbital Orientation card with WGS-72 globe and quick telemetry stats).
4. **Archive Workspace**: Collapsible aerospace sidebar + Top utility header with JSON export and Inspector controls + 4-card metric strip + Fleet Table + Right Context Inspector.

---

## 5. Core Component Primitives

### 5.1 `BrandWordmark`
- **Location**: `frontend/src/components/BrandWordmark.tsx`
- **Dual Script Effect**: Seamless crossfade between Latin (`Sputnik`) and Cyrillic (`Спутник`) on hover / touch, accompanied by italicized serif `Centinela` and monospace subtitle `ORBITAL SURVEILLANCE & PREDICTION`.
- **Variants**: `theme="dark"` (warm white text on dark navy) and `theme="light"` (primary ink on paper).
- **Accessibility**: Zero cumulative layout shift (CLS), permanent accessible label via `aria-label="Sputnik Centinela - Orbital Surveillance & Prediction"`.

### 5.2 `ChapterProgressRail`
- **Location**: `frontend/src/components/ChapterProgressRail.tsx`
- **Structure**: 4 tracked chapters (`01 Archive`, `02 Science`, `03 Explore & Analyse`, `04 My Satellites`).
- **Interaction**: Reflects actual scroll position via IntersectionObserver; allows click and keyboard navigation (`Enter` / `Space`) to smooth-scroll directly to chapters.
- **Collision Avoidance**: Compact node pills with hover tooltips; editorial content containers indented by `3.5rem` on desktop.

### 5.3 `ContextInspector`
- **Location**: `frontend/src/components/ContextInspector.tsx`
- **Structure**:
  - Header with `SATELLITE CONTEXT`, spacecraft name, NORAD ID, and close button.
  - Spacecraft imagery stage with orbital regime badge.
  - High-density parameters table (Type, Regime, Altitude, Inclination, Period).
  - 4 Interactive Accordions: `Orbital Elements (WGS-72 TEME)`, `Recent Maneuvers`, `Prediction Summary`, and `Data Operations` (honest worker disabled notice).
  - Deep-link footer button: `Open Full Spacecraft Dossier ->`.
- **Responsive Behavior**: Sits as a desktop side-panel; transforms into an overlay drawer with semi-transparent backdrop on tablets and mobile screens.

### 5.4 `Badge` & `Button` Primitives
- **Badges**: Monospace uppercase pill indicators with high-contrast borders:
  - `regime-leo`: Signal cyan tint (`#39BDD5`).
  - `regime-geo`: Soft purple tint (`#8B5CF6`).
  - `regime-meo`: Warm amber tint (`#D97706`).
  - `ok`: Forest green tint (`#2E7D32`).
- **Buttons**:
  - `variant="primary"`: High-contrast ink button (`#292B27`), warm white text.
  - `variant="secondary"`: Semi-transparent paper button with subtle border.
  - `variant="outline"`: Archival sandstone button with hairline border.

---

## 6. Accessibility & Responsive Standards

1. **Contrast Ratio**: All text satisfies WCAG 2.1 AA minimum contrast (4.5:1 for body copy, 3:1 for large display titles).
2. **Keyboard Accessibility**: Focus rings (`outline: 2px solid var(--color-signal-cyan); outline-offset: 2px`) on all interactive buttons, tabs, links, and inputs.
3. **Reduced Motion**: Honored across all pages via `@media (prefers-reduced-motion: reduce)`. When active, Lenis smooth scrolling is completely disabled, GSAP animations skip directly to finished states, and opacity is fixed to `1`.
