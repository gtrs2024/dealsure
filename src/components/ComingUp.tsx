import { Link } from 'react-router-dom';
import { comingUp, monthNames } from '../../shared/overview';
import type { Campaign, Role } from '../../shared/types';
import { cn } from '../lib/utils';
import { Card, CardTitle } from './Card';

const shown = 4;

/** The next date in each open deal, and who has to act. */
export function ComingUp({ campaigns, role, now }: { campaigns: Campaign[]; role: Role; now: number }) {
  const dates = comingUp(campaigns, role, now);

  return (
    <Card>
      <CardTitle>Coming up</CardTitle>
      {dates.length === 0 && <p className="mt-3 text-quiet">No dates to watch. You have no active campaigns.</p>}
      <ul className="mt-3 divide-y divide-gray-200">
        {dates.slice(0, shown).map(({ campaign, date, isLate, title, detail }) => {
          const day = new Date(date);
          return (
            <li key={campaign.id}>
              <Link to={`/${role}/campaigns/${campaign.id}`} className="group flex gap-4 py-3.5 leading-snug focus-visible:outline-2 focus-visible:outline-black">
                <p className={cn('w-13 shrink-0 text-center', isLate ? 'text-red-700' : 'text-black')}>
                  <span className="block text-[1.625rem] leading-none font-bold">{day.getDate()}</span>
                  <span className={cn('text-xs leading-tight', !isLate && 'text-quiet')}>{monthNames[day.getMonth()].slice(0, 3)}</span>
                </p>
                <div className="min-w-0 wrap-anywhere">
                  <p className={cn('font-medium underline-offset-4 group-hover:underline', isLate ? 'text-red-700' : 'text-black')}>{title}</p>
                  <p className="text-sm text-quiet">{detail}</p>
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
      {dates.length > shown && (
        <Link to={`/${role}/campaigns`} className="mt-2 inline-block font-medium text-black underline underline-offset-4">See all {dates.length} active campaigns</Link>
      )}
    </Card>
  );
}
