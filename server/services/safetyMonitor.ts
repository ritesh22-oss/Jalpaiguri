import { randomUUID, createHash } from 'node:crypto';
import { getMessaging } from 'firebase-admin/messaging';
import { adminServices } from '../firebaseAdmin';
import { adapters, initialSource } from './hazardEvidence';
import { getSachetFeedState } from './sachetFeed';
import { getRegionalEarthquakes } from './usgsEarthquakeFeed';
import type { SafetySource } from '../../src/types/safety';

const memory = new Map<string,{at:number;data:any}>();
async function snapshot(id:string) {
  const last = memory.get(id);
  if (last && Date.now()-last.at < 60000) return last.data;
  try {
    const doc=await adminServices().db.collection('safety_sources').doc(id).get();
    if (doc.exists && doc.get('payload')) {
      const data=JSON.parse(doc.get('payload'));
      memory.set(id,{at:Date.now(),data});
      return data;
    }
  } catch { /* previous local copy is still useful during outages */ }
  return last?.data || null;
}
export async function readSachet() {
  const stored=await snapshot('sachet');
  if (!stored) return getSachetFeedState();
  return {...stored,available:stored.available && Date.now()-Date.parse(stored.checkedAt)<20*60000};
}
export async function readQuakes() {
  const stored=await snapshot('usgs');
  const data=stored || await getRegionalEarthquakes();
  return {...data,available:data.available && Date.now()-Date.parse(data.checkedAt)<20*60000,
    items:data.items.filter((i:any)=>Date.parse(i.occurredAt)>Date.now()-86400000)};
}
export async function readEvidence():Promise<SafetySource[]> {
  return Promise.all(adapters.map(async a=>{
    if (!a.configured()) return initialSource(a);
    const stored:SafetySource=await snapshot(a.id) || initialSource(a);
    const delayed=stored.state==='available' && Date.now()-Date.parse(stored.checkedAt!)>Math.max(a.interval*2,1800000);
    return {...stored,state:delayed?'delayed':stored.state,items:stored.items.filter(i=>!i.expires || Date.parse(i.expires)>Date.now())};
  }));
}

type Push = { id:string; title:string; body:string; url:string; channel:string; expires:number; target:string };
export async function sendSafetyPush(p:Push) {
  const {db,auth}=adminServices();
  if (p.expires <= Date.now()) return;
  const ref=db.collection('safety_notification_log').doc(createHash('sha256').update(p.id).digest('hex'));
  const event = db.collection('_safetyDispatch').doc(ref.id);
  try {
    await event.create({entityId:p.target, title:p.title, body:p.body, expiresMs:p.expires,
      category:/weather|flood/.test(p.channel) ? 'weather' : 'emergency',
      priority:/disaster|flood/.test(p.channel) ? 'high' : 'normal'});
  } catch (err) {if ((err as {code:number}).code !== 6) throw err;}
  // Claim once before sending. Ambiguous delivery stays recorded for operator review.
  try { await ref.create({event:p.id,state:'sending',source:p.url,at:new Date().toISOString()}); }
  catch (err) { if ((err as {code:number}).code===6) return; throw err; }
  try {
    const receipt=await getMessaging(auth.app).send({topic:'myjpg_city_safety',data:{
      title:p.title,body:p.body,channelId:p.channel,category:'emergency',type:'CITY_SAFETY',entityId:p.target,
      notificationId:ref.id,deepLink:'/alerts?id='+encodeURIComponent(p.target),sourceUrl:p.url
    },android:{priority:['myjpg_disaster_alerts','myjpg_flood_waterlogging'].includes(p.channel)?'high':'normal',ttl:Math.max(1,Math.min(86400000,p.expires-Date.now()))}});
    await ref.update({state:'accepted',receipt});
  } catch (err) { await ref.update({state:'delivery unconfirmed'}); throw err; }
}

export async function syncSafety() {
  const {db}=adminServices();
  async function update(id:string,interval:number,fetcher:(previous:any)=>Promise<any>) {
    const ref=db.collection('safety_sources').doc(id), token=randomUUID(), now=Date.now();
    const claim=await db.runTransaction(async tx=>{
      const doc=await tx.get(ref);
      if ((doc.get('nextCheck') || 0)>now || (doc.get('leaseUntil') || 0)>now) return null;
      tx.set(ref,{lease:token,leaseUntil:now+90000},{merge:true});
      return {previous:doc.get('payload')?JSON.parse(doc.get('payload')):null};
    });
    if (!claim) return 'skipped';
    const data=await fetcher(claim.previous);
    const committed=await db.runTransaction(async tx=>{
      const current=await tx.get(ref);
      if (current.get('lease')!==token) return false;
      const failed=data.available===false || data.state==='unavailable';
      const failures=failed?(current.get('failures') || 0)+1:0;
      tx.set(ref,{payload:JSON.stringify(data),leaseUntil:0,failures,nextCheck:Date.now()+(failed?Math.min(interval,60000*2**Math.min(failures,6)):interval)});
      return true;
    });
    if (!committed) return 'superseded';
    memory.set(id,{at:Date.now(),data});
    if (id==='sachet' && data.available && !data.capFetchFailures) {
      for (const a of data.items) if (['Warning','Critical'].includes(a.severity) || a.capDetails?.msgType==='Update') {
        await sendSafetyPush({id:a.id,title:'Official warning · '+a.title,body:a.affectedLocality+' · '+a.sourceName,url:a.sourceUrl,
          channel:a.alertType==='Flood Warning'?'myjpg_flood_waterlogging':a.alertType==='Heavy Rainfall'?'myjpg_weather_advisories':'myjpg_disaster_alerts',
          target:a.id,expires:Date.parse(a.expiresAt)});
      }
    }
    if (id==='usgs' && data.available) {
      for (const e of data.items) if (e.status==='reviewed' && e.magnitude>=4 && e.distanceKm<=300 && Date.now()-Date.parse(e.occurredAt)<3600000)
        await sendSafetyPush({id:e.id,title:'Detected regional earthquake · USGS',body:'M'+e.magnitude+' · '+e.place+' · '+e.distanceKm+' km from Jalpaiguri',url:e.url,channel:'myjpg_earthquake_updates',expires:Date.parse(e.occurredAt)+3600000,target:e.id});
    }
    return data.state || (data.available?'available':'unavailable');
  }
  async function retain(feed:any,previous:any) {
    return feed.available || !previous ? feed : {...feed,items:previous.items,fetchedAt:previous.fetchedAt};
  }
  const jobs=[
    {id:'sachet',task:update('sachet',300000,async prev=>retain(await getSachetFeedState(),prev))},
    {id:'usgs',task:update('usgs',300000,async prev=>retain(await getRegionalEarthquakes(),prev))},
    ...adapters.filter(a=>a.configured()).map(a=>({id:a.id,task:update(a.id,a.interval,async previous=>{
      const checkedAt=new Date().toISOString();
      const source=initialSource(a);
      try { return {...source,items:await a.run(),state:'available',checkedAt,fetchedAt:checkedAt,detail:''}; }
      catch(err) {return {...(previous || source),state:'unavailable',checkedAt,detail:err instanceof Error?err.message:'Provider unavailable'};}
    })}))
  ];
  const results=await Promise.allSettled(jobs.map(j=>j.task));
  return Object.fromEntries(results.map((r,i)=>[jobs[i].id,r.status==='fulfilled'?r.value:'sync failed']));
}

