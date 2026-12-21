# SHAHZAD Salon Pro — Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Multi-Tenant Isolation**: Every tenant document lives under `/salons/{salonId}` and carries a matching immutable `salonId`. No user from Salon A may read or write any document under Salon B.
2. **Server-Enforced Super Admin RBAC**: Only verified Super Admins (`ahmad4223455@gmail.com` with `email_verified == true`, or a document in `/superAdmins/{uid}`) may create/delete salons, change subscription plans, modify `expiresAt`, or block/unblock accounts.
3. **Lifetime Access Invariant**: A lifetime account must satisfy `planType == 'LIFETIME'` and `expiresAt == null`. It remains active indefinitely unless `isBlocked == true` or `isActive == false`.
4. **Server-Clock Expiration Enforcement**: Timed plans (`1_MONTH`, `3_MONTHS`, `6_MONTHS`, `1_YEAR`) must satisfy `expiresAt > request.time` inside Firestore Security Rules. Client clocks are never trusted.
5. **Immutable Audit Trail**: `/auditLogs` and `/salons/{salonId}/activityLogs` are append-only (`allow update, delete: if false`).

## 2. The "Dirty Dozen" Attack Payloads
1. Unauthenticated read of `/salons/salon_ak/customers/cust_1` -> **DENIED**
2. Salon A owner reading `/salons/salon_other/bills/bill_1` -> **DENIED**
3. Salon owner self-upgrading `planType` to `"LIFETIME"` and `expiresAt: null` -> **DENIED**
4. Salon owner unblocking self (`isBlocked: false`) -> **DENIED**
5. Expired salon user (`expiresAt < request.time`) creating a bill -> **DENIED**
6. Spoofed unverified token (`email: "ahmad4223455@gmail.com"`, `email_verified: false`) accessing Super Admin list -> **DENIED**
7. Shadow field injection (`isAdmin: true`) on `/salons/{salonId}/services/{id}` -> **DENIED**
8. Oversized ID poisoning (`1.5KB` string as `serviceId`) -> **DENIED**
9. Negative bill total or tampered `salonId` mismatch (`data.salonId != pathSalonId`) -> **DENIED**
10. Deleting or altering `/auditLogs/{logId}` as non-admin or admin -> **DENIED**
11. Unbounded array injection in `bill.items` (`size > 50`) -> **DENIED**
12. Salon owner listing all `/salons` or `/salonEmailIndex` documents -> **DENIED**
