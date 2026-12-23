import React, { useState, useEffect } from 'react';
import { Card } from './Card';
import { Button } from './Button';
import { Campaign, useCampaigns, Submission } from '../contexts/CampaignContext';
import { Link as LinkIcon, ExternalLink, Image as ImageIcon } from 'lucide-react';

export function getRequiredDeliverables(campaign: Campaign) {
  const items: { id: string; title: string; platform: string }[] = [];
  const { platforms, deliverables } = campaign;
  
  if (platforms.includes('YouTube') && deliverables.YouTube) {
    for (let i = 0; i < deliverables.YouTube.shorts; i++) items.push({ id: `yt-short-${i}`, title: `YouTube Short ${i + 1}`, platform: 'YouTube' });
    for (let i = 0; i < deliverables.YouTube.longVideo; i++) items.push({ id: `yt-long-${i}`, title: `YouTube Long Video ${i + 1}`, platform: 'YouTube' });
  }
  if (platforms.includes('Instagram') && deliverables.Instagram) {
    for (let i = 0; i < deliverables.Instagram.reels; i++) items.push({ id: `ig-reel-${i}`, title: `Instagram Reel ${i + 1}`, platform: 'Instagram' });
    for (let i = 0; i < deliverables.Instagram.story; i++) items.push({ id: `ig-story-${i}`, title: `Instagram Story ${i + 1}`, platform: 'Instagram' });
    for (let i = 0; i < deliverables.Instagram.post; i++) items.push({ id: `ig-post-${i}`, title: `Instagram Post ${i + 1}`, platform: 'Instagram' });
    for (let i = 0; i < deliverables.Instagram.communityPost; i++) items.push({ id: `ig-community-${i}`, title: `Instagram Community Post ${i + 1}`, platform: 'Instagram' });
  }
  if (platforms.includes('Snapchat') && deliverables.Snapchat) {
    for (let i = 0; i < deliverables.Snapchat.story; i++) items.push({ id: `snap-story-${i}`, title: `Snapchat Story ${i + 1}`, platform: 'Snapchat' });
    for (let i = 0; i < deliverables.Snapchat.highlights; i++) items.push({ id: `snap-highlight-${i}`, title: `Snapchat Highlight ${i + 1}`, platform: 'Snapchat' });
  }
  return items;
}

interface DeliverablesManagerProps {
  campaign: Campaign;
  role: 'creator' | 'brand';
}

