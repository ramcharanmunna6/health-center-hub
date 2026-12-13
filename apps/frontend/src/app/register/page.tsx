'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Shield, User, Stethoscope, Building2, AlertCircle, ArrowRight, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { apiRequest } from '../../lib/api';

export default function RegisterPage() {
  const [role, setRole] = useState<'PATIENT' | 'DOCTOR' | 'HOSPITAL_STAFF'>('PATIENT');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('Female');
  const [bloodGroup, setBloodGroup] = useState('O+');

  // Doctor / Staff fields
  const [hospitals, setHospitals] = useState<any[]>([]);
  const [hospitalId, setHospitalId] = useState('');
  const [specialization, setSpecialization] = useState('General Practice');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [department] = useState('General Medicine');

  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { register } = useAuth();
  const router = useRouter();

  useEffect(() => {
    apiRequest('/v1/hospitals')
      .then((data) => {
        setHospitals(data || []);
        if (data && data.length > 0) {
          setHospitalId(data[0].id);
        }
      })
      .catch((err) => console.error('Failed to load hospitals:', err));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }

    setLoading(true);
    try {
      const payload: any = {
        email: email.trim(),
        password,
        role,
        fullName: fullName.trim(),
        phone: phone.trim(),
      };

      if (role === 'PATIENT') {
        payload.dateOfBirth = dateOfBirth || '1995-01-01';
        payload.gender = gender;
        payload.bloodGroup = bloodGroup;
      } else if (role === 'DOCTOR') {
        payload.hospitalId = hospitalId;
        payload.specialization = specialization;
        payload.licenseNumber = licenseNumber || 'LIC-PENDING';
        payload.department = department;
      } else if (role === 'HOSPITAL_STAFF') {
        payload.hospitalId = hospitalId;
        payload.department = department;
        payload.roleTitle = 'Hospital Staff';
      }

      await register(payload);
      if (role === 'PATIENT') router.push('/dashboard/patient');
      else if (role === 'DOCTOR') router.push('/dashboard/doctor');
      else router.push('/dashboard/hospital');
    } catch (err: any) {
      setError(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-7rem)] w-full max-w-full overflow-x-hidden bg-slate-50 flex items-center justify-center px-3 sm:px-4 py-8 sm:py-12 box-border">
      <div className="w-full max-w-xl min-w-0 bg-white rounded-xl border border-slate-200 shadow-sm p-4 sm:p-8 space-y-6 box-border">
        <div className="text-center space-y-2">
          <div className="w-11 h-11 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center mx-auto">
            <Shield className="w-5 h-5" />
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Create Health Center Hub Account</h1>
          <p className="text-xs text-slate-500">Select your role and complete your profile details</p>
        </div>

        {/* Role Selector Tabs */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200 min-w-0">
          <button
            type="button"
            onClick={() => setRole('PATIENT')}
            className={`min-w-0 px-1 sm:px-2 py-2 rounded-md text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap ${
              role === 'PATIENT'
                ? 'bg-white text-emerald-800 shadow-sm border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <User className="w-3 h-3 sm:w-4 sm:h-4 shrink-0" />
            <span>Patient</span>
          </button>

          <button
            type="button"
            onClick={() => setRole('DOCTOR')}
            className={`min-w-0 px-1 sm:px-2 py-2 rounded-md text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap ${
              role === 'DOCTOR'
                ? 'bg-white text-emerald-800 shadow-sm border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Stethoscope className="w-3 h-3 sm:w-4 sm:h-4 shrink-0" />
            <span>Doctor</span>
          </button>

          <button
            type="button"
            onClick={() => setRole('HOSPITAL_STAFF')}
            className={`min-w-0 px-1 sm:px-2 py-2 rounded-md text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 sm:gap-1.5 transition-colors whitespace-nowrap ${
              role === 'HOSPITAL_STAFF'
                ? 'bg-white text-emerald-800 shadow-sm border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Building2 className="w-3 h-3 sm:w-4 sm:h-4 shrink-0" />
            <span>Hospital Staff</span>
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 flex items-start space-x-2.5 text-xs text-rose-700"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4 min-w-0">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="min-w-0">
              <label htmlFor="reg-fullname" className="hc-label">
                Full Name
              </label>
              <input
                id="reg-fullname"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Enter full name"
                className="hc-input text-[#000000] placeholder:text-[#6B7280]"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="reg-email" className="hc-label">
                Email Address
              </label>
              <input
                id="reg-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="hc-input text-[#000000] placeholder:text-[#6B7280]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="min-w-0">
              <label htmlFor="reg-password" className="hc-label">
                Password
              </label>
              <div className="relative">
                <input
                  id="reg-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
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

            <div className="min-w-0">
              <label htmlFor="reg-phone" className="hc-label">
                Phone Number
              </label>
              <input
                id="reg-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 555 123 4567"
                className="hc-input text-[#000000] placeholder:text-[#6B7280]"
              />
            </div>
          </div>

          {/* Role-Specific Fields */}
          {role === 'PATIENT' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-emerald-50/50 rounded-lg border border-emerald-200 min-w-0">
              <div className="min-w-0">
                <label htmlFor="reg-dob" className="hc-label">
                  Date of Birth
                </label>
                <input
                  id="reg-dob"
                  type="date"
                  value={dateOfBirth}
                  onChange={(e) => setDateOfBirth(e.target.value)}
                  className="hc-input py-2 text-xs text-[#000000] placeholder:text-[#6B7280]"
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="reg-gender" className="hc-label">
                  Gender
                </label>
                <select
                  id="reg-gender"
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="hc-input py-2 text-xs text-[#000000] placeholder:text-[#6B7280]"
                >
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div className="min-w-0">
                <label htmlFor="reg-blood" className="hc-label">
                  Blood Group
                </label>
                <select
                  id="reg-blood"
                  value={bloodGroup}
                  onChange={(e) => setBloodGroup(e.target.value)}
                  className="hc-input py-2 text-xs text-[#000000] placeholder:text-[#6B7280]"
                >
                  <option value="A+">A+</option>
                  <option value="A-">A-</option>
                  <option value="B+">B+</option>
                  <option value="B-">B-</option>
                  <option value="O+">O+</option>
                  <option value="O-">O-</option>
                  <option value="AB+">AB+</option>
                  <option value="AB-">AB-</option>
                </select>
              </div>
            </div>
          )}

          {(role === 'DOCTOR' || role === 'HOSPITAL_STAFF') && (
            <div className="space-y-3 p-4 bg-emerald-50/50 rounded-lg border border-emerald-200 min-w-0">
              <div className="min-w-0">
                <label htmlFor="reg-hospital" className="hc-label">
                  Affiliated Hospital
                </label>
                <select
                  id="reg-hospital"
                  required
                  value={hospitalId}
                  onChange={(e) => setHospitalId(e.target.value)}
                  className="hc-input py-2 text-xs text-[#000000] placeholder:text-[#6B7280]"
                >
                  {hospitals.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.name} ({h.code})
                    </option>
                  ))}
                </select>
              </div>

              {role === 'DOCTOR' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="min-w-0">
                    <label htmlFor="reg-spec" className="hc-label">
                      Specialization
                    </label>
                    <input
                      id="reg-spec"
                      type="text"
                      value={specialization}
                      onChange={(e) => setSpecialization(e.target.value)}
                      placeholder="e.g. Cardiology"
                      className="hc-input py-2 text-xs text-[#000000] placeholder:text-[#6B7280]"
                    />
                  </div>
                  <div className="min-w-0">
                    <label htmlFor="reg-license" className="hc-label">
                      License Number
                    </label>
                    <input
                      id="reg-license"
                      type="text"
                      value={licenseNumber}
                      onChange={(e) => setLicenseNumber(e.target.value)}
                      placeholder="e.g. MD-99120"
                      className="hc-input py-2 text-xs text-[#000000] placeholder:text-[#6B7280]"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          <button type="submit" disabled={loading} className="hc-btn-primary w-full py-2.5">
            {loading ? (
              <span>Creating Account...</span>
            ) : (
              <>
                <span>Complete Registration</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </form>

        <div className="text-center text-xs text-slate-600 pt-2 border-t border-slate-100">
          Already registered?{' '}
          <Link href="/login" className="font-semibold text-emerald-700 hover:text-emerald-800 hover:underline">
            Sign In here
          </Link>
        </div>
      </div>
    </div>
  );
}
