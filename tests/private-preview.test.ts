import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isFreshDeveloperAuth, pinnedDeveloper } from '../server/privateDeveloper';
import { DEVELOPER_EMAIL, previewConfiguration } from '../server/previewConfiguration';
import { validateDeveloperPreviewUrl } from '../src/lib/previewEnvironment';

const config = {
  project: 'myjpg-private-staging',
  origin: 'http://127.0.0.1:4173',
  uid: 'approved-uid',
  googleSubject: 'approved-google-subject',
  bucket: 'myjpg-private-staging.firebasestorage.app',
  local: true,
};

const approvedToken = {
  aud: config.project,
  uid: config.uid,
  email: DEVELOPER_EMAIL,
  email_verified: true,
  auth_time: Math.floor(Date.now() / 1000),
  firebase: { sign_in_provider: 'google.com', identities: { 'google.com': [config.googleSubject] } },
} as any;

test('private preview config accepts only a separate project and local emulators in tests', () => {
  const env = {
    NODE_ENV: 'test',
    MYJPG_APP_ENV: 'staging',
    MYJPG_STAGING_ORIGIN: config.origin,
    FIREBASE_PROJECT_ID: config.project,
    MYJPG_COMMERCE_STAGING_PROJECT_ID: config.project,
    FIREBASE_DATABASE_ID: '(default)',
    FIREBASE_STORAGE_BUCKET: config.bucket,
    MYJPG_DEVELOPER_UID: config.uid,
    MYJPG_DEVELOPER_GOOGLE_SUB: config.googleSubject,
    FIRESTORE_EMULATOR_HOST: '127.0.0.1:8080',
    FIREBASE_AUTH_EMULATOR_HOST: '127.0.0.1:9099',
  };
  assert.deepEqual(previewConfiguration(env), { ...config });
  assert.throws(() => previewConfiguration({ ...env, FIREBASE_PROJECT_ID: 'gen-lang-client-0813805041' }), /incompatible resources/);
  assert.throws(() => previewConfiguration({ ...env, MYJPG_APP_ENV: 'production' }), /incompatible resources/);
});

test('developer identity requires the pinned project, UID, verified email and Google subject', () => {
  assert.equal(pinnedDeveloper(approvedToken, config), true);
  for (const patch of [
    { aud: 'production-project' },
    { uid: 'different-user' },
    { email: 'other@example.com' },
    { email_verified: false },
    { firebase: { ...approvedToken.firebase, sign_in_provider: 'password' } },
    { firebase: { sign_in_provider: 'google.com', identities: { 'google.com': ['other-subject'] } } },
  ]) assert.equal(pinnedDeveloper({ ...approvedToken, ...patch }, config), false);
});

test('fresh authentication is limited to a short window', () => {
  const now = Date.now();
  assert.equal(isFreshDeveloperAuth({ uid: config.uid, authTime: Math.floor(now / 1000) }, now), true);
  assert.equal(isFreshDeveloperAuth({ uid: config.uid, authTime: Math.floor(now / 1000) - 301 }, now), false);
  assert.equal(isFreshDeveloperAuth({ uid: config.uid, authTime: Math.floor(now / 1000) + 31 }, now), false);
});

test('developer preview links accept only a separate safe HTTPS origin', () => {
  assert.equal(validateDeveloperPreviewUrl('https://staging.myjpg.example'), 'https://staging.myjpg.example');
  for (const value of [
    undefined,
    '',
    'http://staging.myjpg.example',
    'https://jalpaiguri-9xup.vercel.app',
    'https://user:password@staging.myjpg.example',
    'https://staging.myjpg.example/path',
    'https://127.0.0.1',
  ]) assert.equal(validateDeveloperPreviewUrl(value), undefined);
});
