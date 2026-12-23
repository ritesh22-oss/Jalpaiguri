import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSachetCapXml, parseSachetFeedXml } from '../server/services/sachetFeed';

test('SACHET adapter keeps current CAP alerts only when the CAP area names Jalpaiguri', async () => {
  const sent = new Date(Date.now() - 10 * 60_000).toISOString();
  const effective = new Date(Date.now() - 5 * 60_000).toISOString();
  const expires = new Date(Date.now() + 60 * 60_000).toISOString();
  const capXml = (area: string, msgType = 'Alert') => `<?xml version="1.0"?>
    <alert><identifier>test-cap-2026-001</identifier><sender>NDMA SACHET</sender><sent>${sent}</sent>
    <status>Actual</status><msgType>${msgType}</msgType><info><event>Flood</event><urgency>Immediate</urgency>
    <severity>Severe</severity><certainty>Likely</certainty><effective>${effective}</effective><expires>${expires}</expires>
    <headline>Flood warning for ${area}</headline><description>Official river flood warning.</description>
    <instruction>Follow district administration instructions.</instruction><area><areaDesc>${area}</areaDesc>
    <polygon>26.4,88.6 26.5,88.7 26.4,88.6</polygon></area></info></alert>`;
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (input: RequestInfo | URL) => {
      const url = String(input);
      const area = url.includes('local') ? 'Jalpaiguri District' : 'Darjeeling District';
      return new Response(capXml(area), { status: 200, headers: { etag: `"${area}"` } });
    };
    const xml = `<rss><channel>
      <item><title>Flood warning Jalpaiguri</title><link>https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=local</link><pubDate>${sent}</pubDate></item>
      <item><title>Flood warning West Bengal</title><link>https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=other</link><pubDate>${sent}</pubDate></item>
    </channel></rss>`;
    const items = await parseSachetFeedXml(xml);
    assert.equal(items.length, 1);
    assert.equal(items[0].alertType, 'Flood Warning');
    assert.equal(items[0].severity, 'Warning');
    assert.equal(items[0].affectedLocality, 'Jalpaiguri District');
    assert.equal(items[0].officialInstructions, 'Follow district administration instructions.');
    assert.equal(items[0].issuedAt, sent);
    assert.equal(items[0].expiresAt, expires);
    assert.equal(items[0].capDetails?.urgency, 'Immediate');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('SACHET CAP parser preserves cancellation and source metadata for reconciliation', () => {
  const parsed = parseSachetCapXml('<alert><identifier>id1</identifier><sender>authority</sender><msgType>Cancel</msgType><status>Actual</status><references>authority,id0,2026-12-23T00:00:00Z</references><info><event>Flood</event><urgency>Past</urgency><severity>Severe</severity><certainty>Observed</certainty><area><areaDesc>Jalpaiguri</areaDesc></area></info></alert>');
  assert.equal(parsed?.msgType, 'Cancel');
  assert.equal(parsed?.references, 'authority,id0,2026-12-23T00:00:00Z');
  assert.equal(parsed?.areaDesc, 'Jalpaiguri');
});
