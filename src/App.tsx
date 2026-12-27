import type { ReactNode } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useParams } from 'react-router-dom';
import { Opening } from './components/Opening';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { CampaignProvider } from './contexts/CampaignContext';
import { AccountDetails } from './pages/AccountDetails';
import { BrandCreateCampaign } from './pages/BrandCreateCampaign';
import { BrandDashboard } from './pages/BrandDashboard';
import { BrandProfile } from './pages/BrandProfile';
import { CampaignDetails } from './pages/CampaignDetails';
import { Campaigns } from './pages/Campaigns';
import { CreatorDashboard } from './pages/CreatorDashboard';
import { CreatorJoinCampaign } from './pages/CreatorJoinCampaign';
import { CreatorProfile } from './pages/CreatorProfile';
import { Landing } from './pages/Landing';
import { Settings } from './pages/Settings';
import type { UserRole } from '../shared/types';

/** Shows the login page, then sends each user to their portal. An invite link takes a creator straight to that campaign, and the button in an email takes either side to their deal. */
function Entry() {
  const { user } = useAuth();
  const { code, dealId } = useParams();
  if (!user) return <Landing />;
  if (code && user.role === 'creator') return <Navigate to={`/creator/campaigns/join?code=${encodeURIComponent(code)}`} replace />;
  if (dealId) return <Navigate to={`/${user.role}/campaigns/${encodeURIComponent(dealId)}`} replace />;
  return <Navigate to={`/${user.role}`} replace />;
}

/** Everyone fills in their details before using the app. The address stays the same, so an invite link still opens afterwards. */
function DetailsFirst({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (user && user.role !== 'reviewer' && !user.hasDetails) return <AccountDetails role={user.role} />;
  return children;
}

function ProtectedRoute({ role }: { role: UserRole }) {
  const { user } = useAuth();
  if (!user || user.role !== role) {
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
}

export default function App() {
  return (
    <AuthProvider>
      <CampaignProvider>
        <BrowserRouter>
          <Opening>
            <DetailsFirst>
              <Routes>
                <Route path="/" element={<Entry />} />
                <Route path="/join/:code" element={<Entry />} />
                <Route path="/deal/:dealId" element={<Entry />} />

                {/* Creator Routes */}
                <Route element={<ProtectedRoute role="creator" />}>
                  <Route path="/creator" element={<CreatorDashboard />} />
                  <Route path="/creator/campaigns" element={<Campaigns role="creator" />} />
                  <Route path="/creator/campaigns/join" element={<CreatorJoinCampaign />} />
                  <Route path="/creator/campaigns/:id" element={<CampaignDetails role="creator" />} />
                  <Route path="/creator/campaigns/:id/sign" element={<CampaignDetails role="creator" isSigning />} />
                  <Route path="/creator/profile" element={<CreatorProfile />} />
                  <Route path="/creator/settings" element={<Settings role="creator" />} />
                </Route>

                {/* Brand Routes */}
                <Route element={<ProtectedRoute role="brand" />}>
                  <Route path="/brand" element={<BrandDashboard />} />
                  <Route path="/brand/campaigns" element={<Campaigns role="brand" />} />
                  <Route path="/brand/campaigns/new" element={<BrandCreateCampaign />} />
                  <Route path="/brand/campaigns/:id" element={<CampaignDetails role="brand" />} />
                  <Route path="/brand/campaigns/:id/sign" element={<CampaignDetails role="brand" isSigning />} />
                  <Route path="/brand/profile" element={<BrandProfile />} />
                  <Route path="/brand/settings" element={<Settings role="brand" />} />
                </Route>

                {/* DealSure's own reviewer */}
                <Route element={<ProtectedRoute role="reviewer" />}>
                  <Route path="/reviewer" element={<Navigate to="/reviewer/campaigns" replace />} />
                  <Route path="/reviewer/campaigns" element={<Campaigns role="reviewer" />} />
                  <Route path="/reviewer/campaigns/:id" element={<CampaignDetails role="reviewer" />} />
                </Route>

                {/* Catch all route */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </DetailsFirst>
          </Opening>
        </BrowserRouter>
      </CampaignProvider>
    </AuthProvider>
  );
}

