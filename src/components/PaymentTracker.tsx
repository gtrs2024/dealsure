import { dealSteps, dealTimer, formatDate, formatDuration, leavingReasons, paymentIsLocked, requiredDeliverables, rupees, stepsDone, timeLimits, type DealTimer } from '../../shared/campaignRules';
import type { Campaign, UserRole } from '../../shared/types';
import { useNow } from '../lib/useNow';
import { cn } from '../lib/utils';
import { DealScene } from './DealScene';

const shortDate = (date: string) =>
  new Date(date).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

/** What the picture shows: where the money and the work are right now. */
function sceneStep({ status }: Campaign) {
  if (status === 'in_progress') return 1;
  if (status === 'awaiting_verification' || status === 'under_review') return 3;
  return status === 'completed' ? 4 : 0;
}

function timerText({ waitingFor, endsAt, isReminderDay }: DealTimer, now: number) {
  const until = formatDate(endsAt);
  const left = formatDuration(endsAt - now);
  if (waitingFor === 'reviewer') return `The brand didn't respond, so DealSure is comparing the work with the signed agreement. Decision expected by ${until}.`;
  if (waitingFor === 'creator') {
    return now < endsAt
      ? `The creator has ${left} to fix and resubmit the work, until ${until}. After that, the brand can cancel and get the payment back.`
      : "The creator didn't resubmit in time. The brand can now cancel and get the payment back.";
  }
  return isReminderDay
    ? `The brand missed its ${timeLimits.brandCheck} days. It is getting 3 emails and 1 phone call until ${until}. If it still doesn't respond, DealSure checks the work itself.`
    : `The brand has ${left} to check it, until ${until}. If it doesn't, DealSure sends reminders for ${timeLimits.reminders} day, then checks the work itself.`;
}

/** What the contract says about a deal that ended early. */
function leavingText({ leaving, brandName, creatorName = 'The creator' }: Campaign) {
  if (!leaving) return '';
  const [side, other] = leaving.by === 'brand' ? [brandName, creatorName] : [creatorName, brandName];
  if (leaving.reason) return ` ${side} left and gave this reason: “${leavingReasons[leaving.reason]}”. ${other} can ask for proof.`;
  return ` ${side} ${leaving.isNotDelivered ? "didn't deliver in time" : 'left midway'} and owes ${other} ${rupees(leaving.compensation)} under clause 6 of the contract. DealSure records this but doesn't collect it.`;
}

/** The deal in one headline and one line of detail. */
function summary(campaign: Campaign, timer: DealTimer | null, now: number): { title: string; text: string } {
  const amount = rupees(campaign.finalAmount ?? campaign.currentProposal?.amount ?? 0);
  switch (campaign.status) {
    case 'waiting':
      return { title: 'Waiting for a creator to join.', text: `Share the code ${campaign.id} with the creator you want to work with.` };
    case 'accepted':
      return { title: 'Next, agree on a price.', text: 'The creator makes the first offer.' };
    case 'payment_proposal':
      return { title: `${amount} is on the table.`, text: `The ${campaign.currentProposal?.proposedBy} made this offer. The other side can accept it or make a counter-offer.` };
    case 'signing':
      return { title: `${amount} is agreed. Now sign.`, text: 'Both sides read the same contract and sign it. Then the brand locks the payment.' };
    case 'payment_lock_pending':
      return { title: `Both sides signed for ${amount}.`, text: 'Work starts once the brand locks the payment.' };
    case 'in_progress':
      return {
        title: timer ? 'The work needs changes.' : `${amount} is locked.`,
        text: timer ? timerText(timer, now) : 'The money is set aside, so the creator can start on the work.',
      };
    case 'awaiting_verification':
      return { title: timer?.isReminderDay ? 'The brand is late.' : 'The work is being checked.', text: timer ? timerText(timer, now) : 'The brand is checking the submitted work.' };
    case 'under_review':
      return { title: 'DealSure is checking the work.', text: timer ? timerText(timer, now) : '' };
    case 'completed':
      return { title: 'The creator has been paid.', text: `${amount} was released${campaign.endedAt ? ` on ${formatDate(campaign.endedAt)}` : ''}.` };
    case 'cancelled':
      return {
        title: campaign.lockedAt ? `${amount} went back to the brand.` : 'This deal was cancelled.',
        text: `${campaign.lockedAt ? 'The deal was cancelled' : 'No payment had been locked. It ended'}${campaign.endedAt ? ` on ${formatDate(campaign.endedAt)}` : ''}.${leavingText(campaign)}`,
      };
  }
}

