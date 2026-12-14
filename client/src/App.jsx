import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { HunterProvider } from './context/HunterContext.jsx';
import { SettingsProvider, useSettings } from './context/SettingsContext.jsx';
import { SyncProvider } from './context/SyncContext.jsx';

const AiMentorPage = lazy(() => import('./pages/AiMentorPage.jsx').then((m) => ({ default: m.AiMentorPage })));
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage.jsx').then((m) => ({ default: m.AnalyticsPage })));
const AuthPage = lazy(() => import('./pages/AuthPage.jsx').then((m) => ({ default: m.AuthPage })));
const CampaignsPage = lazy(() => import('./pages/CampaignsPage.jsx').then((m) => ({ default: m.CampaignsPage })));
const DesignAssetsPage = lazy(() => import('./pages/DesignAssetsPage.jsx').then((m) => ({ default: m.DesignAssetsPage })));
const DungeonsPage = lazy(() => import('./pages/DungeonsPage.jsx').then((m) => ({ default: m.DungeonsPage })));
const HeadquartersPage = lazy(() => import('./pages/HeadquartersPage.jsx').then((m) => ({ default: m.HeadquartersPage })));
const InventoryPage = lazy(() => import('./pages/InventoryPage.jsx').then((m) => ({ default: m.InventoryPage })));
const StorePage = lazy(() => import('./pages/StorePage.jsx').then((m) => ({ default: m.StorePage })));
const JapaneseStudyPage = lazy(() => import('./pages/JapaneseStudyPage.jsx').then((m) => ({ default: m.JapaneseStudyPage })));
const OpeningPage = lazy(() => import('./pages/OpeningPage.jsx').then((m) => ({ default: m.OpeningPage })));
const ProfilePage = lazy(() => import('./pages/ProfilePage.jsx').then((m) => ({ default: m.ProfilePage })));
const ProgressionGalleryPage = lazy(() => import('./pages/ProgressionGalleryPage.jsx').then((m) => ({ default: m.ProgressionGalleryPage })));
const QuestBoardPage = lazy(() => import('./pages/QuestBoardPage.jsx').then((m) => ({ default: m.QuestBoardPage })));
const RemindersPage = lazy(() => import('./pages/RemindersPage.jsx').then((m) => ({ default: m.RemindersPage })));
const SettingsPage = lazy(() => import('./pages/SettingsPage.jsx').then((m) => ({ default: m.SettingsPage })));
const WorldMapPage = lazy(() => import('./pages/WorldMapPage.jsx').then((m) => ({ default: m.WorldMapPage })));

function RouteLoading() {
  return <div className="route-loading" role="status">Opening Soul Society…</div>;
}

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
    <Suspense fallback={<RouteLoading />}>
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
        <Route path="/store" element={<StorePage />} />
        <Route path="/japanese" element={<JapaneseStudyPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/mentor" element={<AiMentorPage />} />
        <Route path="/assets" element={<DesignAssetsPage />} />
        <Route path="/reminders" element={<RemindersPage />} />
        <Route path="/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SettingsProvider>
          <SyncProvider>
            <HunterProvider>
              <Suspense fallback={<RouteLoading />}><Routes>
                <Route path="/auth" element={<AuthPage />} />
                <Route path="/*" element={<ProtectedRoutes />} />
              </Routes></Suspense>
            </HunterProvider>
          </SyncProvider>
        </SettingsProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
