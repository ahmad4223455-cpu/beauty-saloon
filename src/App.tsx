import { useCallback, useEffect, useState } from 'react';
import { doc, getDoc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from './firebase';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthScreen } from './components/AuthScreen';
import { AccountStatusScreen } from './components/AccountStatusScreen';
import { SuperAdminDashboard } from './components/SuperAdminDashboard';
import { SalonWorkspace } from './components/SalonWorkspace';
import type { Salon } from './types';
import { emailToIndexKey, getSalonAccessState } from './utils/format';

function AppRouter() {
  const { user, authReady, isSuperAdmin } = useApp();
  const [adminSelectedSalon, setAdminSelectedSalon] = useState<Salon | null>(null);
  const [userSalon, setUserSalon] = useState<Salon | null>(null);
  const [resolvingSalon, setResolvingSalon] = useState(false);

  const resolveUserSalon = useCallback(async () => {
    if (!user || isSuperAdmin || !user.email || !user.emailVerified) {
      setUserSalon(null);
      return;
    }
    setResolvingSalon(true);
    try {
      const idxKey = emailToIndexKey(user.email);
      const idxSnap = await getDoc(doc(db, 'salonEmailIndex', idxKey));
      if (!idxSnap.exists()) {
        setUserSalon(null);
        return;
      }
      const salonId = idxSnap.data()?.salonId as string | undefined;
      if (!salonId) {
        setUserSalon(null);
        return;
      }
      const salonSnap = await getDoc(doc(db, 'salons', salonId));
      if (!salonSnap.exists()) {
        setUserSalon(null);
        return;
      }
      const data = { id: salonSnap.id, ...(salonSnap.data() as Omit<Salon, 'id'>) };
      if (!data.ownerUid && data.ownerEmail === user.email.toLowerCase()) {
        try {
          await updateDoc(doc(db, 'salons', salonId), {
            ownerUid: user.uid,
            updatedAt: serverTimestamp(),
          });
          data.ownerUid = user.uid;
        } catch {
          // ignore if already bound
        }
      }
      setUserSalon(data);
    } catch {
      setUserSalon(null);
    } finally {
      setResolvingSalon(false);
    }
  }, [user, isSuperAdmin]);

  useEffect(() => {
    if (authReady && user && !isSuperAdmin) {
      void resolveUserSalon();
    } else if (!user) {
      setUserSalon(null);
      setAdminSelectedSalon(null);
    }
  }, [authReady, user, isSuperAdmin, resolveUserSalon]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9FC] dark:bg-[#0E0A14]">
        <div className="text-center space-y-2">
          <div className="font-display-serif text-3xl font-bold text-[#3B1D5E] dark:text-[#D4AF56]">
            SHAHZAD Salon Pro
          </div>
          <p className="text-xs text-[#6B5F7E] dark:text-[#9D92B0]">Initializing secure workspace...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  if (!user.emailVerified) {
    return <AccountStatusScreen reason="unverified" />;
  }

  if (isSuperAdmin) {
    if (adminSelectedSalon) {
      return (
        <SalonWorkspace
          salon={adminSelectedSalon}
          isAdminPreview
          onBackToAdmin={() => setAdminSelectedSalon(null)}
        />
      );
    }
    return <SuperAdminDashboard onOpenSalon={setAdminSelectedSalon} />;
  }

  if (resolvingSalon) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF9FC] dark:bg-[#0E0A14] text-sm text-[#6B5F7E]">
        Verifying your salon account...
      </div>
    );
  }

  if (!userSalon) {
    return <AccountStatusScreen reason="unassigned" onRetry={() => void resolveUserSalon()} />;
  }

  const access = getSalonAccessState(userSalon);
  if (!access.allowed) {
    return (
      <AccountStatusScreen
        reason={access.reason}
        salon={userSalon}
        onRetry={() => void resolveUserSalon()}
      />
    );
  }

  return <SalonWorkspace salon={userSalon} />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <AppRouter />
      </AppProvider>
    </ErrorBoundary>
  );
}
