import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { sendPasswordResetEmail } from 'firebase/auth';
import {
  Ban,
  BookOpen,
  Building2,
  CreditCard,
  ExternalLink,
  Globe,
  Infinity as InfinityIcon,
  KeyRound,
  LogOut,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  ScrollText,
  Search,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import { PLAN_LABELS } from '../i18n';
import type { ActivityLog, AdminNavTab, PlanType, Salon } from '../types';
import {
  computeExpiresAt,
  emailToIndexKey,
  formatFirestoreDate,
  formatPKR,
  generateId,
  getSalonAccessState,
  slugifySalonId,
} from '../utils/format';

interface SuperAdminDashboardProps {
  onOpenSalon: (salon: Salon) => void;
}

const PLAN_OPTIONS: PlanType[] = ['1_MONTH', '3_MONTHS', '6_MONTHS', '1_YEAR', 'LIFETIME'];

export function SuperAdminDashboard({ onOpenSalon }: SuperAdminDashboardProps) {
  const { user, t, language, setLanguage, darkMode, toggleDarkMode, signOut } = useApp();
  const [tab, setTab] = useState<AdminNavTab>('salons');
  const [salons, setSalons] = useState<Salon[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'active' | 'lifetime' | 'expired' | 'blocked'>('all');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSalon, setEditingSalon] = useState<Salon | null>(null);
  const [formName, setFormName] = useState('');
  const [formUsername, setFormUsername] = useState('');
  const [formOwnerName, setFormOwnerName] = useState('');
  const [formOwnerEmail, setFormOwnerEmail] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formAddress, setFormAddress] = useState('');
  const [formPlan, setFormPlan] = useState<PlanType>('1_YEAR');
  const [formNotes, setFormNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const [renewSalon, setRenewSalon] = useState<Salon | null>(null);
  const [renewPlan, setRenewPlan] = useState<PlanType>('1_YEAR');

  const logAudit = async (action: string, details: string, salonId?: string) => {
    if (!user?.email) return;
    const id = generateId('audit');
    try {
      await setDoc(doc(db, 'auditLogs', id), {
        ...(salonId ? { salonId } : {}),
        actorEmail: user.email.toLowerCase(),
        action,
        details: details.slice(0, 500),
        createdAt: serverTimestamp(),
      });
    } catch {
      // ignore audit failure so primary action feedback remains clear
    }
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const sSnap = await getDocs(query(collection(db, 'salons'), orderBy('createdAt', 'desc'), limit(200)));
      const loadedSalons: Salon[] = sSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<Salon, 'id'>),
      }));
      setSalons(loadedSalons);

      const lSnap = await getDocs(query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc'), limit(100)));
      const loadedLogs: ActivityLog[] = lSnap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<ActivityLog, 'id'>),
      }));
      setLogs(loadedLogs);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'salons');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const flash = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 5000);
  };

  const openCreateModal = (presetAk = false) => {
    setEditingSalon(null);
    setFormName(presetAk ? 'A.K Beauty Salon' : '');
    setFormUsername(presetAk ? 'ak_beauty_salon' : '');
    setFormOwnerName('');
    setFormOwnerEmail('');
    setFormPhone('');
    setFormAddress('');
    setFormPlan('LIFETIME');
    setFormNotes('');
    setModalOpen(true);
  };

  const openEditModal = (salon: Salon) => {
    setEditingSalon(salon);
    setFormName(salon.name);
    setFormUsername(salon.username);
    setFormOwnerName(salon.ownerName);
    setFormOwnerEmail(salon.ownerEmail);
    setFormPhone(salon.phone || '');
    setFormAddress(salon.address || '');
    setFormPlan(salon.planType);
    setFormNotes(salon.notes || '');
    setModalOpen(true);
  };

  const handleSaveSalon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    try {
      const normalizedEmail = formOwnerEmail.trim().toLowerCase();
      const indexKey = emailToIndexKey(normalizedEmail);
      const expiresAt = computeExpiresAt(formPlan);

      if (editingSalon) {
        const batch = writeBatch(db);
        const salonRef = doc(db, 'salons', editingSalon.id);
        batch.update(salonRef, {
          name: formName.trim(),
          username: formUsername.trim(),
          ownerName: formOwnerName.trim(),
          ownerEmail: normalizedEmail,
          phone: formPhone.trim(),
          address: formAddress.trim(),
          planType: formPlan,
          expiresAt: formPlan === 'LIFETIME' ? null : expiresAt,
          notes: formNotes.trim(),
          updatedAt: serverTimestamp(),
        });

        if (editingSalon.ownerEmail !== normalizedEmail) {
          batch.delete(doc(db, 'salonEmailIndex', emailToIndexKey(editingSalon.ownerEmail)));
        }
        batch.set(doc(db, 'salonEmailIndex', indexKey), {
          email: normalizedEmail,
          salonId: editingSalon.id,
          salonName: formName.trim(),
          role: 'owner',
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        await logAudit('UPDATE_SALON', `Updated ${formName.trim()} (${formPlan})`, editingSalon.id);
        flash('ok', `Updated ${formName.trim()} successfully.`);
      } else {
        const salonId = slugifySalonId(formName);
        const batch = writeBatch(db);
        batch.set(doc(db, 'salons', salonId), {
          salonId,
          name: formName.trim(),
          username: formUsername.trim(),
          ownerName: formOwnerName.trim(),
          ownerEmail: normalizedEmail,
          ownerUid: '',
          phone: formPhone.trim(),
          address: formAddress.trim(),
          logoUrl: '',
          planType: formPlan,
          expiresAt: formPlan === 'LIFETIME' ? null : expiresAt,
          isActive: true,
          isBlocked: false,
          currency: 'PKR',
          language: 'en',
          notes: formNotes.trim(),
          createdBy: user.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'salonEmailIndex', indexKey), {
          email: normalizedEmail,
          salonId,
          salonName: formName.trim(),
          role: 'owner',
          updatedAt: serverTimestamp(),
        });
        await batch.commit();
        await logAudit(
          'CREATE_SALON',
          `Created ${formName.trim()} for ${normalizedEmail} on plan ${formPlan}`,
          salonId,
        );
        flash('ok', `Created salon account "${formName.trim()}" (${PLAN_LABELS[formPlan].en}).`);
      }

      setModalOpen(false);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'salons');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleBlock = async (salon: Salon) => {
    try {
      const nextBlocked = !salon.isBlocked;
      await updateDoc(doc(db, 'salons', salon.id), {
        isBlocked: nextBlocked,
        updatedAt: serverTimestamp(),
      });
      await logAudit(nextBlocked ? 'BLOCK_SALON' : 'UNBLOCK_SALON', `${nextBlocked ? 'Blocked' : 'Unblocked'} ${salon.name}`, salon.id);
      flash('ok', `${salon.name} ${nextBlocked ? 'blocked' : 'unblocked'}.`);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `salons/${salon.id}`);
    }
  };

  const handleToggleActive = async (salon: Salon) => {
    try {
      const nextActive = !salon.isActive;
      await updateDoc(doc(db, 'salons', salon.id), {
        isActive: nextActive,
        updatedAt: serverTimestamp(),
      });
      await logAudit(nextActive ? 'ACTIVATE_SALON' : 'DEACTIVATE_SALON', `${nextActive ? 'Activated' : 'Deactivated'} ${salon.name}`, salon.id);
      flash('ok', `${salon.name} ${nextActive ? 'activated' : 'deactivated'}.`);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `salons/${salon.id}`);
    }
  };

  const handleRenewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renewSalon) return;
    try {
      const currentExpiry = renewSalon.expiresAt?.toDate();
      const base = currentExpiry && currentExpiry.getTime() > Date.now() ? currentExpiry : new Date();
      const newExpiry = computeExpiresAt(renewPlan, base);
      await updateDoc(doc(db, 'salons', renewSalon.id), {
        planType: renewPlan,
        expiresAt: renewPlan === 'LIFETIME' ? null : newExpiry,
        isActive: true,
        isBlocked: false,
        updatedAt: serverTimestamp(),
      });
      await logAudit('RENEW_PLAN', `Renewed ${renewSalon.name} to ${renewPlan}`, renewSalon.id);
      flash('ok', `${renewSalon.name} renewed to ${PLAN_LABELS[renewPlan].en}. All salon data preserved.`);
      setRenewSalon(null);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `salons/${renewSalon.id}`);
    }
  };

  const handlePasswordReset = async (salon: Salon) => {
    try {
      await sendPasswordResetEmail(auth, salon.ownerEmail);
      await logAudit('PASSWORD_RESET', `Sent password reset to ${salon.ownerEmail}`, salon.id);
      flash('ok', `Password reset email sent to ${salon.ownerEmail}.`);
    } catch (err) {
      flash('err', err instanceof Error ? err.message : 'Unable to send password reset email.');
    }
  };

  const handleDeleteSalon = async (salon: Salon) => {
    const confirmed = window.confirm(`Remove salon account "${salon.name}"? This deletes the salon record and email link.`);
    if (!confirmed) return;
    try {
      await deleteDoc(doc(db, 'salons', salon.id));
      await deleteDoc(doc(db, 'salonEmailIndex', emailToIndexKey(salon.ownerEmail)));
      await logAudit('DELETE_SALON', `Deleted salon ${salon.name}`, salon.id);
      flash('ok', `Deleted ${salon.name}.`);
      await loadData();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `salons/${salon.id}`);
    }
  };

  const stats = useMemo(() => {
    let active = 0;
    let lifetime = 0;
    let expired = 0;
    let expiringSoon = 0;
    let blocked = 0;
    for (const s of salons) {
      const state = getSalonAccessState(s);
      if (s.isBlocked) blocked++;
      else if (!state.allowed && state.reason === 'expired') expired++;
      else if (state.allowed) {
        active++;
        if (state.isLifetime) lifetime++;
        else if (state.daysRemaining !== null && state.daysRemaining <= 7) expiringSoon++;
      }
    }
    return { total: salons.length, active, lifetime, expired, expiringSoon, blocked };
  }, [salons]);

  const filteredSalons = useMemo(() => {
    const q = search.trim().toLowerCase();
    return salons.filter((s) => {
      const state = getSalonAccessState(s);
      if (filterStatus === 'lifetime' && s.planType !== 'LIFETIME') return false;
      if (filterStatus === 'blocked' && !s.isBlocked) return false;
      if (filterStatus === 'expired' && (state.allowed || state.reason !== 'expired')) return false;
      if (filterStatus === 'active' && !state.allowed) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.ownerName.toLowerCase().includes(q) ||
        s.ownerEmail.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q)
      );
    });
  }, [salons, search, filterStatus]);

  const navItems: { id: AdminNavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'salons', label: t.salons, icon: Building2 },
    { id: 'plans', label: t.plans, icon: CreditCard },
    { id: 'audit', label: t.auditLogs, icon: ScrollText },
    { id: 'guides', label: t.guides, icon: BookOpen },
  ];

  return (
    <div className="min-h-screen flex bg-[#FAF9FC] dark:bg-[#0E0A14] text-[#1A1226] dark:text-[#F5F2F8]">
      {/* Sidebar */}
      <aside className="hidden md:flex md:w-64 shrink-0 flex-col bg-[#1A0B2E] text-white border-r border-white/10">
        <div className="p-6 border-b border-white/10">
          <div className="font-display-serif text-2xl font-bold text-white leading-tight">
            {t.appName}
          </div>
          <p className="text-xs text-[#D4AF56] mt-1">{t.superAdminPortal}</p>
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm rounded-lg transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#3B1D5E] text-[#D4AF56] font-medium'
                    : 'text-white/80 hover:bg-white/5 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
        <div className="p-4 border-t border-white/10 space-y-2">
          <p className="text-xs text-white/60 truncate px-2">{user?.email}</p>
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-white/80 hover:bg-white/10 rounded-lg transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t.signOut}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-8 flex items-center justify-between gap-4 bg-white dark:bg-[#161020] border-b border-[#E6DFEE] dark:border-[#2E2240]">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-display-serif text-xl font-bold text-[#3B1D5E] dark:text-[#D4AF56] md:hidden whitespace-nowrap">
              {t.appName}
            </span>
            <h1 className="text-base font-semibold text-[#1A1226] dark:text-[#F5F2F8] truncate">
              {navItems.find((n) => n.id === tab)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'ur' : 'en')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#E6DFEE] dark:border-[#2E2240] rounded-lg hover:bg-[#F1EBF8] dark:hover:bg-[#241934] whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              {t.language}
            </button>
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Toggle theme"
              className="p-2 border border-[#E6DFEE] dark:border-[#2E2240] rounded-lg hover:bg-[#F1EBF8] dark:hover:bg-[#241934]"
            >
              {darkMode ? <Sun className="w-4 h-4 text-[#D4AF56]" /> : <Moon className="w-4 h-4 text-[#3B1D5E]" />}
            </button>
            <button
              type="button"
              onClick={() => openCreateModal(false)}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#3B1D5E] hover:bg-[#4E2A78] text-white rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">{t.addCreateSalon}</span>
              <span className="sm:hidden">New Salon</span>
            </button>
          </div>
        </header>

        {/* Mobile tab strip */}
        <div className="flex md:hidden items-center gap-1 overflow-x-auto px-4 py-2 bg-white dark:bg-[#161020] border-b border-[#E6DFEE] dark:border-[#2E2240]">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                tab === item.id ? 'bg-[#3B1D5E] text-white' : 'text-[#5A4E6E] dark:text-[#B9AFC8]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <main className="flex-1 p-4 sm:p-8 max-w-[1400px] w-full mx-auto space-y-6">
          {feedback && (
            <div
              className={`p-3.5 text-xs rounded-lg border ${
                feedback.type === 'ok'
                  ? 'bg-[#F0F9F4] dark:bg-[#11241B] border-[#BEE3CE] dark:border-[#24593C] text-[#166534] dark:text-[#86EFAC]'
                  : 'bg-[#FDF2F4] dark:bg-[#2A1219] border-[#F2C6CE] dark:border-[#6B2737] text-[#8F1D32] dark:text-[#F9A8B7]'
              }`}
            >
              {feedback.text}
            </div>
          )}

          {tab === 'salons' && (
            <>
              {/* Metrics Row */}
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                {[
                  { label: 'Total Salons', value: stats.total },
                  { label: 'Active Accounts', value: stats.active },
                  { label: 'Lifetime Plans', value: stats.lifetime },
                  { label: 'Expiring ≤ 7 Days', value: stats.expiringSoon },
                  { label: 'Expired / Blocked', value: stats.expired + stats.blocked },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-5"
                  >
                    <p className="text-xs text-[#6B5F7E] dark:text-[#9D92B0] mb-1.5">{kpi.label}</p>
                    <p className="text-2xl font-semibold tabular-nums text-[#1A1226] dark:text-[#F5F2F8]">
                      {kpi.value}
                    </p>
                  </div>
                ))}
              </div>

              {/* Quick action banner for A.K Beauty Salon if not created yet */}
              {!loading && !salons.some((s) => s.name.toLowerCase().includes('a.k')) && (
                <div className="flex flex-wrap items-center justify-between gap-4 bg-[#FBF5E4] dark:bg-[#241C0F] border border-[#EAD59B] dark:border-[#5C461B] rounded-xl p-5">
                  <div>
                    <h2 className="text-sm font-semibold text-[#5E440C] dark:text-[#F0D388]">
                      Ready to set up your initial salon: A.K Beauty Salon
                    </h2>
                    <p className="text-xs text-[#7D5E18] dark:text-[#D9C07C] mt-0.5">
                      Pre-fills the salon name and username so you can assign the owner email and plan securely.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openCreateModal(true)}
                    className="px-4 py-2 text-xs font-medium bg-[#3B1D5E] hover:bg-[#4E2A78] text-white rounded-lg whitespace-nowrap"
                  >
                    Create A.K Beauty Salon
                  </button>
                </div>
              )}

              {/* Search & Filter bar */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#6B5F7E]" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search salon name, owner, email..."
                    className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3B1D5E]"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 bg-[#F1EBF8] dark:bg-[#1A1226] rounded-lg overflow-x-auto">
                  {(['all', 'active', 'lifetime', 'expired', 'blocked'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFilterStatus(f)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize whitespace-nowrap ${
                        filterStatus === f
                          ? 'bg-white dark:bg-[#2B1F3E] text-[#1A1226] dark:text-white shadow-sm'
                          : 'text-[#5A4E6E] dark:text-[#B9AFC8]'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              {/* Salons Table */}
              <div className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl overflow-hidden">
                {loading ? (
                  <div className="p-8 text-sm text-[#6B5F7E]">Loading salon accounts...</div>
                ) : filteredSalons.length === 0 ? (
                  <div className="p-12 text-center space-y-3">
                    <p className="text-sm text-[#5A4E6E] dark:text-[#B9AFC8]">
                      No salon accounts match your view yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => openCreateModal(false)}
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#3B1D5E] text-white rounded-lg"
                    >
                      <Plus className="w-4 h-4" />
                      {t.addCreateSalon}
                    </button>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="border-b border-[#E6DFEE] dark:border-[#2E2240] text-xs font-medium text-[#6B5F7E] dark:text-[#9D92B0]">
                          <th className="py-3 px-4">Salon</th>
                          <th className="py-3 px-4">Owner / Login</th>
                          <th className="py-3 px-4">Plan</th>
                          <th className="py-3 px-4">Created</th>
                          <th className="py-3 px-4">Expiry</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F0EAF7] dark:divide-[#261B36]">
                        {filteredSalons.map((salon) => {
                          const state = getSalonAccessState(salon);
                          const isLife = salon.planType === 'LIFETIME';
                          return (
                            <tr key={salon.id} className="hover:bg-[#FAF7FD] dark:hover:bg-[#1E152B]">
                              <td className="py-3.5 px-4">
                                <div className="font-medium text-[#1A1226] dark:text-[#F5F2F8]">
                                  {salon.name}
                                </div>
                                <div className="text-xs text-[#6B5F7E] dark:text-[#9D92B0]">
                                  {salon.username}
                                  {salon.phone ? ` · ${salon.phone}` : ''}
                                </div>
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="text-xs font-medium">{salon.ownerName}</div>
                                <div className="text-xs text-[#6B5F7E] dark:text-[#9D92B0]">{salon.ownerEmail}</div>
                              </td>
                              <td className="py-3.5 px-4 text-xs font-medium">
                                {isLife ? (
                                  <span className="inline-flex items-center gap-1 text-[#9E7822] dark:text-[#D4AF56] font-semibold">
                                    <InfinityIcon className="w-3.5 h-3.5" />
                                    LIFETIME
                                  </span>
                                ) : (
                                  PLAN_LABELS[salon.planType]?.[language] || salon.planType
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-xs text-[#6B5F7E] dark:text-[#9D92B0] tabular-nums whitespace-nowrap">
                                {formatFirestoreDate(salon.createdAt)}
                              </td>
                              <td className="py-3.5 px-4 text-xs tabular-nums whitespace-nowrap">
                                {isLife ? (
                                  <span className="text-[#9E7822] dark:text-[#D4AF56]">Never expires</span>
                                ) : (
                                  <span>
                                    {formatFirestoreDate(salon.expiresAt)}
                                    {state.allowed && state.daysRemaining !== null && state.daysRemaining <= 14 && (
                                      <span className="block text-[#B45309] dark:text-[#FBBF24]">
                                        {state.daysRemaining} {t.daysLeft}
                                      </span>
                                    )}
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 px-4 text-xs font-medium whitespace-nowrap">
                                {salon.isBlocked ? (
                                  <span className="text-[#9F1239] dark:text-[#FB7185]">{t.blocked}</span>
                                ) : !salon.isActive ? (
                                  <span className="text-[#6B5F7E]">{t.inactive}</span>
                                ) : state.allowed ? (
                                  <span className="text-[#166534] dark:text-[#4ADE80]">{t.active}</span>
                                ) : (
                                  <span className="text-[#B45309] dark:text-[#FBBF24]">{t.expired}</span>
                                )}
                              </td>
                              <td className="py-3.5 px-4">
                                <div className="flex items-center justify-end gap-1.5">
                                  <button
                                    type="button"
                                    title="Open Salon Workspace"
                                    onClick={() => onOpenSalon(salon)}
                                    className="p-1.5 text-[#3B1D5E] dark:text-[#D4AF56] hover:bg-[#F1EBF8] dark:hover:bg-[#2B1F3E] rounded-md"
                                  >
                                    <ExternalLink className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Renew / Change Plan"
                                    onClick={() => {
                                      setRenewSalon(salon);
                                      setRenewPlan(salon.planType === 'LIFETIME' ? 'LIFETIME' : '1_YEAR');
                                    }}
                                    className="p-1.5 text-[#9E7822] dark:text-[#D4AF56] hover:bg-[#FBF5E4] dark:hover:bg-[#2D2412] rounded-md"
                                  >
                                    <RefreshCw className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Edit Details"
                                    onClick={() => openEditModal(salon)}
                                    className="p-1.5 text-[#5A4E6E] dark:text-[#B9AFC8] hover:bg-[#F1EBF8] dark:hover:bg-[#2B1F3E] rounded-md"
                                  >
                                    <Pencil className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    title={salon.isBlocked ? 'Unblock' : 'Block'}
                                    onClick={() => void handleToggleBlock(salon)}
                                    className="p-1.5 text-[#B45309] dark:text-[#FBBF24] hover:bg-[#FEF3C7] dark:hover:bg-[#2D2412] rounded-md"
                                  >
                                    <Ban className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    title={salon.isActive ? 'Deactivate' : 'Activate'}
                                    onClick={() => void handleToggleActive(salon)}
                                    className="px-2 py-1 text-[11px] font-medium border border-[#E6DFEE] dark:border-[#342648] rounded-md hover:bg-[#F1EBF8] dark:hover:bg-[#2B1F3E]"
                                  >
                                    {salon.isActive ? 'Off' : 'On'}
                                  </button>
                                  <button
                                    type="button"
                                    title="Send Password Reset"
                                    onClick={() => void handlePasswordReset(salon)}
                                    className="p-1.5 text-[#5A4E6E] dark:text-[#B9AFC8] hover:bg-[#F1EBF8] dark:hover:bg-[#2B1F3E] rounded-md"
                                  >
                                    <KeyRound className="w-4 h-4" />
                                  </button>
                                  <button
                                    type="button"
                                    title="Delete Salon"
                                    onClick={() => void handleDeleteSalon(salon)}
                                    className="p-1.5 text-[#9F1239] dark:text-[#FB7185] hover:bg-[#FDF2F4] dark:hover:bg-[#2A1219] rounded-md"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'plans' && (
            <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4">
              {PLAN_OPTIONS.map((plan) => {
                const info = PLAN_LABELS[plan];
                const count = salons.filter((s) => s.planType === plan).length;
                const isLife = plan === 'LIFETIME';
                return (
                  <div
                    key={plan}
                    className={`rounded-xl p-6 border ${
                      isLife
                        ? 'bg-[#1A0B2E] text-white border-[#D4AF56]'
                        : 'bg-white dark:bg-[#191224] border-[#E6DFEE] dark:border-[#2E2240]'
                    }`}
                  >
                    <p className={`text-xs font-medium mb-2 ${isLife ? 'text-[#D4AF56]' : 'text-[#6B5F7E] dark:text-[#9D92B0]'}`}>
                      {info[language]}
                    </p>
                    <p className="text-2xl font-bold tabular-nums mb-1">{formatPKR(info.pricePkr)}</p>
                    <p className={`text-xs mb-4 ${isLife ? 'text-white/70' : 'text-[#6B5F7E] dark:text-[#9D92B0]'}`}>
                      {isLife ? 'expiresAt = null · Never expires' : `${info.months} month access`}
                    </p>
                    <p className="text-xs font-medium tabular-nums pt-3 border-t border-current/10">
                      {count} registered salons
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'audit' && (
            <div className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl overflow-hidden">
              <div className="p-5 border-b border-[#E6DFEE] dark:border-[#2E2240]">
                <h2 className="text-sm font-semibold">Immutable Super Admin Audit Trail</h2>
              </div>
              {logs.length === 0 ? (
                <p className="p-8 text-sm text-[#6B5F7E]">No audit log entries recorded yet.</p>
              ) : (
                <div className="divide-y divide-[#F0EAF7] dark:divide-[#261B36]">
                  {logs.map((log) => (
                    <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-semibold text-[#3B1D5E] dark:text-[#D4AF56]">{log.action}</span>
                        <span className="mx-2 text-[#B8ABC9]">·</span>
                        <span>{log.details}</span>
                      </div>
                      <div className="text-[#6B5F7E] dark:text-[#9D92B0] tabular-nums whitespace-nowrap">
                        {log.actorEmail} · {formatFirestoreDate(log.createdAt)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'guides' && (
            <div className="grid lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-6 space-y-3 text-sm">
                <h2 className="font-display-serif text-2xl font-bold text-[#3B1D5E] dark:text-[#D4AF56]">
                  Firebase & Cloud Functions Setup
                </h2>
                <p className="text-xs text-[#5A4E6E] dark:text-[#B9AFC8] leading-relaxed">
                  Security rules are already live and enforce multi-tenant isolation, server-time subscription expiry, and permanent Lifetime access.
                </p>
                <ol className="list-decimal list-inside text-xs space-y-2 text-[#4A3F5C] dark:text-[#CFC5DF]">
                  <li>Enable Email/Password in Firebase Console → Authentication → Sign-in method if you want password logins alongside Google Sign-In.</li>
                  <li>Upgrade to Blaze plan only if deploying the included Cloud Functions inside <code>/functions/src/index.ts</code> (<code>firebase deploy --only functions</code>).</li>
                  <li>Deploy storage rules via <code>firebase deploy --only storage</code> for direct image uploads.</li>
                  <li>First Super Admin access is tied strictly to verified email <code>ahmad4223455@gmail.com</code> (or UID documents in <code>/superAdmins</code>).</li>
                </ol>
              </div>
              <div className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-6 space-y-3 text-sm">
                <h2 className="font-display-serif text-2xl font-bold text-[#3B1D5E] dark:text-[#D4AF56]">
                  Android APK Build Instructions
                </h2>
                <p className="text-xs text-[#5A4E6E] dark:text-[#B9AFC8] leading-relaxed">
                  Package this responsive web app into a production Android APK using Capacitor:
                </p>
                <pre className="text-[11px] font-mono bg-[#F8F5FC] dark:bg-[#120C1A] border border-[#E6DFEE] dark:border-[#2E2240] rounded-lg p-3 overflow-x-auto leading-relaxed">
{`npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init "SHAHZAD Salon Pro" com.shahzad.salonpro --web-dir dist
npm run build
npx cap add android
npx cap sync
npx cap open android
# Build → Build Bundle(s) / APK(s) → Build APK(s)`}
                </pre>
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Create / Edit Salon Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-display-serif text-2xl font-bold text-[#3B1D5E] dark:text-[#F5F2F8]">
                {editingSalon ? 'Edit Salon Account' : t.addCreateSalon}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1.5 hover:bg-[#F1EBF8] dark:hover:bg-[#2B1F3E] rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSalon} className="space-y-4 text-sm">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Salon Name</label>
                  <input
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="A.K Beauty Salon"
                    className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Username</label>
                  <input
                    required
                    minLength={3}
                    value={formUsername}
                    onChange={(e) => setFormUsername(e.target.value)}
                    placeholder="ak_beauty_salon"
                    className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Owner Name</label>
                  <input
                    required
                    value={formOwnerName}
                    onChange={(e) => setFormOwnerName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Owner Login Email</label>
                  <input
                    type="email"
                    required
                    value={formOwnerEmail}
                    onChange={(e) => setFormOwnerEmail(e.target.value)}
                    placeholder="owner@gmail.com"
                    className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
                  />
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium mb-1">Phone</label>
                  <input
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="0300-0000000"
                    className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">Subscription Plan</label>
                  <select
                    value={formPlan}
                    onChange={(e) => setFormPlan(e.target.value as PlanType)}
                    className="w-full px-3 py-2 bg-white dark:bg-[#191224] border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
                  >
                    {PLAN_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {PLAN_LABELS[p].en} {p === 'LIFETIME' ? '(Never Expires)' : `(${formatPKR(PLAN_LABELS[p].pricePkr)})`}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Address</label>
                <input
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  placeholder="Salon branch address"
                  className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Admin Notes</label>
                <textarea
                  rows={2}
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
                />
              </div>
              {formPlan === 'LIFETIME' && (
                <p className="text-xs text-[#9E7822] dark:text-[#D4AF56] bg-[#FBF5E4] dark:bg-[#241C0F] border border-[#EAD59B] dark:border-[#5C461B] rounded-lg p-3">
                  Lifetime account rule: sets <code>planType = LIFETIME</code> and <code>expiresAt = null</code>. Access stays active permanently until manually blocked or deactivated.
                </p>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-xs font-medium border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-medium bg-[#3B1D5E] hover:bg-[#4E2A78] text-white rounded-lg"
                >
                  {saving ? 'Saving...' : editingSalon ? 'Save Changes' : 'Create Salon Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Renew Plan Modal */}
      {renewSalon && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-6">
            <h2 className="font-display-serif text-xl font-bold mb-1">Renew Subscription</h2>
            <p className="text-xs text-[#6B5F7E] dark:text-[#9D92B0] mb-4">{renewSalon.name}</p>
            <form onSubmit={handleRenewSubmit} className="space-y-4">
              <select
                value={renewPlan}
                onChange={(e) => setRenewPlan(e.target.value as PlanType)}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#191224] border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
              >
                {PLAN_OPTIONS.map((p) => (
                  <option key={p} value={p}>
                    {PLAN_LABELS[p].en}
                  </option>
                ))}
              </select>
              <p className="text-xs text-[#5A4E6E] dark:text-[#B9AFC8]">
                Renewal preserves all customers, bills, services, staff, and reports.
              </p>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setRenewSalon(null)} className="px-4 py-2 text-xs border border-[#DDD4E8] dark:border-[#342648] rounded-lg">
                  {t.cancel}
                </button>
                <button type="submit" className="px-4 py-2 text-xs font-medium bg-[#3B1D5E] text-white rounded-lg">
                  Confirm Renewal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
