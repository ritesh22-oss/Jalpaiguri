import React, {useEffect, useState} from 'react';
import {authenticatedFetch, auth} from '../../lib/firebase';
import {isNativePushAvailable, getNativeRegistrationStatus, nativePushDiagnostics, openPushSettings, requestPermissionAndRegister} from '../../services/pushNotificationService';

const categories = {emergency:'Emergency alerts', weather:'Weather and floods', blood:'Blood Connect', community:'JPG Connect',
  health:'Healthcare events', jobs:'Jobs and applications', news:'Local news', government:'Government announcements', personal:'Personal updates', recommendations:'Personalized recommendations'};
type Preferences = Record<string, boolean | number>;

async function request(path: string, body?: object) {
  const response = await authenticatedFetch('/api/notifications/' + path, body ? {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)
  } : {});
  if (!response.ok) throw new Error('Notification service unavailable (' + response.status + ').');
  return response.json();
}

export function PushSettings() {
  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [native, setNative] = useState<Awaited<ReturnType<typeof nativePushDiagnostics>>>(null);
  const [registered, setRegistered] = useState<boolean | null>(null);
  const inspectDevice = () => {
    void nativePushDiagnostics().then(setNative).catch(() => setNative(null));
    void getNativeRegistrationStatus().then(setRegistered).catch(() => setRegistered(null));
  };
  const load = () => request('preferences').then(setPrefs).catch(error => setNote(error.message));
  useEffect(() => {
    if (!isNativePushAvailable()) return;
    inspectDevice();
    window.addEventListener('myjpg-native-resume', inspectDevice);
    document.addEventListener('visibilitychange', inspectDevice);
    return () => {
      window.removeEventListener('myjpg-native-resume', inspectDevice);
      document.removeEventListener('visibilitychange', inspectDevice);
    };
  }, []);
  const save = async (key: string, value: boolean | number) => {
    setBusy(true);
    try { await request('preferences', {[key]:value}); setPrefs({...prefs,[key]:value}); setNote('Saved'); }
    catch (error) {setNote(String(error));} finally {setBusy(false);}
  };
  return <details className="rounded-2xl border border-blue-100 bg-white p-4 dark:bg-slate-900" onToggle={event => {
    if (event.currentTarget.open && !prefs) void load();
  }}>
    <summary className="cursor-pointer font-semibold">Notification settings</summary>
    {isNativePushAvailable() && <div className="my-3 flex gap-4 text-sm text-blue-600">
      <button onClick={async () => {
        const result = await requestPermissionAndRegister(await auth.currentUser?.getIdToken());
        setNote(result.registered ? 'Device registration confirmed.' : result.granted ? 'Device registration failed. Retry when connected.' : 'Android notification permission is off.');
        inspectDevice();
      }}>Enable Android notifications</button>
      <button onClick={() => void openPushSettings()}>Open Android settings</button>
    </div>}
    {native && <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
      <dt>Android permission</dt><dd>{native.granted ? 'Granted' : 'Off'}</dd>
      <dt>Device registration</dt><dd>{registered == null ? 'Unverified' : registered ? 'Registered' : 'Pending'}</dd>
      <dt>Notification channels</dt><dd>{Object.values(native.channels || {}).filter(level => level === 0).length} disabled</dd>
      <dt>Delivery</dt><dd>{native.lastReceipt ? 'A previous receipt was recorded' : 'Unknown'}</dd>
    </dl>}
    {prefs && <fieldset disabled={busy} className="grid grid-cols-2 gap-2 py-3 text-sm">
      <label className="col-span-2"><input type="checkbox" checked={prefs.enabled !== false}
        onChange={event => void save('enabled', event.target.checked)} /> All notifications</label>
      {Object.entries(categories).map(([key,label]) => <label key={key}><input type="checkbox" checked={['health','weather','emergency'].includes(key) ? prefs[key] === true : prefs[key] !== false}
        onChange={event => void save(key,event.target.checked)}/> {label}</label>)}
      {['quietStart','quietEnd'].map((key,i) => <label key={key}>Quiet {i ? 'until' : 'from'} (IST)
        <select className="ml-1" value={Number(prefs[key] ?? 0)} onChange={event => void save(key,Number(event.target.value))}>
          {Array.from({length:24},(_,hour) => <option key={hour} value={hour}>{hour}:00</option>)}
        </select></label>)}
      <small className="col-span-2">Matching hours disable quiet time. Urgent alerts can arrive during quiet time.</small>
    </fieldset>}
    {note && <p role="status" className="text-sm">{note}</p>}
  </details>;
}

export function PushDiagnostics() {
  const [devices,setDevices] = useState<{id:string; maskedToken:string; updatedAt:number}[]>([]);
  const [device,setDevice] = useState('');
  const [eventId,setEventId] = useState('');
  const [details,setDetails] = useState('');
  async function inspect() {
    try {
      const native = await nativePushDiagnostics();
      const result = await request('devices');
      setDevices(result.devices);
      setDetails([`Backend reachable`, result.firebaseAdminFirestore ? 'Firestore reachable' : 'Firestore unavailable',
        native ? `Android permission ${native.granted ? 'granted' : 'off'}` : 'Native notification settings unavailable',
        native?.appVersion ? `Version ${native.appVersion}` : '', `${result.devices.length} registered test device(s)`].filter(Boolean).join(' · '));
    } catch (error) {setDetails(String(error));}
  }
  return <section className="rounded-xl border bg-white p-4 dark:bg-slate-900">
    <h2 className="font-semibold">Android push diagnostics</h2>
    <button className="my-2 text-blue-600" onClick={inspect}>Check registration and channels</button>
    <select aria-label="Your test device" value={device} onChange={e => {setDevice(e.target.value);setEventId('');}}>
      <option value="">Select your test device</option>
      {devices.map(d => <option key={d.id} value={d.id}>Device last seen · {d.updatedAt ? new Date(d.updatedAt).toLocaleString() : 'Unavailable'}</option>)}
    </select>
    <button disabled={!device} className="p-2 disabled:opacity-50" onClick={async () => {
      try {const result = await request('test',{deviceId:device});setEventId(result.eventId);setDetails(result.status);}
      catch(error){setDetails(String(error));}
    }}>Send test notification</button>
    {eventId && <button onClick={async () => {
      try {const result = await request('test/'+eventId+'/'+device);
        setDetails(result.status === 'accepted' ? 'FCM accepted the request. Check the device tray.' : `Last attempt: ${result.status || 'pending'}`);} catch(error){setDetails(String(error));}
    }}>Check FCM response</button>}
    <pre aria-live="polite" className="whitespace-pre-wrap break-all text-xs">{details}</pre>
  </section>;
}
