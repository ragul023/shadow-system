import React, { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { HunterProvider } from './context/HunterContext.jsx';
import { SettingsProvider, useSettings } from './context/SettingsContext.jsx';
import { SyncProvider } from './context/SyncContext.jsx';

import { AiMentorPage } from './pages/AiMentorPage.jsx';
import { AnalyticsPage } from './pages/AnalyticsPage.jsx';
import { AuthPage } from './pages/AuthPage.jsx';
import { CampaignsPage } from './pages/CampaignsPage.jsx';
import { DesignAssetsPage } from './pages/DesignAssetsPage.jsx';
import { DungeonsPage } from './pages/DungeonsPage.jsx';
import { HeadquartersPage } from './pages/HeadquartersPage.jsx';
import { InventoryPage } from './pages/InventoryPage.jsx';
import { OpeningPage } from './pages/OpeningPage.jsx';
import { ProfilePage } from './pages/ProfilePage.jsx';
import { ProgressionGalleryPage } from './pages/ProgressionGalleryPage.jsx';
import { QuestBoardPage } from './pages/QuestBoardPage.jsx';
import { RemindersPage } from './pages/RemindersPage.jsx';
import { SettingsPage } from './pages/SettingsPage.jsx';
import { WorldMapPage } from './pages/WorldMapPage.jsx';

function ProtectedRoutes() {
  const { user, loading } = useAuth();
  const { loadSettings } = useSettings();

  useEffect(() => {
    if (user) {
      loadSettings();
    }
  }, [user, loadSettings]);

  if (loading) {
    return (
      <div
        style={{
          minHeight: '100vh',
          display: 'grid',
          placeItems: 'center',
          background: 'var(--bg-primary)',
          color: 'var(--holo-blue)',
          fontFamily: 'var(--font-mono)',
        }}
      >
        [SYNCHRONIZING SHADOW SYSTEM...]
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  return (
    <Routes>
      <Route path="/opening" element={<OpeningPage />} />
      <Route element={<AppShell />}>
        <Route path="/" element={<HeadquartersPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/gallery" element={<ProgressionGalleryPage />} />
        <Route path="/quests" element={<QuestBoardPage />} />
        <Route path="/campaigns" element={<CampaignsPage />} />
        <Route path="/world" element={<WorldMapPage />} />
        <Route path="/dungeons" element={<DungeonsPage />} />
        <Route path="/inventory" element={<InventoryPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/mentor" element={<AiMentorPage />} />
        <Route path="/assets" element={<DesignAssetsPage />} />
        <Route path="/reminders" element={<RemindersPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SettingsProvider>
          <SyncProvider>
            <HunterProvider>
              <Routes>
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/*" element={<ProtectedRoutes />} />
              </Routes>
            </HunterProvider>
          </SyncProvider>
        </SettingsProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
