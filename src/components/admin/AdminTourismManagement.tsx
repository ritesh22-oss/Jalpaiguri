import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { deleteObject, getDownloadURL, ref, uploadBytesResumable, type UploadTask } from 'firebase/storage';
import { authenticatedFetch, storage } from '../../lib/firebase';
import { tourismCategories, tourismCategory, tourismQuery } from '../../data/tourismDirectory';
import type { TourismPlaceRecord } from '../../types/cityUpgrade';
import { compressImageFile } from '../../utils/diningOverrides';

const empty: TourismPlaceRecord = {
  id: '', name: '', category: 'Local Heritage', locality: '', district: '', state: 'West Bengal', address: '',
  lat: null, lng: null, distanceFromCityNote: '', description: '', visitingHours: '', status: 'draft',
  scope: 'district', sourceName: '', sourceUrl: '', lastVerifiedAt: '', photos: [],
};
const inputClass = 'min-h-12 w-full rounded-lg border border-slate-300 bg-white px-2 dark:border-slate-600 dark:bg-slate-800';
const buttonClass = 'min-h-11 rounded-lg border border-slate-300 px-3 font-semibold disabled:opacity-50 dark:border-slate-600';
const photoTypes = ['image/jpeg', 'image/png', 'image/webp'];

async function request(method = 'GET', record?: TourismPlaceRecord) {
  const response = await authenticatedFetch('/api/city/admin/tourism', {
    method, ...(record ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(record) } : {}),
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error || 'Tourism management is unavailable.');
  return body;
}

type Photo = NonNullable<TourismPlaceRecord['photos']>[number];

