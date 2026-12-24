import { Router } from 'express';
import { createHash } from 'node:crypto';
import { adminServices } from './firebaseAdmin';
import { requireFirebaseUser } from './phoneAuth';
import { issueTypes, type WaterReport } from '../src/types/safety';
import { insideRing, districtRing } from './services/districtGeometry';
import { floodHistory } from './data/floodHistory';
import { readEvidence, syncSafety } from './services/safetyMonitor';

export const safetyRouter=Router();
const maxAge=6*3600000;
const db=()=>adminServices().db;
const coll=()=>db().collection('safety_reports');
const iso=()=>new Date().toISOString();
const text=(v:unknown,len:number)=>typeof v==='string'?v.trim().slice(0,len):'';
export function publicReport(data:WaterReport) {
  const {id,type,place,impact,observed,lat,lng,status,evidence,verifiedAt}=data;
  const fresh=Date.now()-Date.parse(verifiedAt || observed)<maxAge;
  return {id,type,place,impact,observed,lat,lng,status:fresh || status==='resolved'?status:'stale',
    description:status==='pending'?'Awaiting evidence review.':data.description, evidence:evidence || '',verifiedAt:verifiedAt || null};
}
export async function currentReports() {
  const snap=await coll().where('observed','>=',new Date(Date.now()-86400000).toISOString()).orderBy('observed','desc').limit(100).get();
  return snap.docs.filter(d=>d.get('status')!=='rejected').map(d=>publicReport(d.data() as WaterReport));
}
safetyRouter.get('/monitor',async(_req,res)=>{
  const [sources,reports]=await Promise.all([readEvidence(),currentReports().catch(()=>null)]);
  res.json({sources,reports:reports || [],reportsAvailable:reports!==null,history:floodHistory});
});
safetyRouter.get('/sync',async(req,res)=>{
  if (!process.env.CRON_SECRET || req.get('Authorization')!=='Bearer '+process.env.CRON_SECRET) return res.sendStatus(401);
  try {const result=await syncSafety();return res.status(Object.values(result).includes('sync failed')?503:200).json(result);}
  catch {res.status(503).json({error:'Unable to persist monitoring state.'});}
});
class InputError extends Error {}
safetyRouter.post('/reports',requireFirebaseUser,async(req,res)=>{
  const uid=res.locals.firebaseUser.uid,b=req.body || {},{lat,lng}=b;
  const type=text(b.type,50),place=text(b.place,90),description=text(b.description,600),impact=text(b.impact,100);
  const observed=Date.parse(b.observed), now=Date.now();
  if (!issueTypes.some(v=>v===type) || !place || description.length<10 || !impact || !Number.isFinite(lat) || !Number.isFinite(lng) ||
    !insideRing([lng,lat],districtRing) || !(observed<=now+60000 && observed>=now-maxAge))
    return res.status(400).json({error:'Choose an observed location inside Jalpaiguri, a time within six hours, and describe its impact.'});
  const photoUrl=text(b.photoUrl,1500);
  if (photoUrl && !/^https:\/\/(firebasestorage\.googleapis\.com|storage\.googleapis\.com)\//.test(photoUrl)) return res.status(400).json({error:'Use an uploaded Firebase Storage photograph.'});
  try {
    const userRef=db().collection('safety_report_limits').doc(uid);
    const key=createHash('sha256').update([type,lat.toFixed(3),lng.toFixed(3)].join('|')).digest('hex');
    const dup=db().collection('safety_report_cells').doc(key);
    const report=coll().doc();
    await db().runTransaction(async tx=>{
      const [user,cell,sandbox]=await Promise.all([tx.get(userRef),tx.get(dup),tx.get(db().collection('_developerSessions').doc(uid))]);
      if (sandbox.get('active')===true) throw new InputError('Production reports are disabled in test sessions.');
      if (now-(user.get('last') || 0)<300000) throw new InputError('Please wait five minutes between reports.');
      if (now-(cell.get('last') || 0)<1800000) throw new InputError('A recent report already covers this location. Add a field update instead.');
      tx.set(userRef,{last:now});tx.set(dup,{last:now,id:report.id});
      tx.create(report,{id:report.id,type,place,lat,lng,description,impact,observed:new Date(observed).toISOString(),photoUrl,status:'pending',submittedAt:iso(),uid});
    });
    return res.status(201).json({id:report.id});
  } catch(err){return res.status(err instanceof InputError?409:503).json({error:err instanceof InputError?err.message:'Report could not be saved.'});}
});
safetyRouter.post('/reports/:id/update',requireFirebaseUser,async(req,res)=>{
  if (!['present','cleared'].includes(req.body?.condition) || text(req.body?.evidence,600).length<10) return res.status(400).json({error:'Describe what you observed.'});
  try {
    const uid=res.locals.firebaseUser.uid, ref=coll().doc(req.params.id);
    await db().runTransaction(async tx=>{
      const update=ref.collection('updates').doc(uid);
      const [report,last,sandbox]=await Promise.all([tx.get(ref),tx.get(update),tx.get(db().collection('_developerSessions').doc(uid))]);
      if (!report.exists || sandbox.get('active') || Date.now()-Date.parse(report.get('observed'))>86400000 || Date.now()-(last.get('atMs') || 0)<300000) throw new InputError('This update cannot be accepted at present.');
      const data={condition:req.body.condition,evidence:text(req.body.evidence,600),uid,at:iso(),atMs:Date.now()};
      tx.set(update,data);tx.create(ref.collection('audit').doc(),data);
      tx.update(ref,{lastFieldUpdate:{condition:data.condition,evidence:data.evidence,at:data.at}});
    });res.json({success:true});
  } catch(err){res.status(err instanceof InputError?409:503).json({error:'Unable to record field update.'});}
});
safetyRouter.use('/admin',requireFirebaseUser,(_req,res,next)=>{
  const u=res.locals.firebaseUser;
  if (u.admin===true || (u.email_verified && String(u.email).toLowerCase()==='riteshganguly0911@gmail.com')) next();
  else res.sendStatus(403);
});
safetyRouter.get('/admin',async(_req,res)=>{
  try {const [reports,logs,sources]=await Promise.all([coll().orderBy('observed','desc').limit(75).get(),db().collection('safety_notification_log').orderBy('at','desc').limit(15).get(),readEvidence()]);
    res.json({reports:reports.docs.map(d=>d.data()),logs:logs.docs.map(d=>d.data()),sources});}
  catch{res.status(503).json({error:'Review queue unavailable.'});}
});
safetyRouter.post('/admin/:id',async(req,res)=>{
  const status=req.body?.status,evidence=text(req.body?.evidence,600);
  if (!['verified','resolved','rejected'].includes(status) || evidence.length<12) return res.status(400).json({error:'Record the verification evidence.'});
  try {
    const ref=coll().doc(req.params.id);
    const batch=db().batch();
    batch.update(ref,{status,evidence,verifiedAt:iso()});
    batch.create(ref.collection('audit').doc(),{status,evidence,uid:res.locals.firebaseUser.uid,at:iso()});
    if (status === 'verified') {
      const report = await ref.get();
      const expiresMs = Date.parse(report.get('observed')) + maxAge;
      if (expiresMs > Date.now()) batch.set(db().collection('_safetyDispatch').doc('report_' + ref.id), {
        category:'weather', entityId:ref.id, priority:'normal', expiresMs,
        title:'Verified local incident', body:report.get('type') + ' · ' + report.get('place')
      });
    }
    await batch.commit();res.json({success:true});
  }catch{res.status(503).json({error:'Review could not be saved.'});}
});

