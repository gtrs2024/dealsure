import { Check, Play } from 'lucide-react';
import { cn } from '../lib/utils';
import { DealSeal, type DealSealProps } from './DealSeal';
import './deal.css';

interface DealSceneProps extends DealSealProps {
  amount: string;
  work: string;
  brand: string;
  creator: string;
  isChecked: boolean;
  className?: string;
}

/** The money and the work start on opposite sides, meet in the seal and leave swapped. */
export function DealScene({ amount, work, brand, creator, isChecked, className, ...seal }: DealSceneProps) {
  return (
    <div className={cn('deal-scene', className)} data-step={seal.step}>
      <DealSeal {...seal} />
      <div className="deal-item deal-note" data-long={amount.length > 8}>
        <span className="deal-amount">{amount}</span>
      </div>
      <div className="deal-item deal-work" data-checked={isChecked}>
        <Play className="h-5 w-5 fill-current" />
        <span className="text-sm font-semibold leading-none">{work}</span>
        <span className="deal-tick"><Check className="h-4 w-4" strokeWidth={3} /></span>
      </div>
      <p className="deal-side deal-side-brand">{brand}</p>
      <p className="deal-side deal-side-creator">{creator}</p>
    </div>
  );
}
