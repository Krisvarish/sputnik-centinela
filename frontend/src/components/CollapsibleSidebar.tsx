import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Satellite,
  Compass,
  Activity,
  UploadCloud,
  Settings,
  ChevronLeft,
  ChevronRight,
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
  const { user, signOut } = useAuth();
  const { count: fleetCount } = useFleet();
  const navigate = useNavigate();

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <>
      {/* Mobile Backdrop */}
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onMobileClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={`workspace-sidebar ${isCollapsed ? 'collapsed' : 'expanded'} ${mobileOpen ? 'mobile-open' : ''}`}
        aria-label="Mission Workspace Navigation"
      >
        <div className="sidebar-top">
          <div className="sidebar-brand">
            {!isCollapsed ? (
              <BrandWordmark tagline={false} />
            ) : (
              <span className="sidebar-brand-collapsed font-editorial">SC</span>
            )}
          </div>

          <button
            className="sidebar-toggle-btn"
            onClick={onToggle}
            aria-label={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar to Icon Rail'}
            title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {isCollapsed ? <ChevronRight size={18} /> : <ChevronLeft size={18} />}
          </button>
        </div>

        <nav className="sidebar-nav">
          <ul className="sidebar-menu">
            <li>
              <NavLink
                to="/workspace/overview"
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                onClick={onMobileClose}
                title={isCollapsed ? 'Mission Overview' : undefined}
              >
                <LayoutDashboard size={18} className="sidebar-icon" />
                {!isCollapsed && <span className="sidebar-label">Overview</span>}
              </NavLink>
            </li>

            <li>
              <NavLink
                to="/workspace/fleet"
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                onClick={onMobileClose}
                title={isCollapsed ? `My Fleet (${fleetCount})` : undefined}
              >
                <Satellite size={18} className="sidebar-icon" />
                {!isCollapsed && (
                  <span className="sidebar-label-group">
                    <span className="sidebar-label">My Fleet</span>
                    <span className="sidebar-pill mono">{fleetCount}</span>
                  </span>
                )}
              </NavLink>
            </li>

            <li>
              <NavLink
                to="/workspace/spacecraft"
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                onClick={onMobileClose}
                title={isCollapsed ? 'Private Spacecraft' : undefined}
              >
                <Compass size={18} className="sidebar-icon" />
                {!isCollapsed && <span className="sidebar-label">Spacecraft</span>}
              </NavLink>
            </li>

            <li>
              <NavLink
                to="/workspace/events"
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                onClick={onMobileClose}
                title={isCollapsed ? 'My Events' : undefined}
              >
                <Activity size={18} className="sidebar-icon" />
                {!isCollapsed && <span className="sidebar-label">Events &amp; Burns</span>}
              </NavLink>
            </li>

            <li>
              <NavLink
                to="/workspace/operations"
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                onClick={onMobileClose}
                title={isCollapsed ? 'Data Operations' : undefined}
              >
                <UploadCloud size={18} className="sidebar-icon" />
                {!isCollapsed && <span className="sidebar-label">Data Operations</span>}
              </NavLink>
            </li>

            <li>
              <NavLink
                to="/workspace/settings"
                className={({ isActive }) => `sidebar-link ${isActive ? 'active' : ''}`}
                onClick={onMobileClose}
                title={isCollapsed ? 'Workspace Settings' : undefined}
              >
                <Settings size={18} className="sidebar-icon" />
                {!isCollapsed && <span className="sidebar-label">Settings</span>}
              </NavLink>
            </li>
          </ul>
        </nav>

        <div className="sidebar-bottom">
          <NavLink
            to="/catalog"
            className="sidebar-link secondary-link"
            title={isCollapsed ? 'Public Catalog' : undefined}
          >
            <ExternalLink size={16} className="sidebar-icon" />
            {!isCollapsed && <span className="sidebar-label">Public Catalog</span>}
          </NavLink>

          <div className="sidebar-user-section">
            {!isCollapsed && user && (
              <div className="sidebar-user-info">
                <span className="sidebar-user-email mono">{user.email}</span>
                <span className="sidebar-user-role mono">OPERATOR</span>
              </div>
            )}
            <button
              className="sidebar-signout-btn"
              onClick={handleSignOut}
              title="Sign Out"
              aria-label="Sign Out"
            >
              <LogOut size={16} />
              {!isCollapsed && <span>Sign Out</span>}
            </button>
          </div>
        </div>
      </aside>
    </>
  );
};
