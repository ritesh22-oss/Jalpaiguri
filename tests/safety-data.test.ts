import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseSachetFeedXml, parseSachetCapXml } from '../server/services/sachetFeed';
import { parseEarthquakes } from '../server/services/usgsEarthquakeFeed';
import { parseImd } from '../server/services/hazardEvidence';

const NOW_MS = Date.parse('2026-12-25T00:00:00Z');
const CAP_BASE_URL = 'https://sachet.ndma.gov.in/cap_public_website/FetchXMLFile?identifier=';

function buildCapXml(opts: {
  identifier: string;
  sender?: string;
  sent?: string;
  effective?: string;
  expires?: string;
  msgType?: string;
  status?: string;
  scope?: string;
  references?: string;
  event?: string;
  severity?: string;
  headline?: string;
  areaDesc?: string;
  lgdCode?: string;
}) {
  const sender = opts.sender ?? 'SDMA';
  const sent = opts.sent ?? '2026-12-24T12:00:00Z';
  const msgType = opts.msgType ?? 'Alert';
  const status = opts.status ?? 'Actual';
  const scope = opts.scope ?? 'Public';
  const event = opts.event ?? 'Flood';
  const severity = opts.severity ?? 'Severe';
  const headline = opts.headline ?? 'Karala flood warning';
  const areaDesc = opts.areaDesc ?? 'Jalpaiguri';
  const lgdCode = opts.lgdCode ?? '314';

  return `<cap:alert xmlns:cap="urn:oasis:names:tc:emergency:cap:1.2">
    <cap:identifier>${opts.identifier}</cap:identifier>
    <cap:sender>${sender}</cap:sender>
    <cap:sent>${sent}</cap:sent>
    <cap:status>${status}</cap:status>
    <cap:msgType>${msgType}</cap:msgType>
    <cap:scope>${scope}</cap:scope>
    ${opts.references ? `<cap:references>${opts.references}</cap:references>` : ''}
    <cap:info>
      <cap:language>en-IN</cap:language>
      <cap:category>Met</cap:category>
      <cap:event>${event}</cap:event>
      <cap:urgency>Immediate</cap:urgency>
      <cap:severity>${severity}</cap:severity>
      <cap:certainty>Observed</cap:certainty>
      ${opts.effective !== undefined ? `<cap:effective>${opts.effective}</cap:effective>` : ''}
      ${opts.expires !== undefined ? `<cap:expires>${opts.expires}</cap:expires>` : ''}
      <cap:headline>${headline}</cap:headline>
      <cap:instruction>Follow official directions</cap:instruction>
      <cap:area>
        <cap:areaDesc>${areaDesc}</cap:areaDesc>
        <cap:geocode>
          <cap:valueName>LGD District Code</cap:valueName>
          <cap:value>${lgdCode}</cap:value>
        </cap:geocode>
      </cap:area>
    </cap:info>
  </cap:alert>`;
}

function buildHtmlIndex(ids: string[]) {
  const links = ids.map((id) => `<dd><a href="${CAP_BASE_URL}${id}">${id}</a></dd>`).join('');
  return `<html><body><div class="titleWithLine">CAP Integrated Alert System Warning Updates</div>${links}</body></html>`;
}

function buildRssIndex(ids: string[]) {
  const items = ids.map((id) => `<item><link>${CAP_BASE_URL}${id}</link></item>`).join('');
  return `<rss><channel>${items}</channel></rss>`;
}

