/** The two sides of a deal. */
export type Role = 'creator' | 'brand';
/** A reviewer works for DealSure and decides when a brand doesn't respond. */
export type UserRole = Role | 'reviewer';

export interface User {
  id: string;
  /** What they sign in with: their email, or a username for accounts made before that. */
  username: string;
  role: UserRole;
  /** False until they have filled in the details that deals and contracts need. */
  hasDetails: boolean;
}

export type Platform = 'YouTube' | 'Instagram' | 'Snapchat';

/** A creator's account on each platform, as they entered it, without the @. */
export type Handles = Partial<Record<Platform, string>>;

/** How many of each deliverable, e.g. { YouTube: { shorts: 1 } }. The keys are listed in campaignRules.ts. */
export type Deliverables = Partial<Record<Platform, Record<string, number>>>;

export type CampaignStatus =
  | 'waiting'
  | 'accepted'
  | 'payment_proposal'
  | 'signing'
  | 'payment_lock_pending'
  | 'in_progress'
  | 'awaiting_verification'
  | 'under_review'
  | 'completed'
  | 'cancelled';

export interface Activity {
  id: string;
  message: string;
  timestamp: string;
}

export interface Proposal {
  amount: number;
  note?: string;
  proposedBy: Role;
  proposedAt?: string;
}

/** Set once both sides have signed the contract. */
export interface Agreement {
  creatorSignedAt: string;
  brandSignedAt: string;
  /** SHA-256 of everything that was agreed. The backend adds it. */
  fingerprint?: string;
}

/** One numbered point of a clause. Text between ** is bold. */
export interface ContractItem {
  text: string;
  list?: string[];
  /** A row with one cell covers both columns. */
  table?: { columns: string[]; rows: { label: string; cells: string[] }[] };
}

/** The contract as it was when the price was agreed. Never changed after that. */
export interface Contract {
  campaignName: string;
  /** `account` is where the work must be published, e.g. "@alex". Older contracts don't have it. */
  work: { platform: Platform; title: string; quantity: number; account?: string }[];
  deadline: string;
  price: string;
  priceInWords: string;
  clauses: { title: string; items: ContractItem[] }[];
  /** The brand's own terms and conditions, in full. Empty when it has none. */
  brandTerms: string;
}

/** A side's legal details. Kept in its profile, and copied into each contract it signs. */
export interface SignerDetails {
  /** The person's or the business's full legal name. */
  legalName: string;
  /** Brands only: who signs for the business, and as what. */
  signerName?: string;
  position?: string;
  address: string;
  email: string;
  gstin?: string;
}

export interface Signature {
  details: SignerDetails;
  /** The drawn signature as an SVG path on a 600 by 200 area. Without one, the typed name is the signature. */
  drawing?: string;
  /** The account that signed: what it signs in with. */
  account: string;
  signedAt: string;
}

export type LeavingReason = 'illness' | 'outside_control' | 'breach' | 'law';

/** How a signed deal ended before it was finished. */
export interface Leaving {
  /** The side that left, or that counts as having left. */
  by: Role;
  /** The reason it gave from clause 5 of the contract. */
  reason?: LeavingReason;
  /** The brand ended the deal because the creator didn't deliver in time. */
  isNotDelivered?: boolean;
  /** What that side owes the other under clause 6. DealSure records it but doesn't collect it. */
  compensation: number;
}

/** A reminder sent to a brand that hasn't responded, e.g. "Email 1 of 3". */
export interface Reminder {
  title: string;
  sentAt: string;
}

/** What a brand sees about a creator who joined. Covers the last 12 months. */
export interface CreatorRecord {
  completed: number;
  /** Signed deals the creator left midway. */
  left: number;
  /** How many of those the creator gave a reason from clause 5 for. */
  leftWithReason: number;
}

/** What a creator sees about a brand before joining. Covers the last 12 months. */
export interface BrandRecord {
  completed: number;
  /** Deals the brand called off after a creator had joined. */
  cancelled: number;
  /** Deals where the brand didn't respond and DealSure had to step in. */
  missedReviews: number;
  /** Time from the work being submitted to the payment being released, in milliseconds. */
  releaseTime?: { average: number; fastest: number; slowest: number };
}

export interface Submission {
  link: string;
  /** The uploaded screenshot. */
  screenshotId?: string;
  /** Work submitted before uploads existed has a web address here instead. */
  screenshotUrl?: string;
  timestamp: string;
  status: 'Submitted' | 'Verified' | 'Rejected';
  /** What the brand wants changed. Only set while the status is Rejected. */
  issue?: string;
}

