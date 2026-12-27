import '@fontsource-variable/stix-two-text';
import '@fontsource/pinyon-script/400.css';
import './contract.css';
import { ringPath, stripPath } from '../lib/ring';
import { platforms, readHandle } from '../../shared/campaignRules';
import type { Campaign, Handles, Role, Signature, SignerDetails } from '../../shared/types';

/** A side's signature, which may still be half filled in. */
export type DraftSignature = Partial<Omit<Signature, 'details'>> & { details?: Partial<SignerDetails> };

const strip = stripPath(700, 26, 17);
const linkedRings = ringPath({ x: 152, y: 115, radius: 84, wave: 17, petals: 12 }) + ringPath({ x: 248, y: 115, radius: 84, wave: 17, petals: 9 });

const indiaDate = (date: string) =>
  new Date(date).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });

const indiaTime = (date: string) =>
  `${indiaDate(date)}, ${new Date(date).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })} IST`;

/** Shows the parts between ** in bold. */
const withBold = (text: string) => text.split('**').map((part, index) => (index % 2 ? <strong key={index}>{part}</strong> : part));

interface PartyProps {
  role: Role;
  details?: Partial<SignerDetails>;
  onlineName?: string;
  /** What stands in for a legal name, and for anything else, that isn't there yet. */
  noName?: string;
  noValue?: string;
}

function Party({ role, details = {}, onlineName, noName = 'Name added when signing', noValue = 'Added when signing' }: PartyProps) {
  const rows = [
    role === 'brand'
      ? ['Signing for it', [details.signerName, details.position].filter(Boolean).join(', ')]
      : ['Known online as', onlineName],
    ['Address', details.address],
    ['Email', details.email],
    ['GSTIN', details.gstin || (details.address && 'Not given')],
  ];
  return (
    <div>
      <h4>{details.legalName || noName}</h4>
      <p className="contract-role">The “{role === 'brand' ? 'Brand' : 'Creator'}”</p>
      <dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || noValue}</dd></div>)}</dl>
    </div>
  );
}