export function AdminTourismManagement({ adminUser }: { adminUser: User | null }) {
  const [rows, setRows] = useState<TourismPlaceRecord[]>([]);
  const [record, setRecord] = useState<TourismPlaceRecord>();
  const [originalPhotos, setOriginalPhotos] = useState<Photo[]>([]);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number>();
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [pendingPreviews, setPendingPreviews] = useState<string[]>([]);
  const task = useRef<UploadTask | undefined>(undefined);
  useEffect(() => () => { task.current?.cancel(); }, []);
  useEffect(() => {
    const previews = pendingFiles.map(file => URL.createObjectURL(file));
    setPendingPreviews(previews);
    return () => previews.forEach(url => URL.revokeObjectURL(url));
  }, [pendingFiles]);
  useEffect(() => {
    if (!adminUser) return;
    let active = true;
    void request().then(data => { if (active) setRows(data.places || []); })
      .catch(error => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, [adminUser]);

  const edit = (row: TourismPlaceRecord) => {
    setRecord({ ...row, category: tourismCategory(row.category), status: row.status || 'published' });
    setOriginalPhotos(row.photos || []);
    setPendingFiles([]);
    setMessage('');
  };
  const set = <K extends keyof TourismPlaceRecord>(key: K, value: TourismPlaceRecord[K]) =>
    setRecord(current => current && { ...current, [key]: value });
  const save = async () => {
    if (!record) return;
    setBusy(true);
    setMessage('');
    try {
      const { item } = await request('POST', record);
      setRows(current => [...current.filter(row => row.id !== item.id), item]);
      setRecord(item);
      setOriginalPhotos(item.photos || []);
      const remaining = new Set<string>((item.photos || []).map((photo: Photo) => photo.path));
      const removed = originalPhotos.filter(photo => !remaining.has(photo.path));
      const deletion = await Promise.allSettled(removed.map(photo => deleteObject(ref(storage, photo.path))));
      setMessage(deletion.some(result => result.status === 'rejected')
        ? 'Saved. Some removed photos could not be cleaned up in Storage.' : 'Attraction saved.');
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  };
  const upload = async () => {
    if (!record?.id || !pendingFiles.length) return;
    setBusy(true); setMessage(''); setProgress(0);
    try {
      for (const file of pendingFiles) {
        setProgress(0);
        const prepared = await compressImageFile(file, 1440);
        const suffix = prepared.type === 'image/webp' ? 'webp' : prepared.type === 'image/png' ? 'png' : 'jpg';
        const path = `tourism/${record.id}/${crypto.randomUUID()}.${suffix}`;
        const reference = ref(storage, path);
        const current = uploadBytesResumable(reference, prepared, { contentType: prepared.type });
        task.current = current;
        current.on('state_changed', snap => setProgress(Math.floor(100 * snap.bytesTransferred / snap.totalBytes)));
        await current;
        const url = await getDownloadURL(reference);
        setRecord(currentRecord => currentRecord && {
          ...currentRecord, photos: [...(currentRecord.photos || []), { path, url }],
          coverPhotoPath: currentRecord.coverPhotoPath || path,
        });
        setPendingFiles(currentFiles => currentFiles.filter(candidate => candidate !== file));
      }
      setMessage('Photos uploaded. Save the attraction to update the gallery.');
    } catch (error) {
      setMessage((error as { code?: string }).code === 'storage/canceled' ? 'Upload cancelled.' : 'Photo upload failed. Retry the remaining files.');
    } finally {
      setBusy(false); setProgress(undefined); task.current = undefined;
    }
  };
  const move = (index: number, delta: number) => {
    const photos = [...(record?.photos || [])];
    [photos[index], photos[index + delta]] = [photos[index + delta], photos[index]];
    set('photos', photos);
  };
  const textInputs = [
    ['name', 'English name'], ['nameBn', 'Bengali name'], ['locality', 'Locality'], ['district', 'District'], ['state', 'State'], ['address', 'Address'],
    ['visitingHours', 'Verified visiting hours'], ['entryFeeNote', 'Verified entry fees'], ['seasonalRestrictions', 'Seasonal closures'],
    ['visitorRestrictions', 'Visitor restrictions'], ['sourceName', 'Source publisher'], ['sourceUrl', 'Primary source URL'], ['officialBookingUrl', 'Official website'],
  ] as const;
  return <section className="grid gap-4 text-slate-900 dark:text-white">
    <h2 className="text-lg font-bold">Tourism Management</h2>
    <div className="flex flex-wrap gap-2">
      <label className="grow">Find attraction<input className={inputClass} type="search" value={search} onChange={event => setSearch(event.target.value)} /></label>
      <label>Publication status<select className={inputClass} value={filter} onChange={event => setFilter(event.target.value)}>
        {['all', 'draft', 'published', 'archived'].map(value => <option key={value}>{value}</option>)}
      </select></label>
      <button className={buttonClass} disabled={busy} onClick={() => edit(empty)}>Add attraction</button>
    </div>
    <div className="grid max-h-52 gap-1 overflow-auto">
      {rows.filter(row => (filter === 'all' || (row.status || 'published') === filter) &&
        tourismQuery(`${row.name} ${row.nameBn || ''} ${row.district}`).includes(tourismQuery(search))).map(row =>
          <button type="button" key={row.id} disabled={busy} onClick={() => edit(row)} className={`${buttonClass} text-left`}>
            {row.name} · {row.district} · {row.status || 'published'}
          </button>)}
    </div>
    {record && <form className="grid gap-3 rounded-xl border border-slate-300 p-3 dark:border-slate-600" onSubmit={event => { event.preventDefault(); void save(); }}>
      <h3 className="font-bold">{record.id ? 'Edit attraction' : 'New attraction'}</h3>
      <fieldset disabled={busy} className="grid gap-2 sm:grid-cols-2">
        {textInputs.map(([key, label]) => <label key={key}>{label}
          <input className={inputClass} value={record[key] || ''} onChange={event => set(key, event.target.value)} />
        </label>)}
        <label>Source links, one per line<textarea className={inputClass} defaultValue={record.sourceUrls?.join('\n')} key={record.id + record.sourceUrls?.join(',')}
          onBlur={event => set('sourceUrls', event.target.value.split(/\n/).map(value => value.trim()).filter(Boolean))} /></label>
        <label>Search aliases, comma separated<input className={inputClass} defaultValue={record.aliases?.join(', ')} key={record.id + record.aliases?.join(',')}
          onBlur={event => set('aliases', event.target.value.split(',').map(value => value.trim()).filter(Boolean))} /></label>
        {([['description', 'Short English description'], ['descriptionBn', 'Short Bengali description'], ['fullDescription', 'Full description']] as const)
          .map(([key, label]) => <label key={key}>{label}<textarea className={inputClass} value={record[key] || ''} onChange={event => set(key, event.target.value)} /></label>)}
        <label>Category<select className={inputClass} value={record.category} onChange={event => set('category', event.target.value as TourismPlaceRecord['category'])}>
          {tourismCategories.map(value => <option key={value}>{value}</option>)}
        </select></label>
        <label>Region<select className={inputClass} value={record.scope || 'district'} onChange={event => set('scope', event.target.value as TourismPlaceRecord['scope'])}>
          <option value="town">Jalpaiguri town</option><option value="district">Jalpaiguri district</option><option value="regional">Nearby region</option>
        </select></label>
        <label>Publication status<select className={inputClass} value={record.status} onChange={event => set('status', event.target.value as TourismPlaceRecord['status'])}>
          <option value="draft">Draft</option><option value="published">Published</option><option value="archived">Archived</option>
        </select></label>
        <label>Last verified date<input type="date" className={inputClass} value={record.lastVerifiedAt} onChange={event => set('lastVerifiedAt', event.target.value)} /></label>
        {(['lat', 'lng'] as const).map(key => <label key={key}>{key === 'lat' ? 'Latitude' : 'Longitude'}
          <input type="number" step="any" className={inputClass} value={record[key] ?? ''} onChange={event => set(key, event.target.value === '' ? null : event.target.valueAsNumber)} /></label>)}
        <label><input type="checkbox" checked={record.coordinatesVerified === true} onChange={event => set('coordinatesVerified', event.target.checked)} /> Coordinates verified</label>
        <label><input type="checkbox" checked={record.visitorDetailsVerified === true} onChange={event => set('visitorDetailsVerified', event.target.checked)} /> Visitor details verified</label>
        <label><input type="checkbox" checked={record.featured === true} onChange={event => set('featured', event.target.checked)} /> Featured</label>
      </fieldset>
      <h4 className="font-bold">Gallery</h4>
      {!record.id && <p>Save this attraction before uploading photos.</p>}
      {record.id && <input aria-label="Select tourism photos" type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy}
        onChange={event => {
          const files = [...(event.target.files || [])]; event.target.value = '';
          if (!files.length) return;
          if (files.some(file => !photoTypes.includes(file.type) || file.size > 10 * 1024 * 1024) || files.length + (record.photos?.length || 0) > 20) {
            setMessage('Choose up to 20 JPEG, PNG or WebP photos, each 10 MB or smaller.'); return;
          }
          setPendingFiles(files);
        }} />}
      {pendingPreviews.length > 0 && <div className="flex flex-wrap gap-2">{pendingPreviews.map((url, index) =>
        <img key={url} src={url} alt={pendingFiles[index]?.name || 'Upload preview'} className="h-16 w-20 rounded object-cover" />)}</div>}
      {pendingFiles.length > 0 && progress === undefined && <button type="button" className={buttonClass} disabled={busy} onClick={() => void upload()}>Upload selected photos</button>}
      {progress !== undefined && <div className="flex items-center gap-2"><progress aria-label="Photo upload progress" max={100} value={progress} />
        <button type="button" className={buttonClass} onClick={() => task.current?.cancel()}>Cancel upload</button></div>}
      <div className="grid gap-2 sm:grid-cols-2">
        {(record.photos || []).map((photo, index, photos) => <div className="rounded-lg border p-2" key={photo.path}>
          <img src={photo.url} alt={`Gallery image ${index + 1}`} className="aspect-[4/3] w-full rounded object-cover" />
          <div className="flex flex-wrap gap-1 pt-2 text-sm">
            <button type="button" className={buttonClass} disabled={busy || record.coverPhotoPath === photo.path}
              onClick={() => set('coverPhotoPath', photo.path)}>{record.coverPhotoPath === photo.path ? 'Cover' : 'Make cover'}</button>
            <button type="button" className={buttonClass} disabled={busy || index === 0} onClick={() => move(index, -1)} aria-label="Move earlier">↑</button>
            <button type="button" className={buttonClass} disabled={busy || index === photos.length - 1} onClick={() => move(index, 1)} aria-label="Move later">↓</button>
            <button type="button" className={buttonClass} disabled={busy} onClick={() => set('photos', photos.filter(item => item.path !== photo.path))}>Remove</button>
          </div>
        </div>)}
      </div>
      <button type="submit" className="min-h-12 rounded-xl bg-blue-700 px-4 font-bold text-white disabled:opacity-50" disabled={busy}>Save attraction</button>
    </form>}
    {message && <p role="status">{message}</p>}
  </section>;
}
