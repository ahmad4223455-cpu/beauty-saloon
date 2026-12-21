import { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowUpRight, Infinity as InfinityIcon } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import type { Appointment, Bill, Customer, Expense, Salon, SalonAccessState, SalonNavTab } from '../../types';
import { currentMonthPrefix, formatPKR, todayIsoDate } from '../../utils/format';

interface DashboardViewProps {
  salon: Salon;
  accessState: SalonAccessState;
  customers: Customer[];
  bills: Bill[];
  appointments: Appointment[];
  expenses: Expense[];
  onNavigate: (tab: SalonNavTab) => void;
}

export function DashboardView({
  salon,
  accessState,
  customers,
  bills,
  appointments,
  expenses,
  onNavigate,
}: DashboardViewProps) {
  const { t } = useApp();
  const today = todayIsoDate();
  const monthPrefix = currentMonthPrefix();

  const metrics = useMemo(() => {
    const validBills = bills.filter((b) => b.status !== 'refunded');
    const todayBills = validBills.filter((b) => b.billDate === today);
    const monthBills = validBills.filter((b) => b.billDate.startsWith(monthPrefix));

    const todaySales = todayBills.reduce((acc, b) => acc + (b.total || 0), 0);
    const todayCustomerSet = new Set(todayBills.map((b) => b.customerId));
    const monthlyIncome = monthBills.reduce((acc, b) => acc + (b.paidAmount || 0) + (b.advanceAmount || 0), 0);
    const totalExpenses = expenses
      .filter((e) => e.date.startsWith(monthPrefix))
      .reduce((acc, e) => acc + (e.amount || 0), 0);
    const pendingPayments = validBills.reduce((acc, b) => acc + (b.remainingBalance || 0), 0);
    const todayAppointments = appointments.filter(
      (a) => a.date === today && a.status !== 'cancelled',
    ).length;

    const serviceCounts = new Map<string, { name: string; count: number; revenue: number }>();
    for (const bill of validBills) {
      for (const item of bill.items || []) {
        const cur = serviceCounts.get(item.name) || { name: item.name, count: 0, revenue: 0 };
        cur.count += item.quantity || 1;
        cur.revenue += item.lineTotal || 0;
        serviceCounts.set(item.name, cur);
      }
    }
    const popularServices = Array.from(serviceCounts.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 6);

    // Last 7 days revenue vs expenses chart
    const dailyData: { day: string; sales: number; expenses: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = d.toLocaleDateString('en-PK', { month: 'short', day: 'numeric' });
      const daySales = validBills
        .filter((b) => b.billDate === iso)
        .reduce((s, b) => s + (b.total || 0), 0);
      const dayExp = expenses
        .filter((e) => e.date === iso)
        .reduce((s, e) => s + (e.amount || 0), 0);
      dailyData.push({ day: label, sales: daySales, expenses: dayExp });
    }

    return {
      totalCustomers: customers.length,
      todayCustomers: todayCustomerSet.size,
      todaySales,
      monthlyIncome,
      totalExpenses,
      netProfit: monthlyIncome - totalExpenses,
      pendingPayments,
      todayAppointments,
      popularServices,
      dailyData,
    };
  }, [customers, bills, appointments, expenses, today, monthPrefix]);

  const kpis = [
    { label: t.totalCustomers, value: String(metrics.totalCustomers) },
    { label: t.todayCustomers, value: String(metrics.todayCustomers) },
    { label: t.todaySales, value: formatPKR(metrics.todaySales) },
    { label: t.monthlyIncome, value: formatPKR(metrics.monthlyIncome) },
    { label: t.totalExpenses, value: formatPKR(metrics.totalExpenses) },
    { label: t.netProfit, value: formatPKR(metrics.netProfit) },
    { label: t.pendingPayments, value: formatPKR(metrics.pendingPayments) },
    { label: t.todayAppointments, value: String(metrics.todayAppointments) },
  ];

  return (
    <div className="space-y-6">
      {/* Subscription notice (never shows countdown for Lifetime!) */}
      {accessState.allowed && !accessState.isLifetime && accessState.daysRemaining !== null && accessState.daysRemaining <= 10 && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FEF3C7] dark:bg-[#2D2412] border border-[#F2D17B] dark:border-[#6B531B] rounded-xl px-5 py-3.5 text-xs text-[#7C4A03] dark:text-[#FCD34D]">
          <span>
            {t.expiringSoon}: <strong>{accessState.daysRemaining} {t.daysLeft}</strong>. Contact Super Admin to renew without losing any data.
          </span>
        </div>
      )}

      {/* Salon header summary */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          {salon.logoUrl ? (
            <img
              src={salon.logoUrl}
              alt={salon.name}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl object-cover border border-[#E6DFEE] dark:border-[#2E2240]"
            />
          ) : (
            <div className="w-12 h-12 rounded-xl bg-[#3B1D5E] text-[#D4AF56] flex items-center justify-center font-display-serif text-2xl font-bold shrink-0">
              {salon.name.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="font-display-serif text-2xl sm:text-3xl font-bold text-[#1A1226] dark:text-[#F5F2F8] truncate">
              {salon.name}
            </h2>
            <p className="text-xs text-[#6B5F7E] dark:text-[#9D92B0]">
              {salon.planType === 'LIFETIME' ? (
                <span className="inline-flex items-center gap-1 font-semibold text-[#9E7822] dark:text-[#D4AF56]">
                  <InfinityIcon className="w-3.5 h-3.5" />
                  {t.lifetime} · {t.lifetimePermanent}
                </span>
              ) : (
                `${salon.phone || 'PKR Account'}${accessState.allowed && accessState.daysRemaining !== null ? ` · ${accessState.daysRemaining} ${t.daysLeft}` : ''}`
              )}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('pos')}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium bg-[#3B1D5E] hover:bg-[#4E2A78] text-white rounded-lg transition-colors whitespace-nowrap"
        >
          New Bill / Invoice
          <ArrowUpRight className="w-4 h-4" />
        </button>
      </div>

      {/* 8 KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {kpis.map((item) => (
          <div
            key={item.label}
            className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-5"
          >
            <p className="text-xs text-[#6B5F7E] dark:text-[#9D92B0] mb-1.5">{item.label}</p>
            <p className="text-xl sm:text-2xl font-semibold tabular-nums text-[#1A1226] dark:text-[#F5F2F8]">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {/* Chart + Popular Services */}
      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold">7-Day Sales vs Expenses (PKR)</h3>
            <span className="text-xs text-[#6B5F7E] dark:text-[#9D92B0]">Live Firestore</span>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.dailyData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E6DFEE" opacity={0.4} />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#6B5F7E' }} />
                <YAxis tick={{ fontSize: 11, fill: '#6B5F7E' }} />
                <Tooltip
                  formatter={(value) => formatPKR(Number(value ?? 0))}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E6DFEE', fontSize: 12 }}
                />
                <Bar dataKey="sales" name="Sales" fill="#3B1D5E" radius={[4, 4, 0, 0]} />
                <Bar dataKey="expenses" name="Expenses" fill="#D4AF56" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-6">
          <h3 className="text-sm font-semibold mb-4">{t.popularServices}</h3>
          {metrics.popularServices.length === 0 ? (
            <p className="text-xs text-[#6B5F7E] py-8 text-center">
              Create bills in POS to see popular services here.
            </p>
          ) : (
            <div className="divide-y divide-[#F0EAF7] dark:divide-[#261B36]">
              {metrics.popularServices.map((svc) => (
                <div key={svc.name} className="py-3 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium truncate">{svc.name}</div>
                    <div className="text-[#6B5F7E] dark:text-[#9D92B0] tabular-nums">{svc.count} bookings</div>
                  </div>
                  <div className="font-semibold tabular-nums text-[#3B1D5E] dark:text-[#D4AF56] whitespace-nowrap">
                    {formatPKR(svc.revenue)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Transactions */}
      <div className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E6DFEE] dark:border-[#2E2240] flex items-center justify-between">
          <h3 className="text-sm font-semibold">{t.recentTransactions}</h3>
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="text-xs font-medium text-[#3B1D5E] dark:text-[#D4AF56] hover:underline"
          >
            Open POS
          </button>
        </div>
        {bills.length === 0 ? (
          <p className="p-8 text-center text-xs text-[#6B5F7E]">No transactions recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E6DFEE] dark:border-[#2E2240] text-[#6B5F7E] dark:text-[#9D92B0]">
                  <th className="py-3 px-4">Invoice</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4 text-right">Total</th>
                  <th className="py-3 px-4 text-right">Balance</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EAF7] dark:divide-[#261B36]">
                {bills.slice(0, 8).map((bill) => (
                  <tr key={bill.id} className="hover:bg-[#FAF7FD] dark:hover:bg-[#1E152B]">
                    <td className="py-3 px-4 font-mono">{bill.invoiceNumber}</td>
                    <td className="py-3 px-4 font-medium">{bill.customerName}</td>
                    <td className="py-3 px-4 tabular-nums text-[#6B5F7E] dark:text-[#9D92B0]">{bill.billDate}</td>
                    <td className="py-3 px-4">{bill.paymentMethod}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-medium">{formatPKR(bill.total)}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{formatPKR(bill.remainingBalance)}</td>
                    <td className="py-3 px-4 capitalize">
                      <span
                        className={
                          bill.status === 'paid'
                            ? 'text-[#166534] dark:text-[#4ADE80]'
                            : bill.status === 'refunded'
                              ? 'text-[#9F1239] dark:text-[#FB7185]'
                              : 'text-[#B45309] dark:text-[#FBBF24]'
                        }
                      >
                        {bill.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
