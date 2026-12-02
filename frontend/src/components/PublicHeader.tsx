import React, { useEffect, useState } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import { Menu, X, ShieldCheck, User as UserIcon } from 'lucide-react';
import { BrandWordmark } from './BrandWordmark';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import { scrollPageToTop } from '../utils/scroll';
import { Button } from './ui/Button';
import './PublicHeader.css';

interface PublicHeaderProps {
  theme?: 'paper' | 'dark';
}

export const PublicHeader: React.FC<PublicHeaderProps> = ({ theme = 'paper' }) => {
  const { user } = useAuth();
  const { count: fleetCount } = useFleet();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const navigate = useNavigate();
  const { pathname } = useLocation();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onScroll = () => {
      const y = Math.max(
        window.scrollY || 0,
        document.documentElement?.scrollTop || 0,
        document.body?.scrollTop || 0
      );
      setIsScrolled(y > 12);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleNavClick = (targetPath: string, closeMobile = false) => {
    if (closeMobile) setMobileMenuOpen(false);
    if (pathname === targetPath) {
      scrollPageToTop('smooth');
    }
  };

  return (
    <header
      className={`public-header header-theme-${theme} ${isScrolled ? 'is-scrolled' : ''}`}
      role="banner"
    >
      <div className="header-inner">
        <div className="header-brand-section">
          <BrandWordmark tagline={true} variant={theme === 'dark' ? 'light' : 'dark'} />
        </div>

        {/* Desktop Navigation */}
        <nav className="header-nav" aria-label="Main Navigation">
          <ul className="nav-links">
            <li>
              <NavLink
                to="/"
                end
                onClick={() => handleNavClick('/')}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                Explore
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/catalog"
                onClick={() => handleNavClick('/catalog')}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                Catalogue
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/events"
                onClick={() => handleNavClick('/events')}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                Maneuvers
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/science"
                onClick={() => handleNavClick('/science')}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                Methodology
              </NavLink>
            </li>
            <li>
              <NavLink
                to="/workspace/fleet"
                onClick={() => handleNavClick('/workspace/fleet')}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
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
              className={theme === 'dark' ? 'btn-workspace-dark' : ''}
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
              <Link to="/" onClick={() => handleNavClick('/', true)}>
                Explore
              </Link>
            </li>
            <li>
              <Link to="/catalog" onClick={() => handleNavClick('/catalog', true)}>
                Satellite Catalogue
              </Link>
            </li>
            <li>
              <Link to="/events" onClick={() => handleNavClick('/events', true)}>
                Maneuvers
              </Link>
            </li>
            <li>
              <Link to="/science" onClick={() => handleNavClick('/science', true)}>
                Methodology
              </Link>
            </li>
            <li>
              <Link to="/workspace/fleet" onClick={() => handleNavClick('/workspace/fleet', true)}>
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
