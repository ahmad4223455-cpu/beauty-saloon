import React, { useMemo, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Calendar, Plus, Trash2, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { useApp } from '../../context/AppContext';
import type { Appointment, AppointmentStatus, Customer, Salon, Service, StaffMember } from '../../types';
import { formatPKR, generateId, todayIsoDate } from '../../utils/format';

interface AppointmentsViewProps {
  salon: Salon;
  appointments: Appointment[];
  customers: Customer[];
  services: Service[];
  staff: StaffMember[];
  onRefresh: () => Promise<void>;
}

export function AppointmentsView({
  salon,
  appointments,
  customers,
  services,
  staff,
  onRefresh,
}: AppointmentsViewProps) {
  const { t } = useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [dateFilter, setDateFilter] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerMobile, setCustomerMobile] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [staffId, setStaffId] = useState('');
  const [date, setDate] = useState(todayIsoDate());
  const [time, setTime] = useState('14:00');
  const [advanceAmount, setAdvanceAmount] = useState(0);
  const [notes, setNotes] = useState('');

  const today = todayIsoDate();
  const upcoming = useMemo(
    () =>
      appointments.filter(
        (a) => a.date >= today && (a.status === 'pending' || a.status === 'confirmed'),
      ),
    [appointments, today],
  );

  const visible = useMemo(() => {
    if (!dateFilter) return appointments;
    return appointments.filter((a) => a.date === dateFilter);
  }, [appointments, dateFilter]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const id = generateId('appt');
      const st = staff.find((s) => s.id === staffId);
      const cust = customers.find((c) => c.name.toLowerCase() === customerName.trim().toLowerCase());
      await setDoc(doc(db, 'salons', salon.id, 'appointments', id), {
        salonId: salon.id,
        customerId: cust?.id || '',
        customerName: customerName.trim(),
        customerMobile: customerMobile.trim(),
        serviceId: services.find((s) => s.name === serviceName)?.id || '',
        serviceName: serviceName.trim(),
        staffId: st?.id || '',
        staffName: st?.name || '',
        date,
        time,
        advanceAmount: Number(advanceAmount) || 0,
        status: 'confirmed',
        notes: notes.trim(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setModalOpen(false);
      setCustomerName('');
      setCustomerMobile('');
      setServiceName('');
      setAdvanceAmount(0);
      setNotes('');
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `salons/${salon.id}/appointments`);
    }
  };

  const setStatus = async (appt: Appointment, status: AppointmentStatus) => {
    try {
      await updateDoc(doc(db, 'salons', salon.id, 'appointments', appt.id), {
        status,
        updatedAt: serverTimestamp(),
      });
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `salons/${salon.id}/appointments/${appt.id}`);
    }
  };

  const removeAppt = async (appt: Appointment) => {
    if (!window.confirm(`Cancel & delete appointment for ${appt.customerName}?`)) return;
    try {
      await deleteDoc(doc(db, 'salons', salon.id, 'appointments', appt.id));
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `salons/${salon.id}/appointments/${appt.id}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Upcoming Reminder Strip */}
      {upcoming.length > 0 && (
        <div className="bg-[#FBF5E4] dark:bg-[#241C0F] border border-[#EAD59B] dark:border-[#5C461B] rounded-xl p-4 text-xs">
          <div className="flex items-center gap-2 font-semibold text-[#5E440C] dark:text-[#F0D388] mb-1">
            <Calendar className="w-4 h-4" />
            Upcoming Reminders ({upcoming.length})
          </div>
          <p className="text-[#7D5E18] dark:text-[#D9C07C]">
            Next: <strong>{upcoming[0].customerName}</strong> — {upcoming[0].serviceName} on {upcoming[0].date} at {upcoming[0].time}
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-lg"
          />
          {dateFilter && (
            <button type="button" onClick={() => setDateFilter('')} className="text-xs text-[#6B5F7E] hover:underline">
              Clear
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#3B1D5E] text-white rounded-lg"
        >
          <Plus className="w-4 h-4" />
          New Appointment
        </button>
      </div>

      <div className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E6DFEE] dark:border-[#2E2240] text-[#6B5F7E]">
                <th className="py-3 px-4">Date & Time</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Service</th>
                <th className="py-3 px-4">Staff</th>
                <th className="py-3 px-4 text-right">Advance</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EAF7] dark:divide-[#261B36]">
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#6B5F7E]">
                    No appointments scheduled.
                  </td>
                </tr>
              ) : (
                visible.map((appt) => (
                  <tr key={appt.id}>
                    <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                      <div className="font-medium">{appt.date}</div>
                      <div className="text-[11px] text-[#6B5F7E]">{appt.time}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium">{appt.customerName}</div>
                      <div className="text-[11px] text-[#6B5F7E]">{appt.customerMobile}</div>
                    </td>
                    <td className="py-3 px-4">{appt.serviceName}</td>
                    <td className="py-3 px-4">{appt.staffName || 'Unassigned'}</td>
                    <td className="py-3 px-4 text-right tabular-nums">{formatPKR(appt.advanceAmount || 0)}</td>
                    <td className="py-3 px-4">
                      <select
                        value={appt.status}
                        onChange={(e) => void setStatus(appt, e.target.value as AppointmentStatus)}
                        className="px-2 py-1 text-[11px] bg-white dark:bg-[#191224] border border-[#DDD4E8] dark:border-[#342648] rounded"
                      >
                        <option value="pending">Pending</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => void removeAppt(appt)}
                        className="p-1.5 text-[#9F1239] hover:bg-[#FDF2F4] dark:hover:bg-[#2A1219] rounded"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display-serif text-2xl font-bold">Book Appointment</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3 text-xs">
              <input required placeholder="Customer Name" list="appt-cust-list" value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
              <datalist id="appt-cust-list">
                {customers.map((c) => <option key={c.id} value={c.name} />)}
              </datalist>
              <input placeholder="Mobile Number" value={customerMobile} onChange={(e) => setCustomerMobile(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
              <input required placeholder="Service (e.g. Bridal Makeup)" list="appt-svc-list" value={serviceName} onChange={(e) => setServiceName(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
              <datalist id="appt-svc-list">
                {services.map((s) => <option key={s.id} value={s.name} />)}
              </datalist>
              <select value={staffId} onChange={(e) => setStaffId(e.target.value)} className="w-full px-3 py-2 bg-white dark:bg-[#191224] border border-[#DDD4E8] dark:border-[#342648] rounded-lg">
                <option value="">Assign Staff (optional)</option>
                {staff.map((st) => <option key={st.id} value={st.id}>{st.name}</option>)}
              </select>
              <div className="grid grid-cols-2 gap-3">
                <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className="px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
                <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} className="px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
              </div>
              <input type="number" min={0} placeholder="Advance Booking Amount (PKR)" value={advanceAmount} onChange={(e) => setAdvanceAmount(Number(e.target.value))} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
              <textarea rows={2} placeholder="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setModalOpen(false)} className="px-4 py-2 border border-[#DDD4E8] dark:border-[#342648] rounded-lg">{t.cancel}</button>
                <button type="submit" className="px-4 py-2 bg-[#3B1D5E] text-white rounded-lg font-medium">{t.save}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
