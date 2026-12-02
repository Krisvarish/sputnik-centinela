import React, { useState, useRef, useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Satellite,
  Compass,
  Activity,
  UploadCloud,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
  LogIn,
  LogOut,
  ExternalLink,
} from 'lucide-react';
import { BrandWordmark } from './BrandWordmark';
import { useAuth } from '../context/AuthContext';
import { useFleet } from '../context/FleetContext';
import './CollapsibleSidebar.css';

interface CollapsibleSidebarProps {
  isCollapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
}

export const CollapsibleSidebar: React.FC<CollapsibleSidebarProps> = ({
  isCollapsed,
  onToggle,
  mobileOpen,
  onMobileClose,
}) => {
  const { user, profile, displayName, signOut } = useAuth();
  const { count: fleetCount } = useFleet();
  const navigate = useNavigate();

  const operatorLabel =
    displayName?.trim() ||
    profile?.display_name?.trim() ||
    (typeof user?.user_metadata?.display_name === 'string'
      ? user.user_metadata.display_name.trim()
      : '') ||
    user?.email ||
    '';

  // Gmail-style hover expand when pinned collapsed on desktop
  const [hoverExpanded, setHoverExpanded] = useState(false);
  const suppressHoverUntilLeaveRef = useRef(false);
  const hoverTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current !== null) {
        window.clearTimeout(hoverTimerRef.current);
      }
    };
  }, []);

  const clearHoverTimer = () => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  const handleMouseEnter = () => {
    if (!isCollapsed || mobileOpen || suppressHoverUntilLeaveRef.current) return;
    if (typeof window !== 'undefined' && window.innerWidth <= 768) return;
    clearHoverTimer();
    hoverTimerRef.current = window.setTimeout(() => {
      setHoverExpanded(true);
    }, 25);
  };

  const handleMouseLeave = () => {
    clearHoverTimer();
    suppressHoverUntilLeaveRef.current = false;
    setHoverExpanded(false);
  };

  const handlePinToggle = () => {
    clearHoverTimer();
    if (!isCollapsed) {
      // Collapsing while cursor is over the button: prevent immediate hover re-open until mouse leaves
      suppressHoverUntilLeaveRef.current = true;
      setHoverExpanded(false);
    } else {
      // Expanding/pinning open
      suppressHoverUntilLeaveRef.current = false;
      setHoverExpanded(false);
    }
    onToggle();
  };

  const handleNavClick = () => {
    onMobileClose();
    if (isCollapsed) {
      clearHoverTimer();
      setHoverExpanded(false);
    }
  };

  const handleAuthAction = async () => {
    onMobileClose();
    if (user) {
      await signOut();
      navigate('/');
    } else {
      navigate('/signin');
    }
  };

  const showFullContent = !isCollapsed || hoverExpanded || mobileOpen;
  const sidebarStateClass = !isCollapsed
    ? 'expanded'
    : hoverExpanded
    ? 'hover-expanded'
    : 'collapsed';

  return (
    <div className={`workspace-sidebar-slot ${isCollapsed ? 'is-collapsed' : 'is-expanded'}`}>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onMobileClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`workspace-sidebar ${sidebarStateClass} ${mobileOpen ? 'mobile-open' : ''}`}
        aria-label="Mission Workspace Navigation"
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
      >
        <div className="sidebar-top">
          <div
            className={`sidebar-brand ${showFullContent ? 'visible' : 'hidden'}`}
            aria-hidden={!showFullContent}
          >
            <BrandWordmark tagline={false} />
          </div>

          <button
            type="button"
            className="sidebar-toggle-btn"
            onClick={handlePinToggle}
            aria-label={isCollapsed ? 'Pin Sidebar Open' : 'Collapse Sidebar to Icon Rail'}
            title={isCollapsed ? 'Pin sidebar open' : 'Collapse sidebar'}
          >
            {isCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
          </button>
        </div>

        <nav className="sidebar-nav">
          <ul className="sidebar-menu">
            <li>
              <NavLink
                to="/workspace/overview"
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                onClick={handleNavClick}
                title={!showFullContent ? 'Mission Overview' : undefined}
              >
                <span className="sidebar-icon-box" aria-hidden="true">
                  <LayoutDashboard size={18} className="sidebar-icon" />
                </span>
                <span
                  className={`sidebar-label-wrap ${showFullContent ? 'visible' : 'hidden'}`}
                  aria-hidden={!showFullContent}
                >
                  <span className="sidebar-label">Overview</span>
                </span>
              </NavLink>
            </li>

            <li>
              <NavLink
                to="/workspace/fleet"
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                onClick={handleNavClick}
                title={!showFullContent ? `My Fleet (${fleetCount})` : undefined}
              >
                <span className="sidebar-icon-box" aria-hidden="true">
                  <Satellite size={18} className="sidebar-icon" />
                </span>
                <span
                  className={`sidebar-label-wrap ${showFullContent ? 'visible' : 'hidden'}`}
                  aria-hidden={!showFullContent}
                >
                  <span className="sidebar-label">My Fleet</span>
                  <span className="sidebar-pill mono">{fleetCount}</span>
                </span>
              </NavLink>
            </li>

            <li>
              <NavLink
                to="/workspace/spacecraft"
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                onClick={handleNavClick}
                title={!showFullContent ? 'Private Spacecraft' : undefined}
              >
                <span className="sidebar-icon-box" aria-hidden="true">
                  <Compass size={18} className="sidebar-icon" />
                </span>
                <span
                  className={`sidebar-label-wrap ${showFullContent ? 'visible' : 'hidden'}`}
                  aria-hidden={!showFullContent}
                >
                  <span className="sidebar-label">Spacecraft</span>
                </span>
              </NavLink>
            </li>

            <li>
              <NavLink
                to="/workspace/events"
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                onClick={handleNavClick}
                title={!showFullContent ? 'My Events' : undefined}
              >
                <span className="sidebar-icon-box" aria-hidden="true">
                  <Activity size={18} className="sidebar-icon" />
                </span>
                <span
                  className={`sidebar-label-wrap ${showFullContent ? 'visible' : 'hidden'}`}
                  aria-hidden={!showFullContent}
                >
                  <span className="sidebar-label">Events &amp; Burns</span>
                </span>
              </NavLink>
            </li>

            <li>
              <NavLink
                to="/workspace/operations"
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                onClick={handleNavClick}
                title={!showFullContent ? 'Data Operations' : undefined}
              >
                <span className="sidebar-icon-box" aria-hidden="true">
                  <UploadCloud size={18} className="sidebar-icon" />
                </span>
                <span
                  className={`sidebar-label-wrap ${showFullContent ? 'visible' : 'hidden'}`}
                  aria-hidden={!showFullContent}
                >
                  <span className="sidebar-label">Data Operations</span>
                </span>
              </NavLink>
            </li>

            <li>
              <NavLink
                to="/workspace/settings"
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                onClick={handleNavClick}
                title={!showFullContent ? 'Workspace Settings' : undefined}
              >
                <span className="sidebar-icon-box" aria-hidden="true">
                  <Settings size={18} className="sidebar-icon" />
                </span>
                <span
                  className={`sidebar-label-wrap ${showFullContent ? 'visible' : 'hidden'}`}
                  aria-hidden={!showFullContent}
                >
                  <span className="sidebar-label">Settings</span>
                </span>
              </NavLink>
            </li>
          </ul>
        </nav>

        <div className="sidebar-bottom">
          <NavLink
            to="/catalog"
            className="sidebar-link secondary-link"
            onClick={handleNavClick}
            title={!showFullContent ? 'Public Catalog' : undefined}
          >
            <span className="sidebar-icon-box" aria-hidden="true">
              <ExternalLink size={16} className="sidebar-icon" />
            </span>
            <span
              className={`sidebar-label-wrap ${showFullContent ? 'visible' : 'hidden'}`}
              aria-hidden={!showFullContent}
            >
              <span className="sidebar-label">Public Catalog</span>
            </span>
          </NavLink>

          <div className="sidebar-user-section">
            {user && (
              <div
                className={`sidebar-user-info ${showFullContent ? 'visible' : 'hidden'}`}
                aria-hidden={!showFullContent}
              >
                <span className="sidebar-user-email mono">{operatorLabel}</span>
                <span className="sidebar-user-role mono">OPERATOR</span>
              </div>
            )}
            <button
              type="button"
              className="sidebar-signout-btn"
              onClick={handleAuthAction}
              title={user ? 'Sign Out' : 'Sign In'}
              aria-label={user ? 'Sign Out' : 'Sign In'}
            >
              <span className="sidebar-icon-box" aria-hidden="true">
                {user ? <LogOut size={16} /> : <LogIn size={16} />}
              </span>
              <span
                className={`sidebar-label-wrap ${showFullContent ? 'visible' : 'hidden'}`}
                aria-hidden={!showFullContent}
              >
                <span>{user ? 'Sign Out' : 'Sign In'}</span>
              </span>
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
};