export function DeliverablesManager({ campaign, role }: DeliverablesManagerProps) {
  const { updateCampaign, updateCampaignStatus } = useCampaigns();
  const requiredItems = getRequiredDeliverables(campaign);
  const [localSubmissions, setLocalSubmissions] = useState<Record<string, Partial<Submission>>>(campaign.submissions || {});
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const [isReleasing, setIsReleasing] = useState(false);

  const isCreatorView = role === 'creator' && campaign.status === 'in_progress';
  const isBrandView = role === 'brand' && campaign.status === 'awaiting_verification';
  const isReadOnly = campaign.status !== 'in_progress';

  // Check if all deliverables have link and screenshot
  const allReadyToSubmit = requiredItems.every(item => {
    const sub = localSubmissions[item.id];
    return sub && sub.link && sub.screenshotUrl;
  });

  const handleUpdateSubmission = (id: string, updates: Partial<Submission>) => {
    setLocalSubmissions(prev => ({
      ...prev,
      [id]: { ...prev[id], ...updates, status: prev[id]?.status || 'Pending Submission' }
    }));
  };

  const handleSubmitForVerification = () => {
    const finalSubmissions: Record<string, Submission> = {};
    for (const item of requiredItems) {
      const sub = localSubmissions[item.id];
      if (sub && sub.link && sub.screenshotUrl) {
        finalSubmissions[item.id] = {
          link: sub.link,
          screenshotUrl: sub.screenshotUrl,
          timestamp: new Date().toISOString(),
          status: 'Submitted'
        };
      }
    }
    updateCampaign(campaign.id, { status: 'awaiting_verification', submissions: finalSubmissions }, 'Creator submitted deliverables for verification');
  };

  const handleVerify = (id: string) => {
    const currentSubmissions = campaign.submissions || {};
    const updatedSubmissions = {
      ...currentSubmissions,
      [id]: { ...currentSubmissions[id], status: 'Verified' as const }
    };
    updateCampaign(campaign.id, { submissions: updatedSubmissions });
  };

  const handleReleaseFunds = () => {
    setIsReleasing(true);
    setTimeout(async () => {
      try {
        await updateCampaignStatus(campaign.id, 'payment_released');
        await updateCampaignStatus(campaign.id, 'completed');
      } catch (error) {
        console.error('Failed to release funds', error);
      } finally {
        setIsReleasing(false);
      }
    }, 3000);
  };

  if (campaign.status !== 'in_progress' && campaign.status !== 'awaiting_verification' && campaign.status !== 'payment_released' && campaign.status !== 'completed') {
    return null;
  }

  const verifiedCount = requiredItems.filter(item => campaign.submissions?.[item.id]?.status === 'Verified').length;
  const allVerified = verifiedCount === requiredItems.length && requiredItems.length > 0;

  return (
    <div className="space-y-6 mt-8">
      <div className="flex items-center justify-between">
        <h3 className="text-xl font-bold text-black">
          {isCreatorView ? 'Submit Deliverables' : isBrandView ? 'Verify Deliverables' : 'Deliverables'}
        </h3>
        {isBrandView && (
          <p className="text-sm font-medium text-gray-500">
            {verifiedCount} of {requiredItems.length} deliverables verified
          </p>
        )}
      </div>

      {isBrandView && allVerified && (
        <div className="bg-green-50 border border-green-200 rounded-xl p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div>
            <p className="text-green-800 font-bold text-lg">All deliverables verified successfully</p>
            <p className="text-green-600 mt-1 text-sm">You can now release the funds to the creator.</p>
          </div>
          <Button onClick={handleReleaseFunds} disabled={isReleasing}>
            {isReleasing ? 'Processing...' : 'Release Funds'}
          </Button>
        </div>
      )}

      <div className="grid gap-4">
        {requiredItems.map(item => {
          const sub = isReadOnly ? campaign.submissions?.[item.id] : localSubmissions[item.id];
          const status = sub?.status || 'Pending Submission';

          return (
            <Card key={item.id} className="p-5">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-2">
                    <h4 className="font-semibold text-black">{item.title}</h4>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      status === 'Verified' ? 'bg-green-100 text-green-800' :
                      status === 'Submitted' ? 'bg-blue-100 text-blue-800' :
                      'bg-gray-100 text-gray-800'
                    }`}>
                      {status}
                    </span>
                  </div>
                  <p className="text-sm text-gray-500">{item.platform}</p>
                  {sub?.timestamp && (
                    <p className="text-xs text-gray-400">Uploaded: {new Date(sub.timestamp).toLocaleString()}</p>
                  )}
                </div>

                <div className="flex-1 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Content Link</label>
                    {isCreatorView ? (
                      <div className="relative">
                        <LinkIcon className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                        <input
                          type="url"
                          value={sub?.link || ''}
                          onChange={(e) => handleUpdateSubmission(item.id, { link: e.target.value })}
                          className="w-full rounded-lg border border-gray-200 pl-9 pr-4 py-2 text-sm focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
                          placeholder="https://..."
                        />
                      </div>
                    ) : (
                      <a href={sub?.link || '#'} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-600 hover:underline flex items-center gap-1">
                        {sub?.link || 'No link provided'} <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-gray-700 mb-1">Screenshot</label>
                    {isCreatorView ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={sub?.screenshotUrl || ''}
                          onChange={(e) => handleUpdateSubmission(item.id, { screenshotUrl: e.target.value })}
                          className="flex-1 rounded-lg border border-gray-200 px-4 py-2 text-sm focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
                          placeholder="Image URL (e.g. https://imgur.com/...)"
                        />
                      </div>
                    ) : (
                      <Button variant="outline" size="sm" onClick={() => sub?.screenshotUrl && setPreviewImage(sub.screenshotUrl)} disabled={!sub?.screenshotUrl}>
                        <ImageIcon className="mr-2 h-4 w-4" /> View Screenshot
                      </Button>
                    )}
                  </div>
                </div>

                {isBrandView && status !== 'Verified' && (
                  <div className="flex flex-col gap-2 min-w-[120px]">
                    <Button size="sm" onClick={() => handleVerify(item.id)}>Verify</Button>
                    <Button size="sm" variant="outline" className="text-red-600 border-red-200 hover:bg-red-50">Raise Issue</Button>
                  </div>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      {isCreatorView && (
        <div className="flex justify-end pt-4">
          <Button onClick={handleSubmitForVerification} disabled={!allReadyToSubmit}>
            Submit for Verification
          </Button>
        </div>
      )}

      {previewImage && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" onClick={() => setPreviewImage(null)}>
          <div className="relative max-w-4xl w-full max-h-[90vh] flex flex-col items-center">
            <img src={previewImage} alt="Screenshot Preview" className="max-w-full max-h-[85vh] object-contain rounded-lg" />
            <Button variant="outline" className="mt-4 bg-white" onClick={() => setPreviewImage(null)}>Close Preview</Button>
          </div>
        </div>
      )}
    </div>
  );
}
