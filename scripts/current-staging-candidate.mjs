import { execFileSync } from 'node:child_process';
import { releaseCallback } from './release-transport.mjs';

const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const summary = execFileSync('git', ['log', '-1', '--format=%s%n%b'], { encoding: 'utf8' }).trim().slice(0, 2000);
const origin = new URL(process.env.STAGING_ORIGIN || '');
const report = await releaseCallback('/api/developer/ci/readiness', {});
if (origin.protocol !== 'https:' || report.status !== 'ok' || report.commit !== commit.slice(0, 12)) {
  throw new Error('Staging is not healthy at the tested source revision.');
}
await releaseCallback('/api/developer/ci/candidates', {
  commit, summary, frontendVersion: report.appVersion, backendVersion: report.appVersion,
  apiVersion: report.apiVersion, tests: 'passed', branch: 'staging',
});
