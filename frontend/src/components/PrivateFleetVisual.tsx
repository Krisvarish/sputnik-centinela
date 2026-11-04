import React from 'react';
import { Shield, Database, AlertCircle, HardDrive, Cpu, Terminal } from 'lucide-react';
import './PrivateFleetVisual.css';

export const PrivateFleetVisual: React.FC = () => {
  return (
    <div
      className="private-fleet-visual-container"
      role="img"
      aria-label="Authenticated Fleet Monitoring HUD showing organization spacecraft assets, security posture, and worker limitations"
    >
      {/* Console Top Masthead */}
      <div className="fleet-hud-masthead mono">
        <div className="hud-title-col">
          <div className="hud-status-indicator">
            <span className="hud-led-glow" />
            <span className="hud-kicker">MISSION OPS CENTER</span>
          </div>
          <span className="hud-org-id">ORG: AERO-SURVEILLANCE-GROUP // ID: 8c3d-6d</span>
        </div>
        <div className="hud-badges-group">
          <span className="hud-badge-secure">RLS PRIVILEGED</span>
        </div>
      </div>

      {/* Main Console Body: Spacecraft Records Matrix */}
      <div className="fleet-hud-body mono">
        {/* Record 1: Proprietary Spacecraft */}
        <div className="hud-asset-card">
          <div className="hud-asset-header">
            <div className="asset-tag-group">
              <span className="asset-num">01</span>
              <span className="hud-asset-id">SENTINEL-X1 [CUSTOM-SC]</span>
            </div>
            <span className="hud-status-tag ok">NOMINAL</span>
          </div>
          <div className="hud-telemetry-grid">
            <div className="hud-telemetry-row">
              <span className="hud-data-label">ORBIT:</span>
              <span className="hud-data-val">SSO · 560 KM · 97.4°</span>
            </div>
            <div className="hud-telemetry-row">
              <span className="hud-data-label">TELEMETRY:</span>
              <span className="hud-data-val">ENCRYPTED AT REST · BUCKET PRIVATE</span>
            </div>
          </div>
        </div>

        {/* Record 2: Active Watchlist & Triage */}
        <div className="hud-asset-card alert-state">
          <div className="hud-asset-header">
            <div className="asset-tag-group">
              <span className="asset-num">02</span>
              <span className="hud-asset-id">FLEET WATCHLIST [4 CRAFT]</span>
            </div>
            <span className="hud-status-tag alert">1 EVENT ACTIVE</span>
          </div>
          <div className="hud-telemetry-grid">
            <div className="hud-telemetry-row">
              <span className="hud-data-label">TRIAGE:</span>
              <span className="hud-data-val text-cyan">INCLINATION SHIFT (+0.18°) DETECTED</span>
            </div>
            <div className="hud-telemetry-row">
              <span className="hud-data-label">EXPORT:</span>
              <span className="hud-data-val">STRUCTURED JSON DOSSIER READY</span>
            </div>
          </div>
        </div>

        {/* System Architecture Honesty Strip */}
        <div className="hud-system-status">
          <div className="hud-status-item">
            <span className="status-dot green" />
            <span className="status-text">SUPABASE AUTH: ES256 / JWKS ASYMMETRIC</span>
          </div>
          <div className="hud-status-item">
            <span className="status-dot green" />
            <span className="status-text">DATA INTEGRITY: FASTAPI MEDIATED (NO POSTGREST)</span>
          </div>
          <div className="hud-status-item">
            <span className="status-dot amber" />
            <span className="status-text text-amber">WORKER QUEUE: DISABLED ON FREE TIER (HTTP 503)</span>
          </div>
        </div>
      </div>
    </div>
  );
};
