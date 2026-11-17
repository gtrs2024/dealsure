import React from 'react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Card } from '../components/Card';
import { Briefcase } from 'lucide-react';
import { useCampaigns, Campaign } from '../contexts/CampaignContext';
import { StatusBadge } from '../components/StatusBadge';
import { useNavigate } from 'react-router-dom';

export function Campaigns({ role }: { role: 'creator' | 'brand' }) {
  const { campaigns } = useCampaigns();
  const navigate = useNavigate();

  const userCampaigns = role === 'creator'
    ? campaigns.filter((c) => c.status !== 'waiting')
    : campaigns;

  return (
    <DashboardLayout role={role}>
      <div className="mx-auto max-w-5xl space-y-8">
        <header>
          <h2 className="text-3xl font-bold tracking-tight text-black">Active Campaigns</h2>
          <p className="text-gray-500 mt-1">View and manage your ongoing collaborations.</p>
        </header>

        {userCampaigns.length === 0 ? (
          <Card className="flex min-h-[400px] flex-col items-center justify-center text-center">
            <div className="rounded-full bg-gray-100 p-4 mb-4">
              <Briefcase className="h-8 w-8 text-gray-400" />
            </div>
            <h3 className="text-lg font-semibold text-black">No active campaigns yet</h3>
            <p className="mt-2 text-sm text-gray-500 max-w-sm">
              {role === 'creator' 
                ? "You don't have any active campaigns at the moment. Join a new campaign to get started."
                : "You don't have any active campaigns at the moment. Create a new campaign to get started."}
            </p>
          </Card>
        ) : (
          <div className="grid gap-4">
            {userCampaigns.map((campaign) => (
              <Card 
                key={campaign.id} 
                className="flex items-center justify-between p-6 cursor-pointer hover:border-gray-300 transition-colors"
                onClick={() => navigate(`/${role}/campaigns/${campaign.id}`)}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-3">
                    <h3 className="text-lg font-semibold text-black">{campaign.name}</h3>
                    <StatusBadge status={campaign.status} />
                  </div>
                  <p className="text-sm text-gray-500">
                    ID: {campaign.id} &bull; Deadline: {campaign.deadline}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium text-gray-900">
                    {campaign.platforms.join(', ')}
                  </p>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
