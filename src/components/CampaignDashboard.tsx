import { AboutPartner } from './AboutPartner';
import { Card, CardTitle } from './Card';
import { StatusBadge } from './StatusBadge';
import { ActionBox } from './ActionBox';
import { DeliverablesManager } from './DeliverablesManager';
import { BrandTerms } from './BrandTerms';
import { CancelCampaign } from './CancelCampaign';
import { ContractCard } from './ContractCard';
import { EmailsCard } from './EmailsCard';
import { HandleLinks } from './Handles';
import { PageHeader } from './PageHeader';
import { PaymentTracker } from './PaymentTracker';
import { useNow } from '../lib/useNow';
import { deadlinePassed, deliverableSummary, finishedStatuses, formatDate, rupees, timeLimits } from '../../shared/campaignRules';
import type { Campaign, UserRole } from '../../shared/types';
import { AlertTriangle } from 'lucide-react';

export function CampaignDashboard({ campaign, role }: { campaign: Campaign; role: UserRole }) {
  const now = useNow();
  const { agreement, creatorHandles, creatorRecord: record } = campaign;
  // Once the work is in, the deadline no longer matters: the countdown in the payment tracker does.
  const isWorkSubmitted = campaign.status === 'awaiting_verification' || campaign.status === 'under_review';
  const isDeadlineCrossed = deadlinePassed(campaign.deadline, now) && !isWorkSubmitted && !finishedStatuses.includes(campaign.status);

  const terms = [
    { label: 'Work', value: deliverableSummary(campaign) },
    { label: 'Price', value: campaign.finalAmount ? rupees(campaign.finalAmount) : 'Not agreed yet' },
    { label: 'Deadline', value: new Date(campaign.deadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) },
  ];
  const sides = [
    { side: 'Brand', name: campaign.brandName, signedAt: agreement?.brandSignedAt ?? campaign.signatures?.brand?.signedAt },
    { side: 'Creator', name: campaign.creatorName || 'Not joined yet', signedAt: agreement?.creatorSignedAt ?? campaign.signatures?.creator?.signedAt },
  ];

  return (
    <div className="space-y-5">
      <PageHeader title={campaign.name} text={`Campaign code ${campaign.id}`}>
        <StatusBadge status={campaign.status} className="px-4 py-1 text-sm" />
      </PageHeader>

      {isDeadlineCrossed && (
        <p className="flex items-center gap-3 rounded-2xl bg-red-100 px-5 py-4 font-medium text-red-900">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          The deadline has passed
        </p>
      )}

      <PaymentTracker campaign={campaign} role={role} />

      <ActionBox campaign={campaign} role={role} />

      <DeliverablesManager campaign={campaign} role={role} />

      <Card>
        <CardTitle>{agreement ? 'Signed agreement' : 'Campaign details'}</CardTitle>
        <dl className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-3">
          {terms.map(({ label, value }) => (
            <div key={label}>
              <dt className="text-sm text-quiet">{label}</dt>
              <dd className="text-lg font-medium leading-snug text-black">{value}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-6 grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {sides.map(({ side, name, signedAt }) => (
            <div key={side}>
              <p className="border-b-2 border-black pb-1 text-2xl font-semibold leading-tight text-black">{name}</p>
              <p className="mt-1 text-sm text-quiet">{side}{signedAt ? `, signed on ${formatDate(signedAt)}` : agreement ? '' : ', not signed yet'}</p>
              {side === 'Creator' && creatorHandles && (
                <>
                  <HandleLinks handles={creatorHandles} className="mt-2" />
                  {role !== 'creator' && <p className="mt-1 text-sm text-quiet">Given by the creator. DealSure hasn't checked who owns these accounts.</p>}
                </>
              )}
              {side === 'Creator' && record && (
                <p className="mt-1 text-sm text-black">
                  Last 12 months: {record.completed} deal{record.completed === 1 ? '' : 's'} completed, {record.left} left midway
                  {record.leftWithReason > 0 && ` (${record.leftWithReason} with a reason the contract allows)`}
                </p>
              )}
            </div>
          ))}
        </div>
        {agreement && (
          <p className="mt-6 max-w-[75ch] text-sm leading-relaxed text-quiet">
            Both sides signed this. The brand has {timeLimits.brandCheck} days to check submitted work, plus {timeLimits.reminders} day of reminders. After that, DealSure checks it and can release the payment. If work is sent back, the creator has {timeLimits.creatorFix} days to fix it.
            {campaign.contract && ' A side that leaves midway without an allowed reason owes the other 10% of the price.'}
          </p>
        )}
        {campaign.terms && <div className="mt-7"><BrandTerms campaign={campaign} /></div>}
      </Card>

      {/* Outside the agreement, because it isn't part of what they signed. */}
      {role !== 'reviewer' && campaign.partnerAbout && <Card><AboutPartner campaign={campaign} role={role} /></Card>}

      <Card>
        <CardTitle>Activity log</CardTitle>
        <ol className="mt-5">
          {campaign.activityLog.map(({ id, message, timestamp }) => (
            <li key={id} className="relative border-l-2 border-gray-200 pb-5 pl-5 last:border-transparent last:pb-0">
              <span className="absolute top-1.5 -left-[7px] h-3 w-3 rounded-full bg-black ring-4 ring-white" />
              <p className="font-medium leading-snug text-black">{message}</p>
              <p className="text-sm text-quiet">{formatDate(timestamp)}</p>
            </li>
          ))}
        </ol>
      </Card>

      <EmailsCard campaign={campaign} />

      <ContractCard campaign={campaign} />

      {role !== 'reviewer' && <CancelCampaign campaign={campaign} role={role} />}
    </div>
  );
}
