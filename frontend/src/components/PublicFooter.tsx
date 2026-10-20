import React from 'react';
import { Link } from 'react-router-dom';
import { BrandWordmark } from './BrandWordmark';
import './PublicFooter.css';

export const PublicFooter: React.FC = () => {
  return (
    <footer className="public-footer" role="contentinfo">
      <div className="footer-inner">
        <div className="footer-colophon">
          <BrandWordmark tagline={true} />
          <p className="footer-mission">
            Physics-grounded satellite surveillance, empirical conformal uncertainty calibration, and orbit-change maneuver intelligence.
          </p>
          <div className="footer-specs mono">
            WGS-72 Brouwer formulation · 90% empirical split-conformal calibration · 120-day detection window
          </div>
        </div>

        <div className="footer-nav-columns">
          <div className="footer-column">
            <h4 className="footer-heading mono">EXPLORATION</h4>
            <ul className="footer-list">
              <li><Link to="/catalog">Satellite Catalog</Link></li>
              <li><Link to="/events">Maneuver Atlas</Link></li>
              <li><Link to="/science">Science Monograph</Link></li>
            </ul>
          </div>

          <div className="footer-column">
            <h4 className="footer-heading mono">WORKSPACE</h4>
            <ul className="footer-list">
              <li><Link to="/workspace/fleet">Fleet Management</Link></li>
              <li><Link to="/workspace/spacecraft">Private Spacecraft</Link></li>
              <li><Link to="/workspace/operations">Data Operations</Link></li>
              <li><Link to="/signin">Sign In / Register</Link></li>
            </ul>
          </div>
        </div>
      </div>

      <div className="footer-disclaimer-bar">
        <div className="disclaimer-inner">
          <span className="disclaimer-tag mono">SCIENTIFIC RESEARCH PLATFORM</span>
          <p className="disclaimer-text">
            Derived from public Space-Track general perturbation element sets. Approximations are explicitly calibrated; this system is not certified for operational collision avoidance or flight safety operations.
          </p>
          <span className="footer-copy mono">v3.1.0 · SPUTNIK CENTINELA</span>
        </div>
      </div>
    </footer>
  );
};
