import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, ShieldCheck } from 'lucide-react';
import { useNav } from '../../context/NavigationContext';
import { useAuth } from '../../context/AuthContext';
import { isEligiblePartnerAge } from '../../utils/commercePricing';
import { preparePrivatePhoto } from '../../lib/previewPhoto';
import { PartnerContactVerification } from './PartnerContactVerification';
import { commerceFetch } from '../../context/CommerceContext';
import { apiUrl } from '../../lib/apiUrl';
import type { DeliveryVehicleType, PartnerKind, VerificationMethod } from '../../types/commerce';

const STEPS = [
  'Partner category',
  'Personal Info',
  'Mobile Verify',
  'Email Verify',
  'Identity',
  'Vehicle / Skills',
  'Payout Account',
  'Review',
];

export const PartnerRegistrationView: React.FC = () => {
  const { goBack, navigate } = useNav();
  const { user, firebaseUser } = useAuth();
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const [photo, setPhoto] = useState('');
  const [, renderVerification] = useState(0);
  const [experience, setExperience] = useState('');
  const [licence, setLicence] = useState(false);
  const [fullName, setFullName] = useState(user?.name || firebaseUser?.displayName || '');
  const [dob, setDob] = useState('');
  const [locality, setLocality] = useState('');
  const [address, setAddress] = useState('');
  const [identityMethod, setIdentityMethod] = useState<VerificationMethod>('in_person_admin');
  const [kinds, setKinds] = useState<PartnerKind[]>(['delivery']);
  const [vehicleType, setVehicleType] = useState<DeliveryVehicleType>('scooter');
  const [skillsText, setSkillsText] = useState('');
  const [bankLast4, setBankLast4] = useState('');
  const [ifsc, setIfsc] = useState('');

  const nextStep = () => {
    setError(null);
    if (step === 0 && !kinds.length) return setError('Choose at least one partner category.');
    if (step === 1) {
      if (fullName.trim().length < 2) return setError('Enter your full name.');
      if (!isEligiblePartnerAge(dob, 18)) return setError('You must be at least 18 years old.');
      if (!photo) return setError('Upload a recent profile photo.');
      if (!locality.trim() || !address.trim()) return setError('Enter your locality and address.');
    }
    if (step === 2 && !firebaseUser?.phoneNumber) return setError('Verify your mobile number first.');
    if (step === 3 && !firebaseUser?.emailVerified) return setError('Verify your email first.');
    if (step === 4 && identityMethod !== 'in_person_admin') {
      void commerceFetch('/api/earn/identity/start', { method: identityMethod, consent: true })
        .catch(error => setError(error.message));
      return;
    }
    if (step === 5 && kinds.includes('service') && !skillsText.trim()) return setError('Enter at least one service skill.');
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  };

  const handleSubmit = async () => {
    setError(null);
    setSubmitting(true);
    try {
      const token = firebaseUser ? await firebaseUser.getIdToken(true) : '';
      const res = await fetch(apiUrl('/api/earn/apply'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          fullName: fullName.trim(),
          dob,
          locality: locality.trim(),
          address: address.trim(),
          identityMethod,
          profilePhoto: photo,
          experienceYears: Number(experience || 0),
          drivingLicenceProvided: licence,
          kinds,
          vehicleType,
          serviceSkills: skillsText.split(',').map((s) => s.trim()).filter(Boolean),
          bankAccountLast4: bankLast4.replace(/\D/g, '').slice(-4),
          ifsc: ifsc.trim().toUpperCase(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not submit application.');
      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#071525] p-6 text-center text-white">
        <CheckCircle2 className="size-16 text-emerald-400" />
        <h1 className="mt-4 text-2xl font-extrabold">Application Submitted</h1>
        <p className="mt-2 max-w-sm text-sm text-slate-300">
          Your partner application is queued for verification. Delivery & service permissions activate only after authorized MYJPG approval.
        </p>
        <button
          type="button"
          onClick={() => navigate('earn-dashboard')}
          className="mt-6 min-h-12 rounded-xl bg-sky-600 px-6 text-sm font-extrabold text-white"
        >
          Go to MYJPG Earn
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#071525] pb-24 text-white">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-white/10 bg-[#071525]/95 px-4 py-3 backdrop-blur-md">
        <button type="button" onClick={goBack} aria-label="Back" className="grid size-10 place-items-center rounded-xl border border-white/15 bg-white/5">
          <ArrowLeft className="size-5" />
        </button>
        <div>
          <h1 className="text-base font-extrabold">Partner Registration</h1>
          <p className="text-xs text-sky-400">Step {step + 1} of {STEPS.length}: {STEPS[step]}</p>
        </div>
      </header>

      <div className="mx-auto max-w-lg p-4 space-y-5">
        <div className="flex gap-1">
          {STEPS.map((label, idx) => (
            <div key={label} className={`h-1.5 flex-1 rounded-full ${idx <= step ? 'bg-sky-400' : 'bg-white/10'}`} />
          ))}
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#0D2136] p-5 space-y-4">
          {step === 0 && (
            <div className="space-y-2">
              <p className="text-sm">Choose one or both work categories.</p>
              <div className="flex gap-2">
                {(['delivery', 'service'] as const).map((k) => {
                  const active = kinds.includes(k);
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() =>
                        setKinds((prev) => (prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]))
                      }
                      className={`min-h-10 flex-1 rounded-xl border text-xs font-bold capitalize ${
                        active ? 'border-sky-400 bg-sky-600 text-white' : 'border-white/15 bg-[#071525] text-slate-300'
                      }`}
                    >
                      {k === 'delivery' ? 'Delivery Partner' : 'Local Service Partner'}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          {step === 1 && (
            <>
              <label className="block text-sm">Recent profile photo
                <input type="file" accept="image/*" capture="user" className="block w-full min-h-11"
                  onChange={async event => {
                    setPhoto('');
                    const file = event.target.files?.[0];
                    if (file) {
                      try { setPhoto(await preparePrivatePhoto(file)); } catch (error) { setError((error as Error).message); }
                    }
                  }}/>
              </label>
              {photo && <img alt="Selected profile photo" src={photo} className="size-20 rounded-xl object-cover"/>}
              <div>
                <label className="text-xs font-bold text-slate-300">Full Name</label>
                <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-white/15 bg-[#071525] px-3 text-sm" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-300">Date of Birth (18+ required)</label>
                <input type="date" value={dob} onChange={(e) => setDob(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-white/15 bg-[#071525] px-3 text-sm" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-300">Locality</label>
                <input placeholder="e.g. Kadamtala" value={locality} onChange={(e) => setLocality(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-white/15 bg-[#071525] px-3 text-sm" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-300">Address</label>
                <input value={address} onChange={(e) => setAddress(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-white/15 bg-[#071525] px-3 text-sm" />
              </div>
            </>
          )}

          {(step === 2 || step === 3) && <PartnerContactVerification user={firebaseUser} mode={step === 2 ? 'phone' : 'email'}
            onChange={() => renderVerification(value => value + 1)}/>}
          {step === 4 && (
            <div className="space-y-3">
              <p className="text-sm font-bold">Identity Verification Method</p>
              <p className="text-xs text-slate-400">Online identity verification is pending approved provider setup. You can continue with in-person verification.</p>
              {([
                { id: 'in_person_admin', label: 'Request in-person admin verification' },
                { id: 'digilocker', label: 'Continue with DigiLocker (pending provider)' },
                { id: 'aadhaar_authorized', label: 'Authorized Aadhaar verification (pending provider)' },
                { id: 'pan_authorized', label: 'PAN verification (pending provider)' },
              ] as const).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setIdentityMethod(opt.id)}
                  className={`flex min-h-12 w-full items-center gap-3 rounded-xl border px-3.5 text-left text-xs font-bold ${
                    identityMethod === opt.id ? 'border-sky-400 bg-sky-600/20 text-white' : 'border-white/15 bg-[#071525] text-slate-300'
                  }`}
                >
                  <ShieldCheck className="size-4 shrink-0 text-sky-400" />
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {step === 5 && (
            <div className="space-y-4">
              {kinds.includes('delivery') && (
                <div>
                  <label className="text-xs font-bold text-slate-300">Delivery Mode</label>
                  <select
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value as DeliveryVehicleType)}
                    className="mt-1 min-h-11 w-full rounded-xl border border-white/15 bg-[#071525] px-3 text-sm"
                  >
                    <option value="walking">Walking</option>
                    <option value="bicycle">Bicycle</option>
                    <option value="scooter">Scooter</option>
                    <option value="motorcycle">Motorcycle</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              )}
              {kinds.includes('delivery') && ['scooter', 'motorcycle'].includes(vehicleType) &&
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={licence} onChange={e => setLicence(e.target.checked)}/>I can present my driving licence for review</label>}
              {kinds.includes('service') && (
                <div>
                  <label className="text-xs font-bold text-slate-300">Skills (comma separated)</label>
                  <input placeholder="e.g. Electrician, AC Repair" value={skillsText} onChange={(e) => setSkillsText(e.target.value)} className="mt-1 min-h-11 w-full rounded-xl border border-white/15 bg-[#071525] px-3 text-sm" />
                  <label className="mt-2 block text-sm">Years of experience
                    <input type="number" min="0" max="60" value={experience} onChange={e => setExperience(e.target.value)} className="block rounded-lg bg-white/10 px-2 py-2"/>
                  </label>
                </div>
              )}
            </div>
          )}

          {step === 6 && (
            <div className="space-y-3">
              <p className="text-xs text-slate-400">
                Only masked account details are stored here. Full payout onboarding occurs through the verified payout provider.
              </p>
              <div>
                <label className="text-xs font-bold text-slate-300">Bank Account Last 4 Digits</label>
                <input maxLength={4} value={bankLast4} onChange={(e) => setBankLast4(e.target.value)} placeholder="4821" className="mt-1 min-h-11 w-full rounded-xl border border-white/15 bg-[#071525] px-3 text-sm" />
              </div>
              <div>
                <label className="text-xs font-bold text-slate-300">IFSC Code</label>
                <input maxLength={11} value={ifsc} onChange={(e) => setIfsc(e.target.value)} placeholder="SBIN0001234" className="mt-1 min-h-11 w-full rounded-xl border border-white/15 bg-[#071525] px-3 text-sm uppercase" />
              </div>
            </div>
          )}

          {step === 7 && (
            <div className="space-y-2 text-xs text-slate-300">
              <p><span className="text-slate-400">Name:</span> {fullName}</p>
              <p><span className="text-slate-400">Locality:</span> {locality}</p>
              <p><span className="text-slate-400">Role(s):</span> {kinds.join(', ')}</p>
              <p><span className="text-slate-400">Verification:</span> {identityMethod.replace(/_/g, ' ')}</p>
              <p><span className="text-slate-400">Payout:</span> {bankLast4 ? `XXXX ${bankLast4}` : 'Add later'}</p>
            </div>
          )}
        </div>

        {error && (
          <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-950/50 p-3 text-xs font-semibold text-rose-200">
            {error}
          </div>
        )}

        <div className="flex gap-3">
          {step > 0 && (
            <button type="button" onClick={() => setStep((s) => s - 1)} className="min-h-12 flex-1 rounded-xl border border-white/20 bg-white/5 text-sm font-bold">
              Back
            </button>
          )}
          {step < STEPS.length - 1 ? (
            <button type="button" onClick={nextStep} className="min-h-12 flex-1 rounded-xl bg-sky-600 text-sm font-extrabold text-white">
              Continue
            </button>
          ) : (
            <button type="button" disabled={submitting} onClick={handleSubmit} className="min-h-12 flex-1 rounded-xl bg-emerald-600 text-sm font-extrabold text-white disabled:opacity-50">
              {submitting ? 'Submitting...' : 'Submit Application'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
