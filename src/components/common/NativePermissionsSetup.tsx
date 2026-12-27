import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { useLocation } from '../../context/LocationContext';
import { getNativeNotificationPermission, isNativePushAvailable, requestPermissionAndRegister } from '../../services/pushNotificationService';

export function NativePermissionsSetup() {
  const { firebaseUser } = useAuth();
  const { isBengali } = useLanguage();
  const { realCoverageStatus } = useLocation();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const uid = firebaseUser?.uid;
  const key = `myjpg_permissions_setup_v1:${uid}`;
  const t = (en: string, bn: string) => isBengali ? bn : en;
  useEffect(() => {
    if (!firebaseUser || !isNativePushAvailable() || realCoverageStatus !== 'INSIDE') return;
    const created = Date.parse(firebaseUser.metadata?.creationTime || '');
    if (!Number.isFinite(created) || Date.now() - created > 48 * 3600000) return;
    try { if (localStorage.getItem(key)) return; } catch {}
    let active = true;
    void getNativeNotificationPermission().then(granted => { if (active) setOpen(!granted); });
    return () => { active = false; };
  }, [uid, key, realCoverageStatus]);
  if (!open) return null;
  const dismiss = () => {
    try { localStorage.setItem(key, 'seen'); } catch {}
    setOpen(false);
  };
  const enable = async () => {
    setBusy(true);
    try {
      const response = await requestPermissionAndRegister(await firebaseUser?.getIdToken());
      if (response.registered) dismiss();
      else setNote(response.granted
        ? t('Permission granted. Device registration is pending.', 'অনুমতি দেওয়া হয়েছে। ডিভাইস নিবন্ধন বাকি।')
        : t('Notification permission is off. You can change it later in settings.', 'বিজ্ঞপ্তির অনুমতি বন্ধ। পরে সেটিংসে বদলাতে পারবেন।'));
    } catch {
      setNote(t('Could not check Android permissions.', 'অ্যান্ড্রয়েডের অনুমতি পরীক্ষা করা যায়নি।'));
    } finally {
      try { localStorage.setItem(key, 'seen'); } catch {}
      setBusy(false);
    }
  };
  return <section aria-label={t('Device permissions', 'ডিভাইসের অনুমতি')} className="grid gap-2 rounded-xl border border-sky-200 bg-white p-3 dark:border-sky-900 dark:bg-slate-900">
    <h2 className="font-bold">{t('Device permissions', 'ডিভাইসের অনুমতি')}</h2>
    <p className="text-sm">{t('Location verified. Android notifications are optional. Use the system picker to share individual photos or documents.',
      'লোকেশন যাচাই হয়েছে। অ্যান্ড্রয়েড বিজ্ঞপ্তি ঐচ্ছিক। ছবি বা নথি শেয়ার করতে সিস্টেম পিকার ব্যবহার করুন।')}</p>
    <div className="flex flex-wrap gap-2">
      <button type="button" disabled={busy} onClick={() => void enable()} className="min-h-12 rounded-lg bg-blue-700 px-3 font-bold text-white">
        {t('Enable notifications', 'বিজ্ঞপ্তি চালু করুন')}
      </button>
      <button type="button" onClick={dismiss} className="min-h-12 px-3 font-bold">{t('Not now', 'এখন নয়')}</button>
    </div>
    {note && <p role="status" className="text-sm">{note}</p>}
  </section>;
}
