import { useAuth } from '../contexts/AuthContext';
import type { Role, SignerDetails } from '../../shared/types';
import { Field, TextArea } from './Field';

interface DetailFieldsProps {
  role: Role;
  details: SignerDetails;
  onChange: (details: SignerDetails) => void;
  /** False leaves out the email, for someone who has just signed up with one. */
  hasEmail?: boolean;
}

/** The legal details printed in a contract. */
export function DetailFields({ role, details, onChange, hasEmail = true }: DetailFieldsProps) {
  const { emailsOn } = useAuth();
  const field = (key: keyof SignerDetails) => ({
    value: details[key] ?? '',
    onChange: (e: { target: { value: string } }) => onChange({ ...details, [key]: e.target.value }),
  });

  return (
    <div className="space-y-5">
      {role === 'brand' ? (
        <>
          <Field label="Legal name of your business" autoComplete="organization" {...field('legalName')} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Your full name" autoComplete="name" {...field('signerName')} />
            <Field label="Your position" autoComplete="organization-title" placeholder="e.g. Owner" {...field('position')} />
          </div>
        </>
      ) : <Field label="Your full legal name" autoComplete="name" {...field('legalName')} />}
      <TextArea label="Address, with city and PIN code" rows={2} autoComplete="street-address" {...field('address')} />
      {hasEmail && <Field label={emailsOn ? 'Email for contracts and updates' : 'Email for contracts'} type="email" autoComplete="email" {...field('email')} />}
      <Field label="GSTIN (optional)" autoCapitalize="characters" {...field('gstin')} />
    </div>
  );
}
