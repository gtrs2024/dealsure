import React from 'react';
import { Card } from './Card';
import { StatusBadge } from './StatusBadge';
import { Campaign, useCampaigns } from '../contexts/CampaignContext';
import { Button } from './Button';
import { ActionBox } from './ActionBox';
import { DeliverablesManager } from './DeliverablesManager';
import { AlertTriangle, Lock, Shield, ShieldAlert, ShieldCheck } from 'lucide-react';

interface CampaignDashboardProps {
  campaign: Campaign;
  role: 'creator' | 'brand';
}

export function CampaignDashboard({ campaign, role }: CampaignDashboardProps) {
  const generateSummary = (campaign: Campaign) => {
    const parts: string[] = [];
    const { platforms, deliverables } = campaign;
    
    if (platforms.includes('YouTube') && deliverables.YouTube) {
      const yt = deliverables.YouTube;
      const items = [];
      if (yt.shorts > 0) items.push(`${yt.shorts} Short${yt.shorts > 1 ? 's' : ''}`);
      if (yt.longVideo > 0) items.push(`${yt.longVideo} Long Video${yt.longVideo > 1 ? 's' : ''}`);
      if (items.length > 0) parts.push(`YouTube: ${items.join(', ')}`);
    }

    if (platforms.includes('Instagram') && deliverables.Instagram) {
      const ig = deliverables.Instagram;
      const items = [];
      if (ig.reels > 0) items.push(`${ig.reels} Reel${ig.reels > 1 ? 's' : ''}`);
      if (ig.story > 0) items.push(`${ig.story} Story${ig.story > 1 ? 'ies' : ''}`);
      if (ig.post > 0) items.push(`${ig.post} Post${ig.post > 1 ? 's' : ''}`);
      if (ig.communityPost > 0) items.push(`${ig.communityPost} Community Post${ig.communityPost > 1 ? 's' : ''}`);
      if (items.length > 0) parts.push(`Instagram: ${items.join(', ')}`);
    }

    if (platforms.includes('Snapchat') && deliverables.Snapchat) {
      const snap = deliverables.Snapchat;
      const items = [];
      if (snap.story > 0) items.push(`${snap.story} Story${snap.story > 1 ? 'ies' : ''}`);
      if (snap.highlights > 0) items.push(`${snap.highlights} Highlight${snap.highlights > 1 ? 's' : ''}`);
      if (items.length > 0) parts.push(`Snapchat: ${items.join(', ')}`);
    }

    return parts.join(' | ');
  };

  const isDeadlineCrossed = new Date() > new Date(campaign.deadline) && !['payment_released', 'completed'].includes(campaign.status);

  const formatTime = (isoString: string) => {
    const d = new Date(isoString);
    return d.toLocaleDateString() + ' at ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  };

  return (
    <div className="space-y-8">
      {isDeadlineCrossed && (
        <div className="rounded-xl bg-red-50 p-4 border border-red-200 flex items-center gap-3 text-red-800">
          <AlertTriangle className="h-5 w-5" />
          <p className="font-medium">Deadline crossed – manual action required</p>
        </div>
      )}

      <header className="flex items-start justify-between">
        <div>
          <h2 className="text-3xl font-bold tracking-tight text-black">{campaign.name}</h2>
          <p className="text-gray-500 mt-1">ID: {campaign.id}</p>
        </div>
        <StatusBadge status={campaign.status} className="text-sm px-3 py-1" />
      </header>

      <ActionBox campaign={campaign} role={role} />

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="space-y-4">
          <h3 className="text-lg font-semibold text-black border-b border-gray-100 pb-2">Campaign Details</h3>
          
          <div className="grid grid-cols-2 gap-4">
            <div>
              <p className="text-sm font-medium text-gray-500">Brand Name</p>
              <p className="mt-1 font-medium text-black">{campaign.brandName}</p>
            </div>
            <div>
              <p className="text-sm font-medium text-gray-500">Creator Name</p>
              <p className="mt-1 font-medium text-black">{campaign.creatorName || 'Waiting for creator...'}</p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <p className="text-sm font-medium text-gray-500">Deadline</p>
              <p className="mt-1 font-medium text-black">{new Date(campaign.deadline).toLocaleDateString()}</p>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <p className="text-sm font-medium text-gray-500">Fraud Risk</p>
              <div className="mt-1 flex items-center gap-1.5">
                {campaign.fraudRisk === 'High' ? <ShieldAlert className="h-4 w-4 text-red-500" /> :
                 campaign.fraudRisk === 'Medium' ? <Shield className="h-4 w-4 text-yellow-500" /> :
                 <ShieldCheck className="h-4 w-4 text-green-500" />}
                <span className={`text-sm font-medium ${
                  campaign.fraudRisk === 'High' ? 'text-red-700' :
                  campaign.fraudRisk === 'Medium' ? 'text-yellow-700' :
                  'text-green-700'
                }`}>
                  {campaign.fraudRisk || 'Low'} Risk
                </span>
              </div>
            </div>
            <div className="col-span-2">
              <p className="text-sm font-medium text-gray-500">Contract Hash</p>
              <p className="mt-1 font-mono text-xs text-gray-600 truncate" title={campaign.contractHash}>
                {campaign.contractHash || '0x0000000000000000000000000000000000000000'}
              </p>
            </div>
            {campaign.finalAmount && (
              <div className="col-span-2">
                <p className="text-sm font-medium text-gray-500">Agreed Amount</p>
                <p className="mt-1 font-medium text-black">₹{campaign.finalAmount.toLocaleString()}</p>
              </div>
            )}
            {['in_progress', 'awaiting_verification'].includes(campaign.status) && (
              <div className="col-span-2 flex items-center gap-2 text-sm text-green-700 bg-green-50 p-3 rounded-lg border border-green-100">
                <Lock className="h-4 w-4" />
                <span className="font-medium">Funds secured in escrow</span>
              </div>
            )}
          </div>
        </Card>

        <Card className="space-y-4">
          <h3 className="text-lg font-semibold text-black border-b border-gray-100 pb-2">Deliverables</h3>
          <div className="rounded-xl bg-gray-50 p-4">
            <p className="text-sm font-medium text-gray-800 leading-relaxed">
              {generateSummary(campaign)}
            </p>
          </div>
        </Card>
      </div>

      <DeliverablesManager campaign={campaign} role={role} />

      <Card className="space-y-4">
        <h3 className="text-lg font-semibold text-black border-b border-gray-100 pb-2">Activity Log</h3>
        <div className="space-y-4">
          {campaign.activityLog.map((activity, index) => (
            <div key={activity.id} className="flex gap-4">
              <div className="flex flex-col items-center">
                <div className="h-2 w-2 rounded-full bg-black mt-2" />
                {index !== campaign.activityLog.length - 1 && (
                  <div className="w-px h-full bg-gray-200 my-1" />
                )}
              </div>
              <div className="pb-4">
                <p className="text-sm font-medium text-black">{activity.message}</p>
                <p className="text-xs text-gray-500">{formatTime(activity.timestamp)}</p>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
