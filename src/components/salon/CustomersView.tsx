import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { History, Plus, Search, Trash2, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { useApp } from '../../context/AppContext';
import type { Bill, Customer, Salon } from '../../types';
import { formatFirestoreDate, formatPKR, generateId } from '../../utils/format';

interface CustomersViewProps {
  salon: Salon;
  customers: Customer[];
  bills: Bill[];
  onRefresh: () => Promise<void>;
}

export function CustomersView({ salon, customers, bills, onRefresh }: CustomersViewProps) {
  const { t } = useApp();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [historyCustomer, setHistoryCustomer] = useState<Customer | null>(null);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [address, setAddress] = useState('');
  const [membershipTier, setMembershipTier] = useState('Standard');
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) => c.name.toLowerCase().includes(q) || c.mobile.toLowerCase().includes(q),
    );
  }, [customers, search]);

  const customerBills = useMemo(() => {
    if (!historyCustomer) return [];
    return bills.filter((b) => b.customerId === historyCustomer.id);
  }, [historyCustomer, bills]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const id = generateId('cust');
      await setDoc(doc(db, 'salons', salon.id, 'customers', id), {
        salonId: salon.id,
        name: name.trim(),
        mobile: mobile.trim(),
        address: address.trim(),
        notes: notes.trim(),
        membershipTier,
        totalSpent: 0,
        pendingBalance: 0,
        visitCount: 0,
        loyaltyPoints: 0,
        lastVisitAt: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setModalOpen(false);
      setName('');
      setMobile('');
      setAddress('');
      setNotes('');
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `salons/${salon.id}/customers`);
    }
  };

  const handleSettleBalance = async (cust: Customer) => {
    if (cust.pendingBalance <= 0) return;
    const raw = window.prompt(`Enter payment received from ${cust.name} (Pending: ${formatPKR(cust.pendingBalance)}):`, String(cust.pendingBalance));
    if (!raw) return;
    const paid = Math.min(cust.pendingBalance, Math.max(0, Number(raw) || 0));
    try {
      await updateDoc(doc(db, 'salons', salon.id, 'customers', cust.id), {
        pendingBalance: cust.pendingBalance - paid,
        updatedAt: serverTimestamp(),
      });
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `salons/${salon.id}/customers/${cust.id}`);
    }
  };

  const handleDelete = async (cust: Customer) => {
    if (!window.confirm(`Delete customer "${cust.name}"?`)) return;
    try {
      await deleteDoc(doc(db, 'salons', salon.id, 'customers', cust.id));
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `salons/${salon.id}/customers/${cust.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#6B5F7E]" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name or mobile..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-lg"
          />
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#3B1D5E] text-white rounded-lg"
        >
          <Plus className="w-4 h-4" />
          Add Customer
        </button>
      </div>

      <div className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E6DFEE] dark:border-[#2E2240] text-[#6B5F7E]">
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Mobile</th>
                <th className="py-3 px-4">Membership</th>
                <th className="py-3 px-4 text-right">Visits</th>
                <th className="py-3 px-4 text-right">Points</th>
                <th className="py-3 px-4 text-right">Total Spent</th>
                <th className="py-3 px-4 text-right">Pending</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EAF7] dark:divide-[#261B36]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#6B5F7E]">
                    No customers found.
                  </td>
                </tr>
              ) : (
                filtered.map((cust) => (
                  <tr key={cust.id} className="hover:bg-[#FAF7FD] dark:hover:bg-[#1E152B]">
                    <td className="py-3 px-4">
                      <div className="font-medium">{cust.name}</div>
                      <div className="text-[11px] text-[#6B5F7E]">{cust.address || `Joined ${formatFirestoreDate(cust.createdAt)}`}</div>
                    </td>
                    <td className="py-3 px-4 tabular-nums">{cust.mobile}</td>
                    <td className="py-3 px-4">{cust.membershipTier || 'Standard'}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{cust.visitCount}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-[#9E7822] dark:text-[#D4AF56]">{cust.loyaltyPoints}</td>
                    <td className="py-3 px-4 text-right tabular-nums font-medium">{formatPKR(cust.totalSpent)}</td>
                    <td className="py-3 px-4 text-right tabular-nums text-[#9F1239] dark:text-[#FB7185]">
                      {formatPKR(cust.pendingBalance)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setHistoryCustomer(cust)}
                          title="Visit History & Bills"
                          className="p-1.5 hover:bg-[#F1EBF8] dark:hover:bg-[#2B1F3E] rounded"
                        >
                          <History className="w-3.5 h-3.5" />
                        </button>
                        {cust.pendingBalance > 0 && (
                          <button
                            type="button"
                            onClick={() => void handleSettleBalance(cust)}
                            className="px-2 py-1 text-[10px] font-medium bg-[#3B1D5E] text-white rounded"
                          >
                            Pay Due
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDelete(cust)}
                          className="p-1.5 text-[#9F1239] hover:bg-[#FDF2F4] dark:hover:bg-[#2A1219] rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Customer Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display-serif text-2xl font-bold">Register Customer</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <input required placeholder="Full Name" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
              <input required placeholder="Mobile Number (e.g. 0300-1234567)" value={mobile} onChange={(e) => setMobile(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
              <input placeholder="Address" value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
              <select value={membershipTier} onChange={(e) => setMembershipTier(e.target.value)} className="w-full px-3 py-2 bg-white dark:bg-[#191224] border border-[#DDD4E8] dark:border-[#342648] rounded-lg">
                <option value="Standard">Standard</option>
                <option value="Silver Member">Silver Member</option>
                <option value="Gold VIP">Gold VIP</option>
                <option value="Bridal Club">Bridal Club</option>
              </select>
              <textarea rows={2} placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 border border-[#DDD4E8] dark:border-[#342648] rounded-lg">{t.cancel}</button>
                <button type="submit" className="px-4 py-2 bg-[#3B1D5E] text-white rounded-lg font-medium">{t.save}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Visit History Modal */}
      {historyCustomer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg max-h-[85vh] overflow-y-auto bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display-serif text-2xl font-bold">{historyCustomer.name}</h3>
                <p className="text-xs text-[#6B5F7E]">{historyCustomer.mobile} · {historyCustomer.membershipTier || 'Standard'}</p>
              </div>
              <button type="button" onClick={() => setHistoryCustomer(null)}><X className="w-4 h-4" /></button>
            </div>
            {customerBills.length === 0 ? (
              <p className="text-xs text-[#6B5F7E] py-6 text-center">No previous bills recorded yet.</p>
            ) : (
              <div className="divide-y divide-[#F0EAF7] dark:divide-[#261B36]">
                {customerBills.map((b) => (
                  <div key={b.id} className="py-3 text-xs space-y-1">
                    <div className="flex justify-between font-medium">
                      <span className="font-mono">{b.invoiceNumber}</span>
                      <span className="tabular-nums">{formatPKR(b.total)}</span>
                    </div>
                    <div className="text-[#6B5F7E] dark:text-[#9D92B0]">
                      {b.billDate} · {b.items.map((i) => i.name).join(', ')}
                    </div>
                    <div className="text-[11px] tabular-nums">
                      Paid: {formatPKR(b.paidAmount + b.advanceAmount)} · Due: {formatPKR(b.remainingBalance)} · {b.status}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