test('SACHET HTML index links are fetched, namespace parsed, and active local CAP status retained', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response(
        buildCapXml({
          identifier: 'active-jal-1',
          sent: '2026-12-24T10:00:00Z',
          effective: '2026-12-24T12:00:00Z',
          expires: '2026-12-25T18:00:00Z',
        }),
        { status: 200 }
      );
    const items = await parseSachetFeedXml(buildHtmlIndex(['active-jal-1']), { nowMs: NOW_MS });
    assert.equal(items.length, 1);
    assert.equal(items[0].district, 'Jalpaiguri');
    assert.equal(items[0].expiresAt, '2026-12-25T18:00:00.000Z');
    assert.equal(items[0].capDetails?.category, 'Met');
    assert.equal(
      parseSachetCapXml('<!DOCTYPE x [<!ENTITY e SYSTEM "file:///etc/passwd">]><alert/>'),
      null
    );
  } finally {
    globalThis.fetch = original;
  }
});

test('CAP excludes expired alerts relative to injected nowMs', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response(
        buildCapXml({
          identifier: 'expired-jal-1',
          sent: '2026-12-23T10:00:00Z',
          effective: '2026-12-23T10:00:00Z',
          expires: '2026-12-24T23:59:59Z',
        }),
        { status: 200 }
      );
    const items = await parseSachetFeedXml(buildRssIndex(['expired-jal-1']), { nowMs: NOW_MS });
    assert.equal(items.length, 0);
  } finally {
    globalThis.fetch = original;
  }
});

test('CAP excludes future-effective alerts until their effective window starts', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response(
        buildCapXml({
          identifier: 'future-jal-1',
          sent: '2026-12-24T10:00:00Z',
          effective: '2026-12-25T06:00:00Z',
          expires: '2026-12-26T10:00:00Z',
        }),
        { status: 200 }
      );
    const beforeEffective = await parseSachetFeedXml(buildRssIndex(['future-jal-1']), { nowMs: NOW_MS });
    assert.equal(beforeEffective.length, 0);

    const duringEffective = await parseSachetFeedXml(buildRssIndex(['future-jal-1']), {
      nowMs: Date.parse('2026-12-25T07:00:00Z'),
    });
    assert.equal(duringEffective.length, 1);
  } finally {
    globalThis.fetch = original;
  }
});

test('CAP Cancel message retracts referenced active alert', async () => {
  const original = globalThis.fetch;
  const activeSent = '2026-12-24T10:00:00Z';
  const map: Record<string, string> = {
    'orig-jal-1': buildCapXml({
      identifier: 'orig-jal-1',
      sender: 'SDMA',
      sent: activeSent,
      effective: activeSent,
      expires: '2026-12-26T10:00:00Z',
    }),
    'cancel-jal-1': buildCapXml({
      identifier: 'cancel-jal-1',
      sender: 'SDMA',
      sent: '2026-12-24T20:00:00Z',
      msgType: 'Cancel',
      references: `SDMA,orig-jal-1,${activeSent}`,
      effective: '2026-12-24T20:00:00Z',
      expires: '2026-12-26T10:00:00Z',
    }),
  };
  try {
    globalThis.fetch = async (input) => {
      const id = new URL(String(input)).searchParams.get('identifier') || '';
      return new Response(map[id] || '', { status: map[id] ? 200 : 404 });
    };
    const items = await parseSachetFeedXml(buildRssIndex(['orig-jal-1', 'cancel-jal-1']), {
      nowMs: NOW_MS,
    });
    assert.equal(items.length, 0);
  } finally {
    globalThis.fetch = original;
  }
});

test('CAP rejects invalid or unparseable sent, effective, and expires timestamps', async () => {
  const original = globalThis.fetch;
  const map: Record<string, string> = {
    'bad-sent-1': buildCapXml({
      identifier: 'bad-sent-1',
      sent: 'not-a-date',
      expires: '2026-12-26T10:00:00Z',
    }),
    'bad-exp-1': buildCapXml({
      identifier: 'bad-exp-1',
      sent: '2026-12-24T10:00:00Z',
      expires: 'invalid-expiry',
    }),
    'bad-eff-1': buildCapXml({
      identifier: 'bad-eff-1',
      sent: '2026-12-24T10:00:00Z',
      effective: 'bad-effective',
      expires: '2026-12-26T10:00:00Z',
    }),
  };
  try {
    globalThis.fetch = async (input) => {
      const id = new URL(String(input)).searchParams.get('identifier') || '';
      return new Response(map[id] || '', { status: 200 });
    };
    const items = await parseSachetFeedXml(
      buildRssIndex(['bad-sent-1', 'bad-exp-1', 'bad-eff-1']),
      { nowMs: NOW_MS }
    );
    assert.equal(items.length, 0);
  } finally {
    globalThis.fetch = original;
  }
});

