import type { HTMLAttributes } from 'react';
import { cn } from '../lib/utils';
import type { CampaignStatus } from '../../shared/types';

interface StatusBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  status: CampaignStatus;
}

export function StatusBadge({ status, className, ...props }: StatusBadgeProps) {
  const statusConfig: Record<CampaignStatus, { label: string; className: string }> = {
    waiting: { label: 'Waiting for Creator', className: 'bg-yellow-100 text-yellow-800' },
    accepted: { label: 'Creator Accepted', className: 'bg-blue-100 text-blue-800' },
    payment_proposal: { label: 'Payment Proposal', className: 'bg-purple-100 text-purple-800' },
    signing: { label: 'Ready to Sign', className: 'bg-purple-100 text-purple-800' },
    payment_lock_pending: { label: 'Payment Lock Pending', className: 'bg-orange-100 text-orange-800' },
    in_progress: { label: 'In Progress', className: 'bg-blue-100 text-blue-800' },
    awaiting_verification: { label: 'Awaiting Verification', className: 'bg-yellow-100 text-yellow-800' },
    under_review: { label: 'DealSure Reviewing', className: 'bg-orange-100 text-orange-800' },
    completed: { label: 'Campaign Completed', className: 'bg-green-100 text-green-800' },
    cancelled: { label: 'Cancelled', className: 'bg-red-100 text-red-800' },
  };

  const config = statusConfig[status];

  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center rounded-full px-3 py-0.5 text-xs font-semibold',
        config.className,
        className
      )}
      {...props}
    >
      {config.label}
    </span>
  );
}