export interface EmailMessage {
  subject: string;
  heading: string;
  lines: string[];
  /** The deal in short, as rows of a name and a value. */
  facts?: [string, string][];
  /** The campaign its button opens. */
  campaignId?: string;
}

export interface DealEmail extends EmailMessage {
  id: string;
  to: string;
  createdAt: string;
  /** `off` means that no email account has been set up to send from. */
  status: 'sending' | 'sent' | 'failed' | 'off';
}

export interface CampaignPlan {
  name: string;
  deadline: string;
  platforms: Platform[];
  deliverables: Deliverables;
  /** The brand's own terms and conditions. They become part of the contract. */
  terms?: string;
}

export interface NewCampaign extends CampaignPlan {
  /** The brand ticked that it agrees to its own terms too. */
  agreesToTerms?: boolean;
}

export interface Campaign extends CampaignPlan {
  /** The id is also the invite code. */
  id: string;
  /** Both names and the handles are copied from the profiles, so editing a profile later doesn't change a deal. */
  brandName: string;
  creatorName?: string;
  creatorHandles?: Handles;
  status: CampaignStatus;
  activityLog: Activity[];
  currentProposal?: Proposal;
  finalAmount?: number;
  /** When each side ticked that it agrees to the brand's terms. */
  termsAgreedAt?: Partial<Record<Role, string>>;
  contract?: Contract;
  signatures?: Partial<Record<Role, Signature>>;
  submissions?: Record<string, Submission>;
  agreement?: Agreement;
  lockedAt?: string;
  /** When the work now being checked was submitted. Cleared when it is sent back. */
  submittedAt?: string;
  /** When the work was sent back. Cleared when it is submitted again. */
  sentBackAt?: string;
  reminders?: Reminder[];
  /** When DealSure last had to step in because the brand didn't respond. */
  reviewStartedAt?: string;
  endedAt?: string;
  endedBy?: UserRole;
  leaving?: Leaving;
  /** The emails about this deal to whoever is looking at it. Neither side sees the other's. */
  emails?: DealEmail[];
  /** Calculated for a creator looking at one campaign. Never stored. */
  brandRecord?: BrandRecord;
  /** Calculated for the brand once a creator has joined. Never stored. */
  creatorRecord?: CreatorRecord;
  /** What the other side wrote about itself: the brand's description, or the creator's bio. Read from its profile each time, never stored. */
  partnerAbout?: string;
}

/** Someone's deals. The version changes with every step in any of them. */
export interface CampaignList {
  campaigns: Campaign[];
  version: string;
}

/** Everything a brand or creator can do to a campaign. */
export type CampaignAction =
  | { type: 'join'; agreesToTerms?: boolean }
  | { type: 'decline' }
  | { type: 'propose'; amount: number; note?: string }
  | { type: 'accept_proposal' }
  | { type: 'sign'; details: SignerDetails; drawing?: string; agrees: boolean }
  | { type: 'lock_payment' }
  | { type: 'submit_work'; work: Record<string, { link: string; screenshotId: string }> }
  | { type: 'verify'; itemId: string }
  | { type: 'raise_issue'; itemId: string; issue: string }
  | { type: 'send_back' }
  | { type: 'release_payment' }
  | { type: 'review_approve' }
  | { type: 'review_send_back'; issue: string }
  | { type: 'cancel'; reason?: LeavingReason };

/** Who is doing something to a campaign. The backend takes the name and handles from their profile. */
export interface Actor {
  username: string;
  role: UserRole;
  name?: string;
  handles?: Handles;
}

/** Everything about an account that deals reuse, so nobody has to type it twice. */
export interface Profile {
  /** The brand's or creator's name in every deal. */
  name: string;
  /** Creators only. */
  handles: Handles;
  /** Private: only shown inside a contract. */
  details: SignerDetails;
  /** Creators only. Brands see it once the creator has joined. */
  bio: string;
  /** Brands only. Creators see it before they join. */
  description: string;
  code: string;
  /** Brands only: the record creators see. */
  record?: BrandRecord;
}

/** What someone can change in their profile. Anything left out stays as it is. */
export type ProfileChanges = Partial<Pick<Profile, 'name' | 'handles' | 'details' | 'bio' | 'description'>>;

/** What is asked at sign-up, besides the password. The rest comes right after it. */
export interface NewAccount {
  role: Role;
  name: string;
  email: string;
}

export interface Settings {
  emailNotifications: boolean;
}
