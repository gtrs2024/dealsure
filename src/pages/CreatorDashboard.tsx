import React from 'react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { Plus, LayoutDashboard } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCampaigns } from '../contexts/CampaignContext';

export function CreatorDashboard() {
  const navigate = useNavigate();
  const { campaigns } = useCampaigns();

  const activeCampaigns = campaigns.filter(c => c.status !== 'waiting' && c.status !== 'completed' && c.status !== 'declined').length;
  const pendingDeliverables = campaigns.filter(c => c.status === 'in_progress').length;

  return (
    <DashboardLayout role="creator">
      <div className="mx-auto max-w-5xl space-y-8">
        <header>
          <h2 className="text-3xl font-bold tracking-tight text-black">Dashboard</h2>
          <p className="text-gray-500 mt-1">Welcome back. Here's what's happening with your account.</p>
        </header>

        <div className="grid gap-6 md:grid-cols-3">
          <Card className="flex flex-col gap-2">
            <span className="text-sm font-medium text-gray-500">Active Campaigns</span>
            <span className="text-3xl font-bold text-black">{activeCampaigns}</span>
          </Card>
          <Card className="flex flex-col gap-2">
            <span className="text-sm font-medium text-gray-500">Pending Deliverables</span>
            <span className="text-3xl font-bold text-black">{pendingDeliverables}</span>
          </Card>
          <Card className="flex flex-col gap-2">
            <span className="text-sm font-medium text-gray-500">Total Earned</span>
            <span className="text-3xl font-bold text-black">$0.00</span>
          </Card>
        </div>
      </div>

      <Button 
        size="lg" 
        className="fixed bottom-8 right-8 shadow-lg shadow-black/10"
        onClick={() => navigate('/creator/campaigns/join')}
      >
        <Plus className="mr-2 h-5 w-5" />
        Join New Campaign
      </Button>
    </DashboardLayout>
  );
}
