import type { SafetyEvidence } from '../../src/types/safety';
const august2023 = 'https://madhyamamonline.com/india/river-water-enters-bengals-jalpaiguri-town-heavy-rain-deluge-1196359';
const august2015 = 'https://timesofnorth.in/2015/08/31/grim-flood-situation-in-jalpaiguri-town/';
export const floodHistory: SafetyEvidence[] = [
  ['2023-08-26','Paresh Mitra Colony','Homes flooded and residents displaced in Ward 25 as river levels rose.','Madhyamam',august2023],
  ['2023-08-26','District Hospital surroundings','Waterlogging outside the hospital disrupted access for patients and families.','Madhyamam',august2023],
  ['2015-08-31','Raikatpara','The report describes inundation during the Karala backwater episode.','Times of North',august2015],
  ['2015-08-31','Paresh Mitra Colony','The colony was among the places reported flooded.','Times of North',august2015],
  ['2015-08-31','District Hospital surroundings','The outpatient department was reported inundated.','Times of North',august2015],
  ['2003-07-01','Jalpaiguri municipality','Flooding displaced residents across seven wards. Town rainfall reached 197.8 mm by 17:30. Individual ward totals were not reported.','The Telegraph','https://www.telegraphindia.com/west-bengal/jalpaiguri-drowns-as-skies-open-up/cid/814948']
].map(([published,place,detail,source,url]) => ({
  ...(place==='District Hospital surroundings' ? {lat:26.5288481,lng:88.7259514} : {}),
  id:published+'-'+place, layer:'Historical susceptibility', place, title:'Documented inundation', published, source, url, detail
}));

