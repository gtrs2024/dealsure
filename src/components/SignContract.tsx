import { useState } from 'react';
import { useCampaigns } from '../contexts/CampaignContext';
import { useAction } from '../lib/useAction';
import { useProfile } from '../lib/useProfile';
import { cn } from '../lib/utils';
import type { Campaign, Role, SignerDetails } from '../../shared/types';
import { Button } from './Button';
import { Card, CardTitle } from './Card';
import { Contract, SignatureMark } from './Contract';
import { DetailFields } from './DetailFields';
import { CheckField } from './Field';
import { PageHeader } from './PageHeader';
import { SignaturePad } from './SignaturePad';

interface SignContractProps {
  campaign: Campaign;
  role: Role;
}

/** Where each side reads the whole contract and signs it. Its details come from the profile. */
export function SignContract(props: SignContractProps) {
  const { profile, loadError } = useProfile();
  if (!profile) return <p role="status" className={loadError ? 'text-red-700' : 'text-quiet'}>{loadError || 'Loading...'}</p>;
  return <SignForm {...props} savedDetails={profile.details} />;
}

function SignForm({ campaign, role, savedDetails }: SignContractProps & { savedDetails: SignerDetails }) {
  const { act } = useCampaigns();
  const { isBusy, error, setError, run } = useAction();
  const [details, setDetails] = useState(savedDetails);
  const [isEditing, setIsEditing] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [drawing, setDrawing] = useState('');
  const [agrees, setAgrees] = useState(false);

  const other = role === 'brand' ? campaign.creatorName : campaign.brandName;
  const hasOtherSigned = Boolean(campaign.signatures?.[role === 'brand' ? 'creator' : 'brand']);
  const signature = { details, drawing: isTyping ? undefined : drawing };

  // Once this side has signed, the page goes back to the campaign by itself.
  const handleSign = () => run(() => act(campaign.id, { type: 'sign', agrees, ...signature }));

  return (
    <div className="space-y-6">
      <PageHeader
        title="Read and sign the contract"
        text={hasOtherSigned ? `${other} has signed. It becomes binding when you sign.` : `It becomes binding once you and ${other} have both signed.`}
      />
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_25rem]">
        <Card className="sm:p-10">
          <Contract campaign={campaign} signatures={{ ...campaign.signatures, [role]: signature }} />
        </Card>

        <Card className="xl:sticky xl:top-8 xl:max-h-[calc(100vh-4rem)] xl:overflow-y-auto">
          <form
            noValidate
            // The old message no longer fits once something changes.
            onChange={() => setError('')}
            className="space-y-5"
            onSubmit={(e) => {
              e.preventDefault();
              handleSign();
            }}
          >
            <div>
              <CardTitle>Your side</CardTitle>
              <p className="mt-1 text-quiet">
                {isEditing ? 'What you change here is saved in your profile when you sign.' : `From your profile. These are printed in the contract, so ${other} will see them.`}
              </p>
            </div>
            {isEditing ? <DetailFields role={role} details={details} onChange={setDetails} /> : (
              <div className="rounded-xl bg-paper p-5 leading-relaxed wrap-anywhere text-black">
                <p className="text-lg font-semibold leading-snug">{details.legalName}</p>
                {role === 'brand' && <p>{details.signerName}, {details.position}</p>}
                <p className="whitespace-pre-line">{details.address}</p>
                <p>{details.email}</p>
                {details.gstin && <p>GSTIN {details.gstin}</p>}
                <Button type="button" variant="outline" size="sm" className="mt-3 bg-white" onClick={() => setIsEditing(true)}>Change</Button>
              </div>
            )}

            <fieldset>
              <legend className="mb-1 font-medium text-gray-700">Your signature</legend>
              <div className="mb-3 flex gap-2">
                {[{ label: 'Draw it', typing: false }, { label: 'Type it', typing: true }].map(({ label, typing }) => (
                  <button
                    key={label}
                    type="button"
                    aria-pressed={isTyping === typing}
                    onClick={() => setIsTyping(typing)}
                    className={cn(
                      'h-9 rounded-xl border px-4 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black',
                      isTyping === typing ? 'border-black bg-black text-white' : 'border-gray-300 text-black hover:border-black',
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {isTyping ? (
                <div className="flex h-24 items-center overflow-hidden rounded-xl border border-gray-300 px-4">
                  {details.signerName || details.legalName ? <SignatureMark signature={signature} /> : <p className="text-quiet">Fill in your name above and it appears here.</p>}
                </div>
              ) : <SignaturePad value={drawing} onChange={setDrawing} onStrokeEnd={() => setError('')} />}
            </fieldset>

            <CheckField
              label={`I have read this contract${campaign.contract?.brandTerms ? `, including ${role === 'brand' ? 'my' : `${campaign.brandName}'s`} terms and conditions,` : ''} and I agree to it. I am at least 18 and allowed to sign.`}
              checked={agrees}
              onChange={(e) => setAgrees(e.target.checked)}
            />
            {error && <p role="alert" className="text-red-700">{error}</p>}
            <Button type="submit" size="lg" className="w-full" disabled={isBusy}>{isBusy ? 'Signing...' : 'Sign Contract'}</Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
