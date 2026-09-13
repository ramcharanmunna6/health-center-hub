'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Shield, User, LogOut, Building2, Stethoscope, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const router = useRouter();

  const handleLogout = () => {
    logout();
    router.push('/login');
  };

  const getDashboardPath = () => {
    if (!user) return '/login';
    switch (user.role) {
      case 'PATIENT':
        return '/dashboard/patient';
      case 'DOCTOR':
        return '/dashboard/doctor';
      case 'HOSPITAL_STAFF':
      case 'HOSPITAL_ADMIN':
        return '/dashboard/hospital';
      default:
        return '/';
    }
  };

  return (
    <header className="sticky top-0 z-50 bg-white/90 backdrop-blur-md border-b border-emerald-100 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        <Link href="/" className="flex items-center space-x-3 group">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-700 to-emerald-500 flex items-center justify-center text-white shadow-md shadow-emerald-500/20 group-hover:scale-105 transition-transform">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xl font-extrabold text-slate-800 tracking-tight block">
              Health Center <span className="text-emerald-700">Hub</span>
            </span>
            <span className="text-[10px] text-emerald-700 font-semibold tracking-wider uppercase block -mt-1">
              Patient-Controlled Platform
            </span>
          </div>
        </Link>

        <nav className="flex items-center space-x-4">
          {user ? (
            <div className="flex items-center space-x-3">
              <Link
                href={getDashboardPath()}
                className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold flex items-center space-x-1.5 hover:bg-emerald-100 transition-colors"
              >
                {user.role === 'PATIENT' && <User className="w-4 h-4 text-emerald-600" />}
                {user.role === 'DOCTOR' && <Stethoscope className="w-4 h-4 text-emerald-600" />}
                {(user.role === 'HOSPITAL_STAFF' || user.role === 'HOSPITAL_ADMIN') && (
                  <Building2 className="w-4 h-4 text-emerald-600" />
                )}
                <span>Dashboard ({user.role.replace('_', ' ')})</span>
              </Link>

              <button
                onClick={handleLogout}
                className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                title="Logout"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center space-x-3">
              <Link
                href="/login"
                className="text-sm font-medium text-slate-600 hover:text-emerald-700 px-3 py-2 transition-colors"
              >
                Sign In
              </Link>
              <Link
                href="/register"
                className="text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 px-4 py-2 rounded-lg shadow-sm hover:shadow transition-all"
              >
                Get Started
              </Link>
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}
