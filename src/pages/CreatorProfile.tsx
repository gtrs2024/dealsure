import { ProfileForm } from '../components/ProfileForm';

export function CreatorProfile() {
  return (
    <ProfileForm
      role="creator"
      title="Profile"
      aboutField="bio"
      aboutLabel="Bio"
      aboutHint="Brands read this once you join their campaign, before you agree on a price."
      aboutPlaceholder="What you post about, who follows you, and brands you have worked with"
    />
  );
}
