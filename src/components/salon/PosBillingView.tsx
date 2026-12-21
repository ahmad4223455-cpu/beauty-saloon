import React, { useMemo, useState } from 'react';
import {
  doc,
  increment,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  Download,
  Printer,
  RotateCcw,
  Share2,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { useApp } from '../../context/AppContext';
import type {
  Bill,
  BillItem,
  Coupon,
  Customer,
  PaymentMethod,
  Salon,
  Service,
  StaffMember,
} from '../../types';
import {
  buildWhatsAppBillText,
  formatPKR,
  generateBillPdf,
  generateId,
  todayIsoDate,
} from '../../utils/format';

interface PosBillingViewProps {
  salon: Salon;
  services: Service[];
  customers: Customer[];
  staff: StaffMember[];
  bills: Bill[];
  coupons: Coupon[];
  onRefresh: () => Promise<void>;
}

const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'JazzCash', 'Easypaisa', 'Bank Transfer'];

export function PosBillingView({
  salon,
  services,
  customers,
  staff,
  bills,
  coupons,
  onRefresh,
}: PosBillingViewProps) {
  const { t } = useApp();
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [newCustomerName, setNewCustomerName] = useState('');
  const [newCustomerMobile, setNewCustomerMobile] = useState('');
  const [creatingCustomer, setCreatingCustomer] = useState(false);

  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [cart, setCart] = useState<BillItem[]>([]);
  const [billDiscount, setBillDiscount] = useState(0);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState('');
  const [advanceAmount, setAdvanceAmount] = useState(0);
  const [paidAmount, setPaidAmount] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [activeReceipt, setActiveReceipt] = useState<Bill | null>(null);
  const [notice, setNotice] = useState('');

  const activeServices = useMemo(() => services.filter((s) => s.isActive), [services]);

  const subtotal = useMemo(() => cart.reduce((acc, i) => acc + i.lineTotal, 0), [cart]);
  const total = Math.max(0, subtotal - billDiscount);
  const remainingBalance = Math.max(0, total - advanceAmount - paidAmount);

  const addServiceToCart = (svc: Service) => {
    setCart((prev) => {
      const idx = prev.findIndex((item) => item.serviceId === svc.id);
      if (idx >= 0) {
        const next = [...prev];
        const qty = next[idx].quantity + 1;
        next[idx] = {
          ...next[idx],
          quantity: qty,
          lineTotal: Math.max(0, next[idx].unitPrice * qty - next[idx].discount),
        };
        return next;
      }
      const lineTotal = Math.max(0, svc.price - (svc.discount || 0));
      return [
        ...prev,
        {
          serviceId: svc.id,
          name: svc.name,
          originalPrice: svc.price,
          unitPrice: svc.price,
          quantity: 1,
          discount: svc.discount || 0,
          lineTotal,
        },
      ];
    });
  };

  const updateCartItem = (serviceId: string, field: 'unitPrice' | 'quantity' | 'discount', raw: number) => {
    const val = Math.max(0, Number.isFinite(raw) ? raw : 0);
    setCart((prev) =>
      prev.map((item) => {
        if (item.serviceId !== serviceId) return item;
        const next = { ...item, [field]: field === 'quantity' ? Math.max(1, Math.round(val)) : val };
        next.lineTotal = Math.max(0, next.unitPrice * next.quantity - next.discount);
        return next;
      }),
    );
  };

  const applyCoupon = () => {
    const code = couponInput.trim().toUpperCase();
    const found = coupons.find((c) => c.isActive && c.code.toUpperCase() === code);
    if (!found) {
      setNotice('Coupon not found or inactive.');
      return;
    }
    const amt = found.discountType === 'percent' ? Math.round((subtotal * found.value) / 100) : found.value;
    setBillDiscount(amt);
    setAppliedCoupon(found.code);
    setNotice(`Applied coupon ${found.code} (-${formatPKR(amt)}).`);
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      setNotice('Add at least one service to generate an invoice.');
      return;
    }
    if (!selectedCustomerId && (!newCustomerName.trim() || !newCustomerMobile.trim())) {
      setNotice('Select an existing customer or enter new customer name and mobile.');
      return;
    }

    setSaving(true);
    setNotice('');
    try {
      const batch = writeBatch(db);
      let custId = selectedCustomerId;
      let custName = '';
      let custMobile = '';

      if (creatingCustomer || !selectedCustomerId) {
        custId = generateId('cust');
        custName = newCustomerName.trim();
        custMobile = newCustomerMobile.trim();
        batch.set(doc(db, 'salons', salon.id, 'customers', custId), {
          salonId: salon.id,
          name: custName,
          mobile: custMobile,
          address: '',
          notes: '',
          totalSpent: total,
          pendingBalance: remainingBalance,
          visitCount: 1,
          loyaltyPoints: Math.floor(total / 100),
          membershipTier: 'Standard',
          lastVisitAt: serverTimestamp(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const cust = customers.find((c) => c.id === selectedCustomerId);
        custName = cust?.name || 'Walk-in';
        custMobile = cust?.mobile || '';
        batch.update(doc(db, 'salons', salon.id, 'customers', custId), {
          totalSpent: increment(total),
          pendingBalance: increment(remainingBalance),
          visitCount: increment(1),
          loyaltyPoints: increment(Math.floor(total / 100)),
          lastVisitAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const staffObj = staff.find((s) => s.id === selectedStaffId);
      if (staffObj) {
        batch.update(doc(db, 'salons', salon.id, 'staff', staffObj.id), {
          totalSales: increment(total),
          updatedAt: serverTimestamp(),
        });
      }

      const billId = generateId('bill');
      const invoiceNumber = `INV-${todayIsoDate().replace(/-/g, '')}-${String(bills.length + 1).padStart(3, '0')}`;
      const status =
        remainingBalance === 0
          ? 'paid'
          : paidAmount + advanceAmount > 0
            ? 'partial'
            : 'pending';

      const billPayload = {
        salonId: salon.id,
        invoiceNumber,
        customerId: custId,
        customerName: custName,
        customerMobile: custMobile,
        staffId: staffObj?.id || '',
        staffName: staffObj?.name || '',
        items: cart,
        subtotal,
        discount: billDiscount,
        couponCode: appliedCoupon,
        total,
        advanceAmount,
        paidAmount,
        remainingBalance,
        paymentMethod,
        status,
        notes: notes.trim(),
        billDate: todayIsoDate(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      batch.set(doc(db, 'salons', salon.id, 'bills', billId), billPayload);
      await batch.commit();

      const receipt: Bill = {
        id: billId,
        ...(billPayload as unknown as Omit<Bill, 'id'>),
      };
      setActiveReceipt(receipt);
      setCart([]);
      setBillDiscount(0);
      setAppliedCoupon('');
      setCouponInput('');
      setAdvanceAmount(0);
      setPaidAmount(0);
      setNotes('');
      setNewCustomerName('');
      setNewCustomerMobile('');
      setCreatingCustomer(false);
      setNotice(`Invoice ${invoiceNumber} saved successfully.`);
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `salons/${salon.id}/bills`);
    } finally {
      setSaving(false);
    }
  };

  const handleRefund = async (bill: Bill) => {
    if (!window.confirm(`Mark ${bill.invoiceNumber} as refunded?`)) return;
    try {
      await updateDoc(doc(db, 'salons', salon.id, 'bills', bill.id), {
        status: 'refunded',
        updatedAt: serverTimestamp(),
      });
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `salons/${salon.id}/bills/${bill.id}`);
    }
  };

  const shareOnWhatsApp = (bill: Bill) => {
    const text = encodeURIComponent(buildWhatsAppBillText(salon, bill));
    const digits = (bill.customerMobile || '').replace(/\D/g, '');
    const phoneParam = digits.startsWith('0') ? `92${digits.slice(1)}` : digits;
    const url = phoneParam ? `https://wa.me/${phoneParam}?text=${text}` : `https://wa.me/?text=${text}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="space-y-6">
      {notice && (
        <div className="p-3.5 text-xs bg-[#F0F9F4] dark:bg-[#11241B] border border-[#BEE3CE] dark:border-[#24593C] text-[#166534] dark:text-[#86EFAC] rounded-lg">
          {notice}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        {/* Left: Service picker */}
        <div className="lg:col-span-7 bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold">Select Services</h2>
            <span className="text-xs text-[#6B5F7E]">{activeServices.length} active</span>
          </div>
          {activeServices.length === 0 ? (
            <p className="text-xs text-[#6B5F7E] py-10 text-center">
              No active services yet. Open the Services tab to add or load the 14 default services.
            </p>
          ) : (
            <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
              {activeServices.map((svc) => (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => addServiceToCart(svc)}
                  className="text-left p-3.5 rounded-lg border border-[#E6DFEE] dark:border-[#2E2240] hover:border-[#3B1D5E] dark:hover:border-[#D4AF56] hover:bg-[#FAF7FD] dark:hover:bg-[#221732] transition-colors"
                >
                  <div className="text-sm font-medium truncate">{svc.name}</div>
                  <div className="text-[11px] text-[#6B5F7E] dark:text-[#9D92B0] mt-0.5">
                    {svc.category} · {svc.durationMinutes} min
                  </div>
                  <div className="text-sm font-semibold tabular-nums text-[#3B1D5E] dark:text-[#D4AF56] mt-2">
                    {formatPKR(svc.price)}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Invoice builder */}
        <form
          onSubmit={handleCheckout}
          className="lg:col-span-5 bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Current Bill</h2>
            <button
              type="button"
              onClick={() => setCreatingCustomer((v) => !v)}
              className="inline-flex items-center gap-1 text-[#3B1D5E] dark:text-[#D4AF56] font-medium hover:underline"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {creatingCustomer ? 'Select Existing' : 'New Customer'}
            </button>
          </div>

          {!creatingCustomer ? (
            <select
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              className="w-full px-3 py-2 bg-white dark:bg-[#191224] border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
            >
              <option value="">Choose Customer...</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.mobile})
                </option>
              ))}
            </select>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="Customer name"
                value={newCustomerName}
                onChange={(e) => setNewCustomerName(e.target.value)}
                className="px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
              />
              <input
                required
                placeholder="0300-0000000"
                value={newCustomerMobile}
                onChange={(e) => setNewCustomerMobile(e.target.value)}
                className="px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
              />
            </div>
          )}

          <select
            value={selectedStaffId}
            onChange={(e) => setSelectedStaffId(e.target.value)}
            className="w-full px-3 py-2 bg-white dark:bg-[#191224] border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
          >
            <option value="">Assign Staff (optional)</option>
            {staff.map((st) => (
              <option key={st.id} value={st.id}>
                {st.name} · {st.role}
              </option>
            ))}
          </select>

          {/* Cart items */}
          <div className="border-t border-b border-[#E6DFEE] dark:border-[#2E2240] py-3 space-y-2.5 max-h-60 overflow-y-auto">
            {cart.length === 0 ? (
              <p className="text-[#6B5F7E] text-center py-4">Click services on the left to add them.</p>
            ) : (
              cart.map((item) => (
                <div key={item.serviceId} className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-medium">{item.name}</span>
                    <button
                      type="button"
                      onClick={() => setCart((p) => p.filter((x) => x.serviceId !== item.serviceId))}
                      className="text-[#9F1239] hover:opacity-80"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 tabular-nums">
                    <input
                      type="number"
                      min={0}
                      value={item.unitPrice}
                      onChange={(e) => updateCartItem(item.serviceId, 'unitPrice', Number(e.target.value))}
                      className="px-2 py-1 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded"
                      title="Price"
                    />
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) => updateCartItem(item.serviceId, 'quantity', Number(e.target.value))}
                      className="px-2 py-1 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded"
                      title="Qty"
                    />
                    <div className="text-right font-semibold py-1">{formatPKR(item.lineTotal)}</div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Coupon & Totals */}
          <div className="flex gap-2">
            <input
              placeholder="Coupon code"
              value={couponInput}
              onChange={(e) => setCouponInput(e.target.value)}
              className="flex-1 px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
            />
            <button
              type="button"
              onClick={applyCoupon}
              className="px-3 py-2 border border-[#3B1D5E] dark:border-[#D4AF56] text-[#3B1D5E] dark:text-[#D4AF56] rounded-lg font-medium"
            >
              Apply
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 tabular-nums">
            <label className="space-y-1">
              <span className="text-[#6B5F7E]">Discount (PKR)</span>
              <input
                type="number"
                min={0}
                value={billDiscount}
                onChange={(e) => setBillDiscount(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-1.5 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#6B5F7E]">Advance Paid</span>
              <input
                type="number"
                min={0}
                value={advanceAmount}
                onChange={(e) => setAdvanceAmount(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-1.5 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#6B5F7E]">Paid Now</span>
              <input
                type="number"
                min={0}
                value={paidAmount}
                onChange={(e) => setPaidAmount(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-1.5 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#6B5F7E]">Method</span>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-1.5 bg-white dark:bg-[#191224] border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <button
            type="button"
            onClick={() => setPaidAmount(Math.max(0, total - advanceAmount))}
            className="text-[11px] font-medium text-[#9E7822] dark:text-[#D4AF56] hover:underline"
          >
            Fill Full Paid Amount ({formatPKR(Math.max(0, total - advanceAmount))})
          </button>

          <div className="bg-[#F8F5FC] dark:bg-[#120C1A] rounded-lg p-3.5 space-y-1 tabular-nums">
            <div className="flex justify-between">
              <span className="text-[#6B5F7E]">Subtotal</span>
              <span>{formatPKR(subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6B5F7E]">Discount</span>
              <span>-{formatPKR(billDiscount)}</span>
            </div>
            <div className="flex justify-between text-sm font-bold text-[#3B1D5E] dark:text-[#D4AF56] pt-1 border-t border-[#E6DFEE] dark:border-[#2E2240]">
              <span>Total</span>
              <span>{formatPKR(total)}</span>
            </div>
            <div className="flex justify-between text-xs font-medium">
              <span>Remaining Balance</span>
              <span>{formatPKR(remainingBalance)}</span>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-3 bg-[#3B1D5E] hover:bg-[#4E2A78] text-white text-sm font-medium rounded-lg transition-colors"
          >
            {saving ? 'Generating Invoice...' : 'Complete Sale & Generate Bill'}
          </button>
        </form>
      </div>

      {/* Printable Receipt Preview Modal */}
      {activeReceipt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-6 space-y-4">
            <div id="printable-receipt" className="bg-white text-[#1A1226] p-4 rounded-lg border border-[#E6DFEE]">
              <div className="text-center border-b border-dashed border-[#C7BCD4] pb-3 mb-3">
                {salon.logoUrl && (
                  <img
                    src={salon.logoUrl}
                    alt={salon.name}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-full object-cover mx-auto mb-2"
                  />
                )}
                <h3 className="font-display-serif text-2xl font-bold text-[#3B1D5E]">{salon.name}</h3>
                {salon.address && <p className="text-[11px] text-[#5A4E6E]">{salon.address}</p>}
                {salon.phone && <p className="text-[11px] text-[#5A4E6E]">{salon.phone}</p>}
              </div>
              <div className="text-[11px] space-y-1 mb-3 tabular-nums">
                <div className="flex justify-between">
                  <span>Invoice</span>
                  <span className="font-mono font-semibold">{activeReceipt.invoiceNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span>Date</span>
                  <span>{activeReceipt.billDate}</span>
                </div>
                <div className="flex justify-between">
                  <span>Customer</span>
                  <span className="font-medium">{activeReceipt.customerName}</span>
                </div>
              </div>
              <div className="border-t border-b border-dashed border-[#C7BCD4] py-2 mb-3 space-y-1 text-[11px] tabular-nums">
                {activeReceipt.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between">
                    <span>
                      {item.name} ×{item.quantity}
                    </span>
                    <span>{formatPKR(item.lineTotal)}</span>
                  </div>
                ))}
              </div>
              <div className="text-[11px] space-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span>{formatPKR(activeReceipt.subtotal)}</span>
                </div>
                {activeReceipt.discount > 0 && (
                  <div className="flex justify-between">
                    <span>Discount</span>
                    <span>-{formatPKR(activeReceipt.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm text-[#3B1D5E] pt-1">
                  <span>Total</span>
                  <span>{formatPKR(activeReceipt.total)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Paid ({activeReceipt.paymentMethod})</span>
                  <span>{formatPKR(activeReceipt.paidAmount + activeReceipt.advanceAmount)}</span>
                </div>
                <div className="flex justify-between font-medium">
                  <span>Balance Due</span>
                  <span>{formatPKR(activeReceipt.remainingBalance)}</span>
                </div>
              </div>
              <p className="text-[10px] text-center text-[#6B5F7E] mt-4">
                Thank you for visiting {salon.name} · SHAHZAD Salon Pro
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 text-xs">
              <button
                type="button"
                onClick={() => window.print()}
                className="flex items-center justify-center gap-1.5 py-2 bg-[#3B1D5E] text-white rounded-lg"
              >
                <Printer className="w-3.5 h-3.5" />
                {t.printReceipt}
              </button>
              <button
                type="button"
                onClick={() => generateBillPdf(salon, activeReceipt)}
                className="flex items-center justify-center gap-1.5 py-2 border border-[#3B1D5E] dark:border-[#D4AF56] rounded-lg"
              >
                <Download className="w-3.5 h-3.5" />
                PDF
              </button>
              <button
                type="button"
                onClick={() => shareOnWhatsApp(activeReceipt)}
                className="flex items-center justify-center gap-1.5 py-2 bg-[#166534] text-white rounded-lg"
              >
                <Share2 className="w-3.5 h-3.5" />
                WhatsApp
              </button>
            </div>
            <button
              type="button"
              onClick={() => setActiveReceipt(null)}
              className="w-full py-2 text-xs border border-[#DDD4E8] dark:border-[#342648] rounded-lg"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Invoice History */}
      <div className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E6DFEE] dark:border-[#2E2240]">
          <h3 className="text-sm font-semibold">Invoice History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E6DFEE] dark:border-[#2E2240] text-[#6B5F7E]">
                <th className="py-3 px-4">Invoice</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4 text-right">Total</th>
                <th className="py-3 px-4 text-right">Balance</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EAF7] dark:divide-[#261B36]">
              {bills.map((bill) => (
                <tr key={bill.id}>
                  <td className="py-3 px-4 font-mono">{bill.invoiceNumber}</td>
                  <td className="py-3 px-4 font-medium">{bill.customerName}</td>
                  <td className="py-3 px-4 tabular-nums">{bill.billDate}</td>
                  <td className="py-3 px-4">{bill.paymentMethod}</td>
                  <td className="py-3 px-4 text-right tabular-nums font-medium">{formatPKR(bill.total)}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{formatPKR(bill.remainingBalance)}</td>
                  <td className="py-3 px-4 capitalize">{bill.status}</td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        title="View / Print"
                        onClick={() => setActiveReceipt(bill)}
                        className="p-1.5 hover:bg-[#F1EBF8] dark:hover:bg-[#2B1F3E] rounded"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Download PDF"
                        onClick={() => generateBillPdf(salon, bill)}
                        className="p-1.5 hover:bg-[#F1EBF8] dark:hover:bg-[#2B1F3E] rounded"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Share WhatsApp"
                        onClick={() => shareOnWhatsApp(bill)}
                        className="p-1.5 text-[#166534] dark:text-[#4ADE80] hover:bg-[#F0F9F4] dark:hover:bg-[#11241B] rounded"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                      {bill.status !== 'refunded' && (
                        <button
                          type="button"
                          title="Refund"
                          onClick={() => void handleRefund(bill)}
                          className="p-1.5 text-[#9F1239] hover:bg-[#FDF2F4] dark:hover:bg-[#2A1219] rounded"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
