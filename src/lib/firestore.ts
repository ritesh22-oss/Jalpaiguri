// Keep reads on the existing project; test writes remain in this tab's memory.
export * from 'firebase/firestore';
import * as firestore from 'firebase/firestore';
import { isDeveloperTestMode, recordSandboxOperation, assertProductionOperation } from './developerTestMode';

export const setDoc: typeof firestore.setDoc = ((ref: firestore.DocumentReference, data: unknown, options?: firestore.SetOptions) => {
  if (isDeveloperTestMode()) { recordSandboxOperation('set', ref.path, data); return Promise.resolve(); }
  return options ? firestore.setDoc(ref, data, options) : firestore.setDoc(ref, data);
}) as typeof firestore.setDoc;
export const updateDoc: typeof firestore.updateDoc = ((ref: firestore.DocumentReference, ...args: unknown[]) => {
  if (isDeveloperTestMode()) { recordSandboxOperation('update', ref.path, args); return Promise.resolve(); }
  return (firestore.updateDoc as Function)(ref, ...args);
}) as typeof firestore.updateDoc;
export const deleteDoc: typeof firestore.deleteDoc = (ref) => {
  if (isDeveloperTestMode()) { recordSandboxOperation('delete', ref.path); return Promise.resolve(); }
  return firestore.deleteDoc(ref);
};
export const addDoc: typeof firestore.addDoc = (async (ref: firestore.CollectionReference, data: unknown) => {
  if (isDeveloperTestMode()) {
    const target = firestore.doc(ref);
    recordSandboxOperation('add', target.path, data);
    return target;
  }
  return firestore.addDoc(ref, data);
}) as typeof firestore.addDoc;
export const runTransaction: typeof firestore.runTransaction = ((...args: Parameters<typeof firestore.runTransaction>) => {
  assertProductionOperation();
  return firestore.runTransaction(...args);
}) as typeof firestore.runTransaction;
export const writeBatch: typeof firestore.writeBatch = (db) => {
  const batch = firestore.writeBatch(db);
  const commit = batch.commit.bind(batch);
  batch.commit = () => { assertProductionOperation(); return commit(); };
  return batch;
};
