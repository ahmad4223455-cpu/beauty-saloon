import React, { useState } from 'react';
import {
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { Globe, Moon, Sun } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { useApp } from '../context/AppContext';
import { SERVICE_IMAGES } from '../data/defaultServices';

export function AuthScreen() {
  const { t, language, setLanguage, darkMode, toggleDarkMode } = useApp();
  const [mode, setMode] = useState<'google' | 'email'>('google');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed.';
      setError(msg.includes('popup-closed') ? 'Sign-in window was closed.' : msg);
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      const code = (err as { code?: string }).code || '';
      if (code === 'auth/operation-not-allowed') {
        setError(
          'Email/Password sign-in is not enabled in Firebase Console yet. Use Continue with Google, or enable Email/Password under Authentication → Sign-in method.',
        );
      } else if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
        setError('Invalid email or password.');
      } else {
        setError(err instanceof Error ? err.message : 'Unable to sign in.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!email.trim()) {
      setError('Enter your registered email address first.');
      return;
    }
    setError('');
    setNotice('');
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice('Password reset instructions have been sent to your email.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset email.');
    }
  };

  return (
    <div className="min-h-screen grid lg:grid-cols-12 bg-[#FAF9FC] dark:bg-[#0E0A14] text-[#1A1226] dark:text-[#F5F2F8]">
      {/* Left editorial photography panel */}
      <div className="hidden lg:block lg:col-span-6 relative overflow-hidden bg-[#1A0B2E]">
        <img
          src={SERVICE_IMAGES.hero}
          alt="Luxury beauty salon interior with deep plum chairs and brushed gold mirrors"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1A0B2E]/90 via-[#1A0B2E]/40 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-12 text-white">
          <p className="text-xs font-medium tracking-widest text-[#D4AF56] mb-3">
            Multi-Tenant Salon Management
          </p>
          <h2 className="font-display-serif text-4xl xl:text-5xl font-bold leading-tight mb-4 max-w-lg">
            Crafted for modern beauty salons & bridal studios.
          </h2>
          <p className="text-sm text-white/80 max-w-md leading-relaxed">
            Manage billing in PKR, bridal appointments, staff commissions, inventory stock, and multi-branch subscriptions with Urdu and English support.
          </p>
        </div>
      </div>

      {/* Right auth form panel */}
      <div className="lg:col-span-6 flex flex-col justify-between p-6 sm:p-10 lg:p-14">
        <div className="flex items-center justify-between gap-4">
          <span className="font-display-serif text-2xl font-bold text-[#3B1D5E] dark:text-[#F5F2F8] whitespace-nowrap shrink-0">
            {t.appName}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'ur' : 'en')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-[#E6DFEE] dark:border-[#2E2240] rounded-lg hover:bg-[#F1EBF8] dark:hover:bg-[#1E162B] transition-colors whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              {t.language}
            </button>
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Toggle theme"
              className="p-2 border border-[#E6DFEE] dark:border-[#2E2240] rounded-lg hover:bg-[#F1EBF8] dark:hover:bg-[#1E162B] transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4 text-[#D4AF56]" /> : <Moon className="w-4 h-4 text-[#3B1D5E]" />}
            </button>
          </div>
        </div>

        <div className="max-w-md w-full mx-auto my-12">
          <h1 className="font-display-serif text-4xl font-bold text-[#1A1226] dark:text-[#F5F2F8] mb-2">
            {t.appName}
          </h1>
          <p className="text-sm text-[#5A4E6E] dark:text-[#B9AFC8] mb-8">
            {t.tagline}
          </p>

          <div className="flex items-center gap-1 p-1 bg-[#F1EBF8] dark:bg-[#1A1226] rounded-lg mb-6">
            <button
              type="button"
              onClick={() => {
                setMode('google');
                setError('');
              }}
              className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'google'
                  ? 'bg-white dark:bg-[#2B1F3E] text-[#1A1226] dark:text-white shadow-sm'
                  : 'text-[#5A4E6E] dark:text-[#B9AFC8]'
              }`}
            >
              Google Account
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('email');
                setError('');
              }}
              className={`flex-1 py-2 px-3 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                mode === 'email'
                  ? 'bg-white dark:bg-[#2B1F3E] text-[#1A1226] dark:text-white shadow-sm'
                  : 'text-[#5A4E6E] dark:text-[#B9AFC8]'
              }`}
            >
              Email & Password
            </button>
          </div>

          {error && (
            <div className="mb-5 p-3.5 text-xs bg-[#FDF2F4] dark:bg-[#2A1219] border border-[#F2C6CE] dark:border-[#6B2737] text-[#8F1D32] dark:text-[#F9A8B7] rounded-lg">
              {error}
            </div>
          )}

          {notice && (
            <div className="mb-5 p-3.5 text-xs bg-[#F0F9F4] dark:bg-[#11241B] border border-[#BEE3CE] dark:border-[#24593C] text-[#166534] dark:text-[#86EFAC] rounded-lg">
              {notice}
            </div>
          )}

          {mode === 'google' ? (
            <div className="space-y-4">
              <button
                type="button"
                disabled={loading}
                onClick={handleGoogleSignIn}
                className="w-full py-3.5 px-5 bg-[#3B1D5E] hover:bg-[#4E2A78] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-3"
              >
                <span>{loading ? 'Signing in...' : t.signInGoogle}</span>
              </button>
              <p className="text-xs text-[#6B5F7E] dark:text-[#9D92B0] leading-relaxed">
                Super Admin and registered salon owners are automatically routed to their authorized workspace after verification.
              </p>
            </div>
          ) : (
            <form onSubmit={handleEmailSignIn} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#4A3F5C] dark:text-[#CFC5DF] mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="owner@salon.com"
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#191224] border border-[#DDD4E8] dark:border-[#342648] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3B1D5E] dark:focus:ring-[#D4AF56]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#4A3F5C] dark:text-[#CFC5DF] mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter password"
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#191224] border border-[#DDD4E8] dark:border-[#342648] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3B1D5E] dark:focus:ring-[#D4AF56]"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="w-full py-3 px-5 bg-[#3B1D5E] hover:bg-[#4E2A78] disabled:opacity-60 text-white text-sm font-medium rounded-lg transition-colors"
              >
                {loading ? 'Signing in...' : t.signInEmail}
              </button>
              <button
                type="button"
                onClick={handlePasswordReset}
                className="w-full text-xs text-[#9E7822] dark:text-[#D4AF56] hover:underline py-1"
              >
                Forgot password? Send reset link
              </button>
            </form>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6B5F7E] dark:text-[#9D92B0] border-t border-[#E6DFEE] dark:border-[#2E2240] pt-4">
          <span>SHAHZAD Salon Pro</span>
          <span>PKR · Urdu & English · Multi-Tenant Cloud</span>
        </div>
      </div>
    </div>
  );
}
