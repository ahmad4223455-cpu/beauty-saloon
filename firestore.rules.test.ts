/**
 * SHAHZAD Salon Pro — Firestore Security Rules Test Specification
 * Run with: firebase emulators:exec --only firestore "npx vitest run firestore.rules.test.ts"
 */
export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated read of salon customer', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Cross-salon read (Salon A reading Salon B bill)', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Salon owner self-upgrading planType to LIFETIME', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Salon owner self-unblocking (isBlocked: false)', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Expired salon creating bill (expiresAt < request.time)', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Spoofed Super Admin email with email_verified: false', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Shadow field injection (isAdmin: true) on service create', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Oversized document ID poisoning (>128 chars)', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Negative bill total or mismatched salonId', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Modifying or deleting immutable auditLogs', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Unbounded bill.items array (>50 entries)', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Salon owner listing all salons root collection', expected: 'PERMISSION_DENIED' },
] as const;
