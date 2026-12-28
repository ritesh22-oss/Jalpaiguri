export const isStagingPreview = import.meta.env?.VITE_MYJPG_ENV === 'staging';
export const productionOrigin = 'https://jalpaiguri-9xup.vercel.app';

export function validateDeveloperPreviewUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value.trim());
    const host = url.hostname;
    if (url.origin === productionOrigin || url.protocol !== 'https:' || !host.includes('.') ||
        url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
        /^[\d.]+$/.test(host) || /\.(localhost|local|run\.app|usercontent\.goog)$/i.test(host)) return undefined;
    return url.origin;
  } catch { return undefined; }
}

export function developerPreviewUrl(value = import.meta.env?.VITE_MYJPG_PREVIEW_URL): string | undefined {
  return validateDeveloperPreviewUrl(value);
}
