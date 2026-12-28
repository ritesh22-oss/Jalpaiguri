import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { releaseCallback } from './release-transport.mjs';

const [command] = process.argv.slice(2);
const { REVIEWED_COMMIT: commit, RELEASE_OPERATION: operation, RELEASE_REQUEST_ID: requestId, VERCEL_TOKEN: token } = process.env;
if (!/^[a-f0-9]{40}$/.test(commit || '') || !/^[0-9a-f-]{36}$/.test(requestId || '') ||
    !['rollback', 'publish'].includes(operation)) throw new Error('Expected a bound release action and a full commit SHA.');

const state = process.env.RUNNER_TEMP + '/myjpg-release.json';
const callback = (step, extras = {}) => releaseCallback(`/api/developer/ci/releases/${commit}/${step}`, { requestId, ...extras });
const productionUrl = 'https://jalpaiguri-9xup.vercel.app';

function vercel(args, cwd = 'reviewed') {
  if (!token) throw new Error('Production deployment credentials are required.');
  return execFileSync('npx', ['--yes', 'vercel@69.10.0', ...args, '--token', token], {
    cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], timeout: 600_000,
  }).trim();
}
async function checkHealth(url, expectedCommit, protectedDeployment = false) {
  const protection = process.env.PRODUCTION_PROTECTION_HEADER;
  const response = await fetch(url + '/api/health', {
    redirect: 'error', signal: AbortSignal.timeout(15_000),
    headers: protectedDeployment && protection ? { 'x-vercel-protection-bypass': protection } : {},
  });
  const health = await response.json();
  if (!response.ok || health.status !== 'ok' || health.apiVersion !== '1' ||
      (expectedCommit && !expectedCommit.startsWith(health.commit ?? 'invalid'))) throw new Error('Deployment health or revision verification failed.');
  return health;
}

if (command === 'claim') {
  const grant = await callback('claim');
  if (grant.rollback !== (operation === 'rollback')) throw new Error('Workflow operation differs from the approved action.');
  await mkdir(process.env.RUNNER_TEMP, { recursive: true });
  await writeFile(state, JSON.stringify(grant), { mode: 0o600 });
} else if (command === 'publish') {
  const grant = JSON.parse(await readFile(state, 'utf8'));
  const cwd = grant.rollback ? 'release-runner' : 'reviewed';
  const previousHealth = await checkHealth(productionUrl);
  const previous = JSON.parse(vercel(['inspect', productionUrl, '--format', 'json'], cwd));
  if (!/^dpl_[A-Za-z0-9]+$/.test(previous.id || '')) throw new Error('Could not verify the current stable deployment.');
  let candidate;
  if (grant.rollback) {
    if (!/^dpl_[A-Za-z0-9]+$/.test(grant.deployment || '') || !/^[a-f0-9]{7,40}$/.test(grant.previousCommit || '')) {
      throw new Error('Rollback target is invalid.');
    }
    candidate = JSON.parse(vercel(['inspect', grant.deployment, '--format', 'json'], cwd));
  } else {
    const out = vercel(['deploy', '--prebuilt', '--prod', '--skip-domain', '--yes'], cwd);
    const url = out.split(/\r?\n/).findLast(line => /^https:\/\/[a-z0-9-]+\.vercel\.app$/.test(line.trim()));
    if (!url) throw new Error('The production candidate deployment URL is missing.');
    candidate = JSON.parse(vercel(['inspect', url, '--format', 'json'], cwd));
  }
  if (!/^dpl_[A-Za-z0-9]+$/.test(candidate.id || '') || !/^[a-z0-9-]+\.vercel\.app$/.test(candidate.url || '')) throw new Error('Malformed deployment metadata.');
  const expected = grant.rollback ? grant.previousCommit : commit;
  await checkHealth('https://' + candidate.url, expected, true);
  await callback('check');
  let attemptedPromotion = false;
  try {
    attemptedPromotion = true;
    vercel(['promote', candidate.id, '--yes'], cwd);
    await checkHealth(productionUrl, expected);
    await callback('complete', { deployment: candidate.id, previousDeployment: previous.id, previousCommit: previousHealth.commit });
  } catch (error) {
    if (attemptedPromotion) {
      vercel(['rollback', previous.id, '--yes'], cwd);
      await checkHealth(productionUrl, previousHealth.commit);
    }
    throw error;
  }
} else if (command === 'fail') {
  try { await callback('fail'); } catch { console.error('Failure could not be linked to an active release request.'); }
} else {
  throw new Error('Unknown release runner operation.');
}
