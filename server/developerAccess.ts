import type { DecodedIdToken } from 'firebase-admin/auth';

export function isDeveloper(user: Pick<DecodedIdToken, 'uid'> & { developer?: unknown }, env = process.env): boolean {
  if (env.ALLOW_DEV_LOCATION_SIMULATION === 'false') return false;
  const uids = (env.DEV_TESTER_UIDS || '').split(',').map(value => value.trim()).filter(Boolean);
  return user.developer === true || uids.includes(user.uid);
}
