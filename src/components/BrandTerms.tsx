import { formatDate } from '../../shared/campaignRules';
import type { Campaign } from '../../shared/types';
import { Check } from 'lucide-react';

/** The brand's own terms and conditions, in full, and who has agreed to them. */
export function BrandTerms({ campaign }: { campaign: Campaign }) {
  const { terms, termsAgreedAt, brandName, creatorName } = campaign;
  if (!terms) return null;
  const agreed = [
    { name: brandName, at: termsAgreedAt?.brand },
    { name: creatorName, at: termsAgreedAt?.creator },
  ].filter(({ name, at }) => name && at);

  return (
    <section>
      <h4 className="text-xl font-semibold leading-tight tracking-tight text-black">{brandName}'s terms and conditions</h4>
      {/* Focusable, so the keyboard can scroll it. */}
      <div tabIndex={0} role="region" aria-label="Terms and conditions" className="mt-3 max-h-80 overflow-y-auto rounded-xl bg-paper p-5 leading-relaxed wrap-anywhere whitespace-pre-wrap text-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black">
        {terms}
      </div>
      <ul className="mt-3 space-y-1">
        {agreed.map(({ name, at }) => (
          <li key={name} className="flex items-start gap-2 text-sm text-quiet">
            <Check className="mt-1 h-4 w-4 shrink-0 text-black" />
            {name} agreed to these terms on {formatDate(at!)}
          </li>
        ))}
      </ul>
    </section>
  );
}
