# Sputnik Centinela — Frontend Baseline & API Map

## 1. Executive Summary

This document establishes the verified baseline of the Sputnik Centinela application, API routes, data models, authentication boundaries, and the technical implementation strategy for the master frontend redesign.

All findings are grounded in live code inspection of the `sputnik-centinela` repository on branch `frontend-redesign`.

---

## 2. Existing Route Inventory & Frontend Navigation

### Current Frontend Routes (Hash-based in `deploy/static/app.js`)
| Hash Route | Legacy Nav Label | Status | Description |
|---|---|---|---|
| `#/observatory` | Mission Control | Implemented | Panoramic dashboard with stats, summary cards, and quick access |
| `#/laboratory` | Satellite Explorer | Implemented | Searchable catalog table with regime filters and quick inspection |
| `#/satellite/:norad_id` | Spacecraft Record | Implemented | Satellite telemetry, 60-day historical altitude/inclination, forecasts, detected events |
| `#/maneuvers` | Maneuver Atlas | Implemented | Feed of detected delta-V, orbit raises, and inclination adjustment events |
| `#/connect` | Connect Satellite | Implemented | Interactive 2-line TLE validator calling `/api/validate_tle` |
| `#/fleet` | My Fleet | Implemented | Browser localStorage-backed watchlist (IDs `100330`, `33056` seeded) |
| `#/monograph` | Monograph | Implemented | Scientific methodology and empirical conformal calibration documentation |

### Redesigned Route Architecture (Preserving Hash Routing & Aliases)
| Route | Type | Description |
|---|---|---|
| `#/` or `#/overview` | Public | **Homepage**: Vertical, scroll-led landing page with Brand Wordmark, Cinematic Hero + original technical satellite illustration, Scroll Reveal Product Intro, Public Entry Panel ("Explore & Analyse"), Authenticated Entry Panel ("My Satellites"), Science Teaser, and Editorial Footer. |
| `#/catalog` (alias `#/explorer`, `#/laboratory`) | Public | **Satellite Catalog**: Live search (name / NORAD ID), regime filtering (LEO, MEO, GEO), event filter, responsive table/cards, data freshness, loading/empty/error states. |
| `#/satellite/:id` | Public / Auth | **Satellite Profile**: Comprehensive 5-section dossier (Summary, Orbital History Chart with true observation gaps, Conformal Forecasts vs. baselines, Maneuvers Timeline, Data & Provenance) + Right Context Inspector. |
| `#/events` (alias `#/maneuvers`) | Public | **Public Maneuver Events**: Filterable feed by regime, event kind, and NORAD ID with delta-V and z-scores. |
| `#/science` (alias `#/monograph`) | Public | **Science & Methodology**: Full peer-review monograph covering WGS-72 Brouwer formulation, conformal prediction intervals (90%), baseline comparisons, and operational limitations. |
| `#/signin` | Auth | **Sign In**: Supabase Auth email/password & OAuth flows with session preservation. |
| `#/signup` | Auth | **Sign Up**: Account registration with clear workspace redirection. |
| `#/auth/callback` | Auth | **Auth Callback**: Handles token exchange from confirmation emails or OAuth redirects. |
| `#/workspace` | Auth | **Mission Workspace Shell**: Collapsible left sidebar (expanded/icon-rail/drawer), central canvas, right context inspector. |
| `#/workspace/overview` | Auth | **Mission Overview**: Fleet health summary, active spacecraft count, recent org events, operational alerts. |
| `#/workspace/fleet` (alias `#/fleet`) | Auth | **My Fleet**: Team-managed fleet records from `/api/v1/fleet` with fallback to local watchlist if anonymous. Export dossier to JSON. |
| `#/workspace/spacecraft` | Auth | **My Spacecraft**: List and detail of registered customer spacecraft under authorized organizations. |
| `#/workspace/events` | Auth | **My Events**: Organization-scoped anomaly events with review status updates (`reviewed`, `dismissed`, `acknowledged`). |
| `#/workspace/operations` | Auth | **Data Operations**: Historical TLE / ephemeris upload with honest Free-tier worker limitation display (`503 Service Unavailable`). |
| `#/workspace/settings` | Auth | **Organization & Account Settings**: Team memberships, role displays (Owner, Operator, Viewer), audit trail. |

