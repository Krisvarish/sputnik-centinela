import React, { useState } from 'react';
import { Menu, PanelRightClose, PanelRightOpen } from 'lucide-react';
import { CollapsibleSidebar } from './CollapsibleSidebar';
import './WorkspaceShell.css';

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
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  return (
    <div className="workspace-container">
      {/* Collapsible Left Sidebar */}
      <CollapsibleSidebar
        isCollapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed(!sidebarCollapsed)}
        mobileOpen={mobileSidebarOpen}
        onMobileClose={() => setMobileSidebarOpen(false)}
      />

      {/* Main Workspace Column */}
      <div className="workspace-canvas-column">
        {/* Workspace Utility Header */}
        <header className="workspace-topbar">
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
        <main className="workspace-main-content" role="main">
          {children}
        </main>
      </div>

      {/* Optional Right Context Inspector */}
      {inspectorOpen && inspectorContent}
    </div>
  );
};
