import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Camera, Upload, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useNav } from '../../context/NavigationContext';
import { useLanguage } from '../../context/LanguageContext';
import { authenticatedFetch } from '../../lib/firebase';
import {
  BUSINESS_CATEGORIES, BUSINESS_DAYS, TERMS_VERSION, businessObject, normalizeBusiness, type BusinessApplication,
  type BusinessDetails, type BusinessType, type Pricing,
} from '../../types/marketplace';
import { marketEndpoint, marketRequest, marketWrite, publicMarket, uploadBusinessMedia } from '../../services/marketplace';
import { BusinessMap, control, field, frame, MarketHeader, panel, primary } from './MarketplaceView';

const stepNames = ['Business · ব্যবসা', 'Contact · যোগাযোগ', 'Location · ঠিকানা', 'Operations · সময় ও পরিষেবা', 'Media · ছবি ও মেনু', 'Review · পর্যালোচনা'];
const draftPrefix = 'myjpg_merchant_draft_v2';
const newId = () => crypto.randomUUID();
type Draft = { id: string; step: number; details: Partial<BusinessDetails> };
type DraftProps = { type: BusinessType; uid: string; applicationId?: string; manual?: boolean; onSubmitted?: () => void };
const emptyDraft = (type: BusinessType): Draft => ({ id: newId(), step: 0, details: { type, photos: [] } });

export const priceLabel = (price?: Pricing) => !price || price.mode === 'unconfigured'
  ? 'Fee pending configuration · ফি এখনও নির্ধারিত হয়নি'
  : price.mode === 'configured_free' ? 'No fee · কোনো ফি নেই'
  : `${new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(price.amountPaise / 100)} · INR`;

export function draftKey(uid: string, type: BusinessType, applicationId?: string) {
  return `${draftPrefix}:${uid}:${type}:${applicationId || 'new'}`;
}
export function hasBusinessDraft(uid: string, type: BusinessType, applicationId?: string) {
  try { return Boolean(localStorage.getItem(draftKey(uid, type, applicationId))); } catch { return false; }
}

function loadDraft(key: string, type: BusinessType, id?: string): Draft {
  try {
    const record = JSON.parse(localStorage.getItem(key) || 'null');
    if (record && typeof record.id === 'string' && (!id || record.id === id) && record.details?.type === type) {
      return { id: record.id, step: Math.max(0, Math.min(5, Number(record.step) || 0)), details: record.details };
    }
  } catch { /* A damaged draft can be replaced. */ }
  return { ...emptyDraft(type), ...(id && { id }) };
}

export function PrivatePhoto({ id, media, label }: { id: string; media: string; label: string }) {
  const [url, setUrl] = useState('');
  useEffect(() => {
    let src = '';
    const controller = new AbortController();
    void authenticatedFetch(marketEndpoint(`/media/${id}/${media}`), { signal: controller.signal })
      .then(response => response.ok ? response.blob() : null)
      .then(blob => { if (blob && !controller.signal.aborted) { src = URL.createObjectURL(blob); setUrl(src); } })
      .catch(() => {});
    return () => { controller.abort(); if (src) URL.revokeObjectURL(src); };
  }, [id, media]);
  return url ? <img className="h-24 w-full rounded-lg object-cover" src={url} alt={label}/> : <div className="grid h-24 place-items-center rounded-lg bg-slate-100 text-xs dark:bg-slate-800">{label}</div>;
}

