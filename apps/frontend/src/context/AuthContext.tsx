'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { apiRequest } from '../lib/api';

export interface UserProfile {
  id: string;
  email: string;
  role: 'PATIENT' | 'CAREGIVER' | 'DOCTOR' | 'HOSPITAL_STAFF' | 'HOSPITAL_ADMIN';
  hasCaregiverAccess?: boolean;
  patient?: any;
  doctor?: any;
  staff?: any;
}

interface AuthContextType {
  user: UserProfile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (data: any) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    fetchCurrentProfile();
  }, []);

  const fetchCurrentProfile = async () => {
    try {
      const data = await apiRequest('/v1/auth/me');
      setUser(data);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const login = async (email: string, password: string): Promise<UserProfile> => {
    const data = await apiRequest('/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });

    setUser(data.user);
    return data.user;
  };

  const register = async (formData: any): Promise<UserProfile> => {
    const data = await apiRequest('/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(formData),
    });

    setUser(data.user);
    return data.user;
  };

  const logout = async () => {
    try {
      await apiRequest('/v1/auth/logout', { method: 'POST' });
    } catch (err) {
      console.error('Server logout request failed; clearing local session state:', err);
    } finally {
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshProfile: fetchCurrentProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
