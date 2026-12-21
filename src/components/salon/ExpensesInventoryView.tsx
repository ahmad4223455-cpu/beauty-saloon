import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { AlertTriangle, Plus, Trash2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import type { Bill, Expense, ExpenseCategory, InventoryItem, Salon } from '../../types';
import { currentMonthPrefix, formatPKR, generateId, todayIsoDate } from '../../utils/format';

export function ExpensesView({
  salon,
  expenses,
  bills,
  onRefresh,
}: {
  salon: Salon;
  expenses: Expense[];
  bills: Bill[];
  onRefresh: () => Promise<void>;
}) {
  const [category, setCategory] = useState<ExpenseCategory>('Products');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(todayIsoDate());
  const [notes, setNotes] = useState('');

  const summary = useMemo(() => {
    const today = todayIsoDate();
    const month = currentMonthPrefix();
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);
    const weekIso = weekAgo.toISOString().slice(0, 10);

    const valid = bills.filter((b) => b.status !== 'refunded');
    const dailyIncome = valid.filter((b) => b.billDate === today).reduce((s, b) => s + b.paidAmount + b.advanceAmount, 0);
    const weeklyIncome = valid.filter((b) => b.billDate >= weekIso).reduce((s, b) => s + b.paidAmount + b.advanceAmount, 0);
    const monthlyIncome = valid.filter((b) => b.billDate.startsWith(month)).reduce((s, b) => s + b.paidAmount + b.advanceAmount, 0);
    const monthlyExpense = expenses.filter((e) => e.date.startsWith(month)).reduce((s, e) => s + e.amount, 0);
    const pending = valid.reduce((s, b) => s + b.remainingBalance, 0);
    return { dailyIncome, weeklyIncome, monthlyIncome, monthlyExpense, net: monthlyIncome - monthlyExpense, pending };
  }, [bills, expenses]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const id = generateId('exp');
      await setDoc(doc(db, 'salons', salon.id, 'expenses', id), {
        salonId: salon.id,
        category,
        title: title.trim(),
        amount: Math.max(0, Number(amount) || 0),
        date,
        notes: notes.trim(),
        createdAt: serverTimestamp(),
      });
      setTitle('');
      setAmount(0);
      setNotes('');
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `salons/${salon.id}/expenses`);
    }
  };

  const handleDelete = async (exp: Expense) => {
    if (!window.confirm(`Delete expense "${exp.title}"?`)) return;
    try {
      await deleteDoc(doc(db, 'salons', salon.id, 'expenses', exp.id));
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `salons/${salon.id}/expenses/${exp.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-4">
        {[
          { label: 'Daily Income', val: summary.dailyIncome },
          { label: 'Weekly Income', val: summary.weeklyIncome },
          { label: 'Monthly Income', val: summary.monthlyIncome },
          { label: 'Monthly Expenses', val: summary.monthlyExpense },
          { label: 'Net Profit / Loss', val: summary.net },
          { label: 'Customer Pending', val: summary.pending },
        ].map((k) => (
          <div key={k.label} className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-4">
            <p className="text-[11px] text-[#6B5F7E] mb-1">{k.label}</p>
            <p className="text-base font-semibold tabular-nums">{formatPKR(k.val)}</p>
          </div>
        ))}
      </div>

      <form onSubmit={handleAdd} className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-5 grid sm:grid-cols-5 gap-3 text-xs items-end">
        <label className="space-y-1">
          <span className="font-medium">Category</span>
          <select value={category} onChange={(e) => setCategory(e.target.value as ExpenseCategory)} className="w-full px-3 py-2 bg-white dark:bg-[#191224] border border-[#DDD4E8] dark:border-[#342648] rounded-lg">
            {(['Salary', 'Rent', 'Electricity', 'Products', 'Other'] as ExpenseCategory[]).map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </label>
        <label className="space-y-1 sm:col-span-2">
          <span className="font-medium">Description</span>
          <input required placeholder="e.g. Loreal Serum Purchase" value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
        </label>
        <label className="space-y-1">
          <span className="font-medium">Amount (PKR)</span>
          <input required type="number" min={1} value={amount} onChange={(e) => setAmount(Number(e.target.value))} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
        </label>
        <div className="flex gap-2">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="flex-1 min-w-0 px-2 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
          <button type="submit" className="px-4 py-2 bg-[#3B1D5E] text-white rounded-lg font-medium shrink-0 inline-flex items-center gap-1">
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>
      </form>

      <div className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E6DFEE] dark:border-[#2E2240] text-[#6B5F7E]">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Title</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4 text-right">Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EAF7] dark:divide-[#261B36]">
              {expenses.map((exp) => (
                <tr key={exp.id}>
                  <td className="py-3 px-4 tabular-nums">{exp.date}</td>
                  <td className="py-3 px-4">{exp.category}</td>
                  <td className="py-3 px-4 font-medium">{exp.title}</td>
                  <td className="py-3 px-4 text-right tabular-nums font-medium">{formatPKR(exp.amount)}</td>
                  <td className="py-3 px-4 text-right">
                    <button type="button" onClick={() => void handleDelete(exp)} className="p-1.5 text-[#9F1239]"><Trash2 className="w-3.5 h-3.5" /></button>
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

export function InventoryView({
  salon,
  inventory,
  onRefresh,
}: {
  salon: Salon;
  inventory: InventoryItem[];
  onRefresh: () => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [purchasePrice, setPurchasePrice] = useState(0);
  const [sellingPrice, setSellingPrice] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [alertThreshold, setAlertThreshold] = useState(5);
  const [supplierName, setSupplierName] = useState('');

  const lowStock = inventory.filter((i) => i.quantity <= i.alertThreshold);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const id = generateId('prd');
      await setDoc(doc(db, 'salons', salon.id, 'inventory', id), {
        salonId: salon.id,
        name: name.trim(),
        purchasePrice: Number(purchasePrice) || 0,
        sellingPrice: Number(sellingPrice) || 0,
        quantity: Number(quantity) || 0,
        alertThreshold: Number(alertThreshold) || 5,
        supplierName: supplierName.trim(),
        supplierPhone: '',
        lastPurchasedAt: todayIsoDate(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setName('');
      setPurchasePrice(0);
      setSellingPrice(0);
      setQuantity(1);
      setSupplierName('');
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `salons/${salon.id}/inventory`);
    }
  };

  const adjustQty = async (item: InventoryItem, delta: number) => {
    try {
      await updateDoc(doc(db, 'salons', salon.id, 'inventory', item.id), {
        quantity: Math.max(0, item.quantity + delta),
        updatedAt: serverTimestamp(),
      });
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `salons/${salon.id}/inventory/${item.id}`);
    }
  };

  const removeItem = async (item: InventoryItem) => {
    if (!window.confirm(`Delete product "${item.name}"?`)) return;
    try {
      await deleteDoc(doc(db, 'salons', salon.id, 'inventory', item.id));
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `salons/${salon.id}/inventory/${item.id}`);
    }
  };

  return (
    <div className="space-y-6">
      {lowStock.length > 0 && (
        <div className="flex items-center gap-2 p-4 bg-[#FDF2F4] dark:bg-[#2A1219] border border-[#F2C6CE] dark:border-[#6B2737] text-[#8F1D32] dark:text-[#F9A8B7] rounded-xl text-xs">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>
            Low stock alert: <strong>{lowStock.map((i) => `${i.name} (${i.quantity})`).join(', ')}</strong>
          </span>
        </div>
      )}

      <form onSubmit={handleAdd} className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-5 grid sm:grid-cols-6 gap-3 text-xs items-end">
        <input required placeholder="Product name" value={name} onChange={(e) => setName(e.target.value)} className="sm:col-span-2 px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
        <input type="number" min={0} placeholder="Purchase PKR" value={purchasePrice} onChange={(e) => setPurchasePrice(Number(e.target.value))} className="px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
        <input type="number" min={0} placeholder="Sell PKR" value={sellingPrice} onChange={(e) => setSellingPrice(Number(e.target.value))} className="px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
        <input type="number" min={0} placeholder="Qty" value={quantity} onChange={(e) => setQuantity(Number(e.target.value))} className="px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
        <button type="submit" className="px-4 py-2 bg-[#3B1D5E] text-white rounded-lg font-medium">Add Stock</button>
        <input placeholder="Supplier name" value={supplierName} onChange={(e) => setSupplierName(e.target.value)} className="sm:col-span-3 px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
        <label className="sm:col-span-2 flex items-center gap-2">
          <span className="text-[#6B5F7E] whitespace-nowrap">Alert at ≤</span>
          <input type="number" min={0} value={alertThreshold} onChange={(e) => setAlertThreshold(Number(e.target.value))} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
        </label>
      </form>

      <div className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E6DFEE] dark:border-[#2E2240] text-[#6B5F7E]">
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4">Supplier</th>
                <th className="py-3 px-4 text-right">Purchase</th>
                <th className="py-3 px-4 text-right">Selling</th>
                <th className="py-3 px-4 text-right">Stock</th>
                <th className="py-3 px-4 text-right">Adjust</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EAF7] dark:divide-[#261B36]">
              {inventory.map((item) => (
                <tr key={item.id}>
                  <td className="py-3 px-4 font-medium">{item.name}</td>
                  <td className="py-3 px-4 text-[#6B5F7E]">{item.supplierName || '—'}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{formatPKR(item.purchasePrice)}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{formatPKR(item.sellingPrice)}</td>
                  <td className={`py-3 px-4 text-right tabular-nums font-semibold ${item.quantity <= item.alertThreshold ? 'text-[#9F1239] dark:text-[#FB7185]' : ''}`}>
                    {item.quantity}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-end gap-1">
                      <button type="button" onClick={() => void adjustQty(item, -1)} className="px-2 py-0.5 border border-[#DDD4E8] dark:border-[#342648] rounded">-</button>
                      <button type="button" onClick={() => void adjustQty(item, 1)} className="px-2 py-0.5 border border-[#DDD4E8] dark:border-[#342648] rounded">+</button>
                      <button type="button" onClick={() => void removeItem(item)} className="p-1 text-[#9F1239]"><Trash2 className="w-3.5 h-3.5" /></button>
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
