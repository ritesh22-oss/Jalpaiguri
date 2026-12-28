export async function releaseCallback(path, body) {
  const origin = new URL(process.env.STAGING_ORIGIN || '');
  const key = process.env.RELEASE_CALLBACK_SECRET;
  if (origin.protocol !== 'https:' || origin.origin === 'https://jalpaiguri-9xup.vercel.app' || !key || key.length < 32) {
    throw new Error('Separate staging release callback configuration is required.');
  }
  const optionalProtection = process.env.STAGING_PROTECTION_HEADER;
  const response = await fetch(new URL(path, origin), {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}`,
      ...(optionalProtection ? { 'x-vercel-protection-bypass': optionalProtection } : {}) },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Release callback returned HTTP ${response.status}.`);
  return response.json();
}
