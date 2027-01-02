import { useEffect, useState } from 'react';
import { collection, deleteDoc, doc, onSnapshot, setDoc } from '../lib/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../context/AuthContext';
import { BUSINESS_ID } from '../types/marketplace';

const guestKey = 'myjpg_marketplace_saved_ids_v2';
const emptyIds: string[] = [];

function guestIds(): string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(guestKey) || '[]');
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string' && BUSINESS_ID.test(id)).slice(0, 100) : [];
  } catch { return []; }
}

/** Saved merchants are private to the signed-in user; guests retain a local list. */
export function useTrustedShops() {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser && !firebaseUser.isAnonymous ? firebaseUser.uid : null;
  const scope = uid || 'guest';
  const [state, setState] = useState<{ scope: string; ids: string[]; error: string }>({ scope, ids: uid ? [] : guestIds(), error: '' });
  const ids = state.scope === scope ? state.ids : emptyIds;

  useEffect(() => {
    if (!uid) { setState({ scope: 'guest', ids: guestIds(), error: '' }); return; }
    setState({ scope: uid, ids: [], error: '' });
    return onSnapshot(collection(db, 'users', uid, 'trustedShops'), snapshot => {
      setState({ scope: uid, ids: snapshot.docs.map(item => item.id).filter(id => BUSINESS_ID.test(id)).slice(0, 100), error: '' });
    }, () => setState({ scope: uid, ids: [], error: 'Saved shops are temporarily unavailable.' }));
  }, [uid]);

  const toggle = (id: string) => {
    if (!BUSINESS_ID.test(id)) return;
    if (!uid) {
      const current = guestIds();
      const next = current.includes(id) ? current.filter(value => value !== id) : [id, ...current].slice(0, 100);
      try { localStorage.setItem(guestKey, JSON.stringify(next)); setState({ scope: 'guest', ids: next, error: '' }); }
      catch { setState({ scope: 'guest', ids: current, error: 'Could not save this shop on this device.' }); }
      return;
    }
    const ref = doc(db, 'users', uid, 'trustedShops', id);
    void (ids.includes(id) ? deleteDoc(ref) : setDoc(ref, { id })).catch(() => {
      setState(previous => previous.scope === uid ? { ...previous, error: 'Could not update your saved shops. Try again.' } : previous);
    });
  };
  return { ids, toggle, error: state.scope === scope ? state.error : '' };
}
