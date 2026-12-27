import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { Profile, ProfileChanges } from '../../shared/types';

/** The signed-in user's profile, which deals and contracts are filled in from. It is undefined until it has loaded. */
export function useProfile() {
  const [profile, setProfile] = useState<Profile>();
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    api.getProfile().then(setProfile).catch((err) => setLoadError(err instanceof Error ? err.message : 'Unable to load your profile.'));
  }, []);

  const saveProfile = async (changes: ProfileChanges) => {
    const saved = await api.saveProfile(changes);
    // The reply has no payment record, so keep the one that is already here.
    setProfile((current) => ({ ...current, ...saved }));
  };

  return { profile, loadError, saveProfile };
}
