import React,{useState} from 'react';
import {ref,uploadBytes,getDownloadURL,deleteObject} from 'firebase/storage';
import {auth,storage} from '../../lib/firebase';
import {apiUrl} from '../../lib/apiUrl';
import {issueTypes} from '../../types/safety';

export async function safetyRequest(path:string,body?:object) {
  const token=await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Sign in to submit or review an observation.');
  const r=await fetch(apiUrl('/api/city/safety/'+path),{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  if (!r.ok) throw new Error((await r.json().catch(()=>({}))).error || 'Request could not be saved.');
  return r.json();
}
export const safetyInput='block mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-white';
export function WaterReportForm({point,setPoint,onPick,saved}:{point:{lat:number;lng:number}|null;setPoint:(p:{lat:number;lng:number})=>void;onPick:()=>void;saved:()=>void}) {
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const local=new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,16);
  async function submit(e:React.FormEvent<HTMLFormElement>) {
    e.preventDefault();const data=new FormData(e.currentTarget),user=auth.currentUser;
    if (!user || !point) {setMessage(user?'Select the observed location.':'Sign in to report conditions.');return;}
    setBusy(true);setMessage('');
    const file=data.get('photo') as File;
    let uploaded:ReturnType<typeof ref>|undefined;
    try {
      let photoUrl='';
      if(file?.size){
        const ext=({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'})[file.type];
        if(!ext || file.size>2097152) throw new Error('Choose a JPG, PNG or WebP photograph under 2 MB.');
        uploaded=ref(storage,'safety_evidence/'+user.uid+'/'+crypto.randomUUID()+'.'+ext);
        await uploadBytes(uploaded,file);photoUrl=await getDownloadURL(uploaded);
      }
      await safetyRequest('reports',{...point,type:data.get('type'),place:data.get('place'),description:data.get('description'),
        impact:data.get('impact'),observed:new Date(String(data.get('observed'))).toISOString(),photoUrl});
      uploaded=undefined;saved();
    } catch(err){setMessage(err instanceof Error?err.message:'Unable to submit.');if(uploaded) await deleteObject(uploaded).catch(()=>{});}
    finally {setBusy(false);}
  }
  return <form onSubmit={submit} className="grid gap-3 rounded-2xl border border-cyan-200 bg-white p-4 text-sm dark:border-slate-700 dark:bg-slate-800 sm:grid-cols-2">
    <h3 className="font-bold sm:col-span-2">Report an observation</h3>
    <label>What did you see?<select name="type" className={safetyInput}>{issueTypes.map(t=><option key={t}>{t}</option>)}</select></label>
    <label>Place or landmark<input required maxLength={90} name="place" className={safetyInput}/></label>
    <label>Observed at<input type="datetime-local" required defaultValue={local} name="observed" className={safetyInput}/></label>
    <label>Impact on access<input required maxLength={100} name="impact" placeholder="What could you see from your location?" className={safetyInput}/></label>
    <label className="sm:col-span-2">Description<textarea minLength={10} required maxLength={600} name="description" className={safetyInput}/></label>
    <label>Photograph (optional)<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" className={safetyInput}/></label>
    <div><p>{point?'Observation location selected':'Observation location required'}</p>
      <button type="button" onClick={onPick} className="p-2 text-sky-700 dark:text-sky-300">Pick on map</button>
      <button type="button" onClick={()=>navigator.geolocation?.getCurrentPosition(p=>{setPoint({lat:p.coords.latitude,lng:p.coords.longitude});setMessage('GPS location selected.');},()=>setMessage('GPS unavailable. Select the place on the map.'))} className="p-2 text-sky-700 dark:text-sky-300">Use GPS</button></div>
    <p className="text-xs sm:col-span-2">Report from a safe location. Never enter floodwater to take a photo.</p>
    <button disabled={busy} className="rounded-xl bg-sky-700 px-4 py-2 font-semibold text-white">{busy?'Submitting…':'Submit for review'}</button>
    <p role="status">{message}</p>
  </form>;
}

