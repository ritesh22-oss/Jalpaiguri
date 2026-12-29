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
    releaseId: 'myjpg-web-114-abc12345',
    webVersion: '1.1.14',
    releaseSequence: 114,
    buildId: 'abc12345',
    gitCommit: 'abc123456789',
    channel: 'production',
    publishedAt: '2026-12-29T09:00:00Z',
    apiVersion: '1',
    minimumNativeVersionCode: 119,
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
  assert.equal(isApprovedUpdateUrl('http://jalpaiguri-9xup.vercel.app/web-release-manifest.json'), false);
  assert.equal(isApprovedUpdateUrl('https://evil.example.com/web-release-manifest.json'), false);
  assert.equal(isApprovedUpdateUrl('not-a-url'), false);
});

test('evaluateUpdate detects newer compatible web release', () => {
  const result = evaluateUpdate({ webSequence: 113, nativeVersionCode: 119 }, makeManifest({ releaseSequence: 114 }));
  assert.deepEqual(result, { kind: 'web', compatible: true });
});

test('evaluateUpdate prevents downgrades and ignores already-installed sequence', () => {
  assert.equal(
    evaluateUpdate({ webSequence: 114, nativeVersionCode: 119 }, makeManifest({ releaseSequence: 114 })).kind,
    'none'
  );
  assert.equal(
    evaluateUpdate({ webSequence: 120, nativeVersionCode: 119 }, makeManifest({ releaseSequence: 114 })).kind,
    'none'
  );
});

test('evaluateUpdate classifies minimumNativeVersionCode mismatch as native update', () => {
  const result = evaluateUpdate(
    { webSequence: 113, nativeVersionCode: 118 },
    makeManifest({ releaseSequence: 114, minimumNativeVersionCode: 119 })
  );
  assert.equal(result.kind, 'native');
  assert.equal(result.compatible, false);
});

test('evaluateUpdate blocks untrusted origins', () => {
  const result = evaluateUpdate(
    { webSequence: 113, nativeVersionCode: 119 },
    makeManifest({ approvedOrigin: 'https://evil.example.com', assetsManifestUrl: 'https://evil.example.com/m.json' })
  );
  assert.equal(result.kind, 'none');
  assert.equal(result.compatible, false);
});
