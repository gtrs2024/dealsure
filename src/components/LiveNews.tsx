import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import type { UserRole } from '../../shared/types';
import { useCampaigns } from '../contexts/CampaignContext';

const visibleFor = 8_000;

/** Says in one line what the other side just did, so a page never changes without a reason. It floats, so nothing moves under the cursor, and clicks go through it to the page. */
export function LiveNews({ role }: { role: UserRole }) {
  const { news, clearNews } = useCampaigns();
  const { pathname } = useLocation();

  useEffect(() => {
    if (!news) return;
    const timer = setTimeout(clearNews, visibleFor);
    return () => clearTimeout(timer);
  }, [news, clearNews]);

  const deal = news && `/${role}/campaigns/${news.campaign.id}`;
  return (
    // Always there, because screen readers only announce changes inside a region they already know.
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-24 z-30 flex justify-center lg:bottom-8 lg:left-68">
      {news && deal && (
        <div key={news.id} className="live-news flex max-w-xl items-center gap-5 rounded-2xl bg-black px-5 py-3.5 text-white ring-1 ring-white/30">
          <p className="min-w-0 leading-snug wrap-anywhere">
            <span className="font-semibold">{news.text}</span>
            {!pathname.startsWith(deal) && <span className="block text-sm text-gray-300">{news.campaign.name}</span>}
          </p>
          {!pathname.startsWith(deal) && (
            <Link to={deal} onClick={clearNews} className="pointer-events-auto shrink-0 rounded-xl bg-white px-4 py-2 font-semibold text-black hover:bg-gray-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
              Open
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
