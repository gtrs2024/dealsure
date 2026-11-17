import React, { createContext, useContext, useState, useEffect } from 'react';

export interface User { id: string; username: string; role: 'creator' | 'brand'; }
interface AuthContextType { user: User | null; login: (user: User) => void; logout: () => Promise<void>; isLoading: boolean; }
const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  useEffect(() => {
    fetch('/api/me').then((response) => response.ok ? response.json() : { user: null })
      .then((data) => setUser(data.user || null)).catch(() => setUser(null)).finally(() => setIsLoading(false));
  }, []);
  const login = (newUser: User) => setUser(newUser);
  const logout = async () => { try { await fetch('/api/logout', { method: 'POST' }); } finally { setUser(null); } };
  return <AuthContext.Provider value={{ user, login, logout, isLoading }}>{children}</AuthContext.Provider>;
}
export function useAuth() { const context = useContext(AuthContext); if (!context) throw new Error('useAuth must be used within an AuthProvider'); return context; }