---

## 3. Verified Backend API Endpoints & Response Shapes

### Public Legacy Endpoints (`/api/*`)
- **`GET /api/meta`**
  - Response: `{ limitations: str, evaluation: dict, generated_utc: str, n_satellites: 445, model_version: "sputnik-centinela-v3" }`
- **`GET /api/stats`**
  - Response: `{ total_satellites: 445, regimes: { GEO: 125, LEO: 256, MEO: 64 }, status: { ok: 434, unsupported: 11 }, satellites_with_events: 101, total_events: 340, model_version: "sputnik-centinela-v3", generated_utc: str, evaluation: dict, limitations: str }`
- **`GET /api/search?q=&regime=&has_events=&status=&limit=50&offset=0&sort_by=name&sort_dir=asc`**
  - Response: `Array<{ id: str, norad_id: int, name: str, intl_designator: str|null, regime: str, status: str, last_a_km: float|null, last_alt_km: float|null, last_inc_deg: float|null, n_events: int }>`
- **`GET /api/satellite/{norad_id}`**
  - Response: `{ id: str, norad_id: str, name: str, regime: str, status: str, last_a_km: float, last_alt_km: float, last_inc_deg: float, last_ecc: float, history: Array<{ date: str, a_km: float, inc_deg: float }>, events: Array<{ kind: str, z: float, confirmed: bool, note: str, date: str, prev_obs_date: str, delta_a_km: float, delta_inc_deg: float, dv_ms: float }>, forecast: { a_km: { "1": Point, "7": Point, "14": Point, "30": Point }, inc_deg: ... }, notes: Array<str> }`
- **`GET /api/events?limit=100&regime=&kind=&norad_id=`**
  - Response: `Array<{ id: str, norad_id: str, name: str, regime: str, kind: str, z: float, confirmed: bool, note: str, date: str, prev_obs_date: str, delta_a_km: float, delta_inc_deg: float, dv_ms: float, last_alt_km: float }>`
- **`POST /api/validate_tle`**
  - Request: `{ line1: str, line2: str, name?: str }`
  - Response: `{ valid: bool, name: str, norad_id: int, intl_desig: str, epoch: str, mean_motion: float, eccentricity: float, inclination: float, semi_major_axis_km: float, perigee_alt_km: float, apogee_alt_km: float, period_min: float, regime: str, checksum1: int, checksum2: int, errors: Array<str> }`

### Public & Versioned Endpoints (`/api/v1/*`)
- **`GET /api/v1/catalog/satellites`**: Matches search schema with typed query params.
- **`GET /api/v1/catalog/satellites/{id}`**: Detailed public catalog record.
- **`GET /api/v1/catalog/meta`**: System metadata and model evaluation report.
- **`GET /api/v1/catalog/stats`**: Full catalog and regime statistical counts.
- **`GET /api/v1/satellites/{id}/history?days=60`**: Historical physical elements with observation dates.
- **`GET /api/v1/satellites/{id}/forecasts`**: Model prediction horizons (+1, +7, +14, +30 days) with 90% conformal intervals (`lo`, `hi`), baseline names, and ML corrections.
- **`GET /api/v1/satellites/{id}/anomalies?window_days=30`**: Maneuver detections.
- **`GET /api/v1/satellites/{id}/trajectory`**: Instantaneous mean Brouwer elements.
- **`GET /api/v1/events`**: Aggregated public and authorized events.
- **`GET /api/v1/config/public`**: **NEW runtime configuration endpoint** returning `{ supabase_url: str, supabase_key: str, app_version: str, environment: str, worker_enabled: bool }` without exposing server secrets.

