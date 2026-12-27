// The emails both sides get at the four main moments of a deal. Whoever sends them uses this wording.
import { dealTimer, deliverableSummary, deliveryDue, formatDate, rupees, timeLimits } from './campaignRules.ts';
import type { Campaign, CampaignStatus, EmailMessage, Role, UserRole } from './types';

const longDate = (date: string | number) => new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

/**
 * Returns what to tell each side after an action, or null when the action isn't one of the four moments.
 * `before` is the campaign's status before the action, and `by` is who did it.
 */
export function dealEmails(before: CampaignStatus, deal: Campaign, by: UserRole): Record<Role, EmailMessage> | null {
  const { brandName: brand, creatorName: creator = 'The creator', name } = deal;
  const price = rupees(deal.finalAmount ?? 0);

  type Message = Pick<EmailMessage, 'heading' | 'lines'>;
  const emails = (title: string, date: [string, string], messages: Record<Role, Message>): Record<Role, EmailMessage> => {
    const shared = {
      subject: `${title}: ${name}`,
      facts: [['Campaign', name], ['Amount', price], ['Work', deliverableSummary(deal)], date] as [string, string][],
      campaignId: deal.id,
    };
    return { brand: { ...shared, ...messages.brand }, creator: { ...shared, ...messages.creator } };
  };

  switch (`${before} > ${deal.status}`) {
    case 'signing > payment_lock_pending': {
      const heading = 'You have both signed the contract.';
      return emails('Contract signed', ['Deadline', longDate(deal.deadline)], {
        brand: { heading, lines: [`Next, lock the payment so ${creator} can start.`] },
        creator: { heading, lines: [`Next, ${brand} locks the payment. Wait for that before you start the work.`] },
      });
    }

    case 'payment_lock_pending > in_progress':
      return emails('Payment locked', ['Work due', longDate(deliveryDue(deal, Date.now()).date)], {
        brand: { heading: `You locked ${price}.`, lines: [`${creator} can now start the work. You will get an email when it is sent in.`] },
        creator: { heading: `${brand} locked ${price}.`, lines: ['You can start the work now.'] },
      });

    case 'in_progress > awaiting_verification': {
      const timer = dealTimer(deal, Date.now());
      return emails('Work sent in', ['Check by', timer ? longDate(timer.endsAt) : `${timeLimits.brandCheck} days from now`], {
        brand: { heading: `${creator} sent in the work.`, lines: [`You have ${timeLimits.brandCheck} days to check each link and screenshot.`, 'Then release the payment, or send the work back with a reason.'] },
        creator: { heading: 'Your work was sent in.', lines: [`${brand} has ${timeLimits.brandCheck} days to check it. ${price} stays locked until then.`] },
      });
    }

    case 'awaiting_verification > completed':
    case 'under_review > completed': {
      const date: [string, string] = ['Released on', formatDate(deal.endedAt ?? Date.now())];
      if (by === 'reviewer') {
        const lines = [`${brand} did not respond in time, so DealSure checked the work against the contract and approved it.`, 'The campaign is complete.'];
        return emails('Payment released', date, {
          brand: { heading: `DealSure released ${price} to ${creator}.`, lines },
          creator: { heading: `${price} has been released to you.`, lines },
        });
      }
      return emails('Payment released', date, {
        brand: { heading: `You released ${price} to ${creator}.`, lines: ['You approved all of the work. The campaign is complete.'] },
        creator: { heading: `${brand} released ${price} to you.`, lines: [`${brand} approved all of your work. The campaign is complete.`] },
      });
    }

    default:
      return null;
  }
}

const footer = 'You get this email because you have a deal on DealSure. You can turn these emails off in Settings.';
const escape = (text: string) => text.replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`);

/** `appUrl` is where the app runs, for example http://localhost:3000. The app sends whoever opens this to their own page of the deal. */
const campaignLink = (appUrl: string, id: string) => `${appUrl}/deal/${encodeURIComponent(id)}`;

/** The same email without any styling, for apps that only show text. */
export function emailText({ heading, lines, facts = [], campaignId }: EmailMessage, appUrl: string) {
  const summary = facts.map(([label, value]) => `${label}: ${value}`).join('\n');
  return ['DEALSURE', heading, ...lines, summary, campaignId && `Open the campaign: ${campaignLink(appUrl, campaignId)}`, footer].filter(Boolean).join('\n\n');
}

/** Styles are written on each element, because many email apps ignore anything else. */
export function emailHtml({ subject, heading, lines, facts = [], campaignId }: EmailMessage, appUrl: string) {
  const paragraph = (text: string) => `<p style="margin:0 0 14px;font-size:17px;line-height:1.5">${escape(text)}</p>`;
  const cell = 'padding:10px 0;border-top:1px solid #ddd;font-size:15px;line-height:1.4;vertical-align:top';
  const row = ([label, value]: [string, string]) => `<tr><td style="${cell};padding-right:16px;color:#555;white-space:nowrap">${escape(label)}</td><td align="right" style="${cell};font-weight:600">${escape(value)}</td></tr>`;
  const summary = facts.length > 0 ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:22px 0 0">${facts.map(row).join('')}</table>` : '';
  const button = campaignId ? `<p style="margin:22px 0 0"><a href="${escape(campaignLink(appUrl, campaignId))}" target="_blank" style="display:inline-block;padding:14px 24px;border-radius:14px;background:#000;color:#fff;font-size:16px;font-weight:600;text-decoration:none">Open Campaign</a></p>` : '';
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escape(subject)}</title></head>
<body style="margin:0;padding:24px 12px;background:#f1f2f4;color:#000;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border-radius:16px"><tr><td style="padding:32px 32px 22px;text-align:left">
<p style="margin:0 0 32px;font-size:20px;font-weight:700;letter-spacing:-0.4px">DEALSURE</p>
<h1 style="margin:0 0 18px;font-size:30px;line-height:1.15;letter-spacing:-0.8px">${escape(heading)}</h1>
${lines.map(paragraph).join('\n')}
${summary}
${button}
<p style="margin:28px 0 0;padding-top:16px;border-top:1px solid #ddd;color:#555;font-size:13px;line-height:1.5">${escape(footer)}</p>
</td></tr></table>
</td></tr></table>
</body></html>`;
}
