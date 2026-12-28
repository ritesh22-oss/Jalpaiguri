import type { VerificationMethod } from '../src/types/commerce';
import { CommerceError } from './commerceAccess';

export interface AuthorizedIdentityProvider {
  start(input: { uid: string; consentAt: string }): Promise<{ redirect: string; reference: string }>;
  confirm(input: { reference: string }): Promise<{ reference: string; status: 'pending' | 'verified' | 'rejected' }>;
}

export function identityProvider(method: VerificationMethod, approved: Partial<Record<VerificationMethod, AuthorizedIdentityProvider>> = {}) {
  const provider = approved[method];
  if (!provider) throw new CommerceError(503, 'Verification Service Pending Configuration. Choose in-person verification to continue.');
  return provider;
}
