'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Shield, User, LogOut, Building2, Stethoscope, Users, Menu, X, Download, Wifi, WifiOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useOffline } from '../context/OfflineContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { networkState, pwaInstallable, triggerPwaInstall } = useOffline();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    logout();
    router.push('/login');
    setMobileMenuOpen(false);
  };

  const getDashboardPath = () => {
    if (!user) return '/login';
    switch (user.role) {
      case 'PATIENT':
        return '/dashboard/patient';
      case 'CAREGIVER':
        return '/dashboard/caregiver';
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
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[100] focus:bg-emerald-700 focus:text-white focus:px-4 focus:py-2 focus:rounded-lg focus:shadow-md focus:outline-none focus:ring-2 focus:ring-emerald-500 font-semibold text-sm"
      >
        Skip to main content
      </a>

      <header role="banner" className="sticky top-0 z-50 bg-white/95 backdrop-blur border-b border-slate-200 text-slate-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="flex items-center space-x-3 min-h-[44px] focus:outline-none focus:ring-2 focus:ring-emerald-600 rounded-lg px-1"
          >
            <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <span className="text-base sm:text-lg font-bold text-slate-900 tracking-tight block leading-tight">
                Health Center <span className="text-emerald-700">Hub</span>
              </span>
              <span className="text-[11px] text-slate-500 font-medium block leading-tight">
                Patient-Controlled Healthcare
              </span>
            </div>
          </Link>

          {/* Network State Pill */}
          <div className="hidden lg:flex items-center space-x-2 text-xs font-medium bg-slate-50 px-3 py-1.5 rounded-full border border-slate-200 text-slate-600">
            {networkState === 'ONLINE' && (
              <>
                <Wifi className="w-3.5 h-3.5 text-emerald-600" />
                <span>Connected</span>
              </>
            )}
            {networkState === 'OFFLINE' && (
              <>
                <WifiOff className="w-3.5 h-3.5 text-amber-600" />
                <span className="text-amber-700">Offline (Read-Only)</span>
              </>
            )}
            {networkState === 'RECONNECTING' && (
              <>
                <span className="w-2 h-2 rounded-full bg-emerald-600 animate-pulse" />
                <span>Reconnecting...</span>
              </>
            )}
          </div>

          {/* Desktop Navigation */}
          <nav role="navigation" aria-label="Main Navigation" className="hidden md:flex items-center space-x-2">
            {pwaInstallable && (
              <button
                type="button"
                onClick={triggerPwaInstall}
                aria-label="Install Health Center Hub App"
                className="min-h-[40px] px-3 py-2 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 font-medium text-xs flex items-center space-x-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Install App</span>
              </button>
            )}

            {user ? (
              <div className="flex items-center space-x-2">
                <Link
                  href={getDashboardPath()}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200 text-xs font-semibold flex items-center space-x-2 hover:bg-emerald-100 transition-colors"
                >
                  {user.role === 'PATIENT' && <User className="w-4 h-4 text-emerald-700" />}
                  {user.role === 'CAREGIVER' && <Users className="w-4 h-4 text-emerald-700" />}
                  {user.role === 'DOCTOR' && <Stethoscope className="w-4 h-4 text-emerald-700" />}
                  {(user.role === 'HOSPITAL_STAFF' || user.role === 'HOSPITAL_ADMIN') && (
                    <Building2 className="w-4 h-4 text-emerald-700" />
                  )}
                  <span>Dashboard ({user.role.replace('_', ' ')})</span>
                </Link>

                {user.role === 'PATIENT' && user.hasCaregiverAccess && (
                  <Link
                    href="/dashboard/caregiver"
                    className="min-h-[40px] px-3 py-2 rounded-lg bg-white text-emerald-800 border border-emerald-200 text-xs font-semibold flex items-center space-x-1.5 hover:bg-emerald-50 transition-colors"
                  >
                    <Users className="w-4 h-4 text-emerald-700" />
                    <span>Caregiver Portal</span>
                  </Link>
                )}

                <button
                  type="button"
                  onClick={handleLogout}
                  className="min-h-[40px] px-3 py-2 rounded-lg text-slate-600 hover:text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-200 text-xs font-medium flex items-center space-x-1.5 transition-colors cursor-pointer"
                  title="Sign Out"
                  aria-label="Sign Out"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <div className="flex items-center space-x-2">
                <Link
                  href="/login"
                  className="min-h-[40px] text-sm font-medium text-slate-700 hover:text-slate-900 hover:bg-slate-50 px-3.5 py-2 transition-colors flex items-center rounded-lg"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="min-h-[40px] text-sm font-medium text-white bg-emerald-700 hover:bg-emerald-800 px-4 py-2 rounded-lg transition-colors flex items-center"
                >
                  Create Account
                </Link>
              </div>
            )}
          </nav>

          {/* Mobile Menu Button */}
          <div className="md:hidden flex items-center space-x-2">
            {pwaInstallable && (
              <button
                type="button"
                onClick={triggerPwaInstall}
                aria-label="Install App"
                className="min-h-[44px] min-w-[44px] p-2 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center justify-center"
              >
                <Download className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle mobile menu"
              className="min-h-[44px] min-w-[44px] p-2 rounded-lg text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-600 flex items-center justify-center"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 pt-3 pb-5 space-y-3">
            <div className="flex items-center space-x-2 text-xs font-medium bg-slate-50 border border-slate-200 p-2.5 rounded-lg text-slate-700">
              {networkState === 'ONLINE' ? (
                <>
                  <Wifi className="w-4 h-4 text-emerald-600" />
                  <span>Status: Connected</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-4 h-4 text-amber-600" />
                  <span>Status: Offline (Read-Only)</span>
                </>
              )}
            </div>

            {user ? (
              <div className="space-y-2">
                <Link
                  href={getDashboardPath()}
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] w-full px-4 py-2.5 rounded-lg bg-emerald-700 text-white font-medium text-sm flex items-center space-x-2"
                >
                  <User className="w-4 h-4" />
                  <span>Go to Dashboard ({user.role.replace('_', ' ')})</span>
                </Link>

                {user.role === 'PATIENT' && user.hasCaregiverAccess && (
                  <Link
                    href="/dashboard/caregiver"
                    onClick={() => setMobileMenuOpen(false)}
                    className="min-h-[44px] w-full px-4 py-2.5 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200 font-medium text-sm flex items-center space-x-2"
                  >
                    <Users className="w-4 h-4 text-emerald-700" />
                    <span>Caregiver Portal</span>
                  </Link>
                )}

                <button
                  type="button"
                  onClick={handleLogout}
                  className="min-h-[44px] w-full px-4 py-2.5 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-medium text-sm flex items-center space-x-2"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] px-4 py-2.5 rounded-lg bg-slate-100 text-slate-800 font-medium text-sm text-center flex items-center justify-center"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] px-4 py-2.5 rounded-lg bg-emerald-700 text-white font-medium text-sm text-center flex items-center justify-center"
                >
                  Create Account
                </Link>
              </div>
            )}
          </div>
        )}
      </header>
    </>
  );
}
