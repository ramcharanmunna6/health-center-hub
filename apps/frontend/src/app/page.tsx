'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldCheck, Lock, HeartHandshake, UserCheck, Stethoscope, Building2, ChevronRight, FileText } from 'lucide-react';

export default function Home() {
  return (
    <div className="min-h-screen">
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-emerald-50/60 via-white to-slate-50 py-20 lg:py-28 border-b border-slate-100">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="max-w-3xl mx-auto text-center space-y-6">
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-emerald-100/80 text-emerald-800 text-xs font-semibold tracking-wide border border-emerald-200">
              <ShieldCheck className="w-4 h-4 text-emerald-700" />
              <span>Patient-Centered & Consent-Controlled Architecture</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-slate-900 tracking-tight leading-tight">
              Your Health Information. <br />
              <span className="text-emerald-700">Strictly Under Your Control.</span>
            </h1>

            <p className="text-lg text-slate-600 font-normal leading-relaxed max-w-2xl mx-auto">
              Health Center Hub securely connects patients, doctors, and hospitals through transparent consent management, verifiable authorizations, and real-time audit trails.
            </p>

            {/* Core Security Flow */}
            <div className="pt-4 pb-2">
              <div className="p-4 rounded-2xl bg-white/80 backdrop-blur border border-emerald-100 shadow-sm inline-flex flex-wrap items-center justify-center gap-2 text-xs font-bold text-slate-700">
                <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 rounded-md">Identify</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
                <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 rounded-md">Verify</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
                <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 rounded-md">Request</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
                <span className="px-2.5 py-1 bg-emerald-700 text-white rounded-md shadow-sm">Authorize</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
                <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 rounded-md">Access</span>
                <ChevronRight className="w-4 h-4 text-slate-400" />
                <span className="px-2.5 py-1 bg-emerald-50 text-emerald-800 rounded-md">Audit</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-4 pt-4">
              <Link
                href="/register"
                className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-emerald-700 text-white font-semibold shadow-lg shadow-emerald-700/20 hover:bg-emerald-800 transition-all flex items-center justify-center space-x-2"
              >
                <span>Create Patient Account</span>
                <ChevronRight className="w-5 h-5" />
              </Link>
              <Link
                href="/login"
                className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-white text-slate-700 font-semibold border border-slate-200 hover:bg-slate-50 hover:border-slate-300 transition-all text-center"
              >
                Sign In to Portal
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Role Gateways Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">Designed for Every Healthcare Participant</h2>
          <p className="text-slate-600 mt-2 text-sm">
            Four specialized portal experiences built on a unified zero-trust authorization engine.
          </p>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {/* Patient Card */}
          <div className="bg-white rounded-2xl p-6 border border-emerald-100 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center mb-5">
              <UserCheck className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">Patients</h3>
            <p className="text-slate-600 text-sm leading-relaxed mb-6">
              Maintain complete ownership of your health records. Grant temporary access to doctors, view audit trails, and manage caregiver permissions.
            </p>
            <Link
              href="/register?role=PATIENT"
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center space-x-1"
            >
              <span>Register as Patient</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Doctor Card */}
          <div className="bg-white rounded-2xl p-6 border border-emerald-100 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center mb-5">
              <Stethoscope className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">Doctors</h3>
            <p className="text-slate-600 text-sm leading-relaxed mb-6">
              Request access to patient records, review clinical summaries, add consultation notes, and issue verified prescriptions upon authorization.
            </p>
            <Link
              href="/login"
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center space-x-1"
            >
              <span>Doctor Login</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          {/* Hospital Administrator & Staff Card */}
          <div className="bg-white rounded-2xl p-6 border border-emerald-100 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center mb-5">
              <Building2 className="w-6 h-6" />
            </div>
            <h3 className="text-xl font-bold text-slate-900 mb-2">Hospital Operations</h3>
            <p className="text-slate-600 text-sm leading-relaxed mb-6">
              Streamline operational workflows, doctor availability schedules, queue tokens, department resources, and operational analytics.
            </p>
            <Link
              href="/login"
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 flex items-center space-x-1"
            >
              <span>Hospital Staff Login</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Demo Credentials Quick-Access Section */}
      <section className="bg-slate-100/70 border-t border-slate-200 py-12">
        <div className="max-w-4xl mx-auto px-4 text-center">
          <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-md bg-amber-100 text-amber-800 text-xs font-semibold mb-4">
            <span>Synthetic Demo Environment</span>
          </div>
          <h3 className="text-lg font-bold text-slate-900">Try Milestone 1 Demo Credentials</h3>
          <p className="text-xs text-slate-500 mt-1 mb-6">Use any of the pre-configured synthetic accounts below (Password: <code className="bg-white px-1.5 py-0.5 rounded font-mono text-slate-700">DemoPassword123!</code>)</p>

          <div className="grid sm:grid-cols-3 gap-4 text-left">
            <div className="p-4 bg-white rounded-xl border border-slate-200 text-xs space-y-1">
              <div className="font-bold text-slate-800 flex items-center justify-between">
                <span>Demo Patient</span>
                <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">PATIENT</span>
              </div>
              <p className="text-slate-500 font-mono">patient@healthcenterhub.demo</p>
            </div>
            <div className="p-4 bg-white rounded-xl border border-slate-200 text-xs space-y-1">
              <div className="font-bold text-slate-800 flex items-center justify-between">
                <span>Demo Doctor</span>
                <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">DOCTOR</span>
              </div>
              <p className="text-slate-500 font-mono">dr.smith@healthcenterhub.demo</p>
            </div>
            <div className="p-4 bg-white rounded-xl border border-slate-200 text-xs space-y-1">
              <div className="font-bold text-slate-800 flex items-center justify-between">
                <span>Hospital Admin</span>
                <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded">ADMIN</span>
              </div>
              <p className="text-slate-500 font-mono">admin@healthcenterhub.demo</p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 py-8 bg-white text-center text-xs text-slate-500">
        <div className="max-w-7xl mx-auto px-4">
          <p>© 2026 Health Center Hub. Built with security, consent, and patient ownership at the core.</p>
        </div>
      </footer>
    </div>
  );
}
