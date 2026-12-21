import React, { useState } from 'react';
import { deleteDoc, doc, increment, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Plus, Trash2, X } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../../firebase';
import { useApp } from '../../context/AppContext';
import type { AttendanceStatus, Salon, StaffMember } from '../../types';
import { formatPKR, generateId, todayIsoDate } from '../../utils/format';

interface StaffViewProps {
  salon: Salon;
  staff: StaffMember[];
  onRefresh: () => Promise<void>;
}

export function StaffView({ salon, staff, onRefresh }: StaffViewProps) {
  const { t } = useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState('Makeup Artist');
  const [mobile, setMobile] = useState('');
  const [salary, setSalary] = useState(25000);
  const [commissionRate, setCommissionRate] = useState(10);
  const [assignedServices, setAssignedServices] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const id = generateId('stf');
      await setDoc(doc(db, 'salons', salon.id, 'staff', id), {
        salonId: salon.id,
        name: name.trim(),
        role: role.trim(),
        mobile: mobile.trim(),
        salary: Number(salary) || 0,
        commissionRate: Math.min(100, Math.max(0, Number(commissionRate) || 0)),
        assignedServices: assignedServices.trim(),
        isActive: true,
        totalSales: 0,
        presentDays: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setModalOpen(false);
      setName('');
      setMobile('');
      setAssignedServices('');
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `salons/${salon.id}/staff`);
    }
  };

  const markAttendance = async (member: StaffMember, status: AttendanceStatus) => {
    try {
      const date = todayIsoDate();
      const attId = `${member.id}_${date}`;
      await setDoc(doc(db, 'salons', salon.id, 'attendance', attId), {
        salonId: salon.id,
        staffId: member.id,
        staffName: member.name,
        date,
        status,
        createdAt: serverTimestamp(),
      });
      if (status === 'present') {
        await updateDoc(doc(db, 'salons', salon.id, 'staff', member.id), {
          presentDays: increment(1),
          updatedAt: serverTimestamp(),
        });
      }
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `salons/${salon.id}/attendance`);
    }
  };

  const removeStaff = async (member: StaffMember) => {
    if (!window.confirm(`Remove staff member "${member.name}"?`)) return;
    try {
      await deleteDoc(doc(db, 'salons', salon.id, 'staff', member.id));
      await onRefresh();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `salons/${salon.id}/staff/${member.id}`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-semibold">{t.staff}</h2>
          <p className="text-xs text-[#6B5F7E]">Salaries, daily attendance, commissions, and performance.</p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#3B1D5E] text-white rounded-lg"
        >
          <Plus className="w-4 h-4" />
          Add Employee
        </button>
      </div>

      <div className="bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[#E6DFEE] dark:border-[#2E2240] text-[#6B5F7E]">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-4">Mobile</th>
                <th className="py-3 px-4 text-right">Salary</th>
                <th className="py-3 px-4 text-right">Commission</th>
                <th className="py-3 px-4 text-right">Sales Generated</th>
                <th className="py-3 px-4 text-right">Earned Comm.</th>
                <th className="py-3 px-4 text-right">Present</th>
                <th className="py-3 px-4 text-right">Today Attendance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EAF7] dark:divide-[#261B36]">
              {staff.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#6B5F7E]">
                    No employees added yet.
                  </td>
                </tr>
              ) : (
                staff.map((m) => {
                  const earned = ((m.totalSales || 0) * m.commissionRate) / 100;
                  return (
                    <tr key={m.id}>
                      <td className="py-3 px-4">
                        <div className="font-medium">{m.name}</div>
                        <div className="text-[11px] text-[#6B5F7E]">{m.role}</div>
                      </td>
                      <td className="py-3 px-4 tabular-nums">{m.mobile}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{formatPKR(m.salary)}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{m.commissionRate}%</td>
                      <td className="py-3 px-4 text-right tabular-nums">{formatPKR(m.totalSales || 0)}</td>
                      <td className="py-3 px-4 text-right tabular-nums font-medium text-[#3B1D5E] dark:text-[#D4AF56]">
                        {formatPKR(earned)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">{m.presentDays || 0}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <button type="button" onClick={() => void markAttendance(m, 'present')} className="px-2 py-1 text-[10px] bg-[#166534] text-white rounded">P</button>
                          <button type="button" onClick={() => void markAttendance(m, 'absent')} className="px-2 py-1 text-[10px] bg-[#9F1239] text-white rounded">A</button>
                          <button type="button" onClick={() => void markAttendance(m, 'leave')} className="px-2 py-1 text-[10px] bg-[#B45309] text-white rounded">L</button>
                          <button type="button" onClick={() => void removeStaff(m)} className="p-1 text-[#9F1239]"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#191224] border border-[#E6DFEE] dark:border-[#2E2240] rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display-serif text-2xl font-bold">Add Staff Member</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X className="w-4 h-4" /></button>
            </div>
            <form onSubmit={handleAdd} className="space-y-3 text-xs">
              <input required placeholder="Full Name" value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
              <input required placeholder="Role (e.g. Senior Beautician)" value={role} onChange={(e) => setRole(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
              <input required placeholder="Mobile Number" value={mobile} onChange={(e) => setMobile(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
              <div className="grid grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-medium">Salary (PKR)</span>
                  <input type="number" min={0} value={salary} onChange={(e) => setSalary(Number(e.target.value))} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
                </label>
                <label className="space-y-1">
                  <span className="font-medium">Commission (%)</span>
                  <input type="number" min={0} max={100} value={commissionRate} onChange={(e) => setCommissionRate(Number(e.target.value))} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
                </label>
              </div>
              <input placeholder="Assigned Services (e.g. Bridal, Facial)" value={assignedServices} onChange={(e) => setAssignedServices(e.target.value)} className="w-full px-3 py-2 bg-transparent border border-[#DDD4E8] dark:border-[#342648] rounded-lg" />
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
