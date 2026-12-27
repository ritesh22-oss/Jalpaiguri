import React, { useEffect, useState } from 'react';
import { locationDirectory } from '../../data/locationDirectory';
import { db } from '../../lib/firebase';
import { collection, doc, limit, onSnapshot, query, serverTimestamp, updateDoc, where } from '../../lib/firestore';

type Correction = {
  id: string;
  placeName: string;
  topic: string;
  correction: string;
  evidence: string;
};

export function AdminPlaceCorrections({ moderatorUid }: { moderatorUid: string }) {
  const [rows, setRows] = useState<Correction[]>([]);
  const [feedback, setFeedback] = useState('');
  const [pending, setPending] = useState<string | null>(null);
  useEffect(() => onSnapshot(query(collection(db, 'placeCorrections'), where('status', '==', 'pending'), limit(50)),
    snapshot => setRows(snapshot.docs.map(row => ({ ...row.data(), id: row.id }) as Correction)),
    () => setFeedback('Correction queue is unavailable.')), []);
  const review = async (item: Correction, decision: 'accepted' | 'dismissed') => {
    setPending(item.id);
    try {
      await updateDoc(doc(db, 'placeCorrections', item.id), {
        status: decision, moderatorUid, reviewedAt: serverTimestamp(),
      });
      setFeedback(decision === 'accepted' ? 'Accepted for a verified directory update.' : 'Correction dismissed.');
    } catch {
      setFeedback('Could not save the review decision.');
    } finally {
      setPending(null);
    }
  };

  return <section className="space-y-2 rounded-xl border p-4">
    <h2 className="font-bold">Place and location directory corrections</h2>
    <details className="rounded-lg border p-3">
      <summary className="cursor-pointer font-semibold">Directory seed v{locationDirectory.version} · {locationDirectory.statusCounts.review_required} names awaiting verification</summary>
      <ul className="mt-2 grid gap-2">
        {locationDirectory.locations.filter(entry => entry.verificationStatus === 'review_required').map(entry => (
          <li key={entry.id} className="rounded-lg border p-2 text-sm">
            <strong>{entry.displayName}</strong> · {entry.scope === 'sadar_fringe_or_block' ? 'Sadar' : 'Town and vicinity'}
            <p>{entry.note}</p>
            {entry.searchVariants.length > 0 && <p>Search variants · {entry.searchVariants.join(' / ')}</p>}
            <p>Ward evidence · {entry.wardEvidence || 'Awaiting verification'}</p>
            <p>Last verified · Pending</p>
            {entry.sourceIds.map(id => {
              const source = locationDirectory.sources[id as keyof typeof locationDirectory.sources];
              return source?.url ? <a className="mr-2 underline" key={id} href={source.url} target="_blank" rel="noreferrer">{id}</a> : <span className="mr-2" key={id}>{id}</span>;
            })}
          </li>
        ))}
      </ul>
    </details>
    {!rows.length && <p className="text-sm">No pending corrections.</p>}
    {rows.map(item => <article key={item.id} className="space-y-1 rounded-lg border p-3">
      <h3 className="font-semibold">{item.placeName} · {item.topic}</h3>
      <p className="whitespace-pre-wrap text-sm">{item.correction}</p>
      {/^https?:\/\//i.test(item.evidence) && <a href={item.evidence} target="_blank" rel="noreferrer" className="text-sm underline">Open evidence ↗</a>}
      <div className="flex gap-2">
        <button disabled={pending !== null} onClick={() => void review(item, 'accepted')} className="min-h-10 rounded bg-blue-700 px-3 text-white">Accept</button>
        <button disabled={pending !== null} onClick={() => void review(item, 'dismissed')} className="min-h-10 rounded border px-3">Dismiss</button>
      </div>
    </article>)}
    <p role="status" className="text-sm">{feedback}</p>
  </section>;
}
