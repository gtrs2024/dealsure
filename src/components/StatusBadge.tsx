import React from 'react';
import { cn } from '../lib/utils';
import { CampaignStatus } from '../contexts/CampaignContext';

interface StatusBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  status: CampaignStatus;
  className?: string;
}

export function StatusBadge({ status, className, ...props }: StatusBadgeProps) {
  const statusConfig: Record<CampaignStatus, { label: string; className: string }> = {
    waiting: { label: 'Waiting for Creator', className: 'bg-yellow-100 text-yellow-800' },
    accepted: { label: 'Creator Accepted', className: 'bg-blue-100 text-blue-800' },
    payment_proposal: { label: 'Payment Proposal', className: 'bg-purple-100 text-purple-800' },
    payment_lock_pending: { label: 'Payment Lock Pending', className: 'bg-orange-100 text-orange-800' },
    payment_locked: { label: 'Payment Locked', className: 'bg-indigo-100 text-indigo-800' },
    in_progress: { label: 'In Progress', className: 'bg-blue-100 text-blue-800' },
    awaiting_verification: { label: 'Awaiting Verification', className: 'bg-yellow-100 text-yellow-800' },
    payment_released: { label: 'Payment Released', className: 'bg-green-100 text-green-800' },
    completed: { label: 'Campaign Completed', className: 'bg-gray-100 text-gray-800' },
    declined: { label: 'Declined', className: 'bg-red-100 text-red-800' },
  };

  const config = statusConfig[status] || { label: status, className: 'bg-gray-100 text-gray-800' };

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold',
        config.className,
        className
      )}
      {...props}
    >
      {config.label}
    </span>
  );
}
