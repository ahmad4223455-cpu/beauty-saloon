import { AlertTriangle, Ban, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Salon } from '../types';
import { formatFirestoreDate } from '../utils/format';

interface AccountStatusScreenProps {
  reason: 'expired' | 'blocked' | 'inactive' | 'unassigned' | 'unverified';
  salon?: Salon | null;
  onRetry?: () => void;
}

export function AccountStatusScreen({ reason, salon, onRetry }: AccountStatusScreenProps) {
  const { user, signOut, t } = useApp();

  const content = {
    expired: {
      icon: AlertTriangle,
      title: 'Account Expired',
      body: `The subscription for ${salon?.name || 'your salon'} expired on ${formatFirestoreDate(salon?.expiresAt)}. All your customers, bills, services, and reports remain safely preserved. Please contact the platform owner (Super Admin) to renew your plan.`,
      tone: 'text-[#B45309] dark:text-[#FBBF24]',
    },
    blocked: {
      icon: Ban,
      title: 'Account Blocked',
      body: `Access for ${salon?.name || 'your salon'} has been temporarily restricted by the Super Admin. All records remain intact.`,
      tone: 'text-[#9F1239] dark:text-[#FB7185]',
    },
    inactive: {
      icon: ShieldAlert,
      title: 'Account Deactivated',
      body: `This salon account is currently deactivated. Contact the Super Admin to reactivate access.`,
      tone: 'text-[#9F1239] dark:text-[#FB7185]',
    },
    unverified: {
      icon: ShieldAlert,
      title: 'Email Verification Required',
      body: `Please verify your email address (${user?.email || ''}) before accessing salon records.`,
      tone: 'text-[#B45309] dark:text-[#FBBF24]',
    },
    unassigned: {
      icon: ShieldAlert,
      title: 'No Salon Assigned Yet',
      body: `Your account (${user?.email || ''}) is verified, but has not been linked to a salon account yet. Ask the Super Admin to create or assign your salon account using this exact email address.`,
      tone: 'text-[#3B1D5E] dark:text-[#D4AF56]',
    },
  }[reason];

  const Icon = content.icon;

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FAF9FC] dark:bg-[#0E0A14] p-6">
      <div className="max-w-lg w-full bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-8">
        <Icon className={`w-10 h-10 mb-5 ${content.tone}`} />
        <h1 className="font-display-serif text-3xl font-bold text-[#1A1226] dark:text-[#F5F2F8] mb-3">
          {content.title}
        </h1>
        <p className="text-sm text-[#5A4E6E] dark:text-[#B9AFC8] leading-relaxed mb-6">
          {content.body}
        </p>

        {salon && (
          <div className="bg-[#F8F5FC] dark:bg-[#120C1A] border border-[#E6DFEE] dark:border-[#2E2240] rounded-lg p-4 mb-6 text-xs space-y-1.5 tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#6B5F7E] dark:text-[#9D92B0]">Salon</span>
              <span className="font-medium text-[#1A1226] dark:text-[#F5F2F8]">{salon.name}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B5F7E] dark:text-[#9D92B0]">Plan</span>
              <span className="font-medium text-[#1A1226] dark:text-[#F5F2F8]">{salon.planType}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B5F7E] dark:text-[#9D92B0]">Expiry</span>
              <span className="font-medium text-[#1A1226] dark:text-[#F5F2F8]">
                {formatFirestoreDate(salon.expiresAt)}
              </span>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium bg-[#3B1D5E] hover:bg-[#4E2A78] text-white rounded-lg transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Check Status Again
            </button>
          )}
          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium border border-[#DDD4E8] dark:border-[#342648] text-[#1A1226] dark:text-[#F5F2F8] rounded-lg hover:bg-[#F1EBF8] dark:hover:bg-[#241934] transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t.signOut}
          </button>
        </div>
      </div>
    </div>
  );
}
