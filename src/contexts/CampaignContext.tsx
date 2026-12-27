import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { api } from '../api/client';
import { newsSince, type Event } from '../../shared/overview';
import type { Campaign, CampaignAction, CampaignList, NewCampaign } from '../../shared/types';
import { keepChecking } from '../lib/keepChecking';
import { useAuth } from './AuthContext';

interface CampaignContextType {
  campaigns: Campaign[];
  isLoading: boolean;
  error: string;
  /** What the other side just did, while this page was open. */
  news: Event | null;
  clearNews: () => void;
  createCampaign: (campaign: NewCampaign) => Promise<Campaign>;
  act: (id: string, action: CampaignAction) => Promise<void>;
}

const CampaignContext = createContext<CampaignContextType | undefined>(undefined);

export function CampaignProvider({ children }: { children: ReactNode }) {
  const { user, checkLogin } = useAuth();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const [news, setNews] = useState<Event | null>(null);

  /** The list on the screen. */
  const shown = useRef<CampaignList | null>(null);
  /** Counts the times the list was asked for, so an older answer never replaces a newer one. */
  const asked = useRef(0);
  /** How many of this person's own steps are being saved. Their animation finishes before the page moves on. */
  const ownSteps = useRef(0);

  const load = useCallback(async () => {
    const turn = ++asked.current;
    const isLatest = () => turn === asked.current;
    try {
      const list = await api.listCampaigns();
      if (!isLatest()) return;
      const latest = shown.current && user && user.role !== 'reviewer' ? newsSince(shown.current.campaigns, list.campaigns, user.role) : undefined;
      if (latest) setNews(latest);
      shown.current = list;
      setCampaigns(list.campaigns);
      setError('');
      setIsLoading(false);
    } catch (err) {
      if (!isLatest()) return;
      // What is already on the screen stays there. The next check tries again.
      if (!shown.current) setError(err instanceof Error ? err.message : 'Unable to load campaigns.');
      setIsLoading(false);
      throw err;
    }
  }, [user]);
  const refresh = useCallback(() => load().catch(() => {}), [load]);

  const check = useCallback(async () => {
    if (ownSteps.current > 0) return;
    const { userId, version } = await api.changes();
    // Someone else signed in from another tab. This page must not show their deals as this person's.
    if (userId !== user?.id) return checkLogin();
    if (ownSteps.current === 0 && version !== shown.current?.version) await load();
  }, [user, checkLogin, load]);

  // Loads on sign-in, when someone comes back to this window, and whenever a deal changes while they are looking.
  useEffect(() => {
    asked.current++;
    shown.current = null;
    setCampaigns([]);
    setNews(null);
    setIsLoading(true);
    if (!user?.hasDetails) return;
    refresh();
    const stopChecking = keepChecking(check);
    const onFocus = () => void (ownSteps.current === 0 && refresh());
    window.addEventListener('focus', onFocus);
    return () => {
      stopChecking();
      window.removeEventListener('focus', onFocus);
    };
  }, [user, refresh, check]);

  const createCampaign = async (campaign: NewCampaign) => {
    const created = await api.createCampaign(campaign);
    await refresh();
    return created;
  };

  const act = async (id: string, action: CampaignAction) => {
    ownSteps.current++;
    // An answer that is still on its way was asked for before this step.
    asked.current++;
    setNews(null);
    // Refresh after a refusal too: it usually means the campaign has moved on.
    try {
      await api.act(id, action);
    } finally {
      ownSteps.current--;
      await refresh();
    }
  };

  const clearNews = useCallback(() => setNews(null), []);

  return (
    <CampaignContext.Provider value={{ campaigns, isLoading, error, news, clearNews, createCampaign, act }}>
      {children}
    </CampaignContext.Provider>
  );
}

export function useCampaigns() {
  const context = useContext(CampaignContext);
  if (!context) throw new Error('useCampaigns must be used within a CampaignProvider');
  return context;
}
