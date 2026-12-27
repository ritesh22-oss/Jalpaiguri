import React, { useRef, useState } from 'react';
import { ArrowLeft, Bell, CheckCheck, Droplet, ExternalLink, HeartPulse, Landmark, Newspaper, Settings, ShieldAlert, Trash2, UserRound } from 'lucide-react';
import { PushSettings } from '../common/PushSettings';
import { useUserNotifications } from '../../hooks/useUserNotifications';
import { useAuth } from '../../context/AuthContext';
import { useNav } from '../../context/NavigationContext';
import { useLanguage } from '../../context/LanguageContext';
import { deleteAllUserNotifications, deleteUserNotification, markAllUserNotificationsRead, markNotificationRead } from '../../services/notificationService';
import { smartDiscoverService } from '../../services/smartDiscoverService';
import { resolveDiscoverDeepLink } from '../../utils/smartDiscoverEngine';
import { notificationText, safeNotificationUrl } from '../../utils/notificationText';
import type { AppNotification, ViewType } from '../../types';

type Filter = 'all' | 'unread' | 'news' | 'government' | 'personal' | 'other';
const tabs: [Filter, string, string][] = [
  ['all', 'All', 'সব'], ['unread', 'Unread', 'অপঠিত'], ['news', 'News', 'সংবাদ'],
  ['government', 'Government', 'সরকারি'], ['personal', 'Personal', 'ব্যক্তিগত'], ['other', 'Other', 'অন্যান্য'],
];
const formatDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', dateStyle: 'short' });
const button = 'min-h-12 rounded-lg px-3 text-sm font-bold hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-blue-600 dark:hover:bg-slate-800';

function category(row: AppNotification) {
  const tag = String(row.category || '').toLowerCase(), type = String(row.type || '').toUpperCase();
  if (tag === 'news' || type === 'CITY_PULSE_NEWS' && tag !== 'emergency' && tag !== 'government') return { key: 'news', Icon: Newspaper, title: 'Local News' };
  if (type === 'CITY_PULSE_NEWS' && tag === 'government' && !row.sourceUrl) return { key: 'news', Icon: Newspaper, title: 'Local News' };
  if (tag.includes('government')) return { key: 'government', Icon: Landmark, title: 'Government' };
  if (tag.includes('emergency')) return { key: 'other', Icon: ShieldAlert, title: 'Emergency' };
  if (tag.includes('blood')) return { key: 'other', Icon: Droplet, title: 'Blood requests' };
  if (/health|medical/.test(tag)) return { key: 'other', Icon: HeartPulse, title: 'Healthcare' };
  if (/job|security|personal|account|market/.test(tag) || /APPLICATION|SECURITY|ACCOUNT/.test(type)) return { key: 'personal', Icon: UserRound, title: 'Personal' };
  return { key: 'other', Icon: Bell, title: 'MYJPG' };
}
function dateLabel(date: string, locale: string) {
  const time = Date.parse(date);
  if (!Number.isFinite(time)) return '';
  const difference = Math.max(0, Math.floor((Date.now() - time) / 60000));
  const relative = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  if (difference < 60) return relative.format(-difference, 'minute');
  if (difference < 1440) return relative.format(-Math.floor(difference / 60), 'hour');
  if (difference < 10080) return relative.format(-Math.floor(difference / 1440), 'day');
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'Asia/Kolkata' }).format(time);
}

