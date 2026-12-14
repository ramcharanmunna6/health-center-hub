'use client';

import React from 'react';
import Link from 'next/link';
import {
  ShieldCheck,
  Lock,
  FileCheck2,
  ClipboardList,
  UserCheck,
  Stethoscope,
  Building2,
  Users,
  ChevronRight,
} from 'lucide-react';

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      {/* Hero Section */}
      <section className="bg-slate-50/70 border-b border-slate-200 py-16 sm:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl mx-auto text-center space-y-6">
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-medium border border-emerald-200">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>Consent-Controlled Healthcare Platform</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-bold text-slate-900 tracking-tight leading-tight">
              Your Health Information,{' '}
              <span className="text-emerald-700">Under Your Control.</span>
            </h1>

            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-2xl mx-auto">
              Health Center Hub connects patients, doctors, caregivers, and hospital teams through explicit consent management, private document storage, and verifiable audit trails.
            </p>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <Link
                href="/register"
                className="w-full sm:w-auto px-6 py-3 rounded-lg bg-emerald-700 text-white text-sm font-medium hover:bg-emerald-800 transition-colors flex items-center justify-center space-x-2"
              >
                <span>Create Patient Account</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
              <Link
                href="/login"
                className="w-full sm:w-auto px-6 py-3 rounded-lg bg-white text-slate-800 text-sm font-medium border border-slate-300 hover:bg-slate-50 transition-colors text-center"
              >
                Sign In to Portal
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Core Platform Capabilities */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 border-b border-slate-100">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="text-2xl font-bold text-slate-900">Built for Clinical Trust &amp; Clarity</h2>
          <p className="text-slate-600 mt-2 text-sm">
            Every record, prescription, and referral is governed by explicit patient authorization and role-based access controls.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">Granular Consent</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Approve or revoke clinician access by scope and duration, with full visibility into every access request.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">Private Health Locker</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Store lab reports and clinical documents in private encrypted storage with time-limited authorized access.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
              <ClipboardList className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">Coordinated Care</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Manage appointments, prescriptions, consultation notes, and inter-hospital referrals in one unified record.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">Audit Transparency</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Every record view, prescription, and emergency override is recorded in an immutable audit trail.
            </p>
          </div>
        </div>
      </section>

      {/* Role Portals Section */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 flex-1">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <h2 className="text-2xl font-bold text-slate-900">Dedicated Portals by Role</h2>
          <p className="text-slate-600 mt-2 text-sm">
            Select the portal designed for your role in care delivery.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="bg-slate-50/70 rounded-xl p-6 border border-slate-200 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                <UserCheck className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">Patients</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                View records, manage appointments and prescriptions, control doctor consent, and maintain your emergency card.
              </p>
            </div>
            <div className="flex items-center gap-4 pt-2 border-t border-slate-200 text-xs font-semibold">
              <Link href="/register" className="text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1">
                <span>Register</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
              <Link href="/login" className="text-slate-600 hover:text-slate-900">
                Sign In
              </Link>
            </div>
          </div>

          <div className="bg-slate-50/70 rounded-xl p-6 border border-slate-200 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                <Stethoscope className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">Doctors</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Request patient consent, review authorized histories, document clinical consultations, and issue prescriptions.
              </p>
            </div>
            <div className="pt-2 border-t border-slate-200">
              <Link
                href="/login"
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
              >
                <span>Doctor Sign In</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          <div className="bg-slate-50/70 rounded-xl p-6 border border-slate-200 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                <Building2 className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">Hospital Staff</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Coordinate appointments, queues, departments, bed resources, referrals, and hospital compliance operations.
              </p>
            </div>
            <div className="pt-2 border-t border-slate-200">
              <Link
                href="/login"
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
              >
                <span>Hospital Staff Sign In</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          <div className="bg-slate-50/70 rounded-xl p-6 border border-slate-200 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <h3 className="text-base font-semibold text-slate-900">Caregivers</h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                Support family members with scoped read access to appointments, medications, and emergency details.
              </p>
            </div>
            <div className="pt-2 border-t border-slate-200">
              <Link
                href="/login"
                className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
              >
                <span>Caregiver Sign In</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-slate-200 py-8 bg-slate-50 text-slate-600">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <p className="font-medium text-slate-700">Health Center Hub — Consent-Controlled Healthcare Platform</p>
          <div className="flex items-center gap-5">
            <Link href="/login" className="hover:text-slate-900">
              Sign In
            </Link>
            <Link href="/register" className="hover:text-slate-900">
              Create Account
            </Link>
            <span>© 2026 Health Center Hub</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
