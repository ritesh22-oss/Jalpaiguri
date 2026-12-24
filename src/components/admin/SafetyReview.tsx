import React,{useEffect,useState} from 'react';
import {safetyInput,safetyRequest} from '../common/WaterReportForm';
export function SafetyReview() {
  const [data,setData]=useState<any>(null),[message,setMessage]=useState('');
  const load=()=>safetyRequest('admin').then(setData).catch(e=>setMessage(e.message));
  useEffect(()=>{void load();},[]);
  return <section className="rounded-xl border bg-white p-4 space-y-3 text-sm text-slate-900">
    <h3 className="font-bold">City Safety moderation</h3><p role="status">{message}</p>
    {data?.reports.map((r:any)=><details key={r.id}><summary>{r.place} · {r.type} · {r.status}</summary>
      <p>{r.description} · {r.impact}</p><p>Observed {r.observed}</p>
      {r.photoUrl && <a href={r.photoUrl} target="_blank" rel="noreferrer">View submitted photograph</a>}
      {r.lastFieldUpdate && <p>Witness update · {r.lastFieldUpdate.condition} · {r.lastFieldUpdate.evidence}</p>}
      <form onSubmit={async e=>{e.preventDefault();const form=new FormData(e.currentTarget);
        try{await safetyRequest('admin/'+r.id,{status:form.get('status'),evidence:form.get('evidence')});setMessage('Review saved.');await load();}catch(err){setMessage((err as Error).message);}}}>
        <select aria-label="Review decision" className={safetyInput} name="status"><option value="verified">Verify observation</option><option value="resolved">Verify clearance</option><option value="rejected">Reject</option></select>
        <input className={safetyInput} name="evidence" required minLength={12} placeholder="Evidence, source and observation time"/><button className="p-2 font-bold">Save review</button>
      </form></details>)}
    {data && !data.reports.length && <p>No reports in the review queue.</p>}
    <details><summary>Source checks and notification delivery</summary>
      {data?.sources.map((s:any)=><p key={s.id}>{s.name} · {s.state} · {s.detail}</p>)}
      {data?.logs.map((l:any)=><p key={l.event}>{l.event} · {l.state} · {l.at}</p>)}
    </details>
  </section>;
}

