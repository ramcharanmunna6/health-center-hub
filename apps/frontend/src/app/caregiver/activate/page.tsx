'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  UserCheck,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { apiRequest } from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';

const PENDING_TOKEN_STORAGE_KEY = 'hch_pending_caregiver_token';
const FIXED_LOGIN_RETURN_URL = '/login?redirect=%2Fcaregiver%2Factivate';

interface InvitationDetails {
  valid: boolean;
  patientName: string;
  relationshipType: string;
  grantedScopes: string[];
  duration?: string;
  invitationExpiresAt?: string;
  maskedEmail?: string;
  requiresExistingLogin: boolean;
}

export default function CaregiverActivatePage() {
  const { user, refreshProfile } = useAuth();
  const router = useRouter();
  const [token, setToken] = useState<string>('');
  const [validating, setValidating] = useState<boolean>(true);
  const [details, setDetails] = useState<InvitationDetails | null>(null);
  const [validationError, setValidationError] = useState<string>('');

  const [fullName, setFullName] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [confirmPassword, setConfirmPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);

  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string>('');
  const [activated, setActivated] = useState<boolean>(false);

  const clearTemporaryToken = () => {
    setToken('');
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(PENDING_TOKEN_STORAGE_KEY);
      } catch {}
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const hash = window.location.hash || '';
    const match = hash.match(/token=([^&]+)/);
    let extracted = match ? decodeURIComponent(match[1]).trim() : '';

    // Immediately clear token fragment from browser URL/history
    if (hash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }

    // Restore from temporary sessionStorage only when returning from the login round-trip
    if (!extracted) {
      try {
        extracted = (window.sessionStorage.getItem(PENDING_TOKEN_STORAGE_KEY) || '').trim();
      } catch {
        extracted = '';
      }
    }

    if (!extracted) {
      setValidationError('No invitation token was found in this link. Please open the full link from your invitation email.');
      setValidating(false);
      return;
    }

    setToken(extracted);
    apiRequest('/v1/caregivers/invitations/validate', {
      method: 'POST',
      body: JSON.stringify({ token: extracted }),
    })
      .then((res) => {
        setDetails(res);
      })
      .catch((err: any) => {
        clearTemporaryToken();
        setValidationError(err?.message || 'This caregiver invitation is invalid or has expired.');
      })
      .finally(() => {
        setValidating(false);
      });
  }, []);

  const handleProceedToLogin = () => {
    if (typeof window !== 'undefined' && token) {
      try {
        window.sessionStorage.setItem(PENDING_TOKEN_STORAGE_KEY, token);
      } catch {}
    }
    router.push(FIXED_LOGIN_RETURN_URL);
  };

  const handleCancelActivation = () => {
    clearTemporaryToken();
    setDetails(null);
    setValidationError('Caregiver activation was cancelled. Open your invitation email link again if you wish to retry.');
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    if (!details?.requiresExistingLogin) {
      if (!fullName.trim()) {
        setSubmitError('Please enter your full name.');
        return;
      }
      if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/[0-9]/.test(password)) {
        setSubmitError('Password must be at least 8 characters and include both letters and numbers.');
        return;
      }
      if (password !== confirmPassword) {
        setSubmitError('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      await apiRequest('/v1/caregivers/invitations/activate', {
        method: 'POST',
        body: JSON.stringify({
          token,
          fullName: fullName.trim() || undefined,
          password: details?.requiresExistingLogin ? undefined : password,
        }),
      });
      clearTemporaryToken();
      setPassword('');
      setConfirmPassword('');
      await refreshProfile();
      setActivated(true);
    } catch (err: any) {
      const msg = err?.message || 'Failed to activate caregiver invitation.';
      setSubmitError(msg);
      if (/expired|revoked|already been|invalid/i.test(msg)) {
        clearTemporaryToken();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-7rem)] w-full max-w-full overflow-x-hidden bg-slate-50 flex items-center justify-center px-3 sm:px-4 py-8 sm:py-12 box-border">
      <div className="w-full max-w-lg min-w-0 bg-white rounded-xl border border-slate-200 shadow-sm p-5 sm:p-8 space-y-6 box-border">
        <div className="text-center space-y-2">
          <div className="w-11 h-11 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
            <UserCheck className="w-5 h-5" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Caregiver Access Activation</h1>
          <p className="text-xs text-slate-500">
            Verify your invitation and activate patient-authorized caregiver access
          </p>
        </div>

        {validating && (
          <div className="py-10 flex flex-col items-center justify-center gap-3 text-slate-600 text-xs">
            <div className="w-7 h-7 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
            <span>Validating secure invitation token...</span>
          </div>
        )}

        {!validating && validationError && (
          <div className="space-y-4">
            <div
              role="alert"
              className="p-4 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-2.5 text-xs text-rose-800"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">Invitation Unavailable</p>
                <p>{validationError}</p>
              </div>
            </div>
            <div className="text-center">
              <Link href="/login" className="hc-btn-secondary w-full">
                Go to Sign In
              </Link>
            </div>
          </div>
        )}

        {!validating && !validationError && activated && (
          <div className="space-y-5">
            <div
              role="status"
              className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-900"
            >
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-sm">Caregiver Access Activated</p>
                <p>
                  Your caregiver account is active and linked to <strong>{details?.patientName}</strong> with only the permissions they approved.
                </p>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <Link href="/dashboard/caregiver" className="hc-btn-primary flex-1">
                <span>Open Caregiver Dashboard</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link href="/login" className="hc-btn-secondary flex-1">
                Sign In
              </Link>
            </div>
          </div>
        )}

        {!validating && !validationError && !activated && details && (
          <div className="space-y-5">
            <div className="p-4 rounded-lg bg-emerald-50/70 border border-emerald-200 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-emerald-900 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  Invited by {details.patientName}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-white border border-emerald-200 text-emerald-800 font-semibold text-[11px]">
                  {details.relationshipType}
                </span>
              </div>
              {details.maskedEmail && (
                <p className="text-slate-600">
                  Account Email: <span className="font-semibold text-slate-900">{details.maskedEmail}</span>
                </p>
              )}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {details.grantedScopes.map((scope) => (
                  <span
                    key={scope}
                    className="px-2 py-0.5 rounded bg-white border border-emerald-200 text-[10px] font-mono font-semibold text-emerald-900"
                  >
                    {scope}
                  </span>
                ))}
              </div>
              {details.invitationExpiresAt && (
                <p className="text-[11px] text-slate-500 flex items-center gap-1 pt-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>Link expires: {new Date(details.invitationExpiresAt).toLocaleString()}</span>
                </p>
              )}
            </div>

            {submitError && (
              <div
                role="alert"
                className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 flex items-start gap-2 text-xs text-rose-700"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            {details.requiresExistingLogin && !user ? (
              <div className="space-y-3 text-xs text-slate-700">
                <div className="p-3.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 flex items-start gap-2">
                  <Lock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <span>
                    An account already exists for <strong>{details.maskedEmail}</strong>. Sign in with that account to link this caregiver invitation safely without changing your existing password or role.
                  </span>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <button type="button" onClick={handleProceedToLogin} className="hc-btn-primary flex-1">
                    <span>Sign In to Existing Account</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button type="button" onClick={handleCancelActivation} className="hc-btn-secondary">
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleActivate} className="space-y-4">
                {!details.requiresExistingLogin && (
                  <>
                    <div>
                      <label htmlFor="cg-fullname" className="hc-label">
                        Full Name
                      </label>
                      <input
                        id="cg-fullname"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Enter your full name"
                        className="hc-input text-[#000000] placeholder:text-[#6B7280]"
                      />
                    </div>

                    <div>
                      <label htmlFor="cg-password" className="hc-label">
                        Create Password
                      </label>
                      <div className="relative">
                        <input
                          id="cg-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="At least 8 characters (letters + numbers)"
                          className="hc-input pr-10 text-[#000000] placeholder:text-[#6B7280]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-2.5 top-2 p-1 text-slate-400 hover:text-slate-600 rounded"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="cg-confirm-password" className="hc-label">
                        Confirm Password
                      </label>
                      <input
                        id="cg-confirm-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter your password"
                        className="hc-input text-[#000000] placeholder:text-[#6B7280]"
                      />
                    </div>
                  </>
                )}

                <div className="flex flex-col sm:flex-row gap-2">
                  <button type="submit" disabled={submitting} className="hc-btn-primary flex-1 py-2.5">
                    {submitting ? (
                      <span>Activating Caregiver Access...</span>
                    ) : (
                      <>
                        <span>{details.requiresExistingLogin ? 'Link Existing Account & Activate' : 'Accept Invitation & Activate'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                  <button type="button" onClick={handleCancelActivation} className="hc-btn-secondary">
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
