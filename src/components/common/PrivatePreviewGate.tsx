import { useEffect, useState, type ReactNode } from 'react';
import { CodeXml, LockKeyhole } from 'lucide-react';
import { browserSessionPersistence, GoogleAuthProvider, setPersistence, signInWithPopup, signOut } from 'firebase/auth';
import { auth, firebaseAuthReady } from '../../lib/firebase';
import { productionOrigin } from '../../lib/previewEnvironment';
import { previewRequest } from '../../lib/previewRequest';
import { DeveloperCentre } from './DeveloperCentre';

async function clearBrowserSession() {
  await signOut(auth);
  sessionStorage.clear();
  for (const key of Object.keys(localStorage)) {
    if (/^(myjpg_|jpg_)/.test(key)) localStorage.removeItem(key);
  }
}

export function PrivatePreviewGate({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<'checking' | 'locked' | 'active'>('checking');
  const [issue, setIssue] = useState('');
  const [centre, setCentre] = useState(false);
  const [busy, setBusy] = useState(false);
  const [isBengali, setIsBengali] = useState(() => /^bn\b/i.test(navigator.language));

  useEffect(() => {
    let mounted = true;
    async function validate() {
      try {
        await firebaseAuthReady;
        if (!auth.currentUser) throw new Error('Sign-in required');
        await previewRequest('/session', { signal: AbortSignal.timeout(8000) });
        if (mounted) setStatus('active');
      } catch {
        if (mounted) { setStatus('locked'); setCentre(false); }
      }
    }
    void validate();
    const timer = window.setInterval(validate, 60_000);
    window.addEventListener('focus', validate);
    return () => { mounted = false; window.clearInterval(timer); window.removeEventListener('focus', validate); };
  }, []);

  async function login() {
    setBusy(true);
    setIssue('');
    try {
      await firebaseAuthReady;
      await setPersistence(auth, browserSessionPersistence);
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const { user } = await signInWithPopup(auth, provider);
      await previewRequest('/session', { method: 'POST', headers: { Authorization: `Bearer ${await user.getIdToken()}` } });
      setStatus('active');
    } catch (error) {
      await signOut(auth).catch(() => {});
      setStatus('locked');
      setIssue([401, 403].includes((error as { status?: number }).status ?? 0)
        ? (isBengali ? 'প্রবেশাধিকার সীমিত' : 'Access Restricted')
        : (isBengali ? 'ডেভেলপার সাইন-ইন সম্পন্ন হয়নি। আবার চেষ্টা করুন।' : 'Developer sign-in could not be completed. Try again.'));
    } finally { setBusy(false); }
  }

  async function exit() {
    setBusy(true);
    try {
      await previewRequest('/logout', { method: 'POST' });
      setStatus('locked');
      setCentre(false);
      await clearBrowserSession();
      location.replace(productionOrigin);
    } catch {
      setIssue('The private session could not be closed on the server. Retry before leaving.');
    } finally { setBusy(false); }
  }

  if (status === 'active') return <>
    <div className="fixed right-2 top-[max(0.4rem,env(safe-area-inset-top))] z-[100] flex items-center gap-2">
      <button type="button" onClick={() => setCentre(value => !value)} aria-expanded={centre}
        className="min-h-9 rounded-full bg-indigo-950 px-3 text-xs font-bold text-white shadow-lg">
        {centre ? 'Close Developer Centre' : 'Developer Preview'}
      </button>
    </div>
    {children}
    {centre && <DeveloperCentre onExit={exit} onPreview={() => setCentre(false)} busy={busy} issue={issue} />}
  </>;

  return <main className="grid min-h-[100dvh] place-items-center bg-slate-950 p-5 text-white">
    <section className="w-full max-w-sm space-y-4 rounded-3xl border border-violet-400/25 bg-gradient-to-br from-violet-950 to-slate-900 p-6 shadow-xl">
      <div className="flex items-center gap-2 text-violet-200"><CodeXml size={23}/><LockKeyhole size={15}/></div>
      <h1 className="text-2xl font-bold">{isBengali ? 'ডেভেলপার প্রবেশাধিকার' : 'MYJPG Developer Access'}</h1>
      <p className="text-sm text-violet-100">{isBengali ? 'শুধু অনুমোদিত ব্যক্তিদের জন্য' : 'Authorized personnel only'}</p>
      <button type="button" disabled={busy || status === 'checking'} onClick={() => void login()}
        className="min-h-12 w-full rounded-xl bg-white px-4 font-bold text-indigo-950 disabled:opacity-60">
        {busy || status === 'checking' ? 'Checking…' : isBengali ? 'Google দিয়ে সাইন ইন করুন' : 'Sign in with Google'}
      </button>
      {issue && <p role="alert" className="rounded-xl bg-black/30 p-3 text-sm">{issue}</p>}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <a href={productionOrigin} className="underline">{isBengali ? 'সাধারণ MYJPG-এ ফিরুন' : 'Return to regular MYJPG'}</a>
        <button type="button" onClick={() => setIsBengali(value => !value)}>{isBengali ? 'English' : 'বাংলা'}</button>
      </div>
    </section>
  </main>;
}
