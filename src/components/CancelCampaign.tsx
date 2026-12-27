import { useState } from 'react';
import { Card, CardTitle } from './Card';
import { Button } from './Button';
import { fieldStyle } from './Field';
import { useCampaigns } from '../contexts/CampaignContext';
import { useAction } from '../lib/useAction';
import { useNow } from '../lib/useNow';
import { cancelProblem, finishedStatuses, leavingOutcome, leavingReasons, leavingReasonsFor, paymentIsLocked, rupees } from '../../shared/campaignRules';
import type { Campaign, LeavingReason, Role } from '../../shared/types';

/** Ends a campaign. After both sides have signed, it first shows what the contract says about leaving. */
export function CancelCampaign({ campaign, role }: { campaign: Campaign; role: Role }) {
  const { act } = useCampaigns();
  const { isBusy, error, run } = useAction();
  const [isConfirming, setIsConfirming] = useState(false);
  const [reason, setReason] = useState<LeavingReason | ''>('');
  const now = useNow();

  if (finishedStatuses.includes(campaign.status)) return null;

  const problem = cancelProblem(campaign, role, now);
  const outcome = leavingOutcome(campaign, role, reason || undefined, now);
  const isLeaving = outcome?.by === role;
  const other = (role === 'brand' ? campaign.creatorName : campaign.brandName) ?? 'the other side';
  const amount = rupees(campaign.finalAmount ?? 0);
  const refund = !paymentIsLocked(campaign) ? '' : role === 'brand' ? `${amount} comes back to you. ` : `${amount} goes back to ${other}. `;

  let consequence = "This ends the campaign for both sides and can't be undone.";
  if (outcome?.isNotDelivered) consequence = `The work wasn't delivered in time, so ${other} counts as having left midway and owes you ${rupees(outcome.compensation)}.`;
  else if (outcome?.reason) consequence = `${other} can ask you for proof of this reason. Without it, you owe compensation under clause 6 of the contract.`;
  else if (outcome) consequence = `You will owe ${other} ${rupees(outcome.compensation)}, as clause 6 of the contract says. Your DealSure record will show that you left.`;

  const handleCancel = async () => {
    await run(() => act(campaign.id, { type: 'cancel', reason: reason || undefined }));
    setIsConfirming(false);
  };

  return (
    <Card className="space-y-4">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <CardTitle className="text-xl">{isLeaving ? 'Leave this deal' : 'Cancel this campaign'}</CardTitle>
          <p className="mt-1 text-quiet" aria-live="polite">{problem || refund + consequence}</p>
        </div>
        {!problem && !isConfirming && (
          <Button size="sm" variant="outline" className="shrink-0 border-red-200 text-red-600 hover:bg-red-50" onClick={() => setIsConfirming(true)}>
            {isLeaving ? 'Leave Deal' : 'Cancel Campaign'}
          </Button>
        )}
      </div>
      {!problem && isConfirming && (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end">
          {isLeaving && (
            <label className="min-w-0 flex-1">
              <span className="mb-1 block font-medium text-gray-700">Why are you leaving?</span>
              <select className={fieldStyle} value={reason} onChange={(e) => setReason(e.target.value as LeavingReason | '')}>
                <option value="">None of the reasons the contract allows</option>
                {leavingReasonsFor(campaign).map((key) => <option key={key} value={key}>{leavingReasons[key]}</option>)}
              </select>
            </label>
          )}
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => { setIsConfirming(false); setReason(''); }} disabled={isBusy}>{isLeaving ? 'Stay' : 'Keep Campaign'}</Button>
            <Button className="bg-red-600 hover:bg-red-700" onClick={handleCancel} disabled={isBusy}>
              {isBusy ? 'Ending...' : isLeaving ? 'Yes, Leave' : 'Yes, Cancel It'}
            </Button>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-red-700">{error}</p>}
    </Card>
  );
}