### Authenticated Workspace Endpoints (`/api/v1/*`)
- **`GET /api/v1/organizations`**: List orgs for current user.
- **`POST /api/v1/organizations`**: Create org (caller becomes owner).
- **`GET /api/v1/organizations/{id}/members`**: List org members (requires `viewer`).
- **`POST /api/v1/organizations/{id}/members`**: Add member (requires `owner`).
- **`GET /api/v1/spacecraft`**: List spacecraft for caller's authorized orgs.
- **`POST /api/v1/spacecraft`**: Register private spacecraft (requires `operator`).
- **`GET /api/v1/spacecraft/{id}`**: Full dossier for private spacecraft (requires `viewer`).
- **`PATCH /api/v1/spacecraft/{id}`**: Update private spacecraft (requires `operator`).
- **`DELETE /api/v1/spacecraft/{id}`**: Delete private spacecraft (requires `owner`).
- **`POST /api/v1/spacecraft/{id}/imports`**: Upload historical data. **Returns `503 Service Unavailable` when `WORKER_ENABLED=false`**.
- **`GET /api/v1/fleet`**: Retrieve user or org watchlist items.
- **`POST /api/v1/fleet`**: Add catalog satellite or spacecraft to fleet.
- **`DELETE /api/v1/fleet/{item_id}`**: Remove from fleet.
- **`GET /api/v1/fleet/export`**: Export structured JSON dossier of fleet status.
- **`GET /api/v1/storage/download?key=`**: Secure backend-mediated download.

---

## 4. Role & Authorization Hierarchy

| Role | Permissions |
|---|---|
| **Anonymous** | Public catalog, public orbital history, forecasts, public events, methodology, client-side localStorage watchlist. |
| **Viewer** | All public features + read access to authorized organization's fleet, private spacecraft dossiers, private events, and fleet exports. |
| **Operator** | All viewer permissions + registering private spacecraft, editing spacecraft metadata, uploading data imports (subject to worker availability), managing fleet items, and acknowledging/reviewing anomaly events. |
| **Owner** | All operator permissions + organization creation, adding/updating member roles, and deleting spacecraft. |

---

## 5. Background Worker Constraints & Free-Tier Strategy

- **Constraint**: Render Free tier runs a single web process with `WORKER_ENABLED=false`.
- **Behavior**: `/api/v1/spacecraft/{id}/imports` returns HTTP 503 with:
  `"Background worker processing is disabled on this tier. Orbital data imports cannot be queued."`
- **Frontend Handling**:
  - The UI explicitly informs users in the Data Operations panel that worker-backed imports are currently offline on the Free tier.
  - No misleading fake progress spinners or mock completions.
  - The file upload interface shows the 503 message directly from the backend with actionable guidance.

---

## 6. Frontend Build & Packaging Architecture

### Technology Stack
- **Framework**: React 18+ with TypeScript
- **Bundler**: Vite
- **Routing**: React Router HashRouter (`createHashRouter` / `HashRouter`) to preserve compatibility with existing bookmarkable `#/*` routes.
- **Icons**: Lucide React
- **Charts**: Custom lightweight SVG / Canvas charting for orbital history and conformal prediction intervals with zero observation interpolation.
- **Animation**: CSS transitions, IntersectionObserver, and `prefers-reduced-motion` compliance.

### Packaging Strategy for Single-Service Render Free Deployment
- Vite compiles the frontend into `deploy/static/` (`index.html`, assets, JS, CSS).
- FastAPI serves `deploy/static/` at `/static` and returns `index.html` at `/`.
- In `deploy/Dockerfile`, a multi-stage Docker build is defined:
  - Stage 1 (`node:20-slim`): builds the frontend from `frontend/`.
  - Stage 2 (`python:3.11-slim`): copies the compiled bundle into `deploy/static/` and runs FastAPI.
- For local git preservation, pre-compiled static assets can be kept in `deploy/static/` so `render.yaml` with Python runtime can also serve them seamlessly without requiring Node on the Render host.
- Runtime secrets (`SUPABASE_URL`, `SUPABASE_KEY`) are dynamically served via `/api/v1/config/public` and `/api/config`, completely decoupling the Vite build from server-side environment variables.