export function NotificationsView() {
  const { firebaseUser } = useAuth();
  const { goBack, navigate } = useNav();
  const { isBengali } = useLanguage();
  const uid = firebaseUser?.uid || '';
  const { notifications, isLoading, error, retry, unreadCount } = useUserNotifications(uid);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [chosen, setChosen] = useState<AppNotification>();
  const [issue, setIssue] = useState('');
  const [waiting, setWaiting] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const settings = useRef<HTMLDialogElement>(null);
  const confirmation = useRef<HTMLDialogElement>(null);
  const locale = isBengali ? 'bn-IN' : 'en-IN';
  const t = (english: string, bengali: string) => isBengali ? bengali : english;
  const normalize = (value: string) => value.normalize('NFKC').toLowerCase().trim();
  const visible = notifications.filter(row => row.type !== 'PUSH_TEST' &&
    (filter === 'all' || (filter === 'unread' ? !row.read : category(row).key === filter)) &&
    normalize(`${row.title} ${row.message} ${row.issuingAuthority || row.senderName || ''}`).includes(normalize(search)));
  const today = formatDate.format(Date.now());
  const yesterday = formatDate.format(Date.now() - 86400000);
  const groups: AppNotification[][] = [[], [], []];
  for (const row of visible) {
    const timestamp = Date.parse(row.createdAt);
    const day = Number.isFinite(timestamp) ? formatDate.format(timestamp) : '';
    groups[day === today ? 0 : day === yesterday ? 1 : 2].push(row);
  }

  async function run(action: () => Promise<void>) {
    if (!uid || waiting) return;
    setWaiting(true); setIssue('');
    try { await action(); }
    catch { setIssue(t('Could not update notifications. Try again.', 'বিজ্ঞপ্তি আপডেট করা যায়নি। আবার চেষ্টা করুন।')); }
    finally { setWaiting(false); }
  }
  const open = (row: AppNotification) => {
    setChosen(row); dialog.current?.showModal();
    if ((row.category || '').includes('recommend')) smartDiscoverService.trackNotificationOpened(row.category || null);
    if (!row.read) void run(() => markNotificationRead(uid, row.notificationId));
  };
  const clear = () => {
    confirmation.current?.close();
    void run(() => deleteAllUserNotifications(uid));
  };
  const closeDetail = () => { dialog.current?.close(); setChosen(undefined); };
  const openRelated = (route?: string, details?: Record<string, unknown>) => {
    const args = new URLSearchParams();
    for (const [key, value] of Object.entries(details || {})) {
      if (typeof value === 'string') args.set(key, value.slice(0, 120));
    }
    const target = resolveDiscoverDeepLink(route && !route.includes('?') && args.size ? `${route}?${args}` : route);
    if (!target) return;
    closeDetail();
    navigate(target.view as ViewType, target.params);
  };
  const modalClass = 'm-auto max-h-[88dvh] w-[min(94vw,36rem)] overflow-auto rounded-2xl bg-white p-4 text-slate-900 shadow-xl backdrop:bg-slate-950/70 dark:bg-slate-900 dark:text-white';
  const actualUnread = unreadCount - notifications.filter(row => row.type === 'PUSH_TEST' && !row.read).length;

  return <div className="min-h-full bg-slate-50 pb-24 text-slate-900 dark:bg-[#091524] dark:text-white">
    <header className="sticky top-0 z-10 border-b border-slate-200 bg-white dark:border-slate-700 dark:bg-[#122234]">
      <div className="mx-auto flex max-w-2xl items-center gap-2 px-2 py-1">
        <button className={button} type="button" onClick={goBack} aria-label={t('Go back', 'ফিরুন')}><ArrowLeft size={20} /></button>
        <div className="min-w-0 flex-1"><h1 className="text-lg font-extrabold">{t('Notifications', 'বিজ্ঞপ্তি')}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">{actualUnread.toLocaleString(locale)} {t('unread', 'অপঠিত')}</p></div>
        <button className={button} type="button" aria-label={t('Notification settings', 'বিজ্ঞপ্তির সেটিংস')} onClick={() => settings.current?.showModal()}><Settings size={21} /></button>
      </div>
      <div className="mx-auto max-w-2xl px-3 pb-2">
        <input type="search" value={search} onChange={event => setSearch(event.target.value)} aria-label={t('Search notifications', 'বিজ্ঞপ্তি খুঁজুন')}
          placeholder={t('Search notifications', 'বিজ্ঞপ্তি খুঁজুন')}
          className="min-h-12 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 dark:border-slate-700 dark:bg-slate-900" />
        <div className="flex gap-1 overflow-x-auto pt-1">
          {tabs.map(([key, en, bn]) => <button key={key} type="button" className={`${button} shrink-0 aria-pressed:bg-blue-700 aria-pressed:text-white`}
            aria-pressed={filter === key} onClick={() => setFilter(key)}>{t(en, bn)}</button>)}
        </div>
      </div>
    </header>
    <main className="mx-auto grid max-w-2xl gap-3 p-3">
      {(error || issue) && <p role="alert" className="text-sm">{issue || t('Unable to load notifications.', 'বিজ্ঞপ্তি লোড করা যায়নি।')}
        {error && <button className={button} type="button" onClick={retry}>{t('Retry', 'আবার চেষ্টা করুন')}</button>}</p>}
      {isLoading && <p role="status">{t('Loading notifications…', 'বিজ্ঞপ্তি লোড হচ্ছে…')}</p>}
      {!isLoading && !error && notifications.some(row => row.type !== 'PUSH_TEST') && <div className="flex flex-wrap gap-1">
        {actualUnread > 0 && <button type="button" disabled={waiting} className={`${button} inline-flex items-center gap-2`}
          onClick={() => void run(() => markAllUserNotificationsRead(uid))}><CheckCheck size={16} /> {t('Mark all as read', 'সব পঠিত করুন')}</button>}
        <button type="button" className={button} disabled={waiting} onClick={() => confirmation.current?.showModal()}>{t('Clear all', 'সব মুছুন')}</button>
      </div>}
      {!isLoading && !error && visible.length === 0 && <p className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900" role="status">
        {search || filter !== 'all' ? t('No matching notifications.', 'কোনো বিজ্ঞপ্তি মেলেনি।') : t('No notifications yet.', 'এখনও বিজ্ঞপ্তি নেই।')}</p>}
      {groups.map((items, index) => items.length > 0 && <section key={index} className="grid gap-1.5">
        <h2 className="px-1 text-sm font-bold">{[t('Today', 'আজ'), t('Yesterday', 'গতকাল'), t('Earlier', 'আগে')][index]}</h2>
        <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-700 dark:border-slate-700 dark:bg-[#122234]">
          {items.map(row => {
            const { Icon, title } = category(row);
            return <article key={row.notificationId} className={`flex items-center ${row.read ? '' : 'bg-blue-50 dark:bg-sky-950/40'}`}>
              <button type="button" className="flex min-w-0 flex-1 items-start gap-2 p-2.5 text-left" onClick={() => open(row)}>
                <span className="rounded-lg bg-sky-100 p-2 text-sky-800 dark:bg-slate-800 dark:text-sky-200"><Icon size={18} aria-hidden="true" /></span>
                <span className="grid min-w-0 gap-0.5">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">{[row.issuingAuthority || row.senderName || title, dateLabel(row.createdAt, locale)].filter(Boolean).join(' · ')}</span>
                  <strong className="break-words text-sm">{row.title}</strong>
                  <span className="line-clamp-2 break-words text-sm text-slate-700 dark:text-slate-200">{row.previewMessage || row.message || (row.sourceUrl ? t('Read the full article', 'পুরো সংবাদ পড়ুন') : '')}</span>
                  {!row.read && <span className="text-xs font-bold text-blue-700 dark:text-sky-300">{t('Unread', 'অপঠিত')}</span>}
                </span>
              </button>
              <button type="button" disabled={waiting} className={button} aria-label={`${t('Delete', 'মুছুন')} ${row.title}`}
                onClick={() => void run(() => deleteUserNotification(uid, row.notificationId, row.type))}><Trash2 size={16} /></button>
            </article>;
          })}
        </div>
      </section>)}
    </main>
    <dialog ref={settings} aria-label={t('Notification settings', 'বিজ্ঞপ্তির সেটিংস')} className={modalClass}>
      <form method="dialog"><button className={button}>{t('Close', 'বন্ধ করুন')}</button></form><PushSettings />
    </dialog>
    <dialog ref={confirmation} aria-label={t('Clear notifications', 'বিজ্ঞপ্তি মুছুন')} className={modalClass}>
      <p>{t('Clear all notifications from your inbox?', 'আপনার সব বিজ্ঞপ্তি মুছে ফেলবেন?')}</p>
      <form method="dialog" className="mt-2 flex gap-2"><button className={button}>{t('Cancel', 'বাতিল')}</button>
        <button type="button" className={button} onClick={clear}>{t('Clear all', 'সব মুছুন')}</button></form>
    </dialog>
    <dialog ref={dialog} aria-label={chosen?.title || t('Notification', 'বিজ্ঞপ্তি')} className={modalClass} onClose={() => setChosen(undefined)}>
      {chosen && <article className="grid gap-3">
        <button type="button" onClick={closeDetail} className={`${button} justify-self-start`}>{t('Close', 'বন্ধ করুন')}</button>
        <p className="text-sm">{chosen.issuingAuthority || chosen.senderName || category(chosen).title}</p>
        <h2 className="text-xl font-bold">{chosen.title}</h2>
        <p className="break-words">{chosen.detailedMessage || chosen.message}</p>
        {typeof chosen.actionRequired === 'string' && <p>{notificationText(chosen.actionRequired)}</p>}
        {chosen.contactInfo?.phone && /^\+?[\d ()-]{5,22}$/.test(chosen.contactInfo.phone) &&
          <a className={`${button} py-3`} href={`tel:${chosen.contactInfo.phone}`}>{chosen.contactInfo.phone}</a>}
        {safeNotificationUrl(chosen.sourceUrl) && <a className={`${button} flex items-center gap-2`} href={safeNotificationUrl(chosen.sourceUrl)} target="_blank" rel="noreferrer">
          {t('Read the full article', 'পুরো সংবাদ পড়ুন')} <ExternalLink size={16} /></a>}
        {[chosen.primaryAction || { actionType: chosen.deepLink || chosen.actionType, actionData: chosen.actionData, label: t('Open related content', 'সম্পর্কিত তথ্য খুলুন') },
          chosen.secondaryAction].filter(value => value?.actionType && resolveDiscoverDeepLink(value.actionType)).map((action, index) =>
          <button type="button" className={button} key={index} onClick={() => openRelated(action!.actionType, action!.actionData)}>
            {notificationText(action!.label)}
          </button>)}
      </article>}
    </dialog>
  </div>;
}
