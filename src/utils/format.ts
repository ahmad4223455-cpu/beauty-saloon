import { Timestamp } from 'firebase/firestore';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { Bill, PlanType, Salon, SalonAccessState } from '../types';

export function formatPKR(amount: number): string {
  const value = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `Rs ${value.toLocaleString('en-PK')}`;
}

export function todayIsoDate(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function currentMonthPrefix(): string {
  return todayIsoDate().slice(0, 7);
}

export function emailToIndexKey(email: string): string {
  return email
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .slice(0, 120);
}

export function slugifySalonId(name: string): string {
  const clean = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  const suffix = Math.random().toString(36).slice(2, 7);
  return `salon_${clean || 'tenant'}_${suffix}`;
}

export function generateId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function computeExpiresAt(planType: PlanType, baseDate?: Date): Timestamp | null {
  if (planType === 'LIFETIME') return null;
  const date = baseDate ? new Date(baseDate.getTime()) : new Date();
  const monthsMap: Record<Exclude<PlanType, 'LIFETIME'>, number> = {
    '1_MONTH': 1,
    '3_MONTHS': 3,
    '6_MONTHS': 6,
    '1_YEAR': 12,
  };
  date.setMonth(date.getMonth() + monthsMap[planType]);
  return Timestamp.fromDate(date);
}

export function getSalonAccessState(salon: Salon): SalonAccessState {
  if (salon.isBlocked) return { allowed: false, reason: 'blocked' };
  if (!salon.isActive) return { allowed: false, reason: 'inactive' };
  if (salon.planType === 'LIFETIME' && salon.expiresAt === null) {
    return { allowed: true, isLifetime: true, daysRemaining: null };
  }
  if (!salon.expiresAt) {
    return { allowed: false, reason: 'expired' };
  }
  const expiresMs = salon.expiresAt.toDate().getTime();
  const diffMs = expiresMs - Date.now();
  if (diffMs <= 0) {
    return { allowed: false, reason: 'expired' };
  }
  return {
    allowed: true,
    isLifetime: false,
    daysRemaining: Math.ceil(diffMs / (1000 * 60 * 60 * 24)),
  };
}

export function formatFirestoreDate(ts: Timestamp | null | undefined): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Never (Lifetime)';
  return ts.toDate().toLocaleDateString('en-PK', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function buildWhatsAppBillText(salon: Salon, bill: Bill): string {
  const lines = [
    `*${salon.name}*`,
    salon.address ? salon.address : '',
    salon.phone ? `Phone: ${salon.phone}` : '',
    `----------------------------`,
    `Invoice: ${bill.invoiceNumber}`,
    `Date: ${bill.billDate}`,
    `Customer: ${bill.customerName}`,
    `----------------------------`,
    ...bill.items.map(
      (i) => `${i.name} x${i.quantity}: ${formatPKR(i.lineTotal)}`,
    ),
    `----------------------------`,
    `Subtotal: ${formatPKR(bill.subtotal)}`,
    bill.discount > 0 ? `Discount: -${formatPKR(bill.discount)}` : '',
    `*Total: ${formatPKR(bill.total)}*`,
    `Paid (${bill.paymentMethod}): ${formatPKR(bill.paidAmount + bill.advanceAmount)}`,
    bill.remainingBalance > 0 ? `Remaining Balance: ${formatPKR(bill.remainingBalance)}` : 'Status: Paid in Full',
    ``,
    `Thank you for visiting ${salon.name}!`,
    `Powered by SHAHZAD Salon Pro`,
  ].filter(Boolean);
  return lines.join('\n');
}

export function generateBillPdf(salon: Salon, bill: Bill): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  doc.setFillColor(59, 29, 94);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 96, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(22);
  doc.text(salon.name, 40, 44);
  doc.setFontSize(10);
  doc.setTextColor(212, 175, 86);
  doc.text(
    [salon.address, salon.phone ? `Tel: ${salon.phone}` : ''].filter(Boolean).join('  |  ') ||
      'SHAHZAD Salon Pro Invoice',
    40,
    66,
  );

  doc.setTextColor(30, 20, 45);
  doc.setFontSize(12);
  doc.text(`Invoice #: ${bill.invoiceNumber}`, 40, 126);
  doc.text(`Date: ${bill.billDate}`, 40, 144);
  doc.text(`Customer: ${bill.customerName}`, 320, 126);
  if (bill.customerMobile) {
    doc.text(`Mobile: ${bill.customerMobile}`, 320, 144);
  }
  if (bill.staffName) {
    doc.text(`Stylist: ${bill.staffName}`, 320, 162);
  }

  autoTable(doc, {
    startY: 185,
    head: [['Service', 'Qty', 'Price (PKR)', 'Discount', 'Line Total']],
    body: bill.items.map((item) => [
      item.name,
      String(item.quantity),
      formatPKR(item.unitPrice),
      formatPKR(item.discount),
      formatPKR(item.lineTotal),
    ]),
    headStyles: { fillColor: [59, 29, 94], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [248, 245, 252] },
    margin: { left: 40, right: 40 },
  });

  const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 300;
  const rx = 350;
  doc.setFontSize(11);
  doc.text(`Subtotal:`, rx, finalY + 30);
  doc.text(formatPKR(bill.subtotal), 550, finalY + 30, { align: 'right' });
  doc.text(`Discount:`, rx, finalY + 48);
  doc.text(`-${formatPKR(bill.discount)}`, 550, finalY + 48, { align: 'right' });

  doc.setFontSize(13);
  doc.setTextColor(59, 29, 94);
  doc.text(`Total:`, rx, finalY + 72);
  doc.text(formatPKR(bill.total), 550, finalY + 72, { align: 'right' });

  doc.setFontSize(10);
  doc.setTextColor(60, 60, 60);
  doc.text(`Advance Paid:`, rx, finalY + 94);
  doc.text(formatPKR(bill.advanceAmount), 550, finalY + 94, { align: 'right' });
  doc.text(`Paid (${bill.paymentMethod}):`, rx, finalY + 110);
  doc.text(formatPKR(bill.paidAmount), 550, finalY + 110, { align: 'right' });
  doc.text(`Remaining Balance:`, rx, finalY + 128);
  doc.text(formatPKR(bill.remainingBalance), 550, finalY + 128, { align: 'right' });

  doc.setFontSize(9);
  doc.setTextColor(120, 110, 130);
  doc.text(`Thank you for choosing ${salon.name}. Generated by SHAHZAD Salon Pro.`, 40, finalY + 168);

  doc.save(`${bill.invoiceNumber}.pdf`);
}

export function exportRowsToExcel(sheetName: string, fileName: string, rows: Record<string, string | number>[]): void {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, `${fileName}.xlsx`);
}

export function exportReportPdf(title: string, subtitle: string, headers: string[], rows: (string | number)[][], fileName: string): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFillColor(59, 29, 94);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 72, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(18);
  doc.text(title, 36, 36);
  doc.setFontSize(10);
  doc.setTextColor(212, 175, 86);
  doc.text(subtitle, 36, 54);

  autoTable(doc, {
    startY: 92,
    head: [headers],
    body: rows.map((r) => r.map(String)),
    headStyles: { fillColor: [59, 29, 94] },
    alternateRowStyles: { fillColor: [248, 245, 252] },
    margin: { left: 36, right: 36 },
  });

  doc.save(`${fileName}.pdf`);
}

export function downloadJsonFile(fileName: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${fileName}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
