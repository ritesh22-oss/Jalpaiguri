import { readFile, writeFile, mkdir, readFileSync } from 'node:fs';
import { promisify } from 'node:util';

const production = JSON.parse(readFileSync('firebase-applet-config.json', 'utf8'));
const project = process.argv[2];
if (!project || project === production.projectId || !/^[a-z][a-z0-9-]{4,29}$/.test(project)) {
  throw new Error('Supply the verified, separate Firebase staging project ID.');
}
const read = promisify(readFile);
const write = promisify(writeFile);
const dataGrant = "_privateDeveloperGrants/$(request.auth.uid)";
const identity = `request.auth != null &&
        request.auth.token.email == 'riteshganguly0911@gmail.com' &&
        request.auth.token.email_verified == true &&
        request.auth.token.firebase.sign_in_provider == 'google.com'`;

function gateRules(source, serviceDeclaration, accessFunction) {
  // Existing per-resource validation and ownership conditions are kept inside the preview gate.
  const gated = source.replace(/(\ballow\s+[a-z,\s]+:\s*if\s+)([\s\S]*?);/g,
    (_match, declaration, condition) => `${declaration}privatePreview() && (${condition});`);
  const rules = gated.replace(serviceDeclaration, serviceDeclaration + '\n' + accessFunction);
  const allows = [...rules.matchAll(/\ballow\s+[a-z,\s]+:\s*if\s+/g)].length;
  const checked = [...rules.matchAll(/\ballow\s+[a-z,\s]+:\s*if privatePreview\(\) &&/g)].length;
  if (checked !== allows || !checked || !rules.includes(accessFunction)) throw new Error('Could not verify every staging rules permission.');
  return rules;
}

await promisify(mkdir)('.myjpg-staging', { recursive: true });
await write('.myjpg-staging/firestore.rules', gateRules(await read('firestore.rules', 'utf8'),
  'match /databases/{database}/documents {', `
    function privatePreview() {
      return ${identity} &&
        get(/databases/$(database)/documents/${dataGrant}).data.authTime == request.auth.token.auth_time &&
        get(/databases/$(database)/documents/${dataGrant}).data.expiresAt > request.time;
    }`));
await write('.myjpg-staging/storage.rules', gateRules(await read('storage.rules', 'utf8'),
  'match /b/{bucket}/o {', `
    function privatePreview() {
      return ${identity} &&
        firestore.get(/databases/(default)/documents/${dataGrant}).data.authTime == request.auth.token.auth_time &&
        firestore.get(/databases/(default)/documents/${dataGrant}).data.expiresAt > request.time;
    }`));
await write('.myjpg-staging/firestore.indexes.json', await read('firestore.indexes.json', 'utf8'));
await write('.myjpg-staging/firebase.json', JSON.stringify({
  firestore: { rules: 'firestore.rules', indexes: 'firestore.indexes.json' },
  storage: { rules: 'storage.rules' },
}, null, 2));
console.log('Generated gated Firestore and Storage rules for a separate staging project.');
