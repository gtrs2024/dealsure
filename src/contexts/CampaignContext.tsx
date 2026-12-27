import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from '../api/client';
import type { Campaign, CampaignAction, NewCampaign } from '../../shared/types';
import { useAuth } from './AuthContext';

interface CampaignContextType {
  campaigns: Campaign[];
  isLoading: boolean;
  error: string;
  createCampaign: (campaign: NewCampaign) => Promise<Campaign>;
  act: (id: string, action: CampaignAction) => Promise<void>;
}

const CampaignContext = createContext<CampaignContextType | undefined>(undefined);

export function CampaignProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      setCampaigns(await api.listCampaigns());
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load campaigns.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Load on sign-in, and again whenever the user comes back to this tab, to pick up the other side's changes.
  useEffect(() => {
    setCampaigns([]);
    setIsLoading(true);
    if (!user?.hasDetails) return;
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [user, refresh]);

  const createCampaign = async (campaign: NewCampaign) => {
    const created = await api.createCampaign(campaign);
    await refresh();
    return created;
  };

  const act = async (id: string, action: CampaignAction) => {
    // Refresh after a refusal too: it usually means the campaign has moved on.
    try {
      await api.act(id, action);
    } finally {
      await refresh();
    }
  };

  return (
    <CampaignContext.Provider value={{ campaigns, isLoading, error, createCampaign, act }}>
      {children}
    </CampaignContext.Provider>
  );
}

export function useCampaigns() {
  const context = useContext(CampaignContext);
  if (!context) throw new Error('useCampaigns must be used within a CampaignProvider');
  return context;
}
