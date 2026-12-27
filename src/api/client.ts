// The only place the screens talk to a backend.
// With VITE_API_URL set, requests go to that server. Without it, they go to the in-browser backend.
import type { Campaign, CampaignAction, NewAccount, NewCampaign, Profile, ProfileChanges, Settings, User } from '../../shared/types';

const serverUrl = import.meta.env.VITE_API_URL;

async function send(method: string, path: string, body?: unknown): Promise<{ status: number; data: any }> {
  if (!serverUrl) {
    const { handleRequest } = await import('./mockBackend');
    return handleRequest(method, path, body);
  }
  try {
    const response = await fetch(serverUrl + path, {
      method,
      credentials: 'include',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, data: await response.json().catch(() => null) };
  } catch {
    return { status: 0, data: { error: 'Network error. Please try again.' } };
  }
}

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const { status, data } = await send(method, path, body);
  if (status < 200 || status >= 300) throw new ApiError(data?.error || 'Something went wrong. Please try again.', status);
  return data as T;
}

const campaignPath = (id: string) => `/api/campaigns/${encodeURIComponent(id)}`;

export const api = {
  me: () => request<{ user: User | null }>('GET', '/api/me'),
  register: (account: NewAccount & { password: string }) => request<{ user: User }>('POST', '/api/register', account),
  login: (email: string, password: string) => request<{ user: User }>('POST', '/api/login', { email, password }),
  logout: () => request('POST', '/api/logout'),

  listCampaigns: () => request<Campaign[]>('GET', '/api/campaigns'),
  getCampaign: (id: string) => request<Campaign>('GET', campaignPath(id)),
  createCampaign: (campaign: NewCampaign) => request<Campaign>('POST', '/api/campaigns', campaign),
  act: (id: string, action: CampaignAction) => request<Campaign>('POST', `${campaignPath(id)}/actions`, action),

  /** Takes a picture that cleanImage has redrawn. */
  uploadImage: (campaignId: string, image: string) => request<{ id: string }>('POST', `${campaignPath(campaignId)}/images`, { image }),
  getImage: (campaignId: string, imageId: string) => request<{ image: string }>('GET', `${campaignPath(campaignId)}/images/${encodeURIComponent(imageId)}`),

  getProfile: () => request<Profile>('GET', '/api/profile'),
  saveProfile: (profile: ProfileChanges) => request<Profile>('PUT', '/api/profile', profile),
  getSettings: () => request<Settings>('GET', '/api/settings'),
  saveSettings: (settings: Settings) => request<Settings>('PUT', '/api/settings', settings),
  changePassword: (currentPassword: string, newPassword: string) => request('POST', '/api/password', { currentPassword, newPassword }),
  deleteAccount: () => request('DELETE', '/api/account'),
};
