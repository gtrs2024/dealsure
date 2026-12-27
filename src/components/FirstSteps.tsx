import { Check } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useProfile } from '../lib/useProfile';
import type { Role } from '../../shared/types';
import { Button } from './Button';
import { Card, CardTitle } from './Card';

const wording = {
  creator: { about: 'Add your bio', why: 'Brands read it before they agree on a price.', start: 'Join your first campaign', how: 'Use the code or link a brand sent you.' },
  brand: { about: 'Add your company description', why: 'Creators read it before they accept your campaign.', start: 'Create your first campaign', how: 'Set the work and the deadline, then share its code with a creator.' },
};

/** What a new account sees instead of an empty dashboard. */
export function FirstSteps({ role }: { role: Role }) {
  const navigate = useNavigate();
  const { profile, loadError } = useProfile();
  if (!profile) return loadError ? <p role="alert" className="text-red-700">{loadError}</p> : null;

  const { about, why, start, how } = wording[role];
  const steps = [
    { title: 'Add your details', text: 'Your contracts are filled in from these.', isDone: true },
    { title: about, text: why, isDone: Boolean(role === 'creator' ? profile.bio : profile.description), to: `/${role}/profile` },
    { title: start, text: how, isDone: false },
  ];

  return (
    <>
      <Card>
        <CardTitle>Get ready for your first deal</CardTitle>
        <ol className="mt-3 divide-y divide-gray-200">
          {steps.map(({ title, text, isDone, to }, index) => (
            <li key={title} className="flex flex-wrap items-center gap-4 py-4 last:pb-0">
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full border-2 border-black font-bold ${isDone ? 'bg-black text-white' : 'text-black'}`}>
                {isDone ? <Check aria-label="Done" className="h-4.5 w-4.5" /> : index + 1}
              </span>
              <div className="min-w-0 flex-1 leading-snug">
                <p className="text-lg leading-snug font-semibold text-black">{title}</p>
                <p className="text-quiet">{text}</p>
              </div>
              {to && !isDone && <Button size="sm" className="ml-12 sm:ml-0" onClick={() => navigate(to)}>Open Profile</Button>}
            </li>
          ))}
        </ol>
      </Card>
      <p className="text-lg text-quiet">Your {role === 'creator' ? 'earnings' : 'spending'}, coming dates and recent activity appear here as your deals move forward.</p>
    </>
  );
}
