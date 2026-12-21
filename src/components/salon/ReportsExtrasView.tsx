import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { Download, FileSpreadsheet, FileText, Trash2, Upload } from 'lucide-react';
import { db, handleFirestoreError, OperationType, storage } from '../../firebase';
import { useApp } from '../../context/AppContext';
import type {
  Appointment,
  Bill,
  BridalPackage,
  Coupon,
  Customer,
  Expense,
  InventoryItem,
  Salon,
  Service,
  StaffMember,
} from '../../types';
import {
  currentMonthPrefix,
  downloadJsonFile,
  exportReportPdf,
  exportRowsToExcel,
  formatPKR,
  generateId,
  todayIsoDate,
} from '../../utils/format';

export function ReportsView({
  salon,
  bills,
  expenses,
  customers,
  staff,
}: {
  salon: Salon;
  bills: Bill[];
  expenses: Expense[];
  customers: Customer[];
  staff: StaffMember[];
}) {
  const { t } = useApp();
  const [reportType, setReportType] = useState<'daily' | 'monthly' | 'yearly' | 'services' | 'staff' | 'expenses' | 'pending' | 'customers'>('monthly');

  const today = todayIsoDate();
  const month = currentMonthPrefix();
  const year = today.slice(0, 4);

  const reportData = useMemo(() => {
    const valid = bills.filter((b) => b.status !== 'refunded');
    if (reportType === 'daily') {
      const list = valid.filter((b) => b.billDate === today);
      return {
        title: `Daily Sales Report (${today})`,
        headers: ['Invoice', 'Customer', 'Method', 'Total (PKR)', 'Paid (PKR)', 'Balance (PKR)'],
        rows: list.map((b) => [b.invoiceNumber, b.customerName, b.paymentMethod, b.total, b.paidAmount + b.advanceAmount, b.remainingBalance]),
      };
    }
    if (reportType === 'monthly') {
      const list = valid.filter((b) => b.billDate.startsWith(month));
      return {
        title: `Monthly Sales Report (${month})`,
        headers: ['Date', 'Invoice', 'Customer', 'Total (PKR)', 'Paid (PKR)', 'Balance (PKR)'],
        rows: list.map((b) => [b.billDate, b.invoiceNumber, b.customerName, b.total, b.paidAmount + b.advanceAmount, b.remainingBalance]),
      };
    }
    if (reportType === 'yearly') {
      const list = valid.filter((b) => b.billDate.startsWith(year));
      return {
        title: `Yearly Sales Report (${year})`,
        headers: ['Date', 'Invoice', 'Customer', 'Method', 'Total (PKR)'],
        rows: list.map((b) => [b.billDate, b.invoiceNumber, b.customerName, b.paymentMethod, b.total]),
      };
    }
    if (reportType === 'services') {
      const map = new Map<string, { qty: number; rev: number }>();
      for (const b of valid) {
        for (const i of b.items) {
          const cur = map.get(i.name) || { qty: 0, rev: 0 };
          cur.qty += i.quantity;
          cur.rev += i.lineTotal;
          map.set(i.name, cur);
        }
      }
      return {
        title: 'Service Performance Report',
        headers: ['Service', 'Bookings', 'Revenue (PKR)'],
        rows: Array.from(map.entries()).map(([name, val]) => [name, val.qty, val.rev]),
      };
    }
    if (reportType === 'staff') {
      return {
        title: 'Staff Performance Report',
        headers: ['Staff', 'Role', 'Salary (PKR)', 'Sales (PKR)', 'Comm. %', 'Earned Comm. (PKR)'],
        rows: staff.map((s) => [s.name, s.role, s.salary, s.totalSales || 0, s.commissionRate, Math.round(((s.totalSales || 0) * s.commissionRate) / 100)]),
      };
    }
    if (reportType === 'expenses') {
      return {
        title: 'Expenses Report',
        headers: ['Date', 'Category', 'Title', 'Amount (PKR)'],
        rows: expenses.map((e) => [e.date, e.category, e.title, e.amount]),
      };
    }
    if (reportType === 'pending') {
      const list = valid.filter((b) => b.remainingBalance > 0);
      return {
        title: 'Pending Payments Report',
        headers: ['Date', 'Invoice', 'Customer', 'Mobile', 'Total (PKR)', 'Remaining (PKR)'],
        rows: list.map((b) => [b.billDate, b.invoiceNumber, b.customerName, b.customerMobile || '', b.total, b.remainingBalance]),
      };
    }
    return {
      title: 'Customer History Report',
      headers: ['Name', 'Mobile', 'Visits', 'Loyalty Points', 'Total Spent (PKR)', 'Pending (PKR)'],
      rows: customers.map((c) => [c.name, c.mobile, c.visitCount, c.loyaltyPoints, c.totalSpent, c.pendingBalance]),
    };
  }, [reportType, bills, expenses, customers, staff, today, month, year]);

  const handleExcel = () => {
    const objects = reportData.rows.map((r) => {
      const obj: Record<string, string | number> = {};
      reportData.headers.forEach((h, i) => {
        obj[h] = r[i];
      });
      return obj;
    });
    exportRowsToExcel(reportType, `${salon.username}_${reportType}_report`, objects);
  };

  const handlePdf = () => {
    exportReportPdf(
      `${salon.name} — ${reportData.title}`,
      `Generated on ${today} · Currency: PKR · SHAHZAD Salon Pro`,
      reportData.headers,
      reportData.rows,
      `${salon.username}_${reportType}_report`,
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1 p-1 bg-[#F1EBF8] dark:bg-[#1A1226] rounded-lg">
          {(['daily', 'monthly', 'yearly', 'services', 'staff', 'expenses', 'pending', 'customers'] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setReportType(r)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize ${
                reportType === r ? 'bg-white dark:bg-[#2B1F3E] shadow-sm' : 'text-[#5A4E6E] dark:text-[#B9AFC8]'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={handlePdf} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#3B1D5E] text-white rounded-lg">
            <FileText className="w-3.5 h-3.5" /> {t.downloadPdf}
          </button>
          <button type="button" onClick={handleExcel} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium border border-[#3B1D5E] dark:border-[#D4AF56] rounded-lg">
            <FileSpreadsheet className="w-3.5 h-3.5" /> {t.exportExcel}
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E6DFEE] dark:border-[#2E2240]">
          <h3 className="text-sm font-semibold">{reportData.title}</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E6DFEE] dark:border-[#2E2240] text-[#6B5F7E]">
                {reportData.headers.map((h) => (
                  <th key={h} className="py-3 px-4">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EAF7] dark:divide-[#261B36]">
              {reportData.rows.length === 0 ? (
                <tr>
                  <td colSpan={reportData.headers.length} className="py-10 text-center text-[#6B5F7E]">
                    No data for this report period yet.
                  </td>
                </tr>
              ) : (
                reportData.rows.map((row, idx) => (
                  <tr key={idx}>
                    {row.map((cell, ci) => (
                      <td key={ci} className="py-3 px-4 tabular-nums">
                        {typeof cell === 'number' && reportData.headers[ci].includes('PKR') ? formatPKR(cell) : cell}
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function ExtrasView({
  salon,
  packages,
  coupons,
  onRefresh,
}: {
  salon: Salon;
  packages: BridalPackage[];
  coupons: Coupon[];
  onRefresh: () => Promise<void>;
}) {
  const [pkgName, setPkgName] = useState('');
  const [pkgServices, setPkgServices] = useState('');
  const [pkgOrig, setPkgOrig] = useState(40000);
  const [pkgPrice, setPkgPrice] = useState(32000);

  const [code, setCode] = useState('');
  const [dType, setDType] = useState<'percent' | 'fixed'>('percent');
  const [dVal, setDVal] = useState(10);

  const addPkg = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const id = generateId('pkg');
      await setDoc(doc(db, 'salons', salon.id, 'packages', id), {
        salonId: salon.id,
        name: pkgName.trim(),
        description: '',
        services: pkgServices.trim(),
        originalPrice: Number(pkgOrig) || 0,
        packagePrice: Number(pkgPrice) || 0,
        isActive: true,
        createdAt: serverTimestamp(),
      });
      setPkgName('');
      setPkgServices('');
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `salons/${salon.id}/packages`);
    }
  };

  const addCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const id = generateId('cpn');
      await setDoc(doc(db, 'salons', salon.id, 'coupons', id), {
        salonId: salon.id,
        code: code.trim().toUpperCase(),
        discountType: dType,
        value: Number(dVal) || 0,
        isActive: true,
        createdAt: serverTimestamp(),
      });
      setCode('');
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `salons/${salon.id}/coupons`);
    }
  };

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <div className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-6 space-y-4">
        <h3 className="font-display-serif text-2xl font-bold">Bridal Packages</h3>
        <form onSubmit={addPkg} className="space-y-2.5 text-xs">
          <input required placeholder="Package Name (e.g. Royal Bridal Trio)" value={pkgName} onChange={(e) => setPkgName(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
          <input required placeholder="Included Services (e.g. Bridal, Mehndi, Facial)" value={pkgServices} onChange={(e) => setPkgServices(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" min={0} placeholder="Original PKR" value={pkgOrig} onChange={(e) => setPkgOrig(Number(e.target.value))} className="px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
            <input type="number" min={0} placeholder="Package PKR" value={pkgPrice} onChange={(e) => setPkgPrice(Number(e.target.value))} className="px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
          </div>
          <button type="submit" className="px-4 py-2 bg-[#3B1D5E] text-white rounded-lg font-medium">Create Package</button>
        </form>
        <div className="divide-y divide-[#F0EAF7] dark:divide-[#261B36]">
          {packages.map((p) => (
            <div key={p.id} className="py-3 flex justify-between items-start gap-3 text-xs">
              <div>
                <div className="font-semibold">{p.name}</div>
                <div className="text-[#6B5F7E]">{p.services}</div>
                <div className="mt-1 tabular-nums">
                  <span className="line-through text-[#8D80A0] mr-2">{formatPKR(p.originalPrice)}</span>
                  <span className="font-bold text-[#3B1D5E] dark:text-[#D4AF56]">{formatPKR(p.packagePrice)}</span>
                </div>
              </div>
              <button type="button" onClick={async () => { await deleteDoc(doc(db, 'salons', salon.id, 'packages', p.id)); await onRefresh(); }} className="text-[#9F1239]">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-6 space-y-4">
        <h3 className="font-display-serif text-2xl font-bold">Discount Coupons</h3>
        <form onSubmit={addCoupon} className="space-y-2.5 text-xs">
          <input required placeholder="Code (e.g. EID20)" value={code} onChange={(e) => setCode(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
          <div className="grid grid-cols-2 gap-2">
            <select value={dType} onChange={(e) => setDType(e.target.value as 'percent' | 'fixed')} className="px-3 py-2 bg-white dark:bg-[#191224] border border-[#DDD4E8] dark:border-[#342648] rounded-lg">
              <option value="percent">Percent (%)</option>
              <option value="fixed">Fixed (PKR)</option>
            </select>
            <input type="number" min={1} value={dVal} onChange={(e) => setDVal(Number(e.target.value))} className="px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
          </div>
          <button type="submit" className="px-4 py-2 bg-[#3B1D5E] text-white rounded-lg font-medium">Create Coupon</button>
        </form>
        <div className="divide-y divide-[#F0EAF7] dark:divide-[#261B36]">
          {coupons.map((c) => (
            <div key={c.id} className="py-3 flex justify-between items-center text-xs">
              <div>
                <span className="font-mono font-bold text-[#3B1D5E] dark:text-[#D4AF56]">{c.code}</span>
                <span className="mx-2 text-[#B8ABC9]">·</span>
                <span className="tabular-nums">{c.discountType === 'percent' ? `${c.value}% off` : `${formatPKR(c.value)} off`}</span>
              </div>
              <button type="button" onClick={async () => { await deleteDoc(doc(db, 'salons', salon.id, 'coupons', c.id)); await onRefresh(); }} className="text-[#9F1239]">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SettingsView({
  salon,
  backupPayload,
  onRefresh,
}: {
  salon: Salon;
  backupPayload: {
    services: Service[];
    customers: Customer[];
    bills: Bill[];
    appointments: Appointment[];
    staff: StaffMember[];
    expenses: Expense[];
    inventory: InventoryItem[];
  };
  onRefresh: () => Promise<void>;
}) {
  const { t, language } = useApp();
  const [name, setName] = useState(salon.name);
  const [phone, setPhone] = useState(salon.phone || '');
  const [address, setAddress] = useState(salon.address || '');
  const [logoUrl, setLogoUrl] = useState(salon.logoUrl || '');
  const [savedMsg, setSavedMsg] = useState('');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateDoc(doc(db, 'salons', salon.id), {
        name: name.trim(),
        phone: phone.trim(),
        address: address.trim(),
        logoUrl: logoUrl.trim(),
        language,
        updatedAt: serverTimestamp(),
      });
      setSavedMsg('Salon profile updated.');
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `salons/${salon.id}`);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const r = ref(storage, `salons/${salon.id}/logos/${Date.now()}_${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`);
      await uploadBytes(r, file);
      setLogoUrl(await getDownloadURL(r));
    } catch (err) {
      console.error('Logo upload failed:', err);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <form onSubmit={handleSave} className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-6 space-y-4 text-xs">
        <h3 className="font-display-serif text-2xl font-bold">Salon Profile & Receipt Branding</h3>
        {savedMsg && <p className="text-[#166534] dark:text-[#4ADE80]">{savedMsg}</p>}
        <label className="block space-y-1">
          <span className="font-medium">Salon Name</span>
          <input required value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
        </label>
        <label className="block space-y-1">
          <span className="font-medium">Phone Number</span>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
        </label>
        <label className="block space-y-1">
          <span className="font-medium">Address</span>
          <input value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
        </label>
        <label className="block space-y-1">
          <span className="font-medium">Logo URL or Upload</span>
          <div className="flex gap-2">
            <input value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="https://..." className="flex-1 px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
            <label className="inline-flex items-center gap-1 px-3 py-2 border border-[#DDD4E8] dark:border-[#342648] rounded-lg cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> File
              <input type="file" accept="image/*" onChange={(e) => void handleLogoUpload(e)} className="hidden" />
            </label>
          </div>
        </label>
        <button type="submit" className="px-5 py-2.5 bg-[#3B1D5E] text-white rounded-lg font-medium">{t.save}</button>
      </form>

      <div className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-6 space-y-3">
        <h3 className="text-sm font-semibold">Data Backup</h3>
        <p className="text-xs text-[#6B5F7E]">
          Download a complete JSON snapshot of {salon.name}'s customers, bills, services, appointments, staff, expenses, and inventory.
        </p>
        <button
          type="button"
          onClick={() => downloadJsonFile(`${salon.username}_backup_${todayIsoDate()}`, { salon: { name: salon.name, planType: salon.planType }, exportedAt: new Date().toISOString(), ...backupPayload })}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium border border-[#3B1D5E] dark:border-[#D4AF56] rounded-lg"
        >
          <Download className="w-3.5 h-3.5" />
          {t.backupData}
        </button>
      </div>
    </div>
  );
}
