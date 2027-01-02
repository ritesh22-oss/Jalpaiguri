import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { execFileSync } from 'node:child_process';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({mode}) => {
  let commit = (process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || '').slice(0, 12);
  let dirty = false;
  if (!commit) {
    try {
      commit = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { encoding: 'utf8' }).trim();
      dirty = Boolean(execFileSync('git', ['status', '--porcelain', '--untracked-files=normal'], { encoding: 'utf8' }).trim());
    } catch { /* Git metadata may be absent from source archives. */ }
  }
  const env = loadEnv(mode, process.cwd(), '');
  const rawMapsKey =
    env.VITE_GOOGLE_MAPS_API_KEY ||
    process.env.VITE_GOOGLE_MAPS_API_KEY ||
    '';
  const mapsApiKey = rawMapsKey.trim().replace(/^["']|["']$/g, '');

  const rawMapId =
    env.VITE_GOOGLE_MAPS_MAP_ID ||
    process.env.VITE_GOOGLE_MAPS_MAP_ID ||
    '';
  const cleanMapId = rawMapId.trim().replace(/^["']|["']$/g, '');
  const mapId = (!cleanMapId || cleanMapId.startsWith('AIza')) ? 'DEMO_MAP_ID' : cleanMapId;

  return {
    // The Android app serves this bundle from file:///android_asset/www/. A relative base keeps
    // generated JS/CSS URLs inside that directory instead of resolving /assets at file:///.
    base: './',
    plugins: [react(), tailwindcss()],
    optimizeDeps: {
      // Android generated assets contain bundled production chunks; they are not Vite entrypoints.
      entries: ['index.html'],
      // MapLibre 6's module worker must stay as a real Vite asset, not be flattened into the dependency prebundle.
      exclude: ['maplibre-gl'],
    },
    define: {
      'import.meta.env.VITE_GOOGLE_MAPS_API_KEY': JSON.stringify(mapsApiKey),
      'import.meta.env.VITE_GOOGLE_MAPS_MAP_ID': JSON.stringify(mapId),
      __MYJPG_BUILD_ID__: JSON.stringify(commit ? `${commit}${dirty ? '-dirty' : ''}` : 'unavailable'),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
