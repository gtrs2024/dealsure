import type { Campaign, Role } from '../../shared/types';

/** What the other side wrote about itself in its profile. Shows nothing until it has written something. */
export function AboutPartner({ campaign, role }: { campaign: Campaign; role: Role }) {
  if (!campaign.partnerAbout) return null;
  return (
    <section>
      <h3 className="text-xl font-semibold leading-tight tracking-tight text-black">About {role === 'creator' ? campaign.brandName : campaign.creatorName}</h3>
      <p className="mt-2 max-w-[75ch] leading-relaxed wrap-anywhere whitespace-pre-line text-black">{campaign.partnerAbout}</p>
      <p className="mt-2 text-sm text-quiet">In their own words. DealSure hasn't checked this.</p>
    </section>
  );
}
