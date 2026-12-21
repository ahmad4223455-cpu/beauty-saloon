import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut as firebaseSignOut, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { getTranslations, SUPER_ADMIN_EMAIL } from '../i18n';
import type { Language } from '../types';

interface AppContextValue {
  user: User | null;
  authReady: boolean;
  isSuperAdmin: boolean;
  language: Language;
  setLanguage: (lang: Language) => void;
  t: ReturnType<typeof getTranslations>;
  darkMode: boolean;
  toggleDarkMode: () => void;
  signOut: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('ssp_lang');
    return saved === 'ur' ? 'ur' : 'en';
  });
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    return localStorage.getItem('ssp_theme') === 'dark';
  });

  useEffect(() => {
    document.documentElement.dir = language === 'ur' ? 'rtl' : 'ltr';
    document.documentElement.lang = language;
    localStorage.setItem('ssp_lang', language);
  }, [language]);

  useEffect(() => {
    if (darkMode) {
      document.documentElement.classList.add('dark');
      localStorage.setItem('ssp_theme', 'dark');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem('ssp_theme', 'light');
    }
  }, [darkMode]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (fbUser && fbUser.emailVerified) {
        const emailLower = (fbUser.email || '').toLowerCase();
        if (emailLower === SUPER_ADMIN_EMAIL) {
          setIsSuperAdmin(true);
        } else {
          try {
            const adminSnap = await getDoc(doc(db, 'superAdmins', fbUser.uid));
            setIsSuperAdmin(adminSnap.exists());
          } catch {
            setIsSuperAdmin(false);
          }
        }
      } else {
        setIsSuperAdmin(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const setLanguage = (lang: Language) => setLanguageState(lang);
  const toggleDarkMode = () => setDarkMode((prev) => !prev);
  const signOut = async () => {
    await firebaseSignOut(auth);
    setIsSuperAdmin(false);
  };

  return (
    <AppContext.Provider
      value={{
        user,
        authReady,
        isSuperAdmin,
        language,
        setLanguage,
        t: getTranslations(language),
        darkMode,
        toggleDarkMode,
        signOut,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