/** How one side looks at the top of its contracts, while it is still filling in its details. */
export function PartyPreview({ role, details, onlineName, handles }: { role: Role; details: SignerDetails; onlineName: string; handles: Handles }) {
  return (
    <div className="contract rounded-2xl bg-white p-10">
      <div className="contract-top"><p className="contract-logo">DEALSURE</p></div>
      <svg className="contract-weave contract-strip" viewBox="0 0 700 26" preserveAspectRatio="none" aria-hidden="true"><path d={strip} /></svg>
      <div className="contract-parties contract-party-alone">
        <Party role={role} details={details} onlineName={onlineName} noName={role === 'brand' ? 'Your business' : 'Your legal name'} noValue="Not filled in yet" />
      </div>
      {role === 'creator' && (
        <table>
          <thead><tr><th>Platform</th><th>Account</th></tr></thead>
          <tbody>
            {platforms.map((platform) => {
              const handle = readHandle(platform, handles[platform]);
              return <tr key={platform}><td>{platform}</td><td className="contract-account">{handle ? `@${handle}` : 'Not added'}</td></tr>;
            })}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** A drawn signature, or the typed name in handwriting. */
export function SignatureMark({ signature }: { signature?: DraftSignature }) {
  const name = signature?.details?.signerName || signature?.details?.legalName;
  if (signature?.drawing) {
    return <svg className="signature-drawing" viewBox="0 0 600 200" role="img" aria-label={`Signature of ${name}`}><path d={signature.drawing} /></svg>;
  }
  return <span className="signature-typed">{signature?.drawing === undefined && name}</span>;
}

function SignatureBlock({ role, signature }: { role: Role; signature?: DraftSignature }) {
  const { legalName, signerName, position } = signature?.details ?? {};
  return (
    <div className="contract-signature">
      <p className="contract-role">{role === 'brand' ? 'For the Brand' : 'The Creator'}</p>
      <div className="contract-signature-line"><SignatureMark signature={signature} /></div>
      <h4>{(role === 'brand' ? signerName : legalName) || 'Name added when signing'}</h4>
      <p>{role === 'brand' ? [position, legalName].filter(Boolean).join(', ') : 'Creator'}</p>
      <p>{signature?.signedAt ? <>Signed electronically<br />{indiaTime(signature.signedAt)}</> : 'Not signed yet'}</p>
    </div>
  );
}

/**
 * The full contract. The same document is read on screen, signed, and printed.
 * `signatures` can include a side that is still filling in its details.
 */
export function Contract({ campaign, signatures = campaign.signatures ?? {} }: { campaign: Campaign; signatures?: Partial<Record<Role, DraftSignature>> }) {
  const { contract, agreement, termsAgreedAt, brandName, creatorName } = campaign;
  if (!contract) return null;
  const { brand, creator } = signatures;
  const hasAccounts = contract.work.some(({ account }) => account);
  const signedOn = agreement && [agreement.brandSignedAt, agreement.creatorSignedAt].sort()[1];

  const record = [
    { event: 'Agreed to the Brand’s terms', by: brandName, at: contract.brandTerms && termsAgreedAt?.brand },
    { event: 'Agreed to the Brand’s terms', by: creatorName, at: contract.brandTerms && termsAgreedAt?.creator },
    { event: 'Signed this contract', by: `${brand?.details?.signerName}, account ${brand?.account}`, at: brand?.signedAt },
    { event: 'Signed this contract', by: `${creator?.details?.legalName}, account ${creator?.account}`, at: creator?.signedAt },
  ].filter(({ at }) => at).sort((a, b) => a.at!.localeCompare(b.at!));

  return (
    <article className="contract">
      <div className="contract-top"><p className="contract-logo">DEALSURE</p><p>Agreement no. {campaign.id}</p></div>
      <svg className="contract-weave contract-strip" viewBox="0 0 700 26" preserveAspectRatio="none" aria-hidden="true"><path d={strip} /></svg>

      <div className="contract-opening">
        <div>
          <h3>Brand Collaboration Agreement</h3>
          <p>{signedOn ? `Made on ${indiaDate(signedOn)} between the brand and the creator named below.` : 'Between the brand and the creator named below. It is binding once both have signed.'}</p>
        </div>
        <div className="contract-stamp">Space for the e-stamp<br />or stamp paper details</div>
      </div>

      <div className="contract-parties">
        <Party role="brand" details={brand?.details} />
        <Party role="creator" details={creator?.details} onlineName={creatorName} />
      </div>

      <p>The Brand wants the Creator to promote its campaign “{contract.campaignName}”. The Creator agrees to do so. Both sides agree to the deal and the terms below.</p>

      <section className="contract-keep">
        <h4 className="contract-heading">The deal</h4>
        <table>
          <thead><tr><th>{hasAccounts ? 'Platform and account' : 'Platform'}</th><th>Work</th><th>Quantity</th><th>To be published by</th></tr></thead>
          <tbody>
            {contract.work.map(({ platform, title, quantity, account }) => (
              <tr key={platform + title}><td className="contract-account">{platform}{account && <><br />{account}</>}</td><td>{title}</td><td>{quantity}</td><td>{contract.deadline}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="contract-price">
          <p>Price for all the work<strong>{contract.price}</strong></p>
          <p>{contract.priceInWords}, including GST if it applies</p>
        </div>
      </section>

      <div className="contract-clauses">
        {contract.clauses.map(({ title, items }, clause) => (
          <section key={title}>
            <h4><span>{clause + 1}</span>{title}</h4>
            {items.map(({ text, list, table }, index) => (
              <div key={text} className="contract-item">
                <span>{clause + 1}.{index + 1}</span>
                <div>
                  <p>{withBold(text)}</p>
                  {list && <ol>{list.map((entry) => <li key={entry}>{entry}</li>)}</ol>}
                  {table && (
                    <table className="contract-compare">
                      <thead><tr><td />{table.columns.map((column) => <th key={column}>{column}</th>)}</tr></thead>
                      <tbody>
                        {table.rows.map(({ label, cells }) => (
                          <tr key={label}>
                            <th scope="row">{label}</th>
                            {cells.map((cell, column) => <td key={column} colSpan={cells.length === 1 ? 2 : 1} data-column={cells.length === 1 ? undefined : table.columns[column]}>{withBold(cell)}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            ))}
          </section>
        ))}
      </div>

      <section className="contract-brand-terms">
        <h4 className="contract-heading">The Brand’s terms and conditions</h4>
        {contract.brandTerms ? (
          <>
            <div className="contract-pasted">{contract.brandTerms}</div>
            <ul>
              {[{ side: 'Brand', at: termsAgreedAt?.brand }, { side: 'Creator', at: termsAgreedAt?.creator }].map(({ side, at }) => at && (
                <li key={side}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 1h14v14H1zM4 8.2l2.8 2.9L12.2 5" /></svg>Read and agreed to by the {side} on {indiaTime(at)}</li>
              ))}
            </ul>
          </>
        ) : <p>The Brand has not added any terms of its own.</p>}
      </section>

      <section className="contract-signing">
        <h3>{agreement ? 'Signed by both sides' : 'Signatures'}</h3>
        <p>By signing, each side confirms that it has read this agreement, understands it and accepts it freely.</p>
        <div className="contract-signatures">
          <svg className="contract-weave contract-rings" viewBox="0 0 400 230" aria-hidden="true"><path d={linkedRings} /></svg>
          <SignatureBlock role="brand" signature={brand} />
          <SignatureBlock role="creator" signature={creator} />
        </div>

        {agreement && (
          <>
            <h4 className="contract-heading">Signing record</h4>
            <table>
              <thead><tr><th>What happened</th><th>By</th><th>Date and time</th></tr></thead>
              <tbody>{record.map(({ event, by, at }) => <tr key={event + by}><td>{event}</td><td>{by}</td><td className="contract-time">{indiaTime(at!)}</td></tr>)}</tbody>
            </table>
            <div className="contract-fingerprint">
              <p>Fingerprint of the agreed terms (SHA-256)</p>
              <code>{agreement.fingerprint?.match(/.{1,8}/g)?.join(' ')}</code>
              <p>DealSure checks this before each download. If any term or detail had been changed, it would no longer match.</p>
            </div>
            <div className="contract-by-hand">
              <h4 className="contract-heading">Signatures by hand on the printed copy (optional)</h4>
              <div>
                {['For the Brand', 'The Creator', 'Witness 1: name, address and signature', 'Witness 2: name, address and signature'].map((line) => <p key={line}>{line}</p>)}
              </div>
            </div>
          </>
        )}
      </section>
    </article>
  );
}
