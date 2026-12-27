import { Navigate, useParams, useNavigate } from 'react-router-dom';
import { useCampaigns } from '../contexts/CampaignContext';
import { DashboardLayout } from '../components/DashboardLayout';
import { CampaignDashboard } from '../components/CampaignDashboard';
import { SignContract } from '../components/SignContract';
import { Button } from '../components/Button';
import { PageHeader } from '../components/PageHeader';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { nextMoves } from '../../shared/campaignRules';
import type { UserRole } from '../../shared/types';

/** One campaign, or the page where a side signs its contract. */
export function CampaignDetails({ role, isSigning }: { role: UserRole; isSigning?: boolean }) {
  const { id } = useParams<{ id: string }>();
  const { campaigns, isLoading, error } = useCampaigns();
  const navigate = useNavigate();

  const campaign = campaigns.find((c) => c.id === id);

  if (!campaign && isLoading) {
    return (
      <DashboardLayout role={role}>
        <Loader2 className="mx-auto mt-24 h-6 w-6 animate-spin text-quiet" />
      </DashboardLayout>
    );
  }

  if (!campaign) {
    return (
      <DashboardLayout role={role}>
        <div className="mx-auto max-w-5xl space-y-8">
          <PageHeader title="Campaign not found" text={error || 'Check the link, or open it from your list of campaigns.'} />
          <Button onClick={() => navigate(`/${role}/campaigns`)}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Campaigns
          </Button>
        </div>
      </DashboardLayout>
    );
  }

  if (isSigning && role !== 'reviewer') {
    // Nothing to sign yet, or already signed.
    if (campaign.status !== 'signing' || !nextMoves(campaign).includes(role)) return <Navigate to={`/${role}/campaigns/${campaign.id}`} replace />;
    return (
      <DashboardLayout role={role}>
        <div className="mx-auto max-w-7xl space-y-4">
          <Button variant="ghost" size="sm" onClick={() => navigate(`/${role}/campaigns/${campaign.id}`)} className="-ml-4 text-quiet">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Campaign
          </Button>
          <SignContract campaign={campaign} role={role} />
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role={role}>
      <div className="mx-auto max-w-5xl space-y-4">
        <Button variant="ghost" size="sm" onClick={() => navigate(`/${role}/campaigns`)} className="-ml-4 text-quiet">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Campaigns
        </Button>
        <CampaignDashboard key={campaign.id} campaign={campaign} role={role} />
      </div>
    </DashboardLayout>
  );
}
