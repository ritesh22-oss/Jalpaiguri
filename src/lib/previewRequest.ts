export async function previewRequest(path: string, init: RequestInit = {}) {
  const response = await fetch('/api/developer' + path, { ...init, credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw Object.assign(new Error(body.error || 'Private preview is temporarily unavailable.'), { status: response.status });
  }
  return response.json();
}
