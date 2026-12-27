import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError } from '../api/client';
import { AboutPartner } from '../components/AboutPartner';
import { BrandRecordCard } from '../components/BrandRecordCard';
import { BrandTerms } from '../components/BrandTerms';
import { DashboardLayout } from '../components/DashboardLayout';
import { Card } from '../components/Card';
import { CheckField, Field } from '../components/Field';
import { HandleFields, HandleLinks } from '../components/Handles';
import { PageHeader } from '../components/PageHeader';
import { Button } from '../components/Button';
import { useCampaigns } from '../contexts/CampaignContext';
import { useAction } from '../lib/useAction';
import { useProfile } from '../lib/useProfile';
import { deliverableSummary, workPlatforms } from '../../shared/campaignRules';
import type { Campaign, Handles } from '../../shared/types';

export function CreatorJoinCampaign() {
  const { act } = useCampaigns();
  const { isBusy, error, setError, run } = useAction();
  const { profile, loadError, saveProfile } = useProfile();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const invitedTo = searchParams.get('code') ?? '';

  const [inputValue, setInputValue] = useState(invitedTo.toUpperCase());
  // Only asked for when the campaign needs a platform the profile doesn't have yet.
  const [newHandles, setNewHandles] = useState<Handles>({});
  const [agreesToTerms, setAgreesToTerms] = useState(false);
  const [foundCampaign, setFoundCampaign] = useState<Campaign | null>(null);
  const [notice, setNotice] = useState('');

  const needed = foundCampaign ? workPlatforms(foundCampaign) : [];
  const missing = needed.filter((platform) => !profile?.handles[platform]);
  const isFilledIn = missing.every((platform) => newHandles[platform]?.trim());

  const findCampaign = (codeOrLink: string) => {
    setNotice('');
    setAgreesToTerms(false);
    const code = codeOrLink.trim().split('/join/').pop()!.toUpperCase();
    return run(async () => {
      try {
        setFoundCampaign(await api.getCampaign(code));
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) throw new Error('Campaign not found. Please check the code or link.');
        if (err instanceof ApiError && err.status === 403) throw new Error('This campaign is no longer open to join.');
        throw err;
      }
    });
  };

  // Arriving from an invite link opens that campaign straight away.
  useEffect(() => {
    if (invitedTo) findCampaign(invitedTo);
  }, [invitedTo]);

  const handleAccept = async () => {
    if (!foundCampaign || !profile) return;
    const isJoined = await run(async () => {
      if (missing.length > 0) await saveProfile({ handles: { ...profile.handles, ...newHandles } });
      await act(foundCampaign.id, { type: 'join', agreesToTerms });
    });
    if (isJoined) navigate(`/creator/campaigns/${foundCampaign.id}`);
  };

  const handleDecline = async () => {
    if (!foundCampaign) return;
    if (await run(() => act(foundCampaign.id, { type: 'decline' }))) {
      setNotice(`You declined ${foundCampaign.name}. The brand can see your reply.`);
      setFoundCampaign(null);
      setInputValue('');
    }
  };

  if (foundCampaign) {
    const details = [
      { label: 'Brand', value: foundCampaign.brandName },
      { label: 'Work', value: deliverableSummary(foundCampaign) },
      { label: 'Deadline', value: new Date(foundCampaign.deadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) },
    ];

    return (
      <DashboardLayout role="creator">
        <div className="mx-auto max-w-2xl space-y-8">
          <PageHeader title={foundCampaign.name} text={`Check the brand, the work${foundCampaign.terms ? ', the terms' : ''} and the deadline before you accept.`} />

          <Card className="space-y-7">
            <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-3">
              {details.map(({ label, value }) => (
                <div key={label}>
                  <dt className="text-sm text-quiet">{label}</dt>
                  <dd className="text-lg font-medium leading-snug text-black">{value}</dd>
                </div>
              ))}
            </dl>

            <AboutPartner campaign={foundCampaign} role="creator" />

            {foundCampaign.brandRecord && <BrandRecordCard record={foundCampaign.brandRecord} />}

            <BrandTerms campaign={foundCampaign} />

            {foundCampaign.status === 'waiting' ? (
              <div className="space-y-4">
                {profile && (
                  <section className="space-y-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
                      <h4 className="text-xl font-semibold leading-tight tracking-tight text-black">You join as {profile.name}</h4>
                      <Link to="/creator/profile" className="text-quiet underline underline-offset-4 hover:text-black">Change in your profile</Link>
                    </div>
                    <HandleLinks handles={Object.fromEntries(needed.map((platform) => [platform, profile.handles[platform]]))} />
                    {missing.length > 0 && (
                      <div>
                        <p className="mb-2 text-black">Where will you publish this work?</p>
                        <HandleFields platforms={missing} handles={newHandles} onChange={(handles) => { setNewHandles(handles); setError(''); }} />
                        <p className="mt-2 text-sm text-quiet">You only enter this once. It's saved in your profile.</p>
                      </div>
                    )}
                  </section>
                )}
                {foundCampaign.terms && (
                  <CheckField
                    label={`I have read ${foundCampaign.brandName}'s terms and conditions, and I agree to them.`}
                    checked={agreesToTerms}
                    onChange={(e) => setAgreesToTerms(e.target.checked)}
                  />
                )}
                {(error || loadError) && <p role="alert" className="text-red-700">{error || loadError}</p>}
                <div className="flex flex-wrap gap-3">
                  <Button className="flex-1" onClick={handleAccept} disabled={!profile || !isFilledIn || (Boolean(foundCampaign.terms) && !agreesToTerms) || isBusy}>Accept Campaign</Button>
                  <Button variant="outline" className="flex-1" onClick={handleDecline} disabled={isBusy}>Decline</Button>
                </div>
              </div>
            ) : (
              <Button onClick={() => navigate(`/creator/campaigns/${foundCampaign.id}`)}>Open Campaign</Button>
            )}
          </Card>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout role="creator">
      <div className="mx-auto max-w-2xl space-y-8">
        <PageHeader title="Join a campaign" text="Enter the code or link the brand sent you. You can look before you accept." />
        <Card>
          <form
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              findCampaign(inputValue);
            }}
          >
            <Field label="Campaign code or link" value={inputValue} onChange={(e) => setInputValue(e.target.value)} placeholder="e.g. CMP-A92F3" />
            {error && <p role="alert" className="text-red-700">{error}</p>}
            {notice && <p role="status" className="text-quiet">{notice}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={!inputValue.trim() || isBusy}>See the Campaign</Button>
          </form>
        </Card>
      </div>
    </DashboardLayout>
  );
}
