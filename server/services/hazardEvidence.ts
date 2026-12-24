import type { SafetyEvidence, SafetySource } from '../../src/types/safety';
import { districtRing, insideRing } from './districtGeometry';
import { cityPulseService } from './cityPulseService';

type Adapter = { id:string; name:string; interval:number; configured:()=>boolean; run:()=>Promise<SafetyEvidence[]> };
const imdBase = 'https://api.imd.gov.in/api/v1/';
const googleBase = 'https://floodforecasting.googleapis.com/v1/';
async function json(url: string, options: RequestInit = {}) {
  const response = await fetch(url,{...options,redirect:'error',signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw new Error('Provider returned HTTP '+response.status);
  return response.json();
}
const rainCodes: Record<string,string> = {'2':'Heavy rain','4':'Thunderstorm or lightning','16':'Very heavy rain','17':'Extremely heavy rain'};
export function parseImd(rows: any, endpoint: string): SafetyEvidence[] {
  if (!Array.isArray(rows) || !rows.length || !rows.some(row => row?.District || row?.Station)) throw new Error('Unrecognized IMD listing');
  return rows.flatMap((row): SafetyEvidence[] => {
    if (!/^jalpaiguri$/i.test(String(row.District || row.Station || '').trim()) || !/^\d{4}-\d{2}-\d{2}$/.test(row.Date) || !Number.isFinite(Date.parse(row.Date))) return [];
    const id = endpoint+'-'+row.Date, source='India Meteorological Department', url=imdBase+endpoint;
    const base = {id,source,url,place: endpoint === 'stationnowcast' ? 'Jalpaiguri station' : 'Jalpaiguri district'};
    if (endpoint === 'districtrainfall') {
      const raw = String(row['Daily Actual'] ?? '').trim();
      if (!/^\d+(\.\d+)?$/.test(raw)) return [];
      const amountMm = Number(raw);
      return [{...base, layer:'Rainfall', title:amountMm+' mm daily rainfall', detail:'District total for the IMD reporting date.', observed:row.Date,amountMm}];
    }
    if (endpoint === 'districtwarning') {
      const names = String(row.Day_1 || '').split(',').map(c => rainCodes[c.trim()]).filter(Boolean);
      if (!names.length) return [];
      return [{...base, layer:'Weather forecasts', title:names.join(' · '), detail:'IMD day-one district warning bulletin.', issued:row.Date}];
    }
    const time = (v:unknown) => {
      const match = /^(\d{2}):?(\d{2})$/.exec(String(v ?? ''));
      return match ? Date.parse(row.Date+'T'+match[1]+':'+match[2]+':00+05:30') : NaN;
    };
    const issued = time(row.toi), expiry = time(row.Vupto);
    if (!row.message || !Number.isFinite(issued) || !Number.isFinite(expiry) || expiry <= issued) return [];
    return [{...base,layer:'Weather forecasts',title:'IMD nowcast',detail:String(row.message),issued:new Date(issued).toISOString(),expires:new Date(expiry).toISOString()}];
  });
}
function imd(endpoint:string, name:string, interval:number): Adapter {
  return {id:endpoint,name,interval,configured:()=>Boolean(process.env.IMD_API_KEY && process.env.IMD_AUTH_HEADER),run:async()=>{
    const header = process.env.IMD_AUTH_HEADER!;
    if (!/^[A-Za-z][A-Za-z0-9-]*$/.test(header)) throw new Error('Invalid IMD credential header');
    return parseImd(await json(imdBase+endpoint,{headers:{[header]:(process.env.IMD_AUTH_PREFIX ? process.env.IMD_AUTH_PREFIX+' ' : '')+process.env.IMD_API_KEY}}),endpoint);
  }};
}
async function riverForecasts(): Promise<SafetyEvidence[]> {
  const headers = {'X-Goog-Api-Key':process.env.GOOGLE_FLOOD_FORECASTING_API_KEY!, 'Content-Type':'application/json'};
  const coords = districtRing.slice(0,-1);
  // Google spherical loops enclose the area to the left of the ordered vertices.
  if (coords.reduce((area,p,i) => {const q=coords[(i+1)%coords.length];return area+p[0]*q[1]-q[0]*p[1];},0)<0) coords.reverse();
  const vertices=coords.map(([longitude,latitude])=>({latitude,longitude}));
  const gauges = new Map<string,any>();
  let pageToken='';
  do {
    const page=await json(googleBase+'gauges:searchGaugesByArea',{method:'POST',headers,body:JSON.stringify({loop:{vertices},pageSize:500,pageToken})});
    if (page.gauges !== undefined && !Array.isArray(page.gauges)) throw new Error('Invalid gauge listing');
    for (const g of page.gauges || []) if (g.gaugeId && insideRing([g.location?.longitude,g.location?.latitude],districtRing)) gauges.set(g.gaugeId,g);
    pageToken=page.nextPageToken || '';
  } while(pageToken);
  const records:SafetyEvidence[]=[];
  const ids=[...gauges.keys()];
  for (const [id,g] of gauges) records.push({id,layer:'River gauges',place:g.siteName || g.river || 'District gauge',title:g.river || 'Monitoring station',detail:'Gauge location. '+(g.hasModel?'Hydrological model available.':''),lat:g.location.latitude,lng:g.location.longitude,source:g.source || 'Google Flood Forecasting',url:'https://sites.research.google/floods/'});
  for (let i=0;i<ids.length;i+=50) {
    const url=new URL(googleBase+'floodStatus:queryLatestFloodStatusByGaugeIds');
    ids.slice(i,i+50).forEach(id=>url.searchParams.append('gaugeIds',id));
    const page=await json(url.href,{headers});
    for (const s of page.floodStatuses || []) {
      const g=gauges.get(s.gaugeId), start=s.forecastTimeRange?.start, end=s.forecastTimeRange?.end;
      if (!g || !(Date.parse(start)<Date.parse(end)) || !Number.isFinite(Date.parse(s.issuedTime))) continue;
      records.push({id:'forecast-'+s.gaugeId,layer:'River forecasts',place:g.siteName || g.river || 'District gauge',title:String(s.severity || 'Forecast issued'),detail:[s.forecastTrend,s.qualityVerified?'Provider quality verified':'Quality unverified'].filter(Boolean).join(' · '),issued:s.issuedTime,validFrom:start,expires:end,lat:g.location.latitude,lng:g.location.longitude,source:s.source || 'Google Flood Forecasting',url:'https://sites.research.google/floods/'});
    }
  }
  return records;
}
export const adapters:Adapter[]=[
  imd('districtrainfall','IMD district rainfall',3600000),imd('districtwarning','IMD district warnings',3600000),
  imd('districtnowcast','IMD district nowcast',900000),imd('stationnowcast','IMD station nowcast',900000),
  {id:'google-rivers', name:'Google river forecasts',interval:3600000,configured:()=>process.env.GOOGLE_FLOOD_FORECASTING_ENABLED==='true' && !!process.env.GOOGLE_FLOOD_FORECASTING_API_KEY,run:riverForecasts},
  {id:'local-news',name:'Regional reporting',interval:900000,configured:()=>true,run:async()=>{
    const {items}=await cityPulseService.getCachedNews();
    return items.filter(n=>n.verificationStatus==='verified' && n.sources.length && Date.now()-Date.parse(n.publishedAt)<3*86400000 &&
      /flood|waterlog|road closure|বন্যা|জলমগ্ন|জলাবদ্ধ/i.test(n.title+' '+n.titleBn)).map(n=>({
        id:n.id,layer:'Media reports',title:n.title,detail:n.summary,place:n.locality,source:n.sources[0].publisher,url:n.sources[0].url,published:n.publishedAt
      }));
  }}
];
export function initialSource(a:Adapter):SafetySource {
  return {id:a.id,name:a.name,state:a.configured()?'unavailable':'requires access',checkedAt:null,fetchedAt:null,items:[],detail:a.configured()?'Awaiting first scheduled check.':'Provider access is not configured.'};
}

