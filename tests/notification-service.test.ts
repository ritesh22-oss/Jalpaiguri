import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { normalizeNotification, isLegacySampleNotification } from '../src/utils/notifications';
import { isNewRegistration } from '../server/notifications';
import fingerprints from '../src/data/legacyNotificationFingerprints.json';

async function fixture() {
  const r: any = { records: new Map(), batches: [], fail: false };
  (globalThis as any).__notificationFixture = r;
  const result = await build({ entryPoints: ['src/services/notificationService.ts'], write: false, bundle: true, format: 'esm', platform: 'node', plugins: [{ name: 'notifications-fixture', setup(builder) {
    builder.onResolve({ filter: /\/lib\/(firestore|firebase)$/ }, args => ({ path: args.path, namespace: 'fixture' }));
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, args => ({ contents: args.path.endsWith('/firebase') ? `
      export const db={}; export const auth={currentUser:{uid:'alice'}}; export const authenticatedFetch=async()=>({ok:true,json:async()=>({created:false})});
    ` : `
      const r=globalThis.__notificationFixture;
      export const collection=(_db,...parts)=>({path:parts.join('/')});
      export const doc=(_db,...parts)=>({path:parts.join('/')});
      export const where=(field,op,value)=>({field,op,value});
      export const limit=n=>({limit:n});
      export const query=(ref,...conditions)=>({...ref,conditions});
      export const orderBy=()=>({}); export const documentId=()=>('__name__'); export const startAfter=item=>({after:item.ref.path}); export const onSnapshot=()=>()=>{};
      export const serverTimestamp=()=>({serverTimestamp:true});
      const check=()=>{if(r.fail) throw new Error('Firestore unavailable');};
      export async function getDocs(ref) {
        check(); let rows=[...r.records].filter(([path,data])=>path.startsWith(ref.path+'/') && !(ref.conditions||[]).some(c=>c.field && data[c.field]!==c.value));
        rows.sort((a,b)=>a[0].localeCompare(b[0])); const after=ref.conditions?.find(c=>c.after)?.after; if(after) rows=rows.filter(([path])=>path.localeCompare(after)>0);
        const cap=ref.conditions?.find(c=>c.limit)?.limit; if(cap) rows=rows.slice(0,cap);
        return {empty:rows.length===0,docs:rows.map(([path,data])=>({ref:{path},data:()=>data}))};
      }
      export async function setDoc(ref,data) {check();r.records.set(ref.path,data);}
      export async function updateDoc(ref,data) {check();r.records.set(ref.path,{...r.records.get(ref.path),...data});}
      export async function deleteDoc(ref) {check();r.records.delete(ref.path);}
      export function writeBatch() {
        const operations=[];
        return {delete:ref=>operations.push(()=>r.records.delete(ref.path)),update:(ref,data)=>operations.push(()=>r.records.set(ref.path,{...r.records.get(ref.path),...data})),commit:async()=>{check();r.batches.push(operations.length);operations.forEach(fn=>fn());}};
      }
    ` }));
  } }] });
  r.service = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`);
  return r;
}
test('document normalization uses real Firestore ID instead of mismatched payload IDs', () => {
  const record = normalizeNotification('actual-doc', { notificationId: 'wrong-payload-id', createdAt: { toDate: () => new Date('2026-12-19T00:00:00Z') } });
  assert.equal(record.notificationId, 'actual-doc');
  assert.equal(record.createdAt, '2026-12-19T00:00:00.000Z');
  for (const record of fingerprints) assert.equal(isLegacySampleNotification(record), true);
  assert.equal(isLegacySampleNotification({ title: 'Real flood alert', message: 'Verified government event', referenceId: 'ALERT-FL-2026-03' }), false);
});
test('registration eligibility is derived from Firebase metadata, never a local flag', () => {
  const now = Date.now();
  const cutoff = new Date(now - 60000).toISOString();
  assert.equal(isNewRegistration({ creationTime: new Date(now - 1000).toISOString(), lastSignInTime: new Date(now - 1000).toISOString() }, now, cutoff), true);
  assert.equal(isNewRegistration({ creationTime: new Date(now - 86400000).toISOString(), lastSignInTime: new Date(now).toISOString() }, now, cutoff), false);
  assert.equal(isNewRegistration({ creationTime: new Date(now - 10000).toISOString(), lastSignInTime: new Date(now).toISOString() }, now, cutoff), true);
  assert.equal(isNewRegistration({}, now, cutoff), false);
  // A new registration remains eligible after an outage or a much later login.
  assert.equal(isNewRegistration({ creationTime: new Date(now - 50000).toISOString() }, now + 86400000, cutoff), true);
});
test('individual delete/read and clear-all operate on durable records in safe batches and reject other users', async () => {
  const r = await fixture();
  const { deleteUserNotification, markNotificationRead, markAllUserNotificationsRead, deleteAllUserNotifications } = r.service;
  r.records.set('users/alice/notifications/one', { read: false });
  r.records.set('users/bob/notifications/private', { read: false });
  await markNotificationRead('alice', 'one');
  assert.equal(r.records.get('users/alice/notifications/one').read, true);
  await deleteUserNotification('alice', 'one');
  // A fresh read uses persisted records, so deletion survives remount/refresh.
  assert.equal(r.records.has('users/alice/notifications/one'), false);
  await assert.rejects(() => deleteUserNotification('bob', 'private'), /own notifications/);
  r.records.set('users/alice/notifications/missing-read', { title: 'Actual legacy event' });
  await markAllUserNotificationsRead('alice');
  assert.equal(r.records.get('users/alice/notifications/missing-read').read, true);
  await deleteUserNotification('alice', 'missing-read');
  r.batches = [];
  for (let i = 0; i < 1001; i++) r.records.set(`users/alice/notifications/${i}`, { read: false });
  await markAllUserNotificationsRead('alice');
  assert.deepEqual(r.batches, [400, 400, 201]);
  assert.equal([...r.records].filter(([path, data]: any) => path.startsWith('users/alice/') && !data.read).length, 0);
  r.batches = [];
  await deleteAllUserNotifications('alice');
  assert.deepEqual(r.batches, [400, 400, 201]);
  assert.deepEqual([...r.records.keys()], ['users/bob/notifications/private']);
  r.fail = true;
  await assert.rejects(() => deleteUserNotification('alice', 'failure'), /Firestore unavailable/);
});
