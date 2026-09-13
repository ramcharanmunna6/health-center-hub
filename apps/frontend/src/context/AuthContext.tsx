'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { apiRequest } from '../lib/api';

export interface UserProfile {
  id: string;
  email: string;
  role: 'PATIENT' | 'DOCTOR' | 'HOSPITAL_STAFF' | 'HOSPITAL_ADMIN';
  patient?: any;
  doctor?: any;
  staff?: any;
}

interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (data: any) => Promise<UserProfile>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const savedToken = localStorage.getItem('hch_token');
    if (savedToken) {
      setToken(savedToken);
      fetchCurrentProfile(savedToken);
    } else {
      setLoading(false);
    }
  }, []);

  const fetchCurrentProfile = async (jwtToken: string) => {
    try {
      const data = await apiRequest('/v1/auth/me', {
        headers: { Authorization: `Bearer ${jwtToken}` },
      });
      setUser(data);
    } catch (err) {
      console.error('Failed to load active session:', err);
      localStorage.removeItem('hch_token');
      setToken(null);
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

    localStorage.setItem('hch_token', data.accessToken);
    setToken(data.accessToken);
    setUser(data.user);
    return data.user;
  };

  const register = async (formData: any): Promise<UserProfile> => {
    const data = await apiRequest('/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(formData),
    });

    localStorage.setItem('hch_token', data.accessToken);
    setToken(data.accessToken);
    setUser(data.user);
    return data.user;
  };

  const logout = () => {
    localStorage.removeItem('hch_token');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, logout }}>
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
