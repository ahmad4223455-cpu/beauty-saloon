import type { Timestamp } from 'firebase/firestore';

export type PlanType = '1_MONTH' | '3_MONTHS' | '6_MONTHS' | '1_YEAR' | 'LIFETIME';
export type Language = 'en' | 'ur';
export type PaymentMethod = 'Cash' | 'JazzCash' | 'Easypaisa' | 'Bank Transfer';
export type BillStatus = 'paid' | 'partial' | 'pending' | 'refunded';
export type AppointmentStatus = 'pending' | 'confirmed' | 'completed' | 'cancelled';
export type ExpenseCategory = 'Salary' | 'Rent' | 'Electricity' | 'Products' | 'Other';
export type AttendanceStatus = 'present' | 'absent' | 'leave';

export type SalonNavTab =
  | 'dashboard'
  | 'pos'
  | 'services'
  | 'customers'
  | 'appointments'
  | 'staff'
  | 'expenses'
  | 'inventory'
  | 'reports'
  | 'extras'
  | 'settings';

export type AdminNavTab = 'salons' | 'plans' | 'audit' | 'guides';

export interface Salon {
  id: string;
  salonId: string;
  name: string;
  username: string;
  ownerName: string;
  ownerEmail: string;
  ownerUid?: string;
  phone?: string;
  address?: string;
  logoUrl?: string;
  planType: PlanType;
  expiresAt: Timestamp | null;
  isActive: boolean;
  isBlocked: boolean;
  currency: 'PKR';
  language: Language;
  notes?: string;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Service {
  id: string;
  salonId: string;
  name: string;
  nameUr?: string;
  category: string;
  price: number;
  discount: number;
  durationMinutes: number;
  imageUrl?: string;
  isActive: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Customer {
  id: string;
  salonId: string;
  name: string;
  mobile: string;
  address?: string;
  photoUrl?: string;
  notes?: string;
  totalSpent: number;
  pendingBalance: number;
  visitCount: number;
  loyaltyPoints: number;
  membershipTier?: string;
  lastVisitAt?: Timestamp | null;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface BillItem {
  serviceId: string;
  name: string;
  originalPrice: number;
  unitPrice: number;
  quantity: number;
  discount: number;
  lineTotal: number;
}

export interface Bill {
  id: string;
  salonId: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerMobile?: string;
  staffId?: string;
  staffName?: string;
  items: BillItem[];
  subtotal: number;
  discount: number;
  couponCode?: string;
  total: number;
  advanceAmount: number;
  paidAmount: number;
  remainingBalance: number;
  paymentMethod: PaymentMethod;
  status: BillStatus;
  notes?: string;
  billDate: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface Appointment {
  id: string;
  salonId: string;
  customerId?: string;
  customerName: string;
  customerMobile?: string;
  serviceId?: string;
  serviceName: string;
  staffId?: string;
  staffName?: string;
  date: string;
  time: string;
  advanceAmount?: number;
  status: AppointmentStatus;
  notes?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface StaffMember {
  id: string;
  salonId: string;
  name: string;
  role: string;
  mobile: string;
  salary: number;
  commissionRate: number;
  assignedServices?: string;
  isActive: boolean;
  totalSales?: number;
  presentDays?: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface AttendanceRecord {
  id: string;
  salonId: string;
  staffId: string;
  staffName: string;
  date: string;
  status: AttendanceStatus;
  createdAt: Timestamp;
}

export interface Expense {
  id: string;
  salonId: string;
  category: ExpenseCategory;
  title: string;
  amount: number;
  date: string;
  notes?: string;
  createdAt: Timestamp;
}

export interface InventoryItem {
  id: string;
  salonId: string;
  name: string;
  purchasePrice: number;
  sellingPrice: number;
  quantity: number;
  alertThreshold: number;
  supplierName?: string;
  supplierPhone?: string;
  lastPurchasedAt?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface BridalPackage {
  id: string;
  salonId: string;
  name: string;
  description?: string;
  services: string;
  originalPrice: number;
  packagePrice: number;
  isActive: boolean;
  createdAt: Timestamp;
}

export interface Coupon {
  id: string;
  salonId: string;
  code: string;
  discountType: 'percent' | 'fixed';
  value: number;
  isActive: boolean;
  createdAt: Timestamp;
}

export interface ActivityLog {
  id: string;
  salonId?: string;
  actorEmail: string;
  action: string;
  details: string;
  createdAt: Timestamp;
}

export type SalonAccessState =
  | { allowed: true; isLifetime: boolean; daysRemaining: number | null }
  | { allowed: false; reason: 'expired' | 'blocked' | 'inactive' };
