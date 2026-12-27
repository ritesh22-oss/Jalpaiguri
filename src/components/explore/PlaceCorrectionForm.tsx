import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLocation } from '../../context/LocationContext';
import { db } from '../../lib/firebase';
import { addDoc, collection, serverTimestamp } from '../../lib/firestore';

const topics = ['Address', 'Marker position', 'Category', 'Permanently closed', 'Phone', 'Opening hours', 'Duplicate', 'Missing business'];

export function PlaceCorrectionForm({ place, directory = false, missing = false }: {
  place: { id: string; name: string }; directory?: boolean; missing?: boolean;
}) {
  const allowedTopics = missing ? ['Missing area'] : directory ? ['Area name', 'Alias', 'Locality geometry', 'Ward or source'] : topics;
  const { firebaseUser } = useAuth();
  const { isSimulating } = useLocation();
  const [topic, setTopic] = useState(allowedTopics[0]);
  const [correction, setCorrection] = useState('');
  const [evidence, setEvidence] = useState('');
  const [status, setStatus] = useState('');
  const [submitting, setSubmitting] = useState(false);
  return <details className="mx-4 my-2 rounded-xl border border-slate-300 p-3 dark:border-slate-600">
    <summary className="cursor-pointer text-sm font-semibold">{missing ? 'Report a missing area' : 'Suggest a correction'}</summary>
    {!firebaseUser || isSimulating ? <p className="mt-2 text-sm">
      {isSimulating ? 'Corrections are unavailable in test mode.' : 'Sign in to submit a correction.'}
    </p> : <form className="mt-3 space-y-2" onSubmit={async event => {
      event.preventDefault();
      if (!correction.trim() || submitting) return;
      setSubmitting(true);
      try {
        await addDoc(collection(db, 'placeCorrections'), {
          placeId: place.id, placeName: place.name, reporterUid: firebaseUser.uid,
          topic, correction: correction.trim(), evidence: evidence.trim(), status: 'pending', createdAt: serverTimestamp(),
        });
        setStatus('Submitted for review.');
        setCorrection('');
        setEvidence('');
      } catch {
        setStatus('Could not submit the correction. Try again.');
      } finally {
        setSubmitting(false);
      }
    }}>
      <label className="block text-sm">Correction type
        <select className="block w-full rounded border p-2 dark:bg-slate-800" value={topic} onChange={event => setTopic(event.target.value)}>
          {allowedTopics.map(value => <option key={value}>{value}</option>)}
        </select>
      </label>
      <label className="block text-sm">{missing ? 'Area name and public context' : 'What should change?'}
        <textarea required maxLength={1000} value={correction} onChange={event => setCorrection(event.target.value)}
          className="block w-full rounded border p-2 dark:bg-slate-800" />
      </label>
      {directory && <p className="text-xs">Include public sources and the verification date if known. Keep personal addresses out of directory reports.</p>}
      <label className="block text-sm">Public evidence link (optional)
        <input type="url" maxLength={500} value={evidence} onChange={event => setEvidence(event.target.value)}
          className="block w-full rounded border p-2 dark:bg-slate-800" />
      </label>
      <button disabled={submitting} className="min-h-11 rounded-lg bg-blue-700 px-4 text-sm text-white">Submit for review</button>
      <p role="status" className="text-sm">{status}</p>
    </form>}
  </details>;
}
