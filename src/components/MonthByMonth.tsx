import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDuration, rupees } from '../../shared/campaignRules';
import { chartLines, monthNames, monthsOf, paidYears, partnerName, yearFacts } from '../../shared/overview';
import type { Campaign, Role } from '../../shared/types';
import { cn } from '../lib/utils';
import { Card, CardTitle } from './Card';

const deals = (count: number) => `${count} deal${count === 1 ? '' : 's'}`;

interface MonthByMonthProps {
  campaigns: Campaign[];
  role: Role;
  now: number;
}

/** The money that was released, month by month. Every block in a bar is one finished deal. */
export function MonthByMonth({ campaigns, role, now }: MonthByMonthProps) {
  const today = new Date(now);
  const [chosenYear, setChosenYear] = useState<number>();
  const [chosenMonth, setChosenMonth] = useState<number>();

  const years = paidYears(campaigns, now);
  const hasMoney = (year: number) => monthsOf(campaigns, year).some(({ total }) => total > 0);
  // Opens on the latest money, so it isn't empty at the start of a new year or month.
  const year = chosenYear ?? years.findLast(hasMoney);
  if (year === undefined) return null;

  const months = monthsOf(campaigns, year);
  const month = chosenMonth ?? Math.max(0, months.findLastIndex(({ total }) => total > 0));
  const facts = yearFacts(months);
  const lines = chartLines(Math.max(...months.map(({ total }) => total)));
  const highest = lines[lines.length - 1];

  const { deals: paid, total } = months[month];
  const isThisMonth = year === today.getFullYear() && month === today.getMonth();
  const before = month > 0 ? months[month - 1] : monthsOf(campaigns, year - 1)[11];
  const difference = total - before.total;
  const change = difference === 0 ? 'the same as' : `${rupees(Math.abs(difference))} ${difference > 0 ? 'more' : 'less'} than`;
  // The very first month with money has nothing to be compared with.
  const isFirst = year === years[0] && months.slice(0, month).every((each) => each.deals.length === 0);
  const comparison = isFirst ? '' : `, ${change} ${monthNames[(month + 11) % 12]}`;

  return (
    <Card>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div>
          <CardTitle>Month by month</CardTitle>
          <p className="text-quiet">Each block is one finished deal. Press a month to see its deals.</p>
        </div>
        {years.length > 1 && (
          <div role="group" aria-label="Year" className="flex flex-wrap rounded-2xl bg-paper p-1">
            {years.map((each) => (
              <button
                key={each}
                type="button"
                aria-pressed={each === year}
                onClick={() => {
                  setChosenYear(each);
                  setChosenMonth(undefined);
                }}
                className={cn('rounded-xl px-4 py-1 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-black', each === year ? 'bg-white text-black' : 'text-quiet hover:text-black')}
              >
                {each}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-8">
        <div className="flex min-h-64 gap-2.5 pt-6 lg:min-h-76">
          {/* The amounts repeat what the bars and the month say, so they are left out on a phone. */}
          <div aria-hidden="true" className="relative mb-8 hidden text-right text-xs leading-none text-quiet sm:block">
            <span className="invisible">{rupees(highest)}</span>
            {lines.map((line) => <span key={line} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(line / highest) * 100}%` }}>{rupees(line)}</span>)}
          </div>
          <div className="relative min-w-0 flex-1">
            <div aria-hidden="true" className="absolute inset-x-0 top-0 bottom-8">
              {lines.map((line) => <div key={line} className={cn('absolute inset-x-0 border-t', line === 0 ? 'border-gray-400' : 'border-gray-200')} style={{ bottom: `${(line / highest) * 100}%` }} />)}
            </div>
            <div role="group" aria-label={`Months of ${year}`} className="relative grid h-full grid-cols-12">
              {months.map((each, index) => {
                const isChosen = index === month;
                // The best month keeps its amount, unless it would run into the chosen one.
                const showsTotal = isChosen || (index === facts?.bestMonth && Math.abs(index - month) > 1);
                return (
                  <button
                    key={monthNames[index]}
                    type="button"
                    aria-pressed={isChosen}
                    aria-label={`${monthNames[index]} ${year}: ${each.total > 0 ? `${rupees(each.total)} from ${deals(each.deals.length)}` : 'no finished deals'}`}
                    disabled={year === today.getFullYear() && index > today.getMonth()}
                    onClick={() => setChosenMonth(index)}
                    className="group grid min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)_2rem] rounded-xl focus-visible:outline-2 focus-visible:outline-black"
                  >
                    <span className="flex flex-col items-center justify-end">
                      {each.total > 0 && (
                        <>
                          <span className={cn(
                            'relative mb-1.5 hidden rounded-md bg-white text-xs leading-none font-semibold whitespace-nowrap text-black',
                            // Long amounts at the ends grow inwards, so they stay inside the chart.
                            index === 0 && 'self-start',
                            index === 11 && 'self-end',
                            showsTotal ? 'sm:block' : 'group-hover:z-10 sm:group-hover:block sm:group-focus-visible:block',
                          )}
                          >
                            {rupees(each.total)}
                          </span>
                          <span className="flex min-h-1 w-3.5 shrink-0 flex-col-reverse gap-0.5 sm:w-6" style={{ height: `${(each.total / highest) * 100}%` }}>
                            {each.deals.map(({ id, finalAmount }) => (
                              <span
                                key={id}
                                className={cn('min-h-px basis-0 transition-colors last:rounded-t', isChosen ? 'bg-green-700' : 'bg-paid group-hover:bg-green-700')}
                                style={{ flexGrow: finalAmount }}
                              />
                            ))}
                          </span>
                        </>
                      )}
                    </span>
                    <span className="flex items-end justify-center text-xs leading-none">
                      <span className={cn('rounded-lg px-1.5 py-1.5 sm:px-2.5', isChosen ? 'bg-black font-semibold text-white' : 'text-quiet group-hover:text-black group-disabled:text-gray-400')}>
                        <span className="sm:hidden">{monthNames[index][0]}</span>
                        <span className="hidden sm:inline">{monthNames[index].slice(0, 3)}</span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <section aria-live="polite" className="rounded-2xl bg-paper p-5 sm:p-6">
          <h4 className="text-xl leading-tight font-semibold tracking-tight text-black">{monthNames[month]}</h4>
          <p className="mt-2.5 text-[2.125rem] leading-none font-bold tracking-tight text-black">{rupees(total)}</p>
          <p className="mt-1.5 text-sm leading-snug text-quiet">
            {paid.length === 0 ? `No finished deals${isThisMonth ? ' yet' : ''}` : `From ${deals(paid.length)}${isThisMonth ? ' so far' : ''}${comparison}`}
          </p>
          {paid.length > 0 && (
            <ul className="mt-4 max-h-64 divide-y divide-gray-300 overflow-y-auto border-t border-gray-300">
              {paid.map((campaign) => (
                <li key={campaign.id} className="flex justify-between gap-3 py-3 leading-tight last:pb-0">
                  <div className="min-w-0 wrap-anywhere">
                    <Link to={`/${role}/campaigns/${campaign.id}`} className="font-semibold text-black underline-offset-4 hover:underline focus-visible:underline">{campaign.name}</Link>
                    <p className="text-sm text-quiet">{partnerName(campaign, role)}, {new Date(campaign.endedAt!).getDate()} {monthNames[month].slice(0, 3)}</p>
                  </div>
                  <p className="font-semibold text-black">{rupees(campaign.finalAmount ?? 0)}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {facts && (
        <dl className="mt-6 grid gap-x-8 gap-y-4 border-t border-gray-200 pt-6 sm:grid-cols-3">
          {[
            { value: rupees(facts.averagePrice), label: facts.count === 1 ? 'Price of 1 deal' : `Average price of ${facts.count} deals` },
            { value: monthNames[facts.bestMonth], label: `${role === 'creator' ? 'Best' : 'Highest'} month, with ${rupees(months[facts.bestMonth].total)}` },
            ...(facts.releaseTime === undefined ? [] : [{ value: formatDuration(facts.releaseTime), label: role === 'creator' ? 'Average wait for payment after sending work' : 'Average time to release payment' }]),
          ].map(({ value, label }) => (
            <div key={label} className="flex flex-col">
              <dt className="order-2 text-sm leading-snug text-quiet">{label}</dt>
              <dd className="text-2xl leading-tight font-bold tracking-tight text-black">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Card>
  );
}
