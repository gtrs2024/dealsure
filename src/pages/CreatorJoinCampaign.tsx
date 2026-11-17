import React, { useState } from 'react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { useCampaigns, Campaign } from '../contexts/CampaignContext';
import { useNavigate } from 'react-router-dom';

export function CreatorJoinCampaign() {
  const { getCampaign, updateCampaignStatus } = useCampaigns();
  const navigate = useNavigate();
  
  const [inputValue, setInputValue] = useState('');
  const [creatorName, setCreatorName] = useState('');
  const [foundCampaign, setFoundCampaign] = useState<Campaign | null>(null);
  const [error, setError] = useState('');

  const handleJoin = () => {
    setError('');
    // Extract code if it's a link
    let code = inputValue.trim();
    if (code.includes('dealsure.app/join/')) {
      code = code.split('dealsure.app/join/')[1].toUpperCase();
    } else {
      code = code.toUpperCase();
    }

    const campaign = getCampaign(code);
    if (campaign) {
      setFoundCampaign(campaign);
    } else {
      setError('Campaign not found. Please check the code or link.');
    }
  };

  const handleAccept = () => {
    if (foundCampaign && creatorName) {
      updateCampaignStatus(foundCampaign.id, 'accepted', creatorName);
      navigate(`/creator/campaigns/${foundCampaign.id}`);
    }
  };

  const handleDecline = () => {
    if (foundCampaign) {
      updateCampaignStatus(foundCampaign.id, 'declined');
      setFoundCampaign(null);
      setInputValue('');
    }
  };

  const generateSummary = (campaign: Campaign) => {
    const parts: string[] = [];
    const { platforms, deliverables } = campaign;
    
    if (platforms.includes('YouTube')) {
      const yt = deliverables.YouTube!;
      const items = [];
      if (yt.shorts > 0) items.push(`${yt.shorts} Short${yt.shorts > 1 ? 's' : ''}`);
      if (yt.longVideo > 0) items.push(`${yt.longVideo} Long Video${yt.longVideo > 1 ? 's' : ''}`);
      if (items.length > 0) parts.push(`YouTube: ${items.join(', ')}`);
    }

    if (platforms.includes('Instagram')) {
      const ig = deliverables.Instagram!;
      const items = [];
      if (ig.reels > 0) items.push(`${ig.reels} Reel${ig.reels > 1 ? 's' : ''}`);
      if (ig.story > 0) items.push(`${ig.story} Story${ig.story > 1 ? 'ies' : ''}`);
      if (ig.post > 0) items.push(`${ig.post} Post${ig.post > 1 ? 's' : ''}`);
      if (ig.communityPost > 0) items.push(`${ig.communityPost} Community Post${ig.communityPost > 1 ? 's' : ''}`);
      if (items.length > 0) parts.push(`Instagram: ${items.join(', ')}`);
    }

    if (platforms.includes('Snapchat')) {
      const snap = deliverables.Snapchat!;
      const items = [];
      if (snap.story > 0) items.push(`${snap.story} Story${snap.story > 1 ? 'ies' : ''}`);
      if (snap.highlights > 0) items.push(`${snap.highlights} Highlight${snap.highlights > 1 ? 's' : ''}`);
      if (items.length > 0) parts.push(`Snapchat: ${items.join(', ')}`);
    }

    return parts.join(' | ');
  };

  if (foundCampaign) {
    return (
      <DashboardLayout role="creator">
        <div className="mx-auto max-w-2xl space-y-8">
          <header>
            <h2 className="text-3xl font-bold tracking-tight text-black">Campaign Details</h2>
            <p className="text-gray-500 mt-1">Review the deliverables and deadline before accepting.</p>
          </header>

          <Card className="space-y-6">
            {foundCampaign.status === 'accepted' ? (
              <div className="flex items-center gap-3 rounded-xl bg-green-50 p-4 text-green-800">
                <div className="h-2 w-2 rounded-full bg-green-500" />
                <span className="font-medium">Creator Accepted</span>
              </div>
            ) : foundCampaign.status === 'declined' ? (
              <div className="flex items-center gap-3 rounded-xl bg-red-50 p-4 text-red-800">
                <div className="h-2 w-2 rounded-full bg-red-500" />
                <span className="font-medium">Declined</span>
              </div>
            ) : null}

            <div className="space-y-4">
              <div>
                <h3 className="text-sm font-medium text-gray-500">Campaign Name</h3>
                <p className="mt-1 text-lg font-semibold text-black">{foundCampaign.name}</p>
              </div>
              
              <div>
                <h3 className="text-sm font-medium text-gray-500">Brand Name</h3>
                <p className="mt-1 text-base text-black">{foundCampaign.brandName}</p>
              </div>
              
              <div>
                <h3 className="text-sm font-medium text-gray-500">Deadline</h3>
                <p className="mt-1 text-base text-black">{foundCampaign.deadline}</p>
              </div>

              <div>
                <h3 className="text-sm font-medium text-gray-500">Deliverables</h3>
                <div className="mt-2 rounded-xl bg-gray-50 p-4">
                  <p className="text-sm font-medium text-gray-800 leading-relaxed">
                    {generateSummary(foundCampaign)}
                  </p>
                </div>
              </div>
            </div>

            {foundCampaign.status === 'waiting' && (
              <div className="space-y-4 pt-4 border-t border-gray-100">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Join as (Creator Name)</label>
                  <input 
                    type="text" 
                    value={creatorName}
                    onChange={(e) => setCreatorName(e.target.value)}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
                    placeholder="e.g. Alex Creator"
                  />
                </div>
                <div className="flex gap-4">
                  <Button variant="outline" className="flex-1" onClick={handleDecline}>
                    Decline Campaign
                  </Button>
                  <Button className="flex-1" onClick={handleAccept} disabled={!creatorName}>
                    Accept Campaign
                  </Button>
                </div>
              </div>
            )}
            
            {foundCampaign.status !== 'waiting' && (
              <div className="pt-4 flex justify-end border-t border-gray-100">
                <Button onClick={() => navigate('/creator/campaigns')}>Back to Campaigns</Button>
              </div>
            )}
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role="creator">
      <div className="mx-auto max-w-xl space-y-8">
        <header>
          <h2 className="text-3xl font-bold tracking-tight text-black">Join a Campaign</h2>
          <p className="text-gray-500 mt-1">Enter a campaign code or link to review the details.</p>
        </header>

        <Card className="space-y-6">
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Campaign Code or Link</label>
              <input 
                type="text" 
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
                placeholder="e.g. CMP-A92F3 or dealsure.app/join/cmp-a92f3"
              />
              {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
            </div>

            <div className="relative py-2">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-200" />
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="bg-white px-2 text-gray-500">or</span>
              </div>
            </div>

            <div className="text-center">
              <p className="text-sm text-gray-500">Paste the full link provided by the brand</p>
            </div>
          </div>

          <div className="pt-4">
            <Button 
              size="lg" 
              className="w-full" 
              onClick={handleJoin}
              disabled={!inputValue}
            >
              Join Campaign
            </Button>
          </div>
        </Card>
      </div>
    </DashboardLayout>
  );
}
