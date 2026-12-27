import { Plus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { finishedStatuses, nextMoves, paymentIsLocked, rupees } from '../../shared/campaignRules';
import { monthsOf, paidYears, totalPrice } from '../../shared/overview';
import type { Role } from '../../shared/types';
import { useCampaigns } from '../contexts/CampaignContext';
import { useNow } from '../lib/useNow';
import { Button } from './Button';
import { CampaignRow } from './CampaignRow';
import { ComingUp } from './ComingUp';
import { DashboardLayout } from './DashboardLayout';
import { FirstSteps } from './FirstSteps';
import { MonthByMonth } from './MonthByMonth';
import { PageHeader } from './PageHeader';
import { RecentActivity } from './RecentActivity';

const wording = {
  brand: { text: 'Your deals with creators, and what needs you next.', button: 'Create Campaign', to: '/brand/campaigns/new', total: 'Spent', noMoney: 'Your spending by month appears here once you release your first payment.' },
  creator: { text: 'Your deals with brands, and what needs you next.', button: 'Join Campaign', to: '/creator/campaigns/join', total: 'Earned', noMoney: 'Your earnings by month appear here once your first payment is released.' },
};

/** The dashboard for a brand or a creator. */
export function Overview({ role }: { role: Role }) {
  const navigate = useNavigate();
  const now = useNow();
  const { campaigns, isLoading, error } = useCampaigns();
  const { text, button, to, total, noMoney } = wording[role];

  const active = campaigns.filter(({ status }) => !finishedStatuses.includes(status));
  const myMoves = active.filter((campaign) => nextMoves(campaign).includes(role));
  const locked = totalPrice(active.filter(paymentIsLocked));
  const thisYear = new Date(now).getFullYear();
  const paidThisYear = totalPrice(monthsOf(campaigns, thisYear).flatMap(({ deals }) => deals));

  return (
    <DashboardLayout role={role}>
      <div className="mx-auto max-w-5xl space-y-8">
        <PageHeader title="Dashboard" text={text}>
          <Button onClick={() => navigate(to)}><Plus className="mr-2 h-5 w-5" />{button}</Button>
        </PageHeader>
        {error && <p role="alert" className="text-red-700">{error}</p>}

        {!isLoading && !error && campaigns.length === 0 && <FirstSteps role={role} />}

        {campaigns.length > 0 && (
          <>
            {/* Black means locked money, as it does on each campaign. */}
            <dl className="grid overflow-hidden rounded-3xl bg-white sm:grid-cols-3">
              <div className={`flex flex-col p-6 sm:p-7 ${locked > 0 ? 'bg-black text-white' : ''}`}>
                <dt className={locked > 0 ? 'text-gray-300' : 'text-quiet'}>Locked right now</dt>
                <dd className="mt-1 text-[2.5rem] font-bold leading-none tracking-tight">{rupees(locked)}</dd>
              </div>
              <div className="flex flex-col p-6 sm:p-7">
                <dt className="text-quiet">{total} in {thisYear}</dt>
                <dd className="mt-1 text-[2.5rem] font-bold leading-none tracking-tight">{rupees(paidThisYear)}</dd>
              </div>
              <div className="flex flex-col p-6 sm:p-7">
                <dt className="text-quiet">Active campaigns</dt>
                <dd className="mt-1 text-[2.5rem] font-bold leading-none tracking-tight">{active.length}</dd>
              </div>
            </dl>

            <section className="space-y-3">
              <h3 className="text-2xl font-semibold tracking-tight text-black">Your move</h3>
              {myMoves.map((campaign) => <CampaignRow key={campaign.id} campaign={campaign} role={role} />)}
              {myMoves.length === 0 && <p className="text-lg text-quiet">Nothing needs you right now.</p>}
            </section>

            {paidYears(campaigns, now).length > 0
              ? <MonthByMonth campaigns={campaigns} role={role} now={now} />
              : <p className="text-lg text-quiet">{noMoney}</p>}

            <div className="grid gap-5 lg:grid-cols-2">
              <ComingUp campaigns={campaigns} role={role} now={now} />
              <RecentActivity campaigns={campaigns} role={role} />
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
