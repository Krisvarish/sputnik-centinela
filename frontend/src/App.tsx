import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { FleetProvider } from './context/FleetContext';
import { ScrollManager } from './components/ScrollManager';
import { BoundaryPressure } from './components/BoundaryPressure';

// Public Pages
import { HomePage } from './pages/HomePage';
import { CatalogPage } from './pages/CatalogPage';
import { SatelliteProfilePage } from './pages/SatelliteProfilePage';
import { EventsPage } from './pages/EventsPage';
import { SciencePage } from './pages/SciencePage';

// Auth Pages
import { SignInPage } from './pages/SignInPage';
import { SignUpPage } from './pages/SignUpPage';
import { AuthCallbackPage } from './pages/AuthCallbackPage';

// Workspace Pages
import { MissionOverviewPage } from './pages/workspace/MissionOverviewPage';
import { MyFleetPage } from './pages/workspace/MyFleetPage';
import { MySpacecraftPage } from './pages/workspace/MySpacecraftPage';
import { MyEventsPage } from './pages/workspace/MyEventsPage';
import { DataOperationsPage } from './pages/workspace/DataOperationsPage';
import { WorkspaceSettingsPage } from './pages/workspace/WorkspaceSettingsPage';

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <FleetProvider>
        <BrowserRouter>
          <ScrollManager />
          <BoundaryPressure />
          <Routes>
            {/* Public Entry & Aliases */}
            <Route path="/" element={<HomePage />} />
            <Route path="/overview" element={<HomePage />} />
            <Route path="/observatory" element={<HomePage />} />
            <Route path="/discovery" element={<HomePage />} />

            {/* Catalog & Explorer */}
            <Route path="/catalog" element={<CatalogPage />} />
            <Route path="/explorer" element={<CatalogPage />} />
            <Route path="/laboratory" element={<CatalogPage />} />

            {/* Satellite Profile Dossier */}
            <Route path="/satellite/:id" element={<SatelliteProfilePage />} />

            {/* Maneuvers & Events */}
            <Route path="/events" element={<EventsPage />} />
            <Route path="/maneuvers" element={<EventsPage />} />

            {/* Science & Monograph */}
            <Route path="/science" element={<SciencePage />} />
            <Route path="/monograph" element={<SciencePage />} />

            {/* Direct Fleet Link (Alias to MyFleet) */}
            <Route path="/fleet" element={<MyFleetPage />} />

            {/* Authentication */}
            <Route path="/signin" element={<SignInPage />} />
            <Route path="/signup" element={<SignUpPage />} />
            <Route path="/auth/callback" element={<AuthCallbackPage />} />

            {/* Mission Workspace */}
            <Route path="/workspace" element={<Navigate to="/workspace/overview" replace />} />
            <Route path="/workspace/overview" element={<MissionOverviewPage />} />
            <Route path="/workspace/fleet" element={<MyFleetPage />} />
            <Route path="/workspace/spacecraft" element={<MySpacecraftPage />} />
            <Route path="/workspace/events" element={<MyEventsPage />} />
            <Route path="/workspace/operations" element={<DataOperationsPage />} />
            <Route path="/workspace/settings" element={<WorkspaceSettingsPage />} />

            {/* Catch-all fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </FleetProvider>
    </AuthProvider>
  );
};
