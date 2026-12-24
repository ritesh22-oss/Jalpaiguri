import { FieldValue, type DocumentReference, type DocumentData } from 'firebase-admin/firestore';

/** The event marker survives owner deletion of the inbox record. */
export function createNotificationOnce(ref: DocumentReference, fields: DocumentData) {
  const marker = ref.parent.parent!.collection('_pushHistory').doc(ref.id);
  return ref.firestore.runTransaction(async tx => {
    const [previous, existing] = await tx.getAll(marker, ref);
    if (previous.exists) return false;
    tx.create(marker, {createdAt:FieldValue.serverTimestamp()});
    if (existing.exists) return false;
    tx.create(ref, {notificationId:ref.id, userId:ref.parent.parent!.id, read:false,
      createdAt:FieldValue.serverTimestamp(), ...fields});
    return true;
  });
}
