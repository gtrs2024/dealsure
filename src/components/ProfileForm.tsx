import { useState } from 'react';
import { useAction } from '../lib/useAction';
import { useProfile } from '../lib/useProfile';
import { maxAboutLength } from '../../shared/campaignRules';
import type { Profile, ProfileChanges, Role } from '../../shared/types';
import { BrandRecordCard } from './BrandRecordCard';
import { Button } from './Button';
import { Card, CardTitle } from './Card';
import { CopyField } from './CopyField';
import { DashboardLayout } from './DashboardLayout';
import { DetailFields } from './DetailFields';
import { Field, TextArea } from './Field';
import { HandleFields, withAt } from './Handles';
import { PageHeader } from './PageHeader';

interface ProfileFormProps {
  role: Role;
  title: string;
  aboutField: 'bio' | 'description';
  aboutLabel: string;
  aboutHint: string;
  aboutPlaceholder: string;
}

/** The one place where someone enters their details. Deals and contracts are filled in from here. */
export function ProfileForm({ role, title, aboutField, aboutLabel, aboutHint, aboutPlaceholder }: ProfileFormProps) {
  const { profile, loadError, saveProfile } = useProfile();
  const { isBusy, error, setError, run } = useAction();
  // Only what was typed since the last save. Everything else comes from the saved profile.
  const [changes, setChanges] = useState<ProfileChanges>({});
  const [saved, setSaved] = useState(false);

  const change = (next: ProfileChanges) => {
    setChanges((current) => ({ ...current, ...next }));
    setSaved(false);
    setError('');
  };

  const save = async (shown: Profile) => {
    const { name, handles, details } = shown;
    const isSaved = await run(() => saveProfile({ name, details, ...(role === 'creator' && { handles }), [aboutField]: shown[aboutField] }));
    if (isSaved) setChanges({});
    setSaved(isSaved);
  };

  const shown = profile && { ...profile, handles: withAt(profile.handles), ...changes };

  return (
    <DashboardLayout role={role}>
      <div className="mx-auto max-w-3xl space-y-8">
        <PageHeader title={title} text="Enter your details once. Your deals and contracts are filled in from here." />
        {!shown && <p role="status" className={loadError ? 'text-red-700' : 'text-quiet'}>{loadError || 'Loading...'}</p>}
        {shown && (
          <Card>
            <form
              noValidate
              className="space-y-10"
              onSubmit={(e) => {
                e.preventDefault();
                save(shown);
              }}
            >
              <div className="space-y-5">
                <div>
                  <CardTitle>In your deals</CardTitle>
                  <p className="mt-1 text-quiet">{role === 'creator' ? 'Brands see your name, and your handles for the platforms in their campaign.' : 'Creators see this name on every campaign.'}</p>
                </div>
                <Field label={role === 'creator' ? 'Creator name' : 'Brand name'} value={shown.name} onChange={(e) => change({ name: e.target.value })} />
                {role === 'creator' && <HandleFields handles={shown.handles} onChange={(handles) => change({ handles })} />}
                <TextArea
                  label={aboutLabel}
                  hint={aboutHint}
                  placeholder={aboutPlaceholder}
                  maxLength={maxAboutLength}
                  value={shown[aboutField]}
                  onChange={(e) => change({ [aboutField]: e.target.value })}
                  rows={4}
                />
                <CopyField label={role === 'creator' ? 'Creator code' : 'Brand code'} value={shown.code} />
              </div>

              <div className="space-y-5">
                <div>
                  <CardTitle>In your contracts</CardTitle>
                  <p className="mt-1 text-quiet">Private. These are only shown in contracts you sign: to the other side, and to DealSure if it has to review the deal.</p>
                </div>
                <DetailFields role={role} details={shown.details} onChange={(details) => change({ details })} />
              </div>

              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-4">
                  <Button type="submit" disabled={isBusy}>Save Changes</Button>
                  <span role="status" className={error ? 'text-red-700' : 'text-quiet'}>{error || (saved && 'Profile saved.')}</span>
                </div>
                <p className="text-quiet">Changes apply to new deals, except your {aboutLabel.toLowerCase()}, which updates everywhere. Contracts you have signed stay as they are.</p>
              </div>
            </form>
          </Card>
        )}
        {shown?.record && (
          <Card className="space-y-4">
            <p className="text-quiet">Creators see this before they join your campaigns. DealSure works it out from your deals, so it can't be edited.</p>
            <BrandRecordCard record={shown.record} />
          </Card>
        )}
      </div>
    </DashboardLayout>
  );
}
