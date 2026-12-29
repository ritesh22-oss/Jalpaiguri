import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  APPROVED_UPDATE_ORIGIN,
  evaluateUpdate,
  isApprovedUpdateUrl,
  type UpdateManifest,
} from '../src/config/appVersion';

function makeManifest(overrides: Partial<UpdateManifest> = {}): UpdateManifest {
  return {
    releaseId: 'myjpg-web-115-abc12345',
    webVersion: '1.1.15',
    releaseSequence: 115,
    buildId: 'abc12345',
    gitCommit: 'abc123456789',
    channel: 'production',
    publishedAt: '2026-12-29T09:00:00Z',
    apiVersion: '1',
    minimumNativeVersionCode: 125,
    approvedOrigin: APPROVED_UPDATE_ORIGIN,
    assetsManifestUrl: `${APPROVED_UPDATE_ORIGIN}/web-release-manifest.json`,
    updateType: 'web',
    mandatory: false,
    releaseNotes: ['Test update'],
    status: 'published',
    ...overrides,
  };
}

test('isApprovedUpdateUrl strictly permits only the trusted MYJPG HTTPS origin', () => {
  assert.equal(isApprovedUpdateUrl(`${APPROVED_UPDATE_ORIGIN}/web-release-manifest.json`), true);
  assert.equal(isApprovedUpdateUrl('https://jalpaiguri-9xup.vercel.app/web-release-manifest.json'), false);
  assert.equal(isApprovedUpdateUrl('http://jalpaiguri-9xup.vercel.app/web-release-manifest.json'), false);
  assert.equal(isApprovedUpdateUrl('https://evil.example.com/web-release-manifest.json'), false);
  assert.equal(isApprovedUpdateUrl('not-a-url'), false);
});

test('evaluateUpdate detects newer compatible web release', () => {
  const result = evaluateUpdate({ webSequence: 114, nativeVersionCode: 125 }, makeManifest());
  assert.deepEqual(result, { kind: 'web', compatible: true });
});

test('the marketplace overhaul is offered to installed 1.1.16 APKs as a compatible web update', () => {
  const result = evaluateUpdate({ webSequence: 116, nativeVersionCode: 126 }, makeManifest({
    releaseId: 'myjpg-web-117-marketplace',
    webVersion: '1.1.17',
    releaseSequence: 117,
  }));
  assert.deepEqual(result, { kind: 'web', compatible: true });
});

test('evaluateUpdate ignores an installed release and still enforces native minimums', () => {
  assert.equal(
    evaluateUpdate({ webSequence: 115, nativeVersionCode: 125 }, makeManifest()).kind,
    'none'
  );
  assert.equal(
    evaluateUpdate({ webSequence: 120, nativeVersionCode: 124 }, makeManifest()).kind,
    'native'
  );
});

test('evaluateUpdate classifies minimumNativeVersionCode mismatch as native update', () => {
  const result = evaluateUpdate(
    { webSequence: 114, nativeVersionCode: 124 },
    makeManifest()
  );
  assert.equal(result.kind, 'native');
  assert.equal(result.compatible, false);
});

test('evaluateUpdate blocks untrusted origins', () => {
  const result = evaluateUpdate(
    { webSequence: 114, nativeVersionCode: 125 },
    makeManifest({ approvedOrigin: 'https://evil.example.com', assetsManifestUrl: 'https://evil.example.com/m.json' })
  );
  assert.equal(result.kind, 'none');
  assert.equal(result.compatible, false);
});
