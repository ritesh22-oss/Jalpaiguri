import production from '../firebase-applet-config.json';

export const DEVELOPER_EMAIL = 'riteshganguly0911@gmail.com';
export const PRODUCTION_ORIGIN = 'https://jalpaiguri-9xup.vercel.app';

export function isPrivatePreview(env = process.env) {
  return env.MYJPG_APP_ENV === 'staging' || env.VITE_MYJPG_ENV === 'staging';
}

export function previewConfiguration(env = process.env) {
  const project = env.FIREBASE_PROJECT_ID?.trim();
  const origin = env.MYJPG_STAGING_ORIGIN?.trim();
  const uid = env.MYJPG_DEVELOPER_UID?.trim();
  const googleSubject = env.MYJPG_DEVELOPER_GOOGLE_SUB?.trim();
  const bucket = env.FIREBASE_STORAGE_BUCKET?.trim();
  const local = env.NODE_ENV === 'test' && Boolean(env.FIRESTORE_EMULATOR_HOST && env.FIREBASE_AUTH_EMULATOR_HOST);
  let url: URL | undefined;
  try { url = new URL(origin || ''); } catch { /* Invalid or missing origin. */ }
  const validOrigin = url?.origin === origin && origin !== PRODUCTION_ORIGIN &&
    ((url?.protocol === 'https:' && url.hostname.includes('.') && !/\.(local|localhost|run\.app|usercontent\.goog)$/i.test(url.hostname) && !/^[\d.]+$/.test(url.hostname)) ||
      (local && url?.protocol === 'http:' && url.hostname === '127.0.0.1'));
  if (env.MYJPG_APP_ENV !== 'staging' || !project || project === production.projectId ||
      env.MYJPG_COMMERCE_STAGING_PROJECT_ID !== project || env.FIREBASE_DATABASE_ID !== '(default)' ||
      !validOrigin || !uid || !googleSubject || !bucket ||
      ![`${project}.firebasestorage.app`, `${project}.appspot.com`].includes(bucket) ||
      (!local && !env.FIREBASE_ADMIN_CLIENT_EMAIL?.endsWith(`@${project}.iam.gserviceaccount.com`)) ||
      (!local && !env.FIREBASE_ADMIN_PRIVATE_KEY) ||
      [env.RAZORPAY_KEY_ID, env.RAZORPAYX_KEY_ID].some(key => key && !key.startsWith('rzp_test_'))) {
    throw new Error('Private preview configuration is missing or references incompatible resources.');
  }
  return { project, origin: origin!, uid, googleSubject, bucket, local };
}
