import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, whenSignedOut } from '../api/client';
import type { User } from '../../shared/types';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  /** True once the server has an account to send emails from. Until then, everything about emails stays hidden. */
  emailsOn: boolean;
  setUser: (user: User) => void;
  /** Asks the server who is signed in now. */
  checkLogin: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [emailsOn, setEmailsOn] = useState(false);

  const check = useCallback(async () => {
    const data = await api.me();
    setEmailsOn(data.emailsOn);
    // The same person stays the same object, so the screens don't load everything again.
    setUser((current) => (JSON.stringify(current) === JSON.stringify(data.user) ? current : data.user));
  }, []);

  // All tabs of a browser share one login, so someone may have signed in or out in another tab.
  useEffect(() => {
    const checkAgain = () => void check().catch(() => {});
    whenSignedOut(() => setUser(null));
    check().catch(() => setUser(null)).finally(() => setIsLoading(false));
    window.addEventListener('focus', checkAgain);
    return () => window.removeEventListener('focus', checkAgain);
  }, [check]);

  const logout = async () => {
    try {
      await api.logout();
    } finally {
      setUser(null);
    }
  };

  return <AuthContext.Provider value={{ user, isLoading, emailsOn, setUser, checkLogin: check, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