/** The date or state under each of the five steps. */
function stepNotes(campaign: Campaign, timer: DealTimer | null, now: number) {
  const { status, agreement, lockedAt, submittedAt, sentBackAt, endedAt } = campaign;
  const signedAt = agreement && [agreement.creatorSignedAt, agreement.brandSignedAt].sort()[1];
  const isCancelled = status === 'cancelled';
  const notes = [
    signedAt && shortDate(signedAt),
    lockedAt && shortDate(lockedAt),
    submittedAt ? shortDate(submittedAt) : sentBackAt && !isCancelled && 'Sent back',
    status === 'completed' ? 'Approved' : status === 'under_review' ? 'By DealSure' : submittedAt && timer && `${formatDuration(timer.endsAt - now)} left`,
    status === 'completed' && endedAt && shortDate(endedAt),
  ];
  return notes.map((note) => note || (isCancelled ? 'Cancelled' : 'Not yet'));
}

/** Shows both sides where the money and the work are, when each step happened, and any countdown that is running. */
export function PaymentTracker({ campaign, role }: { campaign: Campaign; role: UserRole }) {
  const now = useNow();
  const timer = dealTimer(campaign, now);
  const { title, text } = summary(campaign, timer, now);
  const notes = stepNotes(campaign, timer, now);
  const done = stepsDone(campaign);
  const isUrgent = timer !== null && (timer.isReminderDay || now >= timer.endsAt);
  const price = campaign.finalAmount ?? campaign.currentProposal?.amount;
  const workCount = requiredDeliverables(campaign).length;
  const reminders = paymentIsLocked(campaign) && campaign.status !== 'in_progress' ? campaign.reminders ?? [] : [];

  /** The step in progress fills up as its time runs out. */
  const fillOf = (index: number) => {
    if (index < done) return 1;
    const isTimed = timer && index === done && campaign.status !== 'cancelled';
    return isTimed ? Math.min(1, Math.max(0, (now - timer.startsAt) / (timer.endsAt - timer.startsAt))) : 0;
  };

  return (
    <section aria-label="Payment tracker" data-plain="true" data-dark={paymentIsLocked(campaign)} className="deal-surface overflow-hidden rounded-3xl p-6 sm:p-8">
      <div className="grid items-center gap-x-8 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div key={title} className="deal-caption">
          <h3 className="text-balance text-[clamp(2rem,3.4vw,2.9rem)] font-semibold leading-[1.02] tracking-tight">
            {campaign.status === 'completed' ? <mark className="deal-highlight">{title}</mark> : title}
          </h3>
          <p className={cn('mt-3 max-w-[46ch] text-lg leading-snug', isUrgent ? 'deal-alert' : 'deal-soft')}>{text}</p>
        </div>
        <DealScene
          step={sceneStep(campaign)}
          isApart={!campaign.agreement || campaign.status === 'cancelled'}
          amount={price ? rupees(price) : 'No price yet'}
          work={`${workCount} item${workCount > 1 ? 's' : ''}`}
          brand={role === 'brand' ? 'You' : campaign.brandName}
          creator={role === 'creator' ? 'You' : campaign.creatorName || 'Creator'}
          isChecked={campaign.status === 'completed'}
          className="h-[270px]"
        />
      </div>

      <ol className="mt-2 grid grid-cols-5 gap-1.5 sm:gap-3">
        {dealSteps.map((name, index) => (
          <li key={name}>
            <span className="deal-bar"><span className="deal-bar-fill" style={{ transform: `scaleX(${fillOf(index)})` }} /></span>
            <span className={cn('mt-2 block font-semibold leading-tight', index > done && 'deal-soft')}>{name}</span>
            <span className="deal-soft block text-xs leading-snug">{notes[index]}</span>
          </li>
        ))}
      </ol>

      {reminders.length > 0 && (
        <div className="mt-6">
          <p className="font-semibold">Reminders sent to the brand (simulated)</p>
          <ul className="mt-1 grid gap-x-8 sm:grid-cols-2">
            {reminders.map(({ title: reminder, sentAt }) => (
              <li key={reminder} className="flex justify-between gap-3 text-sm">
                <span>{reminder}</span>
                <span className="deal-soft">{formatDate(sentAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
