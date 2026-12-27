import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { Button } from '../components/Button';
import { CardTitle } from '../components/Card';
import { PartyPreview } from '../components/Contract';
import { DetailFields } from '../components/DetailFields';
import { Field } from '../components/Field';
import { HandleFields, withAt } from '../components/Handles';
import { useAuth } from '../contexts/AuthContext';
import { useAction } from '../lib/useAction';
import { useProfile } from '../lib/useProfile';
import type { ProfileChanges, Role } from '../../shared/types';

/** Comes right after sign-up, and has to be finished before anything else opens. */
export function AccountDetails({ role }: { role: Role }) {
  const { setUser, logout } = useAuth();
  const { profile, loadError, saveProfile } = useProfile();
  const { isBusy, error, setError, run } = useAction();
  const [changes, setChanges] = useState<ProfileChanges>({});

  // This page takes the place of another one, so both start at the top.
  useEffect(() => {
    window.scrollTo(0, 0);
    return () => window.scrollTo(0, 0);
  }, []);

  if (!profile) return <p role="status" className="p-12 text-quiet">{loadError || 'Loading...'}</p>;

  const { name, handles, details } = { ...profile, handles: withAt(profile.handles), ...changes };
  const change = (next: ProfileChanges) => {
    setChanges((current) => ({ ...current, ...next }));
    setError('');
  };

  const save = () => run(async () => {
    await saveProfile({ name, details, ...(role === 'creator' && { handles }) });
    const { user } = await api.me();
    if (user) setUser(user);
  });

  return (
    <div className="flex min-h-screen bg-white">
      <main className="flex w-full flex-col items-center px-6 py-8 sm:px-12 lg:w-1/2 lg:py-12">
        <div className="w-full max-w-lg">
          <div className="flex items-center justify-between">
            <p className="text-2xl font-bold leading-none tracking-tight text-black">DEALSURE</p>
            <button type="button" onClick={logout} className="cursor-pointer text-quiet underline underline-offset-4 hover:text-black">Sign Out</button>
          </div>

          <h1 className="mt-12 text-[2.75rem] font-bold leading-none tracking-tight text-black">Add your details</h1>
          <p className="mt-3 text-lg leading-snug text-quiet">You do this once. Every deal and contract is filled in from here, and you can change it in your profile.</p>

          <form
            noValidate
            className="mt-9 space-y-10"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            {/* Only accounts from before names were asked at sign-up can be without one. */}
            {!profile.name && <Field label={role === 'creator' ? 'Creator name' : 'Brand name'} value={name} onChange={(e) => change({ name: e.target.value })} />}

            {role === 'creator' && (
              <section className="space-y-4">
                <div>
                  <CardTitle>Where you post</CardTitle>
                  <p className="mt-1 text-quiet">Add at least one. A brand only sees the ones its campaign needs.</p>
                </div>
                <HandleFields handles={handles} onChange={(next) => change({ handles: next })} />
              </section>
            )}

            <section className="space-y-4">
              <div>
                <CardTitle>For your contracts</CardTitle>
                <p className="mt-1 text-quiet">Private. These are only shown in contracts you sign: to the other side, and to DealSure if it has to review the deal.</p>
              </div>
              <DetailFields role={role} details={details} onChange={(next) => change({ details: next })} hasEmail={!profile.details.email} />
            </section>

            <div className="space-y-4">
              {error && <p role="alert" className="rounded-xl bg-red-50 p-3 text-red-700">{error}</p>}
              <Button type="submit" size="lg" className="w-full text-xl" disabled={isBusy}>Save and Continue</Button>
            </div>
          </form>
        </div>
      </main>

      <aside className="hidden w-1/2 bg-paper lg:block">
        <div className="sticky top-0 flex h-screen overflow-y-auto p-12">
          <div className="m-auto w-full space-y-8">
            <h2 className="text-5xl font-bold leading-[1.05] tracking-tight text-balance text-black">Your side of every contract.</h2>
            <PartyPreview role={role} details={details} onlineName={name} handles={handles} />
          </div>
        </div>
      </aside>
    </div>
  );
}
