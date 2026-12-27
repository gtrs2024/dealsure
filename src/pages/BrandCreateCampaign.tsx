import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { DashboardLayout } from '../components/DashboardLayout';
import { Card, CardTitle } from '../components/Card';
import { Button } from '../components/Button';
import { CopyField } from '../components/CopyField';
import { CheckField, Field, TextArea } from '../components/Field';
import { PageHeader } from '../components/PageHeader';
import { useCampaigns } from '../contexts/CampaignContext';
import { useAction } from '../lib/useAction';
import { useProfile } from '../lib/useProfile';
import { cn } from '../lib/utils';
import { deliverableSummary, deliverableTypes, hasDeliverables, maxEach, maxTermsLength, newCampaignProblem, platforms as allPlatforms } from '../../shared/campaignRules';
import type { Deliverables, Platform } from '../../shared/types';
import { Minus, Plus } from 'lucide-react';

const stepperStyle = 'grid h-9 w-9 place-items-center rounded-full border border-gray-300 text-black transition-colors hover:border-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black disabled:opacity-30';

export function BrandCreateCampaign() {
  const { createCampaign } = useCampaigns();
  const { isBusy, error, run } = useAction();
  const { profile, loadError } = useProfile();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [deadline, setDeadline] = useState('');
  const [platforms, setPlatforms] = useState<Platform[]>([]);
  const [deliverables, setDeliverables] = useState<Deliverables>({});
  const [terms, setTerms] = useState('');
  const [agreesToTerms, setAgreesToTerms] = useState(false);
  const [createdCode, setCreatedCode] = useState<string | null>(null);

  const newCampaign = { name, deadline, platforms, deliverables, terms, agreesToTerms };
  const isTooLong = terms.trim().length > maxTermsLength;

  const togglePlatform = (platform: Platform) =>
    setPlatforms((prev) => (prev.includes(platform) ? prev.filter((p) => p !== platform) : [...prev, platform]));

  const changeCount = (platform: Platform, key: string, change: number) =>
    setDeliverables((prev) => ({ ...prev, [platform]: { ...prev[platform], [key]: Math.max(0, (prev[platform]?.[key] ?? 0) + change) } }));

  const handleCreate = () => run(async () => setCreatedCode((await createCampaign(newCampaign)).id));

  if (createdCode) {
    return (
      <DashboardLayout role="brand">
        <div className="mx-auto max-w-2xl space-y-8">
          <PageHeader title="Campaign created" text="Send this to one creator. The deal starts when they join." />
          <Card className="space-y-5">
            <CopyField label="Campaign code" value={createdCode} />
            <CopyField label="Invite link" value={`${window.location.origin}/join/${createdCode.toLowerCase()}`} />
            <Button className="w-full sm:w-auto" onClick={() => navigate(`/brand/campaigns/${createdCode}`)}>Open Campaign</Button>
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role="brand">
      <div className="mx-auto w-full max-w-3xl space-y-8">
        <PageHeader title="Create a campaign" text="Say what you need and by when. You agree on the price with the creator later." />

        <Card className="space-y-10">
          <div className="space-y-4">
            <CardTitle>1. The basics</CardTitle>
            <Field label="Campaign name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Summer Launch" />
            <Field label="Deadline" type="date" className="sm:w-1/2" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
            {profile && (
              <p className="text-quiet">
                Creators will see that this is from <strong className="font-semibold text-black">{profile.name}</strong>. <Link to="/brand/profile" className="underline underline-offset-4 hover:text-black">Change it in your profile</Link>
              </p>
            )}
          </div>

          <div className="space-y-4">
            <CardTitle>2. The platforms</CardTitle>
            <div className="flex flex-wrap gap-3">
              {allPlatforms.map((platform) => {
                const isChosen = platforms.includes(platform);
                return (
                  <button
                    key={platform}
                    type="button"
                    aria-pressed={isChosen}
                    onClick={() => togglePlatform(platform)}
                    className={cn(
                      'rounded-xl border px-6 py-3 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black',
                      isChosen ? 'border-black bg-black text-white' : 'border-gray-300 bg-white text-black hover:border-black',
                    )}
                  >
                    {platform}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4">
            <CardTitle>3. The work</CardTitle>
            {platforms.length === 0 && <p className="text-quiet">Choose a platform first.</p>}
            {allPlatforms.filter((platform) => platforms.includes(platform)).map((platform) => (
              <fieldset key={platform}>
                <legend className="font-semibold text-black">{platform}</legend>
                <div className="grid gap-x-8 sm:grid-cols-2">
                  {deliverableTypes[platform].map(({ key, label }) => {
                    const count = deliverables[platform]?.[key] ?? 0;
                    return (
                      <div key={key} className="flex items-center justify-between py-2">
                        <span className={count > 0 ? 'font-medium text-black' : 'text-quiet'}>{label}</span>
                        <span className="flex items-center gap-2">
                          <button type="button" className={stepperStyle} aria-label={`Fewer: ${platform} ${label}`} disabled={count === 0} onClick={() => changeCount(platform, key, -1)}><Minus className="h-4 w-4" /></button>
                          <output className="w-7 text-center text-lg font-semibold text-black" aria-label={`${platform} ${label}`}>{count}</output>
                          <button type="button" className={stepperStyle} aria-label={`More: ${platform} ${label}`} disabled={count === maxEach} onClick={() => changeCount(platform, key, 1)}><Plus className="h-4 w-4" /></button>
                        </span>
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            ))}
          </div>

          <div className="space-y-4">
            <div>
              <CardTitle>4. Your terms and conditions</CardTitle>
              <p className="mt-1 text-quiet">Optional. Paste your terms, or write any instructions for the creator. They read and agree to these before joining, and they are printed in the contract.</p>
            </div>
            <TextArea
              label="Terms and conditions"
              rows={8}
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              placeholder={'e.g. Send us the script 3 days before you post.\nDo not promote a competing brand in the same video.'}
            />
            {isTooLong && (
              <p role="alert" className="text-red-700">
                This is {terms.trim().length.toLocaleString('en-IN')} characters long. Shorten it to {maxTermsLength.toLocaleString('en-IN')}.
              </p>
            )}
            {terms.trim() && (
              <CheckField label="I agree to these terms and conditions, and will follow them too." checked={agreesToTerms} onChange={(e) => setAgreesToTerms(e.target.checked)} />
            )}
          </div>

          <div className="space-y-4">
            {hasDeliverables(newCampaign) && <p className="rounded-xl bg-paper px-5 py-4 text-lg font-medium leading-snug text-black">{deliverableSummary(newCampaign)}</p>}
            {platforms.length > 0 && !hasDeliverables(newCampaign) && <p className="text-quiet">Add at least one piece of work to create the campaign.</p>}
            {(error || loadError) && <p role="alert" className="text-red-700">{error || loadError}</p>}
            <Button size="lg" className="w-full" onClick={handleCreate} disabled={newCampaignProblem(newCampaign) !== null || !profile || isBusy}>Create Campaign</Button>
          </div>
        </Card>
      </div>
    </DashboardLayout>
  );
}