export function ApplicationDetails({ id, details: d, showMedia = false }: { id: string; details: Partial<BusinessDetails>; showMedia?: boolean }) {
  const rows = [
    ['Business · ব্যবসা', [d.name, d.nameBengali, d.category].filter(Boolean).join(' · ')],
    ['Representative · প্রতিনিধি', d.representative],
    ['Telephone · ফোন', d.phone && `${d.phone} · ${d.publicPhone ? 'Public / প্রকাশ্য' : 'Private / ব্যক্তিগত'}`],
    ['WhatsApp · হোয়াটসঅ্যাপ', d.whatsapp && `${d.whatsapp} · ${d.publicWhatsapp ? 'Public / প্রকাশ্য' : 'Private / ব্যক্তিগত'}`],
    ['Email · ইমেল', d.email && `${d.email} · ${d.publicEmail ? 'Public / প্রকাশ্য' : 'Private / ব্যক্তিগত'}`],
    ['Address · ঠিকানা', [d.address, d.locality, d.pin].filter(Boolean).join(' · ')],
    ['Map pin · ম্যাপ পিন', d.coordinates && `${d.coordinates.lat.toFixed(5)}, ${d.coordinates.lng.toFixed(5)}`],
    ['Hours · সময়', d.hours && `${d.hours.days.join(', ')} · ${d.hours.open}–${d.hours.close}${d.hours.close < d.hours.open ? ' (next day / পরের দিন)' : ''}`],
    ['Delivery · ডেলিভারি', d.delivery === true ? 'Yes / হ্যাঁ' : d.delivery === false ? 'No / না' : 'Not provided / দেওয়া হয়নি'],
    ['Products or cuisine · পণ্য বা খাবার', d.products], ['Description · বিবরণ', d.description],
    ['Menu · মেনু', d.menu && 'Uploaded / আপলোড হয়েছে'], ['Photos · ছবি', String(d.photos?.length || 0)],
  ];
  return <>
    <dl className="grid gap-2 text-sm sm:grid-cols-2">
      {rows.filter(row => row[1]).map(([label, value]) => <div key={label} className="min-w-0 rounded-lg bg-slate-50 p-2 dark:bg-slate-800/60">
        <dt className="font-semibold">{label}</dt><dd className="whitespace-pre-wrap break-words">{value}</dd>
      </div>)}
    </dl>
    {showMedia && Boolean(d.photos?.length) && <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{d.photos?.map((media, index) =>
      <PrivatePhoto key={media} id={id} media={media} label={`Photo ${index + 1}`}/>)}</div>}
  </>;
}

export function BusinessRegistration({ type, manualRegistration = false, onSubmitted }: { type: BusinessType; manualRegistration?: boolean; onSubmitted?: () => void }) {
  const { firebaseUser } = useAuth();
  const { params, navigate } = useNav();
  const { isBengali } = useLanguage();
  const applicationId = typeof params?.applicationId === 'string' ? params.applicationId : undefined;
  const manual = manualRegistration;
  if (!firebaseUser || firebaseUser.isAnonymous) return <main className={frame}><MarketHeader><h1 className="text-xl font-black">{isBengali ? 'ব্যবসা নিবন্ধন' : 'Business registration'}</h1></MarketHeader>
    <p>Sign in to register your business · ব্যবসা নিবন্ধন করতে সাইন ইন করুন</p>
    <button type="button" className={primary} onClick={() => navigate('auth')}>Sign in · সাইন ইন</button>
  </main>;
  return <RegistrationForm key={`${firebaseUser.uid}:${type}:${applicationId || manual}`} type={type} uid={firebaseUser.uid} applicationId={applicationId} manual={manual} onSubmitted={onSubmitted}/>;
}

