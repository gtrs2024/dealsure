import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardTitle } from './Card';
import { Button } from './Button';
import { DealScene } from './DealScene';
import { Field } from './Field';
import { Modal } from './Modal';
import { ReviewDecision } from './ReviewDecision';
import { useCampaigns } from '../contexts/CampaignContext';
import { useAction } from '../lib/useAction';
import { deliverableSummary, finishedStatuses, nextMoves, requiredDeliverables, rupees, timeLimits } from '../../shared/campaignRules';
import type { Campaign, UserRole } from '../../shared/types';
import { Loader2 } from 'lucide-react';

/** Tells each person what to do next, or who they are waiting for. */
export function ActionBox({ campaign, role }: { campaign: Campaign; role: UserRole }) {
  const { act } = useCampaigns();
  const { isBusy, error, run } = useAction();
  const navigate = useNavigate();
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [isCountering, setIsCountering] = useState(false);
  const [showLockModal, setShowLockModal] = useState(false);

  const { status, currentProposal: proposal } = campaign;
  if (status === 'waiting' || finishedStatuses.includes(status)) return null;

  const movers = nextMoves(campaign);
  const isMyMove = movers.includes(role);
  const [mover] = movers;
  const waitingFor = mover === 'brand' ? campaign.brandName : mover === 'creator' ? campaign.creatorName : 'DealSure';
  const agreedAmount = rupees(campaign.finalAmount ?? 0);
  const items = requiredDeliverables(campaign);
  const itemCount = items.length;
  const checked = items.map(({ id }) => campaign.submissions?.[id]?.status);
  const checkingText = checked.every((item) => item === 'Verified') ? `You have approved all the work. Release ${agreedAmount} to pay ${campaign.creatorName}.`
    : checked.includes('Submitted') ? 'Open each item below. Verify it, or raise an issue and say what to change.'
    : `You have checked all the work. Send it back below, so ${campaign.creatorName} can make the changes.`;

  const handleSendProposal = async () => {
    const sent = await run(() => act(campaign.id, { type: 'propose', amount: Number(amount), note }));
    if (!sent) return;
    setAmount('');
    setNote('');
    setIsCountering(false);
  };

  const handleAcceptProposal = () => run(() => act(campaign.id, { type: 'accept_proposal' }));

  const handleLockPayment = async () => {
    await run(() => act(campaign.id, { type: 'lock_payment' }));
    setShowLockModal(false);
  };

  const offerForm = (button: string) => (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your price (₹)" type="number" min="1" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 45000" />
        <Field label="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Any details" />
      </div>
      <Button onClick={handleSendProposal} disabled={!amount || isBusy}>{button}</Button>
    </div>
  );

  return (
    <Card className={isMyMove ? 'ring-2 ring-black' : undefined}>
      <CardTitle>{isMyMove ? 'Your move' : `Waiting for ${waitingFor}`}</CardTitle>
      {error && <p role="alert" className="mt-3 text-red-700">{error}</p>}

      <div className="mt-2 space-y-5 text-quiet">
        {status === 'accepted' && (isMyMove ? (
          <>
            <p>Name your price for this work. If the brand accepts it, you both sign a contract with this price.</p>
            {offerForm('Send Proposal')}
          </>
        ) : <p>The creator is deciding on a price. You can accept it or make a counter-offer.</p>)}

        {status === 'payment_proposal' && proposal && (isMyMove ? (
          <>
            <p>
              The {proposal.proposedBy} offers <span className="font-semibold text-black">{rupees(proposal.amount)}</span>
              {proposal.note && <> with the note “{proposal.note}”</>}. Accepting puts it in the contract you both sign: {deliverableSummary(campaign)}, by {new Date(campaign.deadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}.
            </p>
            {isCountering ? offerForm('Send Counter') : (
              <div className="flex flex-wrap gap-3">
                <Button onClick={handleAcceptProposal} disabled={isBusy}>Accept {rupees(proposal.amount)}</Button>
                <Button variant="outline" onClick={() => { setAmount(String(proposal.amount)); setIsCountering(true); }} disabled={isBusy}>Counter Offer</Button>
              </div>
            )}
          </>
        ) : <p>You offered {rupees(proposal.amount)}. They can accept it or make a counter-offer.</p>)}

        {status === 'signing' && (isMyMove ? (
          <>
            <p>The price is agreed at {agreedAmount}. Read the full contract and sign it.{movers.length === 1 && ' The other side has already signed.'}</p>
            <Button onClick={() => navigate(`/${role}/campaigns/${campaign.id}/sign`)}>Read & Sign Contract</Button>
          </>
        ) : <p>You have signed. The contract becomes binding when they sign too.</p>)}

        {status === 'payment_lock_pending' && (isMyMove ? (
          <>
            <p>Lock {agreedAmount} so {campaign.creatorName} can start. It is only released once the work is approved.</p>
            <Button onClick={() => setShowLockModal(true)}>Lock Payment</Button>
          </>
        ) : <p>Don't start the work yet. You'll see the money locked here first.</p>)}

        {status === 'in_progress' && (isMyMove ? (
          <p>
            {campaign.sentBackAt
              ? 'Some of the work needs changes. Update the flagged items below and submit again.'
              : 'When the work is live, add the link and screenshot for each item below.'}
          </p>
        ) : <p>You'll get {timeLimits.brandCheck} days to check the work once it is submitted.</p>)}

        {status === 'awaiting_verification' && (isMyMove
          ? <p>{checkingText}</p>
          : <p>You don't need to do anything. If they go silent, DealSure steps in.</p>)}

        {status === 'under_review' && (isMyMove ? <ReviewDecision campaign={campaign} /> : (
          <p>
            {role === 'brand'
              ? "You didn't respond in time, even after the reminders, so DealSure will decide about the payment."
              : "You don't need to do anything. Your payment is still locked."}
          </p>
        ))}
      </div>

      {/* The other side can still cancel while this is open. */}
      {showLockModal && status === 'payment_lock_pending' && (
        <Modal label={`Lock ${agreedAmount}`} isBusy={isBusy} onClose={() => setShowLockModal(false)}>
          <div className="deal-surface p-6 sm:p-8" data-dark={isBusy}>
            <h3 className="text-[2rem] font-semibold leading-none tracking-tight">{isBusy ? `Locking ${agreedAmount}` : `Lock ${agreedAmount}?`}</h3>
            <p className="deal-soft mt-3 leading-snug">
              It is held until you approve the work. You have {timeLimits.brandCheck} days to check it. If you don't respond, we remind you for {timeLimits.reminders} day, then DealSure checks the work and can release the payment.
            </p>
            <DealScene
              step={isBusy ? 1 : 0}
              amount={agreedAmount}
              work={`${itemCount} item${itemCount > 1 ? 's' : ''}`}
              brand="You"
              creator={campaign.creatorName || 'Creator'}
              isChecked={false}
              className="my-2 h-[230px]"
            />
            <div className="flex gap-3">
              <Button variant="outline" className="flex-1" onClick={() => setShowLockModal(false)} disabled={isBusy}>Not Yet</Button>
              <Button className="flex-1" onClick={handleLockPayment} disabled={isBusy}>
                {isBusy ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Locking</> : 'Confirm & Lock'}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </Card>
  );
}
