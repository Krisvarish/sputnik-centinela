import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Github, Mail } from 'lucide-react';
import { BrandWordmark } from './BrandWordmark';
import { scrollPageToTop } from '../utils/scroll';
import './PublicFooter.css';

export const PublicFooter: React.FC = () => {
  const { pathname } = useLocation();

  const handleLinkClick = (target: string) => {
    if (pathname === target) {
      scrollPageToTop('smooth');
    }
  };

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
              <li><Link to="/catalog" onClick={() => handleLinkClick('/catalog')}>Satellite Catalog</Link></li>
              <li><Link to="/events" onClick={() => handleLinkClick('/events')}>Maneuver Atlas</Link></li>
              <li><Link to="/science" onClick={() => handleLinkClick('/science')}>Science Monograph</Link></li>
            </ul>
          </div>

          <div className="footer-column">
            <h4 className="footer-heading mono">WORKSPACE</h4>
            <ul className="footer-list">
              <li><Link to="/workspace/fleet" onClick={() => handleLinkClick('/workspace/fleet')}>Fleet Management</Link></li>
              <li><Link to="/workspace/spacecraft" onClick={() => handleLinkClick('/workspace/spacecraft')}>Private Spacecraft</Link></li>
              <li><Link to="/workspace/operations" onClick={() => handleLinkClick('/workspace/operations')}>Data Operations</Link></li>
              <li><Link to="/signin" onClick={() => handleLinkClick('/signin')}>Sign In / Register</Link></li>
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
          <div className="footer-builder mono" aria-label="Builder credits">
            <span className="footer-builder-credit">Designed &amp; built by Krisvarish ;)</span>
            <span className="footer-builder-sep" aria-hidden="true">·</span>
            <a
              href="https://github.com/Krisvarish"
              target="_blank"
              rel="noopener noreferrer"
              className="footer-builder-link"
              aria-label="Krisvarish on GitHub"
            >
              <Github size={13} aria-hidden="true" />
              <span>github.com/Krisvarish</span>
            </a>
            <span className="footer-builder-sep" aria-hidden="true">·</span>
            <a
              href="mailto:kris7varish@gmail.com"
              className="footer-builder-link"
              aria-label="Email Krisvarish"
            >
              <Mail size={13} aria-hidden="true" />
              <span>kris7varish@gmail.com</span>
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};
