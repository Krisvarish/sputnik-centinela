import React, { useState, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { Menu } from 'lucide-react';
import { CollapsibleSidebar } from './CollapsibleSidebar';
import './WorkspaceShell.css';

const SIDEBAR_COLLAPSED_STORAGE_KEY = 'sputnik_workspace_sidebar_collapsed';

function readPersistedSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

interface WorkspaceShellProps {
  children: React.ReactNode;
  inspectorContent?: React.ReactNode;
  inspectorOpen?: boolean;
  onInspectorClose?: () => void;
  title?: string;
  actions?: React.ReactNode;
}

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  children,
  inspectorContent,
  inspectorOpen = false,
  onInspectorClose,
  title = 'Mission Workspace',
  actions,
}) => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(readPersistedSidebarCollapsed);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, String(sidebarCollapsed));
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }, [sidebarCollapsed]);

  const handleCanvasScroll = () => {
    if (!canvasRef.current) return;
    setIsScrolled(canvasRef.current.scrollTop > 12);
  };

  const handleToggleSidebar = () => {
    setSidebarCollapsed((prev) => !prev);
  };

  return (
    <div className="workspace-container">
      {/* Collapsible Left Sidebar */}
      <CollapsibleSidebar
        isCollapsed={sidebarCollapsed}
        onToggle={handleToggleSidebar}
        mobileOpen={mobileSidebarOpen}
        onMobileClose={() => setMobileSidebarOpen(false)}
      />

      {/* Main Workspace Column */}
      <div
        ref={canvasRef}
        className="workspace-canvas-column"
        onScroll={handleCanvasScroll}
      >
        {/* Workspace Utility Header */}
        <header className={`workspace-topbar ${isScrolled ? 'is-scrolled' : ''}`}>
          <div className="topbar-left">
            <button
              className="topbar-mobile-menu-btn"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open Workspace Navigation"
            >
              <Menu size={20} />
            </button>
            <h1 className="workspace-title font-editorial">{title}</h1>
          </div>

          <div className="topbar-right">
            {actions}
          </div>
        </header>

        {/* Central Analytical Canvas */}
        <main key={pathname} className="workspace-main-content section-panel-enter" role="main">
          {children}
        </main>
      </div>

      {/* Optional Right Context Inspector */}
      {inspectorOpen && inspectorContent}
    </div>
  );
};
