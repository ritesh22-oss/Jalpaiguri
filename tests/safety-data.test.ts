import {test} from 'node:test';
import assert from 'node:assert/strict';
import {parseSachetFeedXml,parseSachetCapXml} from '../server/services/sachetFeed';
import {parseEarthquakes} from '../server/services/usgsEarthquakeFeed';
import {parseImd} from '../server/services/hazardEvidence';

test('SACHET HTML index links are fetched, namespace parsed, and truly local CAP status retained',async()=>{
 const original=globalThis.fetch;
 try {
  globalThis.fetch=async input=>new Response(`<cap:alert xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2"><cap:identifier>x</cap:identifier><cap:sender>SDMA</cap:sender><cap:sent>2026-12-23T10:00:00Z</cap:sent><cap:status>Actual</cap:status><cap:msgType>Alert</cap:msgType><cap:scope>Public</cap:scope><cap:info><cap:language>en-IN</cap:language><cap:category>Met</cap:category><cap:event>Flood</cap:event><cap:urgency>Immediate</cap:urgency><cap:severity>Severe</cap:severity><cap:certainty>Observed</cap:certainty><cap:effective>2026-12-23T10:00:00Z</cap:effective><cap:expires>2026-12-24T10:00:00Z</cap:expires><cap:headline>Karala flood warning</cap:headline><cap:instruction>Follow official directions</cap:instruction><cap:area><cap:areaDesc>Jalpaiguri</cap:areaDesc><cap:geocode><cap:valueName>LGD District Code</cap:valueName><cap:value>314</cap:value></cap:geocode></cap:area></cap:info></cap:alert>`,{status:200});
  const items=await parseSachetFeedXml('<html><body><div class="titleWithLine">CAP Integrated Alert System Warning Updates</div><dd><a href="https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=x">Flood</a></dd></body></html>');
  assert.equal(items.length,1);assert.equal(items[0].district,'Jalpaiguri');assert.equal(items[0].expiresAt,'2026-12-24T10:00:00.000Z');assert.equal(items[0].capDetails?.category,'Met');
  assert.equal(parseSachetCapXml('<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><alert/>'),null);
 } finally{globalThis.fetch=original;}
});
test('CAP requires published expiry and does not extend missing expirations',async()=>{
 const original=globalThis.fetch;
 try {globalThis.fetch=async()=>new Response('<alert><identifier>x</identifier><sender>a</sender><status>Actual</status><msgType>Alert</msgType><info><event>Flood</event><severity>Severe</severity><area><areaDesc>Jalpaiguri</areaDesc></area></info></alert>');
 assert.equal((await parseSachetFeedXml('<rss><channel><item><link>https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=x</link></item></channel></rss>')).length,0);
 }finally{globalThis.fetch=original;}
});
test('USGS filters validated recent earthquake points inside configured radius',()=>{
 const body={type:'FeatureCollection',features:[{id:'x',geometry:{type:'Point',coordinates:[88.72,26.52,5]},properties:{type:'earthquake',time:Date.now()-30000,mag:2,place:'Jalpaiguri',status:'reviewed',cdi:2,mmi:3,url:'https://earthquake.usgs.gov/earthquakes/eventpage/x'}},{id:'n',geometry:{type:'Point',coordinates:[88.72,26.52,0]},properties:{type:'quarry blast',time:Date.now()}}]};
 assert.equal(parseEarthquakes(body).length,1);assert.throws(()=>parseEarthquakes({...body,type:'x'}),/invalid/i);
});
test('IMD adapter only returns exact Jalpaiguri district rows with documented rainfall fields',()=>{
 const rows=[{District:'Jalpaiguri',Date:'2026-12-23','Daily Actual':'4.50'},{District:'Alipurduar',Date:'2026-12-23','Daily Actual':'30.0'}];
 assert.equal(parseImd(rows,'districtrainfall').length,1);assert.equal(parseImd(rows,'districtrainfall')[0].amountMm,4.5);
});
