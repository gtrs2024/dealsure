import React, { useState } from 'react';
import { DashboardLayout } from '../components/DashboardLayout';
import { Card } from '../components/Card';
import { Button } from '../components/Button';
import { useCampaigns, Platform, Deliverables } from '../contexts/CampaignContext';
import { Copy, CheckCircle2 } from 'lucide-react';

export function BrandCreateCampaign() {
  const { addCampaign } = useCampaigns();
  
  const [name, setName] = useState('');
  const [brandName, setBrandName] = useState('');
  const [deadline, setDeadline] = useState('');
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [deliverables, setDeliverables] = useState<Deliverables>({
    YouTube: { shorts: 0, longVideo: 0 },
    Instagram: { reels: 0, story: 0, post: 0, communityPost: 0 },
    Snapchat: { story: 0, highlights: 0 },
  });

  const [createdCode, setCreatedCode] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const togglePlatform = (platform: Platform) => {
    setPlatforms((prev) =>
      prev.includes(platform)
        ? prev.filter((p) => p !== platform)
        : [...prev, platform]
    );
  };

  const updateDeliverable = (
    platform: Platform,
    key: string,
    value: number
  ) => {
    setDeliverables((prev) => ({
      ...prev,
      [platform]: {
        ...(prev[platform as keyof Deliverables] as any),
        [key]: Math.max(0, value),
      },
    }));
  };

  const generateSummary = () => {
    const parts: string[] = [];
    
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

    return parts.join(' | ') || 'No deliverables selected';
  };

  const handleCreate = () => {
    if (!name || !brandName || !deadline || platforms.length === 0) return;
    
    const randomStr = Math.random().toString(36).substring(2, 7).toUpperCase();
    const code = `CMP-${randomStr}`;
    
    addCampaign({
      id: code,
      name,
      brandName,
      deadline,
      platforms,
      deliverables,
      status: 'waiting',
    });
    
    setCreatedCode(code);
  };

  const handleCopyCode = () => {
    if (!createdCode) return;
    navigator.clipboard.writeText(createdCode);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyLink = () => {
    if (!createdCode) return;
    navigator.clipboard.writeText(`dealsure.app/join/${createdCode.toLowerCase()}`);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  if (createdCode) {
    return (
      <DashboardLayout role="brand">
        <div className="mx-auto max-w-2xl space-y-8">
          <header>
            <h2 className="text-3xl font-bold tracking-tight text-black">Campaign Created</h2>
            <p className="text-gray-500 mt-1">Your campaign is ready. Share it with creators to get started.</p>
          </header>

          <Card className="space-y-6">
            <div className="flex items-center gap-3 rounded-xl bg-yellow-50 p-4 text-yellow-800">
              <div className="h-2 w-2 rounded-full bg-yellow-500 animate-pulse" />
              <span className="font-medium">Waiting for creator to join</span>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Campaign Code</label>
              <div className="flex gap-2">
                <input 
                  type="text" 
                  value={createdCode}
                  readOnly
                  className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm font-mono text-gray-600 focus:outline-none"
                />
                <Button variant="outline" onClick={handleCopyCode} className="w-24">
                  {copiedCode ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Shareable Campaign Link</label>
              <div className="flex gap-2">
                <input 
                  type="text" 
                  value={`dealsure.app/join/${createdCode.toLowerCase()}`}
                  readOnly
                  className="flex-1 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm text-gray-600 focus:outline-none"
                />
                <Button variant="outline" onClick={handleCopyLink} className="w-24">
                  {copiedLink ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
            </div>
            
            <div className="pt-4 flex justify-end">
              <Button onClick={() => window.location.href = '/brand/campaigns'}>View All Campaigns</Button>
            </div>
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role="brand">
      <div className="mx-auto w-full max-w-3xl space-y-8">
        <header>
          <h2 className="text-3xl font-bold tracking-tight text-black">Create New Campaign</h2>
          <p className="text-gray-500 mt-1">Set up your campaign details and deliverables.</p>
        </header>

        <Card className="space-y-8 rounded-[26px] border-gray-200/80 p-6 shadow-[0_2px_14px_rgba(0,0,0,0.05)] sm:p-7">
          {/* Section 1: Campaign Basics */}
          <div className="space-y-4">
            <h3 className="border-b border-gray-100 pb-3 text-[19px] font-semibold text-black">1. Campaign Basics</h3>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Campaign Name</label>
              <input 
                type="text" 
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
                placeholder="e.g. Summer Launch 2026"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Brand Name</label>
              <input 
                type="text" 
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
                placeholder="e.g. Acme Corp"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Deadline</label>
              <input 
                type="date" 
                value={deadline}
                onChange={(e) => setDeadline(e.target.value)}
                className="w-full rounded-xl border border-gray-200 px-4 py-3 text-sm focus:border-black focus:outline-none focus:ring-1 focus:ring-black"
              />
            </div>
          </div>

          {/* Section 2: Platform Selection */}
          <div className="space-y-4">
            <h3 className="border-b border-gray-100 pb-3 text-[19px] font-semibold text-black">2. Platform Selection</h3>
            <div className="flex flex-wrap gap-3">
              {(['YouTube', 'Instagram', 'Snapchat'] as Platform[]).map((platform) => (
                <button
                  key={platform}
                  onClick={() => togglePlatform(platform)}
                  className={`rounded-full px-6 py-2 text-sm font-medium transition-colors border ${
                    platforms.includes(platform)
                      ? 'bg-black text-white border-black'
                      : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300 hover:bg-gray-50'
                  }`}
                >
                  {platform}
                </button>
              ))}
            </div>
          </div>

          {/* Section 3: Dynamic Deliverables */}
          {platforms.length > 0 && (
            <div className="space-y-6">
              <h3 className="border-b border-gray-100 pb-3 text-[19px] font-semibold text-black">3. Deliverables</h3>
              
              {platforms.includes('YouTube') && (
                <div className="space-y-3">
                  <h4 className="font-medium text-gray-900">YouTube</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="flex items-center justify-between rounded-xl border border-gray-100 p-3">
                      <span className="text-sm text-gray-600">Shorts</span>
                      <input 
                        type="number" 
                        min="0"
                        value={deliverables.YouTube!.shorts}
                        onChange={(e) => updateDeliverable('YouTube', 'shorts', parseInt(e.target.value) || 0)}
                        className="w-16 rounded-lg border border-gray-200 px-2 py-1 text-center text-sm focus:border-black focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-gray-100 p-3">
                      <span className="text-sm text-gray-600">Long Video</span>
                      <input 
                        type="number" 
                        min="0"
                        value={deliverables.YouTube!.longVideo}
                        onChange={(e) => updateDeliverable('YouTube', 'longVideo', parseInt(e.target.value) || 0)}
                        className="w-16 rounded-lg border border-gray-200 px-2 py-1 text-center text-sm focus:border-black focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {platforms.includes('Instagram') && (
                <div className="space-y-3">
                  <h4 className="font-medium text-gray-900">Instagram</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="flex items-center justify-between rounded-xl border border-gray-100 p-3">
                      <span className="text-sm text-gray-600">Reels</span>
                      <input 
                        type="number" 
                        min="0"
                        value={deliverables.Instagram!.reels}
                        onChange={(e) => updateDeliverable('Instagram', 'reels', parseInt(e.target.value) || 0)}
                        className="w-16 rounded-lg border border-gray-200 px-2 py-1 text-center text-sm focus:border-black focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-gray-100 p-3">
                      <span className="text-sm text-gray-600">Story</span>
                      <input 
                        type="number" 
                        min="0"
                        value={deliverables.Instagram!.story}
                        onChange={(e) => updateDeliverable('Instagram', 'story', parseInt(e.target.value) || 0)}
                        className="w-16 rounded-lg border border-gray-200 px-2 py-1 text-center text-sm focus:border-black focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-gray-100 p-3">
                      <span className="text-sm text-gray-600">Post</span>
                      <input 
                        type="number" 
                        min="0"
                        value={deliverables.Instagram!.post}
                        onChange={(e) => updateDeliverable('Instagram', 'post', parseInt(e.target.value) || 0)}
                        className="w-16 rounded-lg border border-gray-200 px-2 py-1 text-center text-sm focus:border-black focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-gray-100 p-3">
                      <span className="text-sm text-gray-600">Community Post</span>
                      <input 
                        type="number" 
                        min="0"
                        value={deliverables.Instagram!.communityPost}
                        onChange={(e) => updateDeliverable('Instagram', 'communityPost', parseInt(e.target.value) || 0)}
                        className="w-16 rounded-lg border border-gray-200 px-2 py-1 text-center text-sm focus:border-black focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {platforms.includes('Snapchat') && (
                <div className="space-y-3">
                  <h4 className="font-medium text-gray-900">Snapchat</h4>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="flex items-center justify-between rounded-xl border border-gray-100 p-3">
                      <span className="text-sm text-gray-600">Story</span>
                      <input 
                        type="number" 
                        min="0"
                        value={deliverables.Snapchat!.story}
                        onChange={(e) => updateDeliverable('Snapchat', 'story', parseInt(e.target.value) || 0)}
                        className="w-16 rounded-lg border border-gray-200 px-2 py-1 text-center text-sm focus:border-black focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center justify-between rounded-xl border border-gray-100 p-3">
                      <span className="text-sm text-gray-600">Highlights</span>
                      <input 
                        type="number" 
                        min="0"
                        value={deliverables.Snapchat!.highlights}
                        onChange={(e) => updateDeliverable('Snapchat', 'highlights', parseInt(e.target.value) || 0)}
                        className="w-16 rounded-lg border border-gray-200 px-2 py-1 text-center text-sm focus:border-black focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Section 4: Summary */}
          <div className="space-y-4">
            <h3 className="border-b border-gray-100 pb-3 text-[19px] font-semibold text-black">4. Summary</h3>
            <div className="rounded-xl bg-gray-50 p-4">
              <p className="text-sm font-medium text-gray-800 leading-relaxed">
                {generateSummary()}
              </p>
            </div>
          </div>

          <div className="pt-4">
            <Button 
              size="lg" 
              className="h-[60px] w-full rounded-2xl text-base font-semibold" 
              onClick={handleCreate}
              disabled={!name || !brandName || !deadline || platforms.length === 0}
            >
              Create Campaign
            </Button>
          </div>
        </Card>
      </div>
    </DashboardLayout>
  );
}
