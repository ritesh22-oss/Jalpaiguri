import { readSandboxSession } from './publicSandbox';
// Public sandbox state restricts operations; it never confers production permissions.
let testMode = Boolean(readSandboxSession());
let confirmedTestSession = testMode;
export const isDeveloperTestMode = () => testMode;
export const isActiveDeveloperTestSession = () => testMode && confirmedTestSession;
export function setDeveloperTestMode(active: boolean, confirmed = true) { testMode = active; confirmedTestSession = confirmed; }
export function assertProductionOperation() {
  if (testMode) throw new Error('Public sandbox: this production operation is disabled. Reset to Real Device GPS first.');
}
export const sandboxRecords: Array<{ operation: string; path: string; data?: unknown }> = [];
export function recordSandboxOperation(operation: string, path: string, data?: unknown) {
  sandboxRecords.push({ operation, path, data });
  if (sandboxRecords.length > 100) sandboxRecords.shift();
  window.dispatchEvent(new CustomEvent('myjpg-sandbox-operation', { detail: { operation, path } }));
}

export function openResidentContact(url: string, target?: string) {
  if (isActiveDeveloperTestSession()) { recordSandboxOperation('contact', url); return; }
  if (target || /^https?:/.test(url)) window.open(url, target || '_blank');
  else window.location.href = url;
}
