/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { Landing } from './pages/Landing';
import { CreatorDashboard } from './pages/CreatorDashboard';
import { BrandDashboard } from './pages/BrandDashboard';
import { CreatorProfile } from './pages/CreatorProfile';
import { BrandProfile } from './pages/BrandProfile';
import { Campaigns } from './pages/Campaigns';
import { Settings } from './pages/Settings';
import { BrandCreateCampaign } from './pages/BrandCreateCampaign';
import { CreatorJoinCampaign } from './pages/CreatorJoinCampaign';
import { CampaignDetails } from './pages/CampaignDetails';
import { CampaignProvider } from './contexts/CampaignContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { Loader2 } from 'lucide-react';

function LoadingScreen() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-white">
      <h1 className="mb-4 text-4xl font-bold tracking-widest text-black">DEALSURE</h1>
      <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
    </div>
  );
}

function ProtectedRoute({ role }: { role: 'creator' | 'brand' }) {
  const { user, isLoading } = useAuth();
  if (isLoading) return <LoadingScreen />;
  if (!user || user.role !== role) {
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
}

export default function App() {
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Simulate initial loading screen
    const timer = setTimeout(() => {
      setIsLoading(false);
    }, 1500);
    return () => clearTimeout(timer);
  }, []);

  if (isLoading) {
    return <LoadingScreen />;
  }

  return (
    <AuthProvider>
      <CampaignProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Landing />} />
            
            {/* Creator Routes */}
            <Route element={<ProtectedRoute role="creator" />}>
              <Route path="/creator" element={<CreatorDashboard />} />
              <Route path="/creator/campaigns" element={<Campaigns role="creator" />} />
              <Route path="/creator/campaigns/join" element={<CreatorJoinCampaign />} />
              <Route path="/creator/campaigns/:id" element={<CampaignDetails role="creator" />} />
              <Route path="/creator/profile" element={<CreatorProfile />} />
              <Route path="/creator/settings" element={<Settings role="creator" />} />
            </Route>
            
            {/* Brand Routes */}
            <Route element={<ProtectedRoute role="brand" />}>
              <Route path="/brand" element={<BrandDashboard />} />
              <Route path="/brand/campaigns" element={<Campaigns role="brand" />} />
              <Route path="/brand/campaigns/new" element={<BrandCreateCampaign />} />
              <Route path="/brand/campaigns/:id" element={<CampaignDetails role="brand" />} />
              <Route path="/brand/profile" element={<BrandProfile />} />
              <Route path="/brand/settings" element={<Settings role="brand" />} />
            </Route>
            
            {/* Catch all route */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </CampaignProvider>
    </AuthProvider>
  );
}

