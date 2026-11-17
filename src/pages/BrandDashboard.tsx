import React from 'react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useCampaigns } from '../contexts/CampaignContext';

export function BrandDashboard() {
  const navigate = useNavigate();
  const { campaigns } = useCampaigns();

  const activeCampaigns = campaigns.filter(c => c.status !== 'completed' && c.status !== 'declined').length;
  const pendingApprovals = campaigns.filter(c => c.status === 'awaiting_verification').length;

  return (
    <DashboardLayout role="brand">
      <div className="mx-auto max-w-5xl space-y-8">
        <header>
          <h2 className="text-3xl font-bold tracking-tight text-black">Dashboard</h2>
          <p className="text-gray-500 mt-1">Welcome back. Here's an overview of your account.</p>
        </header>

        <div className="grid gap-6 md:grid-cols-3">
          <Card className="flex flex-col gap-2">
            <span className="text-sm font-medium text-gray-500">Active Campaigns</span>
            <span className="text-3xl font-bold text-black">{activeCampaigns}</span>
          </Card>
          <Card className="flex flex-col gap-2">
            <span className="text-sm font-medium text-gray-500">Pending Approvals</span>
            <span className="text-3xl font-bold text-black">{pendingApprovals}</span>
          </Card>
          <Card className="flex flex-col gap-2">
            <span className="text-sm font-medium text-gray-500">Total Spent</span>
            <span className="text-3xl font-bold text-black">$0.00</span>
          </Card>
        </div>
      </div>

      <Button 
        size="lg" 
        className="fixed bottom-8 right-8 shadow-lg shadow-black/10"
        onClick={() => navigate('/brand/campaigns/new')}
      >
        <Plus className="mr-2 h-5 w-5" />
        Create New Campaign
      </Button>
    </DashboardLayout>
  );
}
