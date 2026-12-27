import { formatDuration } from '../../shared/campaignRules';
import type { BrandRecord } from '../../shared/types';

/** A brand's real numbers, so a creator can judge it before joining. */
export function BrandRecordCard({ record }: { record: BrandRecord }) {
  const { completed, cancelled, missedReviews, releaseTime } = record;
  const isNew = completed + cancelled + missedReviews === 0;
  const counts = [
    { label: 'Completed', value: completed, detail: 'The payment was released' },
    { label: 'Cancelled', value: cancelled, detail: 'By the brand, after a creator joined' },
    { label: 'Missed reviews', value: missedReviews, detail: 'DealSure had to step in' },
  ];

  return (
    <section className="rounded-2xl bg-paper p-5 sm:p-6">
      <h3 className="text-xl font-semibold leading-tight tracking-tight text-black">Brand payment record</h3>
      <p className="text-sm text-quiet">From its deals on DealSure in the last 12 months</p>
      {isNew ? (
        <p className="mt-4 text-lg font-medium leading-snug text-black">New brand. It has no finished deals on DealSure yet.</p>
      ) : (
        <>
          {releaseTime && (
            <div className="mt-5">
              <p className="text-[2.25rem] font-bold leading-none tracking-tight text-black">{formatDuration(releaseTime.average)}</p>
              <p className="mt-1 text-quiet">
                Average time to release payment
                {completed > 1 && `, ranging from ${formatDuration(releaseTime.fastest)} to ${formatDuration(releaseTime.slowest)}`}
              </p>
            </div>
          )}
          <dl className="mt-5 grid grid-cols-3 gap-4">
            {counts.map(({ label, value, detail }) => (
              <div key={label} className="flex flex-col">
                <dt className="order-2 font-medium leading-tight text-black">{label}</dt>
                <dd className="order-1 text-[1.75rem] font-bold leading-none text-black">{value}</dd>
                <dd className="order-3 mt-1 text-xs leading-snug text-quiet">{detail}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </section>
  );
}
