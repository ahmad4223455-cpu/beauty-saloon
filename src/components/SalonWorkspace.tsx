import React, { useCallback, useEffect, useState } from 'react';
import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  ArrowLeft,
  BarChart3,
  Boxes,
  CalendarDays,
  Gift,
  Globe,
  Infinity as InfinityIcon,
  LayoutDashboard,
  LogOut,
  Moon,
  Receipt,
  Scissors,
  Settings,
  Sun,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import type {
  Appointment,
  Bill,
  BridalPackage,
  Coupon,
  Customer,
  Expense,
  InventoryItem,
  Salon,
  SalonNavTab,
  Service,
  StaffMember,
} from '../types';
import { getSalonAccessState } from '../utils/format';
import { DashboardView } from './salon/DashboardView';
import { PosBillingView } from './salon/PosBillingView';
import { ServicesView } from './salon/ServicesView';
import { CustomersView } from './salon/CustomersView';
import { AppointmentsView } from './salon/AppointmentsView';
import { StaffView } from './salon/StaffView';
import { ExpensesView, InventoryView } from './salon/ExpensesInventoryView';
import { ExtrasView, ReportsView, SettingsView } from './salon/ReportsExtrasView';

interface SalonWorkspaceProps {
  salon: Salon;
  isAdminPreview?: boolean;
  onBackToAdmin?: () => void;
}

