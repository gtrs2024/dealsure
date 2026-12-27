import { cn } from '../lib/utils';
import { platforms as allPlatforms } from '../../shared/campaignRules';
import type { Handles, Platform } from '../../shared/types';
import { Field } from './Field';

const profileLink: Record<Platform, (handle: string) => string> = {
  Instagram: (handle) => `https://www.instagram.com/${handle}`,
  YouTube: (handle) => `https://www.youtube.com/@${handle}`,
  Snapchat: (handle) => `https://www.snapchat.com/add/${handle}`,
};

/** Saved handles, written the way people know them. */
export const withAt = (handles: Handles): Handles =>
  Object.fromEntries(Object.entries(handles).map(([platform, handle]) => [platform, `@${handle}`]));

interface HandleFieldsProps {
  handles: Handles;
  onChange: (handles: Handles) => void;
  platforms?: Platform[];
  className?: string;
}

/** One field for each platform. A pasted profile link works too. */
export function HandleFields({ handles, onChange, platforms = allPlatforms, className }: HandleFieldsProps) {
  return (
    <div className={cn('grid gap-4 sm:grid-cols-3', className)}>
      {platforms.map((platform) => (
        <Field
          key={platform}
          label={platform}
          value={handles[platform] ?? ''}
          onChange={(e) => onChange({ ...handles, [platform]: e.target.value })}
          placeholder="@yourname"
          autoCapitalize="none"
          autoComplete="off"
          spellCheck={false}
        />
      ))}
    </div>
  );
}

/** The accounts the work is published on, each opening the creator's page there. */
export function HandleLinks({ handles, className }: { handles: Handles; className?: string }) {
  return (
    <ul className={cn('flex flex-wrap gap-x-5 gap-y-1', className)}>
      {allPlatforms.map((platform) => {
        const handle = handles[platform];
        return handle && (
          <li key={platform} className="min-w-0 wrap-anywhere">
            <span className="text-quiet">{platform} </span>
            <a href={profileLink[platform](encodeURIComponent(handle))} target="_blank" rel="noreferrer" className="font-medium text-black underline underline-offset-4">@{handle}</a>
          </li>
        );
      })}
    </ul>
  );
}
