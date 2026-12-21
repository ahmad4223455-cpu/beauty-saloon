import * as admin from 'firebase-admin';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';

admin.initializeApp();
const db = admin.firestore();

type PlanType = '1_MONTH' | '3_MONTHS' | '6_MONTHS' | '1_YEAR' | 'LIFETIME';

function computeServerExpiry(planType: PlanType, baseDate?: Date): admin.firestore.Timestamp | null {
  if (planType === 'LIFETIME') return null;
  const date = baseDate ? new Date(baseDate.getTime()) : new Date();
  const months: Record<Exclude<PlanType, 'LIFETIME'>, number> = {
    '1_MONTH': 1,
    '3_MONTHS': 3,
    '6_MONTHS': 6,
    '1_YEAR': 12,
  };
  date.setMonth(date.getMonth() + months[planType]);
  return admin.firestore.Timestamp.fromDate(date);
}

async function assertSuperAdmin(auth: { uid: string; token?: Record<string, unknown> } | undefined) {
  if (!auth || auth.token?.email_verified !== true) {
    throw new HttpsError('unauthenticated', 'Verified authentication required.');
  }
  const email = String(auth.token?.email || '').toLowerCase();
  if (email === 'ahmad4223455@gmail.com') return;
  const adminDoc = await db.collection('superAdmins').doc(auth.uid).get();
  if (!adminDoc.exists) {
    throw new HttpsError('permission-denied', 'Super Admin privilege required.');
  }
}

export const createSalonAccount = onCall(async (request) => {
  await assertSuperAdmin(request.auth);
  const { name, username, ownerName, ownerEmail, password, phone = '', address = '', planType } = request.data as {
    name: string;
    username: string;
    ownerName: string;
    ownerEmail: string;
    password?: string;
    phone?: string;
    address?: string;
    planType: PlanType;
  };

  if (!name || !username || !ownerName || !ownerEmail || !['1_MONTH', '3_MONTHS', '6_MONTHS', '1_YEAR', 'LIFETIME'].includes(planType)) {
    throw new HttpsError('invalid-argument', 'Missing or invalid salon fields.');
  }

  const normalizedEmail = ownerEmail.trim().toLowerCase();
  let ownerUid = '';
  if (password && password.length >= 8) {
    const createdUser = await admin.auth().createUser({
      email: normalizedEmail,
      password,
      displayName: ownerName.trim(),
      emailVerified: true,
    });
    ownerUid = createdUser.uid;
  }

  const salonId = `salon_${username.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Date.now().toString(36)}`;
  const now = admin.firestore.FieldValue.serverTimestamp();
  const expiresAt = computeServerExpiry(planType);

  const batch = db.batch();
  batch.set(db.collection('salons').doc(salonId), {
    salonId,
    name: name.trim(),
    username: username.trim(),
    ownerName: ownerName.trim(),
    ownerEmail: normalizedEmail,
    ownerUid,
    phone: phone.trim(),
    address: address.trim(),
    logoUrl: '',
    planType,
    expiresAt,
    isActive: true,
    isBlocked: false,
    currency: 'PKR',
    language: 'en',
    createdBy: request.auth!.uid,
    createdAt: now,
    updatedAt: now,
  });

  const idxKey = normalizedEmail.replace(/[^a-z0-9]/g, '_');
  batch.set(db.collection('salonEmailIndex').doc(idxKey), {
    email: normalizedEmail,
    salonId,
    salonName: name.trim(),
    role: 'owner',
    updatedAt: now,
  });

  batch.set(db.collection('auditLogs').doc(`audit_${Date.now()}`), {
    salonId,
    actorEmail: String(request.auth!.token.email).toLowerCase(),
    action: 'CREATE_SALON',
    details: `Created ${name.trim()} (${planType})`,
    createdAt: now,
  });

  await batch.commit();
  return { salonId, ownerUid, planType, expiresAt: expiresAt ? expiresAt.toDate().toISOString() : null };
});

export const renewSalonPlan = onCall(async (request) => {
  await assertSuperAdmin(request.auth);
  const { salonId, planType } = request.data as { salonId: string; planType: PlanType };
  const ref = db.collection('salons').doc(salonId);
  const snap = await ref.get();
  if (!snap.exists) throw new HttpsError('not-found', 'Salon not found.');

  const existingExp = snap.data()?.expiresAt?.toDate?.();
  const base = existingExp && existingExp.getTime() > Date.now() ? existingExp : new Date();
  const newExp = computeServerExpiry(planType, base);

  await ref.update({
    planType,
    expiresAt: newExp,
    isActive: true,
    isBlocked: false,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  return { salonId, planType, expiresAt: newExp ? newExp.toDate().toISOString() : null };
});

export const checkExpiringSalons = onSchedule('every 24 hours', async () => {
  const in7Days = admin.firestore.Timestamp.fromMillis(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const now = admin.firestore.Timestamp.now();
  const snap = await db
    .collection('salons')
    .where('planType', '!=', 'LIFETIME')
    .where('expiresAt', '<=', in7Days)
    .get();

  const batch = db.batch();
  snap.docs.forEach((d) => {
    const exp = d.data().expiresAt as admin.firestore.Timestamp | null;
    if (!exp) return;
    const isExpired = exp.toMillis() <= now.toMillis();
    batch.set(db.collection('notifications').doc(`${d.id}_${isExpired ? 'expired' : 'expiring'}`), {
      salonId: d.id,
      salonName: d.data().name,
      type: isExpired ? 'EXPIRED' : 'EXPIRING_SOON',
      expiresAt: exp,
      createdAt: admin.firestore.FieldValue.serverTimestamp(),
    });
  });
  await batch.commit();
});