test('CAP requires published expiry and does not extend missing expirations', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      new Response(
        '<alert><identifier>no-exp-1</identifier><sender>a</sender><sent>2026-12-24T10:00:00Z</sent><status>Actual</status><msgType>Alert</msgType><info><event>Flood</event><severity>Severe</severity><area><areaDesc>Jalpaiguri</areaDesc></area></info></alert>'
      );
    assert.equal(
      (await parseSachetFeedXml(buildRssIndex(['no-exp-1']), { nowMs: NOW_MS })).length,
      0
    );
  } finally {
    globalThis.fetch = original;
  }
});

test('SACHET source unavailability (HTTP 500 or network error) returns empty without inventing alerts', async () => {
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response('upstream unavailable', { status: 500 });
    assert.deepEqual(await parseSachetFeedXml(buildRssIndex(['http-err-1']), { nowMs: NOW_MS }), []);

    globalThis.fetch = async () => {
      throw new Error('network down');
    };
    assert.deepEqual(await parseSachetFeedXml(buildRssIndex(['net-err-1']), { nowMs: NOW_MS }), []);
  } finally {
    globalThis.fetch = original;
  }
});

test('CAP deduplicates duplicate links and identical sender/identifier/sent entries', async () => {
  const original = globalThis.fetch;
  const sharedPayload = buildCapXml({
    identifier: 'dup-shared-id',
    sender: 'SDMA',
    sent: '2026-12-24T10:00:00Z',
    effective: '2026-12-24T10:00:00Z',
    expires: '2026-12-26T10:00:00Z',
  });
  try {
    globalThis.fetch = async () => new Response(sharedPayload, { status: 200 });
    const items = await parseSachetFeedXml(
      buildRssIndex(['dup-link-a', 'dup-link-a', 'dup-link-b']),
      { nowMs: NOW_MS }
    );
    assert.equal(items.length, 1);
    assert.equal(items[0].capDetails?.identifier, 'dup-shared-id');
  } finally {
    globalThis.fetch = original;
  }
});

test('USGS filters validated recent earthquake points inside configured radius', () => {
  const body = {
    type: 'FeatureCollection',
    features: [
      {
        id: 'x',
        geometry: { type: 'Point', coordinates: [88.72, 26.52, 5] },
        properties: {
          type: 'earthquake',
          time: Date.now() - 30000,
          mag: 2,
          place: 'Jalpaiguri',
          status: 'reviewed',
          cdi: 2,
          mmi: 3,
          url: 'https://earthquake.usgs.gov/earthquakes/eventpage/x',
        },
      },
      {
        id: 'n',
        geometry: { type: 'Point', coordinates: [88.72, 26.52, 0] },
        properties: { type: 'quarry blast', time: Date.now() },
      },
    ],
  };
  assert.equal(parseEarthquakes(body).length, 1);
  assert.throws(() => parseEarthquakes({ ...body, type: 'x' }), /invalid/i);
});

test('IMD adapter only returns exact Jalpaiguri district rows with documented rainfall fields', () => {
  const rows = [
    { District: 'Jalpaiguri', Date: '2026-12-23', 'Daily Actual': '4.50' },
    { District: 'Alipurduar', Date: '2026-12-23', 'Daily Actual': '30.0' },
  ];
  assert.equal(parseImd(rows, 'districtrainfall').length, 1);
  assert.equal(parseImd(rows, 'districtrainfall')[0].amountMm, 4.5);
});
