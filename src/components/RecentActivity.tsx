import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDate } from '../../shared/campaignRules';
import { recentEvents } from '../../shared/overview';
import type { Campaign, Role } from '../../shared/types';
import { Button } from './Button';
import { Card, CardTitle } from './Card';

/** What happened in all deals together, newest first. */
export function RecentActivity({ campaigns, role }: { campaigns: Campaign[]; role: Role }) {
  const [shown, setShown] = useState(4);
  const events = recentEvents(campaigns, role);

  return (
    <Card>
      <CardTitle>Recent activity</CardTitle>
      <ol className="mt-5">
        {events.slice(0, shown).map(({ id, campaign, text, timestamp }) => (
          <li key={id} className="relative border-l-2 border-gray-200 pb-4.5 pl-5 last:border-transparent last:pb-0">
            <span className="absolute top-1.5 -left-[7px] h-3 w-3 rounded-full bg-black ring-4 ring-white" />
            <p className="leading-snug font-medium wrap-anywhere text-black">{text}</p>
            <p className="text-sm leading-snug wrap-anywhere text-quiet">
              <Link to={`/${role}/campaigns/${campaign.id}`} className="underline-offset-4 hover:text-black hover:underline focus-visible:underline">{campaign.name}</Link>, {formatDate(timestamp)}
            </p>
          </li>
        ))}
      </ol>
      {events.length > shown && <Button variant="outline" size="sm" className="mt-5" onClick={() => setShown(shown + 10)}>Show older</Button>}
    </Card>
  );
}
