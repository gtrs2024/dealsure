import { Link } from 'react-router-dom';
import { dealSteps, finishedStatuses, nextMoves, rupees, stepsDone } from '../../shared/campaignRules';
import type { Campaign, UserRole } from '../../shared/types';
import { cn } from '../lib/utils';
import { StatusBadge } from './StatusBadge';

/** One campaign in a list: who it is with, how far it is and whose move it is. */
export function CampaignRow({ campaign, role }: { campaign: Campaign; role: UserRole }) {
  const done = stepsDone(campaign);
  const isMyMove = nextMoves(campaign).includes(role);
  const partner = role === 'creator' ? campaign.brandName : campaign.creatorName;
  const people = role === 'reviewer' ? `${campaign.brandName} and ${campaign.creatorName}` : partner ? `With ${partner}` : 'No creator yet';
  const deadline = new Date(campaign.deadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <Link
      to={`/${role}/campaigns/${campaign.id}`}
      className="block rounded-2xl bg-white p-5 ring-black transition-shadow hover:ring-2 focus-visible:outline-none focus-visible:ring-2 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h3 className="text-xl font-semibold leading-tight tracking-tight text-black">{campaign.name}</h3>
          <p className="text-quiet">{people}, due {deadline}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {campaign.finalAmount && <p className="text-xl font-semibold leading-none text-black">{rupees(campaign.finalAmount)}</p>}
          <StatusBadge status={campaign.status} />
        </div>
      </div>
      <div className="mt-4 flex items-center gap-4">
        <div className="flex flex-1 gap-1.5" role="img" aria-label={`${done} of ${dealSteps.length} steps done`}>
          {dealSteps.map((name, index) => (
            <span key={name} className={cn('h-1 flex-1 rounded-full', index >= done ? 'bg-gray-200' : campaign.status === 'completed' ? 'bg-green-700' : 'bg-black')} />
          ))}
        </div>
        <p className={cn('text-sm leading-none', isMyMove ? 'font-semibold text-black' : 'text-quiet')}>
          {finishedStatuses.includes(campaign.status) ? 'Finished' : isMyMove ? 'Your move' : 'Waiting'}
        </p>
      </div>
    </Link>
  );
}
