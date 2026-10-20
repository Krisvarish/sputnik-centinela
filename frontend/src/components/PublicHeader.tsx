import React, { useState } from 'react';
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { Menu, X, Satellite, ShieldCheck, User as UserIcon } from 'lucide-react';
import { BrandWordmark } from './BrandWordmark';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import { Button } from './ui/Button';
import './PublicHeader.css';

interface PublicHeaderProps {
  theme?: 'paper' | 'dark';
}

export const PublicHeader: React.FC<PublicHeaderProps> = ({ theme = 'paper' }) => {
  const { user } = useAuth();
  const { count: fleetCount } = useFleet();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();

  return (
    <header className={`public-header header-theme-${theme}`} role="banner">
      <div className="header-inner">
        <div className="header-brand-section">
          <BrandWordmark tagline={true} variant={theme === 'dark' ? 'light' : 'dark'} />
        </div>

        {/* Desktop Navigation */}
        <nav className="header-nav" aria-label="Main Navigation">
          <ul className="nav-links">
            <li>
              <NavLink to="/" end className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                Explore
              </NavLink>
            </li>
            <li>
              <NavLink to="/catalog" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                Catalogue
              </NavLink>
            </li>
            <li>
              <NavLink to="/events" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                Maneuvers
              </NavLink>
            </li>
            <li>
              <NavLink to="/science" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                Methodology
              </NavLink>
            </li>
            <li>
              <NavLink to="/workspace/fleet" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
                Fleet <span className="fleet-badge mono">{fleetCount}</span>
              </NavLink>
            </li>
          </ul>
        </nav>

        {/* Auth Entry Button & Mobile Toggle */}
        <div className="header-actions">
          {user ? (
            <Button
              variant={theme === 'dark' ? 'primary' : 'navy'}
              size="sm"
              onClick={() => navigate('/workspace')}
              icon={<ShieldCheck size={14} />}
            >
              My Workspace
            </Button>
          ) : (
            <Button
              variant={theme === 'dark' ? 'outline' : 'outline'}
              size="sm"
              onClick={() => navigate('/signin')}
              icon={<UserIcon size={14} />}
              className={theme === 'dark' ? 'btn-header-dark' : ''}
            >
              Sign In
            </Button>
          )}

          {/* Mobile Menu Trigger */}
          <button
            className="mobile-menu-btn"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? 'Close Navigation Menu' : 'Open Navigation Menu'}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className={`mobile-nav-drawer drawer-theme-${theme}`} role="dialog" aria-modal="true">
          <ul className="mobile-links">
            <li>
              <Link to="/" onClick={() => setMobileMenuOpen(false)}>
                Explore
              </Link>
            </li>
            <li>
              <Link to="/catalog" onClick={() => setMobileMenuOpen(false)}>
                Satellite Catalogue
              </Link>
            </li>
            <li>
              <Link to="/events" onClick={() => setMobileMenuOpen(false)}>
                Maneuvers
              </Link>
            </li>
            <li>
              <Link to="/science" onClick={() => setMobileMenuOpen(false)}>
                Methodology
              </Link>
            </li>
            <li>
              <Link to="/workspace/fleet" onClick={() => setMobileMenuOpen(false)}>
                Fleet ({fleetCount})
              </Link>
            </li>
            <li className="mobile-auth-item">
              <Link
                to={user ? '/workspace' : '/signin'}
                className="mobile-auth-link"
                onClick={() => setMobileMenuOpen(false)}
              >
                {user ? 'Enter Workspace' : 'Sign In'}
              </Link>
            </li>
          </ul>
        </div>
      )}
    </header>
  );
};
