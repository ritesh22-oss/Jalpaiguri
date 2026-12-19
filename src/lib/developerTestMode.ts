// Runtime state comes from a verified server session, never localStorage.
let testMode = false;
export const isDeveloperTestMode = () => testMode;
export function setDeveloperTestMode(active: boolean) { testMode = active; }
export function assertProductionOperation() {
  if (testMode) throw new Error('Developer test mode: this production operation is disabled. Reset to Real Device GPS first.');
}
export const sandboxRecords: Array<{ operation: string; path: string; data?: unknown }> = [];
export function recordSandboxOperation(operation: string, path: string, data?: unknown) {
  sandboxRecords.push({ operation, path, data });
  if (sandboxRecords.length > 100) sandboxRecords.shift();
  window.dispatchEvent(new CustomEvent('myjpg-sandbox-operation', { detail: { operation, path } }));
}

export function openResidentContact(url: string, target?: string) {
  if (testMode) { recordSandboxOperation('contact', url); return; }
  if (target || /^https?:/.test(url)) window.open(url, target || '_blank');
  else window.location.href = url;
}
