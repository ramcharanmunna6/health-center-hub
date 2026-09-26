'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Shield, User, LogOut, Building2, Stethoscope, Menu, X, Download, Wifi, WifiOff } from 'lucide-react';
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
      {/* Keyboard Skip Link for WCAG 2.1 AA Compliance */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-[100] focus:bg-emerald-700 focus:text-white focus:px-4 focus:py-2 focus:rounded-xl focus:shadow-lg focus:outline-none focus:ring-4 focus:ring-teal-400 font-bold text-sm"
      >
        Skip to main content
      </a>

      <header role="banner" className="sticky top-0 z-50 bg-slate-900/95 backdrop-blur-md border-b border-slate-800 text-slate-100 shadow-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link href="/" className="flex items-center space-x-3 group min-h-[44px] focus:outline-none focus:ring-2 focus:ring-teal-400 rounded-xl px-1">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-400 flex items-center justify-center text-white shadow-md shadow-emerald-500/20 group-hover:scale-105 transition-transform">
              <Shield className="w-6 h-6" />
            </div>
            <div>
              <span className="text-lg font-extrabold text-white tracking-tight block leading-tight">
                Health Center <span className="text-teal-400">Hub</span>
              </span>
              <span className="text-[10px] text-teal-400 font-semibold tracking-wider uppercase block">
                PWA • Patient-Controlled
              </span>
            </div>
          </Link>

          {/* Network State Badge */}
          <div className="hidden md:flex items-center space-x-2 text-xs font-semibold bg-slate-800/80 px-3 py-1.5 rounded-full border border-slate-700/80">
            {networkState === 'ONLINE' && (
              <>
                <Wifi className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-slate-300">Online</span>
              </>
            )}
            {networkState === 'OFFLINE' && (
              <>
                <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                <span className="text-amber-300">Offline (Read-Only)</span>
              </>
            )}
            {networkState === 'RECONNECTING' && (
              <>
                <span className="w-2 h-2 rounded-full bg-teal-400 animate-ping" />
                <span className="text-teal-300">Reconnecting...</span>
              </>
            )}
          </div>

          {/* Desktop Controls */}
          <nav role="navigation" aria-label="Main Navigation" className="hidden md:flex items-center space-x-3">
            {pwaInstallable && (
              <button
                type="button"
                onClick={triggerPwaInstall}
                aria-label="Install Health Center Hub App"
                className="min-h-[44px] px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white font-bold text-xs flex items-center space-x-1.5 shadow-md transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-teal-400"
              >
                <Download className="w-4 h-4" />
                <span>Install App</span>
              </button>
            )}

            {user ? (
              <div className="flex items-center space-x-3">
                <Link
                  href={getDashboardPath()}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-800 text-teal-300 border border-teal-500/30 text-xs font-bold flex items-center space-x-2 hover:bg-slate-700 transition-colors focus:outline-none focus:ring-2 focus:ring-teal-400"
                >
                  {user.role === 'PATIENT' && <User className="w-4 h-4 text-teal-400" />}
                  {user.role === 'DOCTOR' && <Stethoscope className="w-4 h-4 text-teal-400" />}
                  {(user.role === 'HOSPITAL_STAFF' || user.role === 'HOSPITAL_ADMIN') && (
                    <Building2 className="w-4 h-4 text-teal-400" />
                  )}
                  <span>Dashboard ({user.role.replace('_', ' ')})</span>
                </Link>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="min-h-[44px] min-w-[44px] p-2.5 rounded-xl text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 border border-transparent hover:border-rose-500/20 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-rose-400"
                  title="Logout"
                  aria-label="Logout"
                >
                  <LogOut className="w-5 h-5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center space-x-3">
                <Link
                  href="/login"
                  className="min-h-[44px] text-xs font-semibold text-slate-300 hover:text-white px-3.5 py-2 transition-colors flex items-center focus:outline-none focus:ring-2 focus:ring-teal-400 rounded-xl"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="min-h-[44px] text-xs font-bold text-white bg-teal-600 hover:bg-teal-500 px-4 py-2.5 rounded-xl shadow-md transition-all flex items-center focus:outline-none focus:ring-2 focus:ring-teal-400"
                >
                  Get Started
                </Link>
              </div>
            )}
          </nav>

          {/* Mobile Menu Hamburger Button */}
          <div className="md:hidden flex items-center space-x-2">
            {pwaInstallable && (
              <button
                type="button"
                onClick={triggerPwaInstall}
                aria-label="Install App"
                className="min-h-[44px] p-2 rounded-xl bg-teal-600 text-white font-bold text-xs flex items-center space-x-1"
              >
                <Download className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-expanded={mobileMenuOpen}
              aria-label="Toggle mobile menu"
              className="min-h-[44px] min-w-[44px] p-2.5 rounded-xl text-slate-300 hover:text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-400"
            >
              {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-800 bg-slate-900 px-4 pt-3 pb-6 space-y-3">
            <div className="flex items-center space-x-2 text-xs font-semibold bg-slate-800 p-2.5 rounded-xl text-slate-300">
              {networkState === 'ONLINE' ? (
                <>
                  <Wifi className="w-4 h-4 text-emerald-400" />
                  <span>Status: Online</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-4 h-4 text-amber-400" />
                  <span>Status: Offline (Read-Only)</span>
                </>
              )}
            </div>

            {user ? (
              <div className="space-y-2">
                <Link
                  href={getDashboardPath()}
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] w-full px-4 py-3 rounded-xl bg-teal-600 text-white font-bold text-sm flex items-center space-x-2 shadow-md"
                >
                  <User className="w-5 h-5" />
                  <span>Go to Dashboard ({user.role})</span>
                </Link>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="min-h-[44px] w-full px-4 py-3 rounded-xl bg-rose-600/20 text-rose-300 border border-rose-500/30 font-bold text-sm flex items-center space-x-2"
                >
                  <LogOut className="w-5 h-5" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] px-4 py-3 rounded-xl bg-slate-800 text-slate-200 font-bold text-sm text-center"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  onClick={() => setMobileMenuOpen(false)}
                  className="min-h-[44px] px-4 py-3 rounded-xl bg-teal-600 text-white font-bold text-sm text-center shadow-md"
                >
                  Get Started
                </Link>
              </div>
            )}
          </div>
        )}
      </header>
    </>
  );
}
