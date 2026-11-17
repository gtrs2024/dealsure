import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useCampaigns } from '../contexts/CampaignContext';
import { DashboardLayout } from '../components/DashboardLayout';
import { CampaignDashboard } from '../components/CampaignDashboard';
import { Button } from '../components/Button';
import { ArrowLeft } from 'lucide-react';

export function CampaignDetails({ role }: { role: 'creator' | 'brand' }) {
  const { id } = useParams<{ id: string }>();
  const { getCampaign } = useCampaigns();
  const navigate = useNavigate();

  const campaign = id ? getCampaign(id) : undefined;

  if (!campaign) {
    return (
      <DashboardLayout role={role}>
        <div className="mx-auto max-w-5xl space-y-8">
          <header>
            <h2 className="text-3xl font-bold tracking-tight text-black">Campaign Not Found</h2>
            <p className="text-gray-500 mt-1">The campaign you are looking for does not exist.</p>
          </header>
          <Button onClick={() => navigate(`/${role}/campaigns`)}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Campaigns
          </Button>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role={role}>
      <div className="mx-auto max-w-5xl space-y-6">
        <Button variant="ghost" onClick={() => navigate(`/${role}/campaigns`)} className="-ml-4 text-gray-500">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Campaigns
        </Button>
        <CampaignDashboard campaign={campaign} role={role} />
      </div>
    </DashboardLayout>
  );
}
