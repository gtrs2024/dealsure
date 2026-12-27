import { ProfileForm } from '../components/ProfileForm';

export function BrandProfile() {
  return (
    <ProfileForm
      role="brand"
      title="Brand profile"
      aboutField="description"
      aboutLabel="Company description"
      aboutHint="Creators read this before they accept your campaign."
      aboutPlaceholder="What you sell, who buys it, and what you look for in a creator"
    />
  );
}
