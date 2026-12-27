import { useState } from 'react';
import { Card, CardTitle } from './Card';
import { Button } from './Button';
import { Field, TextArea } from './Field';
import { Screenshot, ScreenshotField } from './Screenshot';
import { useCampaigns } from '../contexts/CampaignContext';
import { useAction } from '../lib/useAction';
import { cn } from '../lib/utils';
import { requiredDeliverables } from '../../shared/campaignRules';
import type { Campaign, CampaignAction, UserRole } from '../../shared/types';
import { ExternalLink } from 'lucide-react';

type Work = { link: string; screenshotId?: string };

const labels = {
  Pending: { text: 'Not submitted', className: 'bg-gray-100 text-gray-800' },
  Submitted: { text: 'Submitted', className: 'bg-blue-100 text-blue-800' },
  Verified: { text: 'Verified', className: 'bg-green-100 text-green-800' },
  Rejected: { text: 'Changes requested', className: 'bg-red-100 text-red-800' },
};

export function DeliverablesManager({ campaign, role }: { campaign: Campaign; role: UserRole }) {
  const { act } = useCampaigns();
  const { isBusy, error, setError, run } = useAction();
  const requiredItems = requiredDeliverables(campaign);
  /** Only what was typed or uploaded here. The rest comes from the campaign, which can change while the page is open. */
  const [drafts, setDrafts] = useState<Record<string, Partial<Work>>>({});
  const workOf = (id: string): Work => ({ link: '', ...campaign.submissions?.[id], ...drafts[id] });
  const [issueFor, setIssueFor] = useState<string | null>(null);
  const [issueText, setIssueText] = useState('');

  const isCreatorView = role === 'creator' && campaign.status === 'in_progress';
  const isBrandView = role === 'brand' && campaign.status === 'awaiting_verification';
  const allReadyToSubmit = requiredItems.every(({ id }) => workOf(id).link && (workOf(id).screenshotId || campaign.submissions?.[id]?.status === 'Verified'));

  const send = (action: CampaignAction) => run(() => act(campaign.id, action));

  const updateDraft = (id: string, changes: Partial<Work>) => {
    setDrafts((prev) => ({ ...prev, [id]: { ...prev[id], ...changes } }));
    setError('');
  };

  const submit = () =>
    send({ type: 'submit_work', work: Object.fromEntries(requiredItems.map(({ id }) => [id, { link: workOf(id).link, screenshotId: workOf(id).screenshotId ?? '' }])) });

  const handleRaiseIssue = async (itemId: string) => {
    if (await send({ type: 'raise_issue', itemId, issue: issueText })) setIssueFor(null);
  };

  if (!['in_progress', 'awaiting_verification', 'under_review', 'completed'].includes(campaign.status)) return null;

  const countOf = (status: string) => requiredItems.filter(({ id }) => campaign.submissions?.[id]?.status === status).length;
  const verifiedCount = countOf('Verified');
  const rejectedCount = countOf('Rejected');
  const allVerified = verifiedCount === requiredItems.length && requiredItems.length > 0;

  return (
    <Card>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <CardTitle>{isCreatorView ? 'Submit your work' : isBrandView ? 'Check the work' : 'The work'}</CardTitle>
        <p className="text-quiet">{verifiedCount} of {requiredItems.length} verified</p>
      </div>

      {error && <p role="alert" className="mt-4 text-red-700">{error}</p>}

      <ul className="mt-2 divide-y divide-gray-200">
        {requiredItems.map(({ id, title, platform }) => {
          const saved = campaign.submissions?.[id];
          const label = labels[saved?.status ?? 'Pending'];
          const canEdit = isCreatorView && saved?.status !== 'Verified';

          return (
            <li key={id} className="space-y-4 py-5">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h4 className="text-lg font-semibold leading-tight text-black">{title}</h4>
                <span className={cn('rounded-full px-3 py-0.5 text-xs font-semibold', label.className)}>{label.text}</span>
                {saved && <span className="text-sm text-quiet">Submitted {new Date(saved.timestamp).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span>}
              </div>

              {saved?.status === 'Rejected' && (
                <p className="rounded-xl bg-red-50 px-4 py-3 text-red-900"><span className="font-semibold">What needs to change:</span> {saved.issue}</p>
              )}

              {canEdit ? (
                <div className="grid gap-x-6 gap-y-4 md:grid-cols-2">
                  <Field label="Link to the post" type="url" value={workOf(id).link} onChange={(e) => updateDraft(id, { link: e.target.value })} placeholder={`Paste the ${platform} link`} />
                  <ScreenshotField campaignId={campaign.id} title={title} screenshotId={workOf(id).screenshotId} onChange={(screenshotId) => updateDraft(id, { screenshotId })} />
                </div>
              ) : saved && (
                <div className="flex flex-wrap items-center gap-4">
                  <Screenshot campaignId={campaign.id} screenshotId={saved.screenshotId} screenshotUrl={saved.screenshotUrl} />
                  <a href={saved.link} target="_blank" rel="noopener noreferrer" className="flex min-w-0 max-w-full items-center gap-2 font-medium text-black underline underline-offset-4 hover:no-underline">
                    <span className="truncate">{saved.link}</span> <ExternalLink className="h-4 w-4 shrink-0" />
                  </a>
                  {isBrandView && saved.status !== 'Verified' && (
                    <div className="flex gap-2 sm:ml-auto">
                      <Button size="sm" variant="outline" className="text-red-700" onClick={() => { setIssueFor(id); setIssueText(saved.issue || ''); }} disabled={isBusy}>
                        {saved.status === 'Rejected' ? 'Edit Issue' : 'Raise Issue'}
                      </Button>
                      <Button size="sm" onClick={() => send({ type: 'verify', itemId: id })} disabled={isBusy}>Verify</Button>
                    </div>
                  )}
                </div>
              )}

              {isBrandView && issueFor === id && (
                <div className="space-y-3">
                  <TextArea
                    label="What needs to change?"
                    value={issueText}
                    onChange={(e) => setIssueText(e.target.value)}
                    maxLength={500}
                    placeholder="e.g. The link opens a private video. Please make it public."
                  />
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="outline" onClick={() => setIssueFor(null)} disabled={isBusy}>Close</Button>
                    <Button size="sm" onClick={() => handleRaiseIssue(id)} disabled={!issueText.trim() || isBusy}>Save Issue</Button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {isCreatorView && (
        <Button className="w-full sm:w-auto" onClick={submit} disabled={!allReadyToSubmit || isBusy}>
          Submit for Verification
        </Button>
      )}

      {isBrandView && allVerified && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-green-50 p-5">
          <p className="text-lg font-semibold leading-snug text-green-900">Everything is verified. You can pay the creator now.</p>
          <Button className="bg-green-700 hover:bg-green-800" onClick={() => send({ type: 'release_payment' })} disabled={isBusy}>
            {isBusy ? 'Releasing...' : 'Release Funds'}
          </Button>
        </div>
      )}

      {isBrandView && rejectedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-red-50 p-5">
          <div className="text-red-900">
            <p className="text-lg font-semibold leading-snug">{rejectedCount} item{rejectedCount > 1 ? 's need' : ' needs'} changes</p>
            <p>Finish checking the rest, then send the work back. The payment stays locked.</p>
          </div>
          <Button onClick={() => send({ type: 'send_back' })} disabled={isBusy}>Send Back to Creator</Button>
        </div>
      )}

    </Card>
  );
}
