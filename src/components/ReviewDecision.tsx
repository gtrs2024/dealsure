import { useState } from 'react';
import { rupees } from '../../shared/campaignRules';
import type { Campaign, CampaignAction } from '../../shared/types';
import { useCampaigns } from '../contexts/CampaignContext';
import { useAction } from '../lib/useAction';
import { Button } from './Button';
import { TextArea } from './Field';

/** Where DealSure's reviewer decides a deal the brand didn't respond to. */
export function ReviewDecision({ campaign }: { campaign: Campaign }) {
  const { act } = useCampaigns();
  const { isBusy, error, run } = useAction();
  const [isSendingBack, setIsSendingBack] = useState(false);
  const [issue, setIssue] = useState('');
  const send = (action: CampaignAction) => run(() => act(campaign.id, action));

  return (
    <div className="space-y-4">
      <p>
        The brand didn't respond. Compare the submitted work with the signed agreement below. If it matches, release the payment. If not, send it back and say what is missing.
      </p>
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {isSendingBack ? (
        <div className="space-y-3">
          <TextArea
            label="What doesn't match the agreement?"
            value={issue}
            onChange={(e) => setIssue(e.target.value)}
            maxLength={500}
            placeholder="e.g. The agreement asks for 2 Stories, but both links open the same one."
          />
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => send({ type: 'review_send_back', issue })} disabled={!issue.trim() || isBusy}>Send Back to Creator</Button>
            <Button variant="outline" onClick={() => setIsSendingBack(false)} disabled={isBusy}>Close</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button onClick={() => send({ type: 'review_approve' })} disabled={isBusy}>
            {isBusy ? 'Processing...' : `Approve & Release ${rupees(campaign.finalAmount ?? 0)}`}
          </Button>
          <Button variant="outline" onClick={() => setIsSendingBack(true)} disabled={isBusy}>It Doesn't Match</Button>
        </div>
      )}
    </div>
  );
}