export function SalonWorkspace({ salon: initialSalon, isAdminPreview, onBackToAdmin }: SalonWorkspaceProps) {
  const { t, language, setLanguage, darkMode, toggleDarkMode, signOut } = useApp();
  const [tab, setTab] = useState<SalonNavTab>('dashboard');
  const [loading, setLoading] = useState(true);

  const [services, setServices] = useState<Service[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [packages, setPackages] = useState<BridalPackage[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);

  const salonId = initialSalon.id;
  const accessState = getSalonAccessState(initialSalon);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const fetchCol = async <T,>(sub: string, maxRows = 250): Promise<T[]> => {
        const path = `salons/${salonId}/${sub}`;
        const snap = await getDocs(
          query(collection(db, path), orderBy('createdAt', 'desc'), limit(maxRows)),
        );
        return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T & { id: string }, 'id'>) }) as T);
      };

      const [svc, cust, bl, appt, stf, exp, inv, pkg, cpn] = await Promise.all([
        fetchCol<Service>('services', 150),
        fetchCol<Customer>('customers', 300),
        fetchCol<Bill>('bills', 300),
        fetchCol<Appointment>('appointments', 250),
        fetchCol<StaffMember>('staff', 100),
        fetchCol<Expense>('expenses', 250),
        fetchCol<InventoryItem>('inventory', 200),
        fetchCol<BridalPackage>('packages', 100),
        fetchCol<Coupon>('coupons', 100),
      ]);

      setServices(svc);
      setCustomers(cust);
      setBills(bl);
      setAppointments(appt);
      setStaff(stf);
      setExpenses(exp);
      setInventory(inv);
      setPackages(pkg);
      setCoupons(cpn);
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, `salons/${salonId}`);
    } finally {
      setLoading(false);
    }
  }, [salonId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const navItems: { id: SalonNavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'dashboard', label: t.dashboard, icon: LayoutDashboard },
    { id: 'pos', label: t.pos, icon: Receipt },
    { id: 'services', label: t.services, icon: Scissors },
    { id: 'customers', label: t.customers, icon: Users },
    { id: 'appointments', label: t.appointments, icon: CalendarDays },
    { id: 'staff', label: t.staff, icon: UserCheck },
    { id: 'expenses', label: t.expenses, icon: Wallet },
    { id: 'inventory', label: t.inventory, icon: Boxes },
    { id: 'reports', label: t.reports, icon: BarChart3 },
    { id: 'extras', label: t.extras, icon: Gift },
    { id: 'settings', label: t.settings, icon: Settings },
  ];

  return (
    <div className="min-h-screen flex bg-[#FAF9FC] dark:bg-[#0E0A14] text-[#1A1226] dark:text-[#F5F2F8]">
      {/* Sidebar */}
      <aside className="hidden md:flex md:w-64 shrink-0 flex-col bg-[#1A0B2E] text-white border-r border-white/10">
        <div className="p-5 border-b border-white/10">
          <div className="font-display-serif text-xl font-bold text-white leading-tight truncate">
            {initialSalon.name}
          </div>
          <div className="text-[11px] text-[#D4AF56] mt-1 flex items-center gap-1">
            {initialSalon.planType === 'LIFETIME' ? (
              <>
                <InfinityIcon className="w-3.5 h-3.5" />
                <span>{t.lifetime}</span>
              </>
            ) : (
              <span>{t.appName}</span>
            )}
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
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
        <div className="p-3 border-t border-white/10 space-y-1.5">
          {isAdminPreview && onBackToAdmin && (
            <button
              type="button"
              onClick={onBackToAdmin}
              className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium bg-[#D4AF56] text-[#1A0B2E] rounded-lg"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Super Admin
            </button>
          )}
          <button
            type="button"
            onClick={() => void signOut()}
            className="w-full flex items-center gap-2 px-3 py-2 text-xs text-white/80 hover:bg-white/10 rounded-lg"
          >
            <LogOut className="w-3.5 h-3.5" />
            {t.signOut}
          </button>
        </div>
      </aside>

      {/* Main viewport */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 px-4 sm:px-8 flex items-center justify-between gap-4 bg-white dark:bg-[#161020] border-b border-[#E6DFEE] dark:border-[#2E2240]">
          <div className="flex items-center gap-3 min-w-0">
            {isAdminPreview && onBackToAdmin && (
              <button
                type="button"
                onClick={onBackToAdmin}
                className="md:hidden p-1.5 rounded-lg border border-[#E6DFEE] dark:border-[#2E2240]"
                aria-label="Back"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <h1 className="text-base font-semibold truncate">
              {navItems.find((n) => n.id === tab)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'ur' : 'en')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#E6DFEE] dark:border-[#2E2240] rounded-lg whitespace-nowrap"
            >
              <Globe className="w-3.5 h-3.5" />
              {t.language}
            </button>
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Toggle theme"
              className="p-2 border border-[#E6DFEE] dark:border-[#2E2240] rounded-lg"
            >
              {darkMode ? <Sun className="w-4 h-4 text-[#D4AF56]" /> : <Moon className="w-4 h-4 text-[#3B1D5E]" />}
            </button>
          </div>
        </header>

        {/* Mobile scrollable nav */}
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

        <main className="flex-1 p-4 sm:p-8 max-w-[1400px] w-full mx-auto">
          {loading ? (
            <div className="py-12 text-center text-sm text-[#6B5F7E]">Loading salon data...</div>
          ) : (
            <>
              {tab === 'dashboard' && (
                <DashboardView
                  salon={initialSalon}
                  accessState={accessState}
                  customers={customers}
                  bills={bills}
                  appointments={appointments}
                  expenses={expenses}
                  onNavigate={setTab}
                />
              )}
              {tab === 'pos' && (
                <PosBillingView
                  salon={initialSalon}
                  services={services}
                  customers={customers}
                  staff={staff}
                  bills={bills}
                  coupons={coupons}
                  onRefresh={loadAll}
                />
              )}
              {tab === 'services' && (
                <ServicesView salon={initialSalon} services={services} onRefresh={loadAll} />
              )}
              {tab === 'customers' && (
                <CustomersView salon={initialSalon} customers={customers} bills={bills} onRefresh={loadAll} />
              )}
              {tab === 'appointments' && (
                <AppointmentsView
                  salon={initialSalon}
                  appointments={appointments}
                  customers={customers}
                  services={services}
                  staff={staff}
                  onRefresh={loadAll}
                />
              )}
              {tab === 'staff' && (
                <StaffView salon={initialSalon} staff={staff} onRefresh={loadAll} />
              )}
              {tab === 'expenses' && (
                <ExpensesView salon={initialSalon} expenses={expenses} bills={bills} onRefresh={loadAll} />
              )}
              {tab === 'inventory' && (
                <InventoryView salon={initialSalon} inventory={inventory} onRefresh={loadAll} />
              )}
              {tab === 'reports' && (
                <ReportsView salon={initialSalon} bills={bills} expenses={expenses} customers={customers} staff={staff} />
              )}
              {tab === 'extras' && (
                <ExtrasView salon={initialSalon} packages={packages} coupons={coupons} onRefresh={loadAll} />
              )}
              {tab === 'settings' && (
                <SettingsView
                  salon={initialSalon}
                  backupPayload={{ services, customers, bills, appointments, staff, expenses, inventory }}
                  onRefresh={loadAll}
                />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
