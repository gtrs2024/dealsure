import { CampaignRow } from '../components/CampaignRow';
import { DashboardLayout } from '../components/DashboardLayout';
import { PageHeader } from '../components/PageHeader';
import { useCampaigns } from '../contexts/CampaignContext';
import type { UserRole } from '../../shared/types';

const wording: Record<UserRole, { title: string; text: string; empty: string }> = {
  creator: { title: 'Campaigns', text: 'Every deal you have joined, newest first.', empty: 'No campaigns yet. Join one from your dashboard with the code a brand sent you.' },
  brand: { title: 'Campaigns', text: 'Every deal you have created, newest first.', empty: 'No campaigns yet. Create one from your dashboard and share its code with a creator.' },
  reviewer: {
    title: 'Manual reviews',
    text: 'Deals where the brand did not respond, even after the reminders.',
    empty: 'Nothing to review. A deal appears here when a brand has not responded 8 days after the work was submitted.',
  },
};

export function Campaigns({ role }: { role: UserRole }) {
  const { campaigns, isLoading, error } = useCampaigns();
  const { title, text, empty } = wording[role];

  return (
    <DashboardLayout role={role}>
      <div className="mx-auto max-w-5xl space-y-8">
        <PageHeader title={title} text={text} />
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <div className="space-y-3">
          {campaigns.map((campaign) => <CampaignRow key={campaign.id} campaign={campaign} role={role} />)}
        </div>
        {!isLoading && !error && campaigns.length === 0 && <p className="max-w-[60ch] text-lg text-quiet">{empty}</p>}
      </div>
    </DashboardLayout>
  );
}