function RegistrationForm({ type, uid, applicationId, manual, onSubmitted }: DraftProps) {
  const { navigate, replaceView } = useNav();
  const { isBengali } = useLanguage();
  const key = draftKey(uid, type, applicationId || (manual ? 'manual' : undefined));
  const [draft, setDraft] = useState(() => loadDraft(key, type, applicationId));
  const [ready, setReady] = useState(!applicationId || hasBusinessDraft(uid, type, applicationId));
  const [price, setPrice] = useState<Pricing>();
  const [accepted, setAccepted] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [ownerId, setOwnerId] = useState('');
  const [authorization, setAuthorization] = useState('');
  const [map, setMap] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [upload, setUpload] = useState<number | null>(null);
  const [retryMedia, setRetryMedia] = useState<{ files: File[]; kind: 'photo' | 'menu' } | null>(null);
  const [retry, setRetry] = useState(0);
  const [existingDraft] = useState(() => hasBusinessDraft(uid, type, applicationId));
  const [showOldDraft, setShowOldDraft] = useState(() => {
    try { return !manual && !applicationId && !existingDraft && Boolean(localStorage.getItem(`jpg_${type === 'shop' ? 'shop' : 'restaurant'}_reg_draft`)); }
    catch { return false; }
  });
  const { id, step, details: d } = draft;
  useEffect(() => {
    const controller = new AbortController();
    if (applicationId) {
      marketRequest<BusinessApplication>(`/applications/${applicationId}`, { signal: controller.signal }).then(app => {
        if (controller.signal.aborted) return;
        if (!existingDraft) setDraft({ id: app.id, step: 0, details: app.details });
        setReady(true); setPrice(app.pricing); setError('');
      }).catch(err => { if (!controller.signal.aborted) setError(err.message); });
    } else {
      publicMarket<Pricing>(`/pricing?type=${type}`, controller.signal).then(setPrice).catch(() => {});
    }
    return () => controller.abort();
  }, [applicationId, existingDraft, type, retry]);

  useEffect(() => {
    if (ready && (draft.step > 0 || Object.keys(draft.details).length > 2)) {
      try { localStorage.setItem(key, JSON.stringify(draft)); } catch { /* Storage disabled. */ }
    }
  }, [draft, key, ready]);

  const update = <K extends keyof BusinessDetails>(key: K, value: BusinessDetails[K] | undefined) => {
    setDraft(before => ({ ...before, details: { ...before.details, [key]: value } }));
  };
  const text = (key: 'name' | 'nameBengali' | 'representative' | 'phone' | 'whatsapp' | 'email' | 'address' | 'locality' | 'pin' | 'products' | 'description',
    label: string, maxLength: number, required = false, inputType = 'text') => <label className="block space-y-1 text-sm font-semibold">
    <span>{label}</span><input type={inputType} className={field} value={d[key] || ''} required={required} maxLength={maxLength} onChange={e => update(key, e.target.value)}/>
  </label>;
  const checkbox = (label: string, checked: boolean, change: (checked: boolean) => void) =>
    <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" className="size-5 shrink-0" checked={checked} onChange={e => change(e.target.checked)}/>{label}</label>;
  const selectStep = (index: number) => { setError(''); setDraft(before => ({ ...before, step: index })); };
  const restoreLegacy = () => {
    try {
      const noun = type === 'shop' ? 'shop' : 'restaurant';
      const legacy = businessObject(JSON.parse(localStorage.getItem(`jpg_${noun}_reg_draft`) || '{}'));
      const read = (key: string) => typeof legacy[key] === 'string' ? (legacy[key] as string) : '';
      const category = (BUSINESS_CATEGORIES[type] as readonly string[]).find(item => item.toLowerCase() === read('category').toLowerCase());
      setDraft(before => ({ ...before, details: {
        type, name: read(`${noun}Name`), nameBengali: read(`${noun}NameBengali`), representative: read('ownerName'),
        phone: read('ownerPhone'), whatsapp: read('ownerWhatsapp'), category,
        address: [read('address'), read('landmark')].filter(Boolean).join(', '), locality: read('locality'), pin: read('pincode'),
        products: read('subcategories'), description: read('description'), photos: [],
      } }));
    } catch { setError('The earlier draft could not be restored · আগের খসড়া ফেরানো যায়নি'); }
    setShowOldDraft(false);
  };

  const uploadFiles = async (files: File[], kind: 'photo' | 'menu') => {
    if (upload !== null) return;
    setUpload(0); setError('');
    const available = kind === 'photo' ? 4 - (d.photos?.length || 0) : 1;
    const remaining = files.slice(0, available);
    try {
      for (const file of [...remaining]) {
        const media = await uploadBusinessMedia(id, file, kind, setUpload);
        setDraft(before => ({ ...before, details: kind === 'menu' ? { ...before.details, menu: media }
          : { ...before.details, photos: [...(before.details.photos || []), media].slice(0, 4) } }));
        remaining.shift();
      }
      setRetryMedia(null);
    } catch (err) {
      setRetryMedia({ files: remaining, kind });
      setError((err as Error).message || 'Choose another file · অন্য ফাইল বেছে নিন');
    } finally { setUpload(null); }
  };

  const submit = async () => {
    setError('');
    if (step < 5) {
      selectStep(step + 1);
      return;
    }
    if (!authorized || !accepted) { setError('Confirm authorization and listing terms · অনুমতি ও শর্ত নিশ্চিত করুন'); return; }
    setBusy(true);
    try {
      const details = normalizeBusiness(d);
      await marketWrite<BusinessApplication>(`/applications/${id}`, 'PUT', {
        details, authorized, termsVersion: TERMS_VERSION, ...(manual && { ownerId, authorization }),
      });
      try { localStorage.removeItem(key); } catch { /* Storage disabled. */ }
      if (onSubmitted) onSubmitted();
      else replaceView('admin-dashboard', { section: 'business-management' });
    } catch (err) {
      setError((err as Error).message || 'Submission failed. Your draft is saved · জমা হয়নি। খসড়া সেভ আছে');
    } finally { setBusy(false); }
  };

  return <main className={`${frame} max-w-2xl`}>
    <MarketHeader><h1 className="pt-1 text-xl font-black">{manual ? 'Register an authorized business' : isBengali ? 'ব্যবসা নিবন্ধন' : type === 'shop' ? 'Register Your Shop' : 'Register Your Food Business'}</h1></MarketHeader>
    {showOldDraft && <button className={control} type="button" onClick={restoreLegacy}>Restore an earlier draft · আগের খসড়া ফিরিয়ে আনুন</button>}
    {!ready ? <div role="status" className={`${panel} space-y-3 p-4`}><p>{error || 'Loading application · আবেদন লোড হচ্ছে'}</p>{error && <button className={control} onClick={() => setRetry(n => n + 1)}>Retry · আবার চেষ্টা করুন</button>}</div> :
      <form className={`${panel} space-y-4 p-4 sm:p-5`} onSubmit={e => { e.preventDefault(); void submit(); }}>
        <div className="space-y-2"><progress className="h-2 w-full accent-sky-600" max={6} value={step + 1} aria-label="Registration progress"/>
          <h2 className="text-base font-bold">{step + 1} / 6 · {stepNames[step]}</h2></div>
        {step === 0 && <>
          {!applicationId && !manual && <div className="flex flex-wrap gap-2">
            <button type="button" className={type === 'shop' ? primary : control} onClick={() => replaceView('add-shop')}>Shop · দোকান</button>
            <button type="button" className={type === 'food' ? primary : control} onClick={() => replaceView('add-restaurant')}>Food · খাবার</button>
          </div>}
          {text('name', 'Business name · ব্যবসার নাম', 100, true)}
          {text('nameBengali', 'Bengali business name · বাংলা নাম', 100)}
          <label className="block space-y-1 text-sm font-semibold">Category · বিভাগ
            <select required className={field} value={d.category || ''} onChange={e => update('category', e.target.value)}>
              <option value="">Choose a category · বিভাগ বাছুন</option>{BUSINESS_CATEGORIES[type].map(item => <option key={item}>{item}</option>)}
            </select>
          </label>
          {text('representative', 'Owner or authorized representative · মালিক বা অনুমোদিত প্রতিনিধি', 100, true)}
        </>}
        {step === 1 && <>
          {text('phone', 'Business telephone · ব্যবসার ফোন', 24, true, 'tel')}{checkbox('Show telephone publicly · ফোন প্রকাশ করুন', !!d.publicPhone, value => update('publicPhone', value))}
          {text('whatsapp', 'Business WhatsApp · ব্যবসার হোয়াটসঅ্যাপ', 24, false, 'tel')}{checkbox('Show WhatsApp publicly · হোয়াটসঅ্যাপ প্রকাশ করুন', !!d.publicWhatsapp, value => update('publicWhatsapp', value))}
          {text('email', 'Business email · ব্যবসার ইমেল', 150, false, 'email')}{checkbox('Show email publicly · ইমেল প্রকাশ করুন', !!d.publicEmail, value => update('publicEmail', value))}
        </>}
        {step === 2 && <>
          {text('address', 'Full business address · ব্যবসার সম্পূর্ণ ঠিকানা', 240, true)}
          {text('locality', 'Para or locality · পাড়া বা এলাকা', 100, true)}
          {text('pin', 'PIN code · পিন কোড', 6, true)}
          <button type="button" className={control} onClick={() => setMap(value => !value)}>{map ? 'Close map · ম্যাপ বন্ধ করুন' : 'Set business location on map · ম্যাপে ব্যবসার স্থান দিন'}</button>
          {map && <><p className="text-sm">Move the pin to the business address · ব্যবসার ঠিকানায় পিন রাখুন</p>
            <BusinessMap places={[]} pin={d.coordinates} onPin={point => update('coordinates', point)}/></>}
          {d.coordinates && <button type="button" className={control} onClick={() => { update('coordinates', undefined); setMap(false); }}>Remove map pin · পিন মুছুন</button>}
        </>}
        {step === 3 && <>
          {checkbox('Provide opening hours · খোলার সময় দিন', Boolean(d.hours), value => update('hours', value ? { days: [], open: '', close: '' } : undefined))}
          {d.hours && <div className="space-y-2">
            <fieldset className="flex flex-wrap gap-3"><legend className="text-sm font-semibold">Opening days · খোলার দিন</legend>
              {BUSINESS_DAYS.map(day => <React.Fragment key={day}>{checkbox(day, d.hours!.days.includes(day), checked => update('hours', {
                ...d.hours!, days: checked ? [...d.hours!.days, day] : d.hours!.days.filter(value => value !== day),
              }))}</React.Fragment>)}
            </fieldset>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-sm">Opens · খোলে<input type="time" className={field} required value={d.hours.open} onChange={e => update('hours', { ...d.hours!, open: e.target.value })}/></label>
              <label className="text-sm">Closes · বন্ধ হয়<input type="time" className={field} required value={d.hours.close} onChange={e => update('hours', { ...d.hours!, close: e.target.value })}/></label>
            </div>
            <p className="text-xs">A closing time before opening is on the next day · বন্ধের সময় আগে হলে পরের দিন ধরা হবে</p>
          </div>}
          <label className="block text-sm font-semibold">Home delivery · হোম ডেলিভারি<select className={field} value={String(d.delivery ?? '')} onChange={e => update('delivery', e.target.value ? e.target.value === 'true' : undefined)}>
            <option value="">Not specified · উল্লেখ করা হয়নি</option><option value="true">Yes · হ্যাঁ</option><option value="false">No · না</option>
          </select></label>
          {text('products', 'Products or cuisine · পণ্য বা খাবারের ধরন', 500)}
        </>}
        {step === 4 && <>
          <p className="text-sm font-semibold">Business photos · ব্যবসার ছবি ({d.photos?.length || 0}/4)</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {d.photos?.map((media, index) => <div key={media} className="space-y-1">
              <PrivatePhoto id={id} media={media} label={`Photo ${index + 1}`}/>
              <div className="flex flex-wrap gap-1">
                {[-1, 1].map(direction => <button key={direction} type="button" className="grid size-10 place-items-center rounded-lg border disabled:opacity-30" aria-label={direction === -1 ? 'Move photo earlier' : 'Move photo later'} disabled={index + direction < 0 || index + direction >= d.photos!.length} onClick={() => {
                  const photos = [...d.photos!];
                  [photos[index], photos[index + direction]] = [photos[index + direction], photos[index]];
                  update('photos', photos);
                }}>{direction === -1 ? <ArrowUp size={16}/> : <ArrowDown size={16}/>}</button>)}
                <button type="button" className="grid size-10 place-items-center rounded-lg border" aria-label="Remove photo · ছবি মুছুন" onClick={() => update('photos', d.photos!.filter(value => value !== media))}><X size={16}/></button>
              </div>
            </div>)}
          </div>
          {!manual && (d.photos?.length || 0) < 4 && <div className="flex flex-wrap gap-2">
            <label className={`${control} inline-flex cursor-pointer items-center gap-2 focus-within:outline`}><Upload size={17}/>Gallery · গ্যালারি
              <input className="sr-only" type="file" accept="image/*" multiple disabled={upload !== null} onChange={e => { void uploadFiles(Array.from(e.target.files || []), 'photo'); e.target.value = ''; }}/>
            </label>
            <label className={`${control} inline-flex cursor-pointer items-center gap-2 focus-within:outline`}><Camera size={17}/>Camera · ক্যামেরা
              <input className="sr-only" type="file" accept="image/*" capture="environment" disabled={upload !== null} onChange={e => { void uploadFiles(Array.from(e.target.files || []), 'photo'); e.target.value = ''; }}/>
            </label>
          </div>}
          {type === 'food' && !manual && <div className="flex flex-wrap gap-2">
            <label className={`${control} cursor-pointer focus-within:outline`}>{d.menu ? 'Replace menu · মেনু বদলান' : 'Upload menu · মেনু আপলোড'}
              <input className="sr-only" type="file" accept="application/pdf,image/jpeg,image/png" disabled={upload !== null} onChange={e => { void uploadFiles(Array.from(e.target.files || []), 'menu'); e.target.value = ''; }}/>
            </label>
            {d.menu && <button className={control} type="button" onClick={() => update('menu', undefined)}>Remove menu · মেনু সরান</button>}
          </div>}
          {upload !== null && <progress aria-label="Upload progress" className="w-full accent-sky-600" max={100} value={upload}/>}
          {retryMedia && upload === null && <button type="button" className={control} onClick={() => void uploadFiles(retryMedia.files, retryMedia.kind)}>Retry upload · আবার আপলোড করুন</button>}
          <label className="block text-sm font-semibold">Description · বিবরণ<textarea className={field} value={d.description || ''} maxLength={1600} onChange={e => update('description', e.target.value)}/></label>
        </>}
        {step === 5 && <>
          <ApplicationDetails id={id} details={d} showMedia/>
          <div className="flex flex-wrap gap-1.5">{stepNames.slice(0, 5).map((label, index) =>
            <button key={label} type="button" className={control} onClick={() => selectStep(index)}>{label}</button>)}</div>
          <p className="text-sm font-bold">{priceLabel(price)}{price?.validityDays ? ` · ${price.validityDays} days / দিন` : ''}</p>
          <p className="text-sm">MYJPG reviews your authority and listing before publication. Only approved business details and the contacts marked public can appear in the marketplace. Where a fee applies, MYJPG must confirm payment before publication. Listing validity begins at activation of the entitlement. · প্রকাশের আগে অনুমতি, তথ্য ও প্রযোজ্য ফি যাচাই করা হবে। শুধু প্রকাশের জন্য বাছাই করা যোগাযোগের তথ্য দেখানো হবে।</p>
          {manual && <>
            <label className="block text-sm font-semibold">Owner Firebase UID<input className={field} value={ownerId} onChange={e => setOwnerId(e.target.value)} required maxLength={128}/></label>
            <label className="block text-sm font-semibold">Evidence of owner authorization<textarea className={field} value={authorization} onChange={e => setAuthorization(e.target.value)} required maxLength={500}/></label>
          </>}
          {checkbox('I have authority to register this business · ব্যবসাটি নিবন্ধনের অনুমতি আছে', authorized, setAuthorized)}
          {checkbox('I accept the listing terms · তালিকাভুক্তির শর্ত মেনে নিচ্ছি', accepted, setAccepted)}
        </>}
        {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
        <div className="flex flex-wrap justify-between gap-2 pt-2">
          <button type="button" className={control} disabled={busy || upload !== null} onClick={() => step ? selectStep(step - 1) : navigate('merchant-dashboard')}>{step ? 'Back · পিছনে' : 'Save and return · সেভ করে ফিরুন'}</button>
          <button type="submit" className={primary} disabled={busy || upload !== null}>{busy ? 'Submitting · জমা হচ্ছে' : step < 5 ? 'Continue · এগিয়ে যান' : 'Submit for Approval · অনুমোদনের জন্য জমা দিন'}</button>
        </div>
      </form>}
  </main>;
}
