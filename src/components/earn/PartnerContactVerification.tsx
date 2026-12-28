import { useEffect, useRef, useState } from 'react';
import { linkWithCredential, PhoneAuthProvider, RecaptchaVerifier, sendEmailVerification, type User } from 'firebase/auth';
import { auth } from '../../lib/firebase';
import { authRequest, normalizeIndianPhone } from '../../lib/phoneAuth';

export function PartnerContactVerification({ user, mode, onChange }: { user: User | null; mode: 'phone' | 'email'; onChange: () => void }) {
  const [number, setNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [sent, setSent] = useState<{ id: string; at: number }>();
  const attempts = useRef(0);
  const verifier = useRef<RecaptchaVerifier | null>(null);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => { window.clearInterval(timer); verifier.current?.clear(); };
  }, []);

  const run = async (action: () => Promise<void>) => {
    setMessage('');
    setBusy(true);
    try { await action(); } catch (error) {
      const code = (error as { code?: string }).code;
      setMessage(code === 'auth/invalid-verification-code' ? 'The OTP is incorrect.' :
        code === 'auth/credential-already-in-use' ? 'This phone number is linked to another account.' :
        'Verification could not be completed. Check your details and retry.');
    } finally { setBusy(false); }
  };
  const countdown = sent ? Math.max(0, Math.ceil((sent.at + 60_000 - now) / 1000)) : 0;
  const refresh = async () => {
    await user!.reload();
    await user!.getIdToken(true);
    onChange();
  };

  if (!user) return <p>Sign in or return to your account to continue.</p>;
  if (mode === 'email') return <div className="space-y-3">
    <p>{user.emailVerified ? 'Email verified' : user.email || 'Link an email using your MYJPG account settings.'}</p>
    {user.email && !user.emailVerified && <div className="flex flex-wrap gap-2">
      <button type="button" disabled={busy} onClick={() => void run(async () => {
        await sendEmailVerification(user); setMessage('A verification link was sent to your email.');
      })} className="rounded-lg bg-sky-700 p-2">Send verification link</button>
      <button type="button" disabled={busy} onClick={() => void run(refresh)} className="rounded-lg bg-white/10 p-2">Check verification</button>
    </div>}
    {message && <p role="status">{message}</p>}
  </div>;

  return <div className="space-y-3">
    <p>{user.phoneNumber ? 'Mobile number verified' : 'Verify an Indian mobile number using Firebase Phone Authentication.'}</p>
    {!user.phoneNumber && <>
      <label className="block">Mobile number<input className="block min-h-11 w-full rounded-lg bg-white/10 px-2" type="tel" value={number} maxLength={16} onChange={e => setNumber(e.target.value)}/></label>
      <div id="myjpg-partner-captcha"/>
      <button type="button" className="min-h-11 rounded-lg bg-sky-700 px-3" disabled={busy || countdown > 0} onClick={() => void run(async () => {
        const phone = normalizeIndianPhone(number);
        await authRequest('attempt', { phone });
        verifier.current?.clear();
        verifier.current = new RecaptchaVerifier(auth, 'myjpg-partner-captcha', { size: 'invisible' });
        const id = await new PhoneAuthProvider(auth).verifyPhoneNumber(phone, verifier.current);
        attempts.current = 0;
        setSent({ id, at: Date.now() });
        setOtp('');
        setMessage('OTP sent. It expires in five minutes.');
      })}>{countdown ? `Resend in ${countdown}s` : sent ? 'Resend OTP' : 'Send OTP'}</button>
      {sent && <div className="flex flex-wrap gap-2">
        <input value={otp} aria-label="One-time password" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
          className="min-h-11 w-40 rounded-lg bg-white/10 px-2" onChange={event => setOtp(event.target.value.replace(/\D/g, ''))}/>
        <button type="button" className="min-h-11 rounded-lg bg-sky-700 px-3" disabled={busy || otp.length !== 6} onClick={() => {
          if (Date.now() - sent.at > 300_000 || attempts.current >= 5) { setMessage('This code expired or reached the attempt limit. Request a new code.'); return; }
          attempts.current++;
          void run(async () => {
            await linkWithCredential(user, PhoneAuthProvider.credential(sent.id, otp));
            setOtp('');
            await refresh();
          });
        }}>Verify OTP</button>
      </div>}
    </>}
    {message && <p role="status">{message}</p>}
  </div>;
}
