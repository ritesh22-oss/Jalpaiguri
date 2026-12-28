import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import productionFirebase from './firebase-applet-config.json';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  const cfg = { ...env, ...process.env };
  if (cfg.STAGING_EXPECTED === '1' && (cfg.MYJPG_APP_ENV !== 'staging' || cfg.VITE_MYJPG_ENV !== 'staging')) {
    throw new Error('A staging build requires both staging environment markers.');
  }
  if (cfg.MYJPG_PRODUCTION_BUILD === '1' && (
      cfg.MYJPG_APP_ENV === 'staging' || cfg.VITE_MYJPG_ENV === 'staging' ||
      cfg.MYJPG_ENABLE_COMMERCE_DEMO === 'true' || cfg.MYJPG_COMMERCE_STAGING_PROJECT_ID ||
      cfg.VITE_FIREBASE_PROJECT_ID !== productionFirebase.projectId || cfg.FIREBASE_PROJECT_ID !== productionFirebase.projectId ||
      [cfg.RAZORPAY_KEY_ID, cfg.RAZORPAYX_KEY_ID].some(key => key?.startsWith('rzp_test_'))
  )) throw new Error('The requested artifact does not meet production environment requirements.');
  if (cfg.MYJPG_APP_ENV === 'staging' || cfg.VITE_MYJPG_ENV === 'staging') {
    const project = cfg.VITE_FIREBASE_PROJECT_ID;
    if (cfg.MYJPG_APP_ENV !== 'staging' || cfg.VITE_MYJPG_ENV !== 'staging' ||
        !project || project === productionFirebase.projectId || project !== cfg.FIREBASE_PROJECT_ID ||
        project !== cfg.MYJPG_COMMERCE_STAGING_PROJECT_ID ||
        cfg.VITE_FIREBASE_AUTH_DOMAIN !== `${project}.firebaseapp.com` ||
        cfg.VITE_FIREBASE_STORAGE_BUCKET !== cfg.FIREBASE_STORAGE_BUCKET ||
        ![`${project}.firebasestorage.app`, `${project}.appspot.com`].includes(cfg.VITE_FIREBASE_STORAGE_BUCKET || '') ||
        cfg.VITE_FIREBASE_DATABASE_ID !== '(default)' ||
        cfg.VITE_API_BASE_URL || cfg.VITE_API_URL || !cfg.VITE_FIREBASE_API_KEY || !cfg.VITE_FIREBASE_APP_ID) {
      throw new Error('Staging must use a separate Firebase web app and a same-origin API.');
    }
  }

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
