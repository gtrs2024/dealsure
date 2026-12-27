// The wording of the contract both sides sign. campaignRules.ts fills in the numbers, so they always match the rules.
import type { Campaign, Contract, ContractItem, Role, SignerDetails } from './types';

interface ContractFacts {
  campaign: Pick<Campaign, 'name' | 'deadline' | 'terms'>;
  work: Contract['work'];
  price: number;
  /** What a side owes the other for leaving midway. */
  compensation: string;
  compensationPercent: number;
  days: { brandCheck: number; reminders: number; creatorFix: number; afterLateLock: number };
  rupees: (amount: number) => string;
}

const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const sizes: [number, string][] = [[10_000_000, 'Crore'], [100_000, 'Lakh'], [1000, 'Thousand'], [100, 'Hundred']];

/** e.g. 125000 is "One Lakh Twenty-Five Thousand" */
export function inWords(amount: number): string {
  if (amount < 20) return ones[amount];
  if (amount < 100) return tens[Math.floor(amount / 10)] + (amount % 10 ? `-${ones[amount % 10]}` : '');
  const [size, name] = sizes.find(([value]) => amount >= value)!;
  const rest = amount % size;
  return `${inWords(Math.floor(amount / size))} ${name}${rest ? ` ${inWords(rest)}` : ''}`;
}

const item = (text: string): ContractItem => ({ text });
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Writes the contract for one deal. The campaign keeps this copy, so changing the wording here never changes a deal already agreed. */
export function buildContract({ campaign, work, price, compensation, compensationPercent, days, rupees }: ContractFacts): Contract {
  const terms = campaign.terms ?? '';
  const hasAccounts = work.some(({ account }) => account);
  return {
    campaignName: campaign.name,
    work,
    deadline: new Date(campaign.deadline).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
    price: rupees(price),
    priceInWords: `Rupees ${inWords(price)} Only`,
    brandTerms: terms,
    clauses: [
      { title: 'The work', items: [
        item(`The Creator will make and publish the work listed under “The deal”${hasAccounts ? ', on the accounts and' : ''} by the date shown there.${hasAccounts ? ' The Creator confirms that these accounts are their own.' : ''}`),
        item('The work must be the Creator’s own, must follow the law and the rules of each platform, and must not copy or harm anyone else.'),
        item('The Brand will give the Creator the products and information needed in good time. Every claim it asks the Creator to make must be true, and the Brand must be able to prove it.'),
        item('Published work must stay public for at least 30 days. This does not apply to Stories, which end after 24 hours.'),
      ] },
      { title: 'Price and payment', items: [
        item(`The Brand will lock the full price on DealSure before the work starts. The Creator does not have to begin until this is done, and always has at least ${plural(days.afterLateLock, 'day')} from then to submit the work.`),
        item('Once locked, the price can only be released to the Creator or returned to the Brand in the ways this agreement allows.'),
        item('If the law requires the Brand to deduct tax at source, it may do so and must give the Creator the tax certificate.'),
      ] },
      { title: 'Checking the work', items: [
        item(`The Brand has **${plural(days.brandCheck, 'day')}** from the day the work is submitted to approve it, or to send it back with written reasons. It may only ask for changes that bring the work in line with this agreement.`),
        item(`If the Brand does not respond in ${plural(days.brandCheck, 'day')}, it will be sent 3 emails and 1 phone call over the next ${days.reminders === 1 ? 'day' : plural(days.reminders, 'day')}. If it still does not respond, DealSure will compare the work with this agreement, and may release the price to the Creator or send the work back.`),
        item(`If work is sent back, the Creator has **${plural(days.creatorFix, 'day')}** to correct and resubmit it.`),
        item('If the Creator does not submit or resubmit the work in time, the Brand may cancel. The price is returned to the Brand, and the Creator is treated as having left midway.'),
        item('When all the work is approved, the Brand will release the price to the Creator without delay.'),
      ] },
      { title: 'Commitment to finish', items: [
        item('Both sides are bound from the moment they have both signed until the price is released. **Neither side may leave this agreement midway**, except for a reason listed in clause 5.'),
        item('A side that stops work, stops responding for 7 days after a written reminder, or cancels without such a reason is treated as having left midway.'),
      ] },
      { title: 'When leaving is allowed', items: [
        {
          text: 'Either side may end this agreement, without paying compensation, if:',
          list: [
            'both sides agree to it in writing;',
            'a serious illness, an accident or a death in the immediate family makes it impossible to continue;',
            'something outside its control, such as a natural disaster, a government order or the loss of a platform, stops the work for more than 15 days;',
            'the other side seriously breaks this agreement and does not put it right within 7 days of being told in writing; or',
            'continuing would break the law.',
          ],
        },
        item('The side that is leaving must tell the other in writing as soon as it can, with reasonable proof. The locked price is then returned to the Brand and the Brand may not use the content, unless both sides agree in writing on a share for work already approved.'),
        item('If reason (d) applies, the side that broke the agreement is treated as having left midway, and clause 6 applies to it.'),
      ] },
      { title: 'If a side leaves midway', items: [
        {
          text: 'If a side leaves without a reason listed in clause 5, this is what happens:',
          table: {
            columns: ['The Creator leaves', 'The Brand leaves'],
            rows: [
              { label: 'The locked price', cells: ['Returned to the Brand in full', 'Returned to the Brand, if no work has been submitted. If work has been submitted, it stays locked and clause 3 decides.'] },
              { label: 'Compensation', cells: [`The Creator pays the Brand ${compensationPercent}% of the price: **${compensation}**`, `The Brand pays the Creator ${compensationPercent}% of the price: **${compensation}**`] },
              { label: 'The content', cells: ['The Brand may not use any content it has not paid for.'] },
            ],
          },
        },
        item('The compensation is due within 15 days of a written request. Both sides accept it as a fair estimate of the time and money lost when a deal is abandoned, and not as a punishment. It is the full compensation for leaving midway.'),
        item('DealSure may show on the record of the side that left that it left a signed agreement.'),
      ] },
      { title: 'Rights in the content', items: [
        item('The Creator owns the content. Once the price is released, the Brand may share the published work on its own website and social media pages, in India and online, for **12 months**. This permission is not exclusive.'),
        item('The Brand needs separate written permission to use the content in paid advertisements, to change it in a way that alters its meaning, or to recreate the Creator’s face or voice with software.'),
      ] },
      { title: 'Telling the audience it is an advertisement', items: [
        item('The Creator will clearly label the work with a word such as “Advertisement”, “Sponsored”, “Collaboration” or “Partnership”, as the consumer protection rules and the ASCI guidelines require.'),
      ] },
      { title: 'Privacy and confidentiality', items: [
        item('Each side will keep the other’s unpublished plans and private information confidential for 2 years, and will use personal data only to carry out this agreement and as the law allows.'),
      ] },
      { title: 'Responsibility for loss', items: [
        item('Each side is responsible for loss it causes by breaking this agreement, up to the price above. This limit does not apply to fraud, deliberate harm, or using content without permission.'),
      ] },
      { title: 'Disputes and governing law', items: [
        item('The two sides will first try to settle any dispute in writing within 15 days. They may also ask a mediator to help.'),
        item('If that fails, either side may go to court. The laws of India apply, and the courts for the Brand’s address above have jurisdiction.'),
      ] },
      { title: 'Signing electronically', items: [
        item('Both sides agree to sign this agreement electronically. Under section 10A of the Information Technology Act, 2000, a contract is not invalid only because it was made electronically.'),
        item('DealSure’s signing record may be used as evidence, together with the certificate required by section 63(4) of the Bharatiya Sakshya Adhiniyam, 2023.'),
      ] },
      { title: 'General', items: [
        item('Each person signing confirms that they are at least 18 years old and are allowed to sign.'),
        item('This document is the whole agreement. It can only be changed in writing, with the consent of both sides. If one term cannot be enforced, the others still apply.'),
        item('The Creator is an independent contractor, not an employee of the Brand. Neither side may hand over this agreement to someone else without the other’s consent.'),
        item('Written notices may be sent by email to the addresses above, or through DealSure.'),
        item('The Brand will pay the stamp duty on this agreement.'),
        item('DealSure provides the platform and carries out the steps described here. It is not a party to this agreement.'),
        ...(terms ? [item('The Brand’s terms and conditions below are part of this agreement. If they conflict with clauses 2 to 6, those clauses apply. On anything else, the Brand’s terms apply.')] : []),
      ] },
    ],
  };
}

