import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';

const distDir = path.resolve('dist');
if (!fs.existsSync(distDir)) {
  console.warn('[web-manifest] dist/ not found; skipping manifest generation.');
  process.exit(0);
}

const files = [];
const walk = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
      continue;
    }
    const rel = path.relative(distDir, full).replace(/\\/g, '/');
    if (rel === 'web-release-manifest.json' || rel.endsWith('.map') || rel.startsWith('server.')) continue;
    const data = fs.readFileSync(full);
    files.push({
      path: rel,
      sha256: crypto.createHash('sha256').update(data).digest('hex'),
      sizeBytes: data.length,
    });
  }
};

walk(distDir);
files.sort((a, b) => a.path.localeCompare(b.path));

const versionSrc = fs.readFileSync(path.resolve('src/lib/commerceApiVersion.ts'), 'utf8');
const appVersionMatch = /APP_VERSION\s*=\s*'([^']+)'/.exec(versionSrc);
const webVersion = appVersionMatch?.[1] || '1.1.13';

const appVerSrc = fs.readFileSync(path.resolve('src/config/appVersion.ts'), 'utf8');
const seqMatch = /WEB_RELEASE_SEQUENCE\s*=\s*(\d+)/.exec(appVerSrc);
const minNativeMatch = /MINIMUM_NATIVE_VERSION_CODE\s*=\s*(\d+)/.exec(appVerSrc);
const releaseSequence = Number(seqMatch?.[1] || 113);
const minimumNativeVersionCode = Number(minNativeMatch?.[1] || 119);
let gitCommit = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || '').slice(0, 12) || null;
let dirty = false;
if (!gitCommit) {
  try {
    gitCommit = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { encoding: 'utf8' }).trim();
    dirty = Boolean(execFileSync('git', ['status', '--porcelain', '--untracked-files=normal'], { encoding: 'utf8' }).trim());
  } catch { /* Source archives need not contain Git metadata. */ }
}
const buildId = gitCommit ? `${gitCommit}${dirty ? '-dirty' : ''}` : 'unavailable';

const manifest = {
  releaseId: `myjpg-web-${releaseSequence}-${buildId.slice(0, 8)}`,
  webVersion,
  releaseSequence,
  buildId,
  gitCommit,
  dirty,
  generatedAt: new Date().toISOString(),
  minimumNativeVersionCode,
  totalFiles: files.length,
  totalBytes: files.reduce((sum, f) => sum + f.sizeBytes, 0),
  files,
};

fs.writeFileSync(path.join(distDir, 'web-release-manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`[web-manifest] Generated dist/web-release-manifest.json (${files.length} files, seq ${releaseSequence}, v${webVersion})`);
