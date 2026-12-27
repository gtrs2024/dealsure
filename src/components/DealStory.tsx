import { useState } from 'react';
import { Pause, Play } from 'lucide-react';
import { dealSteps, timeLimits } from '../../shared/campaignRules';
import type { Role } from '../../shared/types';
import { prefersReducedMotion } from '../lib/reducedMotion';
import { DealScene } from './DealScene';

interface Caption {
  title: string;
  text: string;
}

// The special space keeps the number and the word on one line.
const days = `${timeLimits.brandCheck}\u00a0days`;

/** What to say at each of the five steps, for everyone and from each side. */
const captions: { everyone: Caption; brand: Caption; creator: Caption }[] = [
  {
    everyone: { title: 'Brand and creator sign the same deal.', text: 'The work, the price and the deadline are agreed in one place.' },
    brand: { title: 'You and the creator sign the same deal.', text: 'You describe the work and agree on a price, with counter-offers if you need them.' },
    creator: { title: 'You and the brand sign the same deal.', text: "You see the brand's payment record first, then name your price." },
  },
  {
    everyone: { title: 'The money is locked before work starts.', text: 'It has left the brand, but the creator cannot take it yet.' },
    brand: { title: 'You lock the money before work starts.', text: 'It is set aside for this deal, and the creator cannot take it yet.' },
    creator: { title: 'The money is locked before you start.', text: 'You can see it is there, so you never work on a promise.' },
  },
  {
    everyone: { title: 'The creator hands in the work.', text: 'Every reel, story or post comes with a link and a screenshot.' },
    brand: { title: 'You get the work with proof.', text: 'Every reel, story or post comes with a link and a screenshot.' },
    creator: { title: 'You hand in the work.', text: 'Add a link and a screenshot for every reel, story or post.' },
  },
  {
    everyone: { title: `The brand has ${days} to check it.`, text: 'If it goes silent, DealSure sends reminders and then checks the work itself.' },
    brand: { title: `You have ${days} to check it.`, text: 'If something is wrong, send it back and say what to fix.' },
    creator: { title: `The brand has ${days} to check it.`, text: 'If it goes silent, DealSure steps in, so your payment is not forgotten.' },
  },
  {
    everyone: { title: 'The work is approved and the creator is paid.', text: 'Both sides can see every step, with its date.' },
    brand: { title: 'You approve, and the creator is paid.', text: 'Paying on time builds the record that creators see.' },
    creator: { title: 'The work is approved and you are paid.', text: 'You can see every step of the payment, with its date.' },
  },
];

interface DealStoryProps {
  /** Tells the story from this side. */
  side?: Role;
  /** Holds the story still, for example while someone is typing. */
  isHeld: boolean;
}

/** Plays one deal from start to finish, like a story on Instagram. Any step can be opened directly. */
export function DealStory({ side, isHeld }: DealStoryProps) {
  const [reduceMotion] = useState(prefersReducedMotion);
  const [step, setStep] = useState(0);
  const [isPlaying, setIsPlaying] = useState(!reduceMotion);
  const { title, text } = captions[step][side ?? 'everyone'];

  const open = (index: number) => {
    setStep(index);
    setIsPlaying(false);
  };

  return (
    <section
      aria-label="How a deal works"
      data-dark={step >= 1 && step <= 3}
      data-held={isHeld}
      className="deal-surface flex min-h-[640px] w-full flex-col overflow-hidden px-6 py-8 sm:px-10 lg:min-h-screen lg:w-1/2 lg:px-12 lg:py-10"
    >
      <div key={title} aria-live={isPlaying ? 'off' : 'polite'} className="deal-caption min-h-[9.5rem] lg:min-h-[11.5rem]">
        <h2 className="max-w-[17ch] text-balance text-[clamp(2.1rem,3.7vw,3.4rem)] font-semibold leading-[1.02] tracking-tight">{title}</h2>
        <p className="deal-soft mt-3 max-w-[46ch] text-lg leading-snug">{text}</p>
      </div>

      <DealScene
        step={step}
        isTurning={isPlaying && !isHeld}
        amount="₹45,000"
        work="1 Reel"
        brand={side === 'brand' ? 'You' : 'Brand'}
        creator={side === 'creator' ? 'You' : 'Creator'}
        isChecked={step >= 3}
        className="min-h-[280px] flex-1"
      />

      <div className="flex items-start gap-3">
        <ol className="flex flex-1 gap-1.5 sm:gap-2">
          {dealSteps.map((name, index) => (
            <li key={name} className="flex-1">
              <button type="button" onClick={() => open(index)} aria-current={index === step ? 'step' : undefined} className="deal-step">
                <span className="deal-bar">
                  <span
                    className="deal-bar-fill"
                    data-state={index < step ? 'done' : index > step ? 'next' : isPlaying ? 'playing' : 'done'}
                    onAnimationEnd={() => setStep((step + 1) % dealSteps.length)}
                  />
                </span>
                {name}
              </button>
            </li>
          ))}
        </ol>
        {!reduceMotion && (
          <button type="button" onClick={() => setIsPlaying(!isPlaying)} aria-label={isPlaying ? 'Pause the story' : 'Play the story'} className="deal-play">
            {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
          </button>
        )}
      </div>

      <p className="deal-soft mt-6 text-[0.95rem] leading-snug">
        A campaign platform where brands and creators collaborate with structured deliverables and protected payments.
      </p>
    </section>
  );
}
