// The only place the screens talk to the server. The browser adds the login cookie by itself: no code here can read it.
import type { Campaign, CampaignAction, CampaignList, NewAccount, NewCampaign, Profile, ProfileChanges, Settings, User } from '../../shared/types';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

let onSignedOut = () => {};
/** Runs when the server no longer knows this login, for example because it ran out. */
export const whenSignedOut = (run: () => void) => {
  onSignedOut = run;
};

const checks = ['/api/changes', '/api/campaigns'];

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    // A check that never gets an answer, for example after a laptop slept, must not block the ones after it.
    signal: method === 'GET' && checks.includes(path) ? AbortSignal.timeout(20_000) : undefined,
  }).catch(() => {
    throw new ApiError('Network error. Please try again.', 0);
  });
  const data = await response.json().catch(() => null);
  if (response.ok) return data as T;
  if (response.status === 401 && path !== '/api/login') onSignedOut();
  throw new ApiError(data?.error || 'Something went wrong. Please try again.', response.status);
}

/** Locking and releasing take a moment, as with a payment provider, so their animation can finish. */
const paymentSteps: CampaignAction['type'][] = ['lock_payment', 'release_payment', 'review_approve'];
async function act(id: string, action: CampaignAction) {
  const pause = new Promise((resolve) => setTimeout(resolve, paymentSteps.includes(action.type) ? 2000 : 0));
  const [campaign] = await Promise.all([request<Campaign>('POST', `${campaignPath(id)}/actions`, action), pause]);
  return campaign;
}

const campaignPath = (id: string) => `/api/campaigns/${encodeURIComponent(id)}`;

export const api = {
  /** `emailsOn` is false while the server has no account to send emails from. Everything about emails stays hidden until then. */
  me: () => request<{ user: User | null; emailsOn: boolean }>('GET', '/api/me'),
  register: (account: NewAccount & { password: string }) => request<{ user: User }>('POST', '/api/register', account),
  login: (email: string, password: string) => request<{ user: User }>('POST', '/api/login', { email, password }),
  logout: () => request('POST', '/api/logout'),

  listCampaigns: () => request<CampaignList>('GET', '/api/campaigns'),
  /** The version of the list, without the deals. Open pages ask for this every few seconds. */
  changes: () => request<{ userId: string; version: string }>('GET', '/api/changes'),
  getCampaign: (id: string) => request<Campaign>('GET', campaignPath(id)),
  createCampaign: (campaign: NewCampaign) => request<Campaign>('POST', '/api/campaigns', campaign),
  act,

  /** Takes a picture that cleanImage has redrawn. */
  uploadImage: (campaignId: string, image: string) => request<{ id: string }>('POST', `${campaignPath(campaignId)}/images`, { image }),
  getImage: (campaignId: string, imageId: string) => request<{ image: string }>('GET', `${campaignPath(campaignId)}/images/${encodeURIComponent(imageId)}`),

  getProfile: () => request<Profile>('GET', '/api/profile'),
  saveProfile: (profile: ProfileChanges) => request<Profile>('PUT', '/api/profile', profile),
  getSettings: () => request<Settings>('GET', '/api/settings'),
  saveSettings: (settings: Settings) => request<Settings>('PUT', '/api/settings', settings),
  changePassword: (currentPassword: string, newPassword: string) => request('POST', '/api/password', { currentPassword, newPassword }),
  deleteAccount: (password: string) => request('DELETE', '/api/account', { password }),
};
