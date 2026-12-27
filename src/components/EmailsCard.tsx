import { useState } from 'react';
import { formatDate } from '../../shared/campaignRules';
import { emailHtml } from '../../shared/emails';
import type { Campaign, DealEmail } from '../../shared/types';
import { Button } from './Button';
import { Card, CardTitle } from './Card';
import { Modal } from './Modal';

const outcome = ({ status, to }: DealEmail) => ({
  sending: `Sending to ${to}`,
  sent: `Sent to ${to}`,
  failed: `Could not be sent to ${to}`,
  off: 'Not sent',
})[status];

/** The emails about this deal to the person looking at it, exactly as they arrive. Those from while emails were off are left out. */
export function EmailsCard({ campaign }: { campaign: Campaign }) {
  const [open, setOpen] = useState<DealEmail>();
  const emails = campaign.emails?.filter(({ status }) => status !== 'off') ?? [];
  if (emails.length === 0) return null;

  return (
    <Card>
      <CardTitle>Your emails</CardTitle>
      <ul className="mt-3 divide-y divide-gray-200">
        {emails.map((email) => (
          <li key={email.id} className="flex items-center justify-between gap-4 py-3">
            <div className="min-w-0 wrap-anywhere">
              <p className="font-medium leading-snug text-black">{email.subject}</p>
              <p className="text-sm text-quiet">{outcome(email)}, {formatDate(email.createdAt)}</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => setOpen(email)}>Open</Button>
          </li>
        ))}
      </ul>
      {open && (
        <Modal label={open.subject} onClose={() => setOpen(undefined)} className="max-w-2xl p-5">
          {/* The empty sandbox lets nothing in the email run. */}
          <iframe title={open.subject} sandbox="" srcDoc={emailHtml(open, window.location.origin)} className="h-[min(30rem,72vh)] w-full rounded-xl" />
          <Button variant="outline" className="mx-auto mt-4 flex" onClick={() => setOpen(undefined)}>Close</Button>
        </Modal>
      )}
    </Card>
  );
}