const detailText = ({ legalName, signerName, position, address, email, gstin }: SignerDetails) =>
  [legalName, signerName, position, address, email, gstin].map((value) => value ?? '').join('\n');

/** Everything the two sides agreed to, as plain text. */
function agreedText({ id, contract, signatures }: Pick<Campaign, 'id' | 'contract' | 'signatures'>) {
  if (!contract) return '';
  const { campaignName, work, deadline, price, priceInWords, clauses, brandTerms } = contract;
  const party = (role: Role) => (signatures?.[role] ? detailText(signatures[role].details) : '');
  return [
    id, campaignName, deadline, price, priceInWords,
    // The account is only added when there is one, so older contracts keep their fingerprint.
    ...work.map(({ platform, title, quantity, account }) => `${platform} ${title} ${quantity}${account ? ` ${account}` : ''}`),
    ...clauses.flatMap(({ title, items }, index) => [
      `${index + 1} ${title}`,
      ...items.flatMap(({ text, list = [], table }) => [
        text, ...list, ...(table ? [...table.columns, ...table.rows.flatMap(({ label, cells }) => [label, ...cells])] : []),
      ]),
    ]),
    brandTerms, party('brand'), party('creator'),
  ].join('\n');
}

/** The SHA-256 fingerprint of what was agreed. It changes if any of the terms or details change. */
export async function contractFingerprint(campaign: Pick<Campaign, 'id' | 'contract' | 'signatures'>) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(agreedText(campaign)));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}
