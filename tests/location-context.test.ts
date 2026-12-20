import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

// Exercise the actual provider with deterministic hooks, Firebase, GPS and HTTP.
// No live Firebase users, database records or emergency calls are involved.
const reactStub = `
const r = globalThis.__locationTest;
export function createContext() { return { Provider: 'location-provider' }; }
export function useState(initial) {
 const i=r.index++; if (!(i in r.slots)) r.slots[i]=typeof initial==='function'?initial():initial;
 return [r.slots[i], value=>{r.slots[i]=typeof value==='function'?value(r.slots[i]):value}];
}
export function useRef(value) { return useState(()=>({current:value}))[0]; }
export function useCallback(fn,deps) {
 const i=r.index++; const old=r.slots[i];
 if(!old || deps.some((d,j)=>d!==old.deps[j])) r.slots[i]={deps,fn};
 return r.slots[i].fn;
}
export function useEffect(fn,deps) {
 const i=r.index++; const old=r.slots[i];
 if(!old || deps.some((d,j)=>d!==old.deps[j])) {
  r.slots[i]={deps,cleanup:old?.cleanup};
  r.effects.push(()=>{r.slots[i].cleanup?.(); r.slots[i].cleanup=fn()});
 }
}
export function useContext() { return r.value; }
export default { createElement(type, props) { if(type==='location-provider') r.value=props.value; return null; } };
`;
let serial = 0;
const mounted: any[] = [];
afterEach(() => { for (const r of mounted.splice(0)) for (const slot of r.slots) slot?.cleanup?.(); });
async function harness(options: { signedIn?: boolean; storage?: Map<string, string> } = {}) {
  const r: any = { slots: [], index: 0, effects: [], requests: [], watchers: [], cleared: [], sessionOK: true, sessionActive: false, addressCalls: 0,
    signedIn: options.signedIn || false, calls: [], storage: options.storage || new Map() };
  (globalThis as any).__locationTest = r;
  (globalThis as any).window = globalThis;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { geolocation: {
    getCurrentPosition(success: Function, error: Function) { r.requests.push({ success, error }); },
    watchPosition(success: Function) { r.watchers.push(success); return r.watchers.length; },
    clearWatch(id: number) { r.cleared.push(id); }
  } } });
  (globalThis as any).localStorage = { getItem: (key: string) => r.storage.get(key) || null, setItem: (key: string, value: string) => r.storage.set(key, value), removeItem: (key: string) => r.storage.delete(key) };
  (globalThis as any).fetch = async (url: string, init: any = {}) => {
    r.calls.push({ url, init });
    if (url.endsWith('/session') && r.sessionOK) r.sessionActive = JSON.parse(init.body).active;
    return { ok: r.sessionOK, json: async () => ({ success: true, active: r.sessionActive, bound: Boolean(init.headers?.Authorization) }) };
  };
  const result = await build({
    entryPoints: ['src/context/LocationContext.tsx'], bundle: true, write: false, format: 'esm', platform: 'node',
    define: { 'import.meta.env.VITE_API_BASE_URL': '""' },
    plugins: [{ name: 'location-test-adapters', setup(builder) {
      builder.onResolve({ filter: /^react(?:\/jsx-runtime)?$|^firebase\/auth$|\/lib\/firebase$|\/services\/deviceAddress$/ }, args => ({ path: args.path, namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, args => {
        if (args.path === 'react/jsx-runtime') return { contents: `export function jsx(type, props) { if(type==='location-provider') globalThis.__locationTest.value=props.value; return null; } export const jsxs=jsx;` };
        if (args.path === 'react') return { contents: reactStub };
        if (args.path === 'firebase/auth') return { contents: `export function onIdTokenChanged(_auth, cb) { globalThis.__locationTest.authChanged=cb; void cb(_auth.currentUser); return ()=>{}; }` };
        if (args.path.endsWith('/lib/firebase')) return { contents: `const r=globalThis.__locationTest; r.user=r.signedIn?{uid:'ordinary-user',getIdToken:async()=>'token'}:null; export const auth={currentUser:r.user}; r.auth=auth;` };
        return { contents: `export async function resolveDeviceAddress() { const r=globalThis.__locationTest; r.addressCalls++; if(r.addressFailure) throw new Error('Unavailable'); if(r.geocode) return r.geocode; return {name:'Provider address',locality:'Provider locality',city:'Provider city',district:'Provider district',state:'Provider state',country:'Provider country',pincode:'',road:'',source:'server'}; }` };
      });
    } }]
  });
  const mod = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text + `\n// ${serial++}`).toString('base64')}`);
  r.render = () => { r.index = 0; mod.LocationProvider({ children: null }); };
  r.settle = async () => { for (let i = 0; i < 16; i++) { r.render(); while (r.effects.length) r.effects.shift()(); await Promise.resolve(); } r.render(); };
  mounted.push(r);
  await r.settle();
  return r;
}
const position = (lat: number, lng: number) => ({ timestamp: Date.now(), coords: { latitude: lat, longitude: lng, accuracy: 10, altitude: null, speed: null, heading: null } });

test('ordinary outside GPS remains restricted and a manual information view does not authorize access', async () => {
  const r = await harness();
  assert.equal(r.value.realDeviceLocation, null);
  assert.notEqual(r.value.serviceAreaStatus, 'inside');
  await r.requests[0].success(position(13.0827, 80.2707)); await r.settle();
  assert.equal(r.value.serviceAreaStatus, 'outside');
  assert.equal(r.value.realDeviceLocation.city, 'Provider city');
  r.value.setManualLocation({ name: 'Jalpaiguri', locality: 'Jalpaiguri', lat: 26.5265, lng: 88.723 }); await r.settle();
  assert.equal(r.value.serviceAreaStatus, 'outside');
  assert.equal(r.value.isSimulating, false);
});
test('every guest can enter public sandbox, switch presets/custom locations and coverage without authentication', async () => {
  const r = await harness();
  await r.requests[0].success(position(13.0827, 80.2707)); await r.settle();
  r.value.setServiceAreaMode('JALPAIGURI_DISTRICT'); await r.settle();
  for (const preset of ['JALPAIGURI', 'CHENNAI', 'KOLKATA', 'SILIGURI', 'JALPAIGURI']) {
    await r.value.setSimulatedLocation(preset); await r.settle();
    assert.equal(r.value.serviceAreaStatus, preset === 'JALPAIGURI' ? 'inside' : 'outside');
    assert.equal(r.value.activeMapLocation.locationSource, 'simulated');
    assert.equal(r.value.realDeviceLocation.lat, 13.0827);
    assert.equal(r.value.verifiedGpsLocation.lat, 13.0827);
    assert.equal(r.value.serviceAreaMode, 'JALPAIGURI_DISTRICT');
  }
  await r.value.setCustomSimulatedLocation(26.5265, 88.723); await r.settle();
  assert.equal(r.value.serviceAreaStatus, 'inside');
  await assert.rejects(() => r.value.setCustomSimulatedLocation(91, 0), /valid latitude/);
  assert.equal(r.calls.some((call: any) => call.init.headers?.Authorization), false);
  assert.equal(r.calls.some((call: any) => call.url.includes('dev-test')), false);
  assert.equal(r.requests.length, 1); // No repeated permission requests during switches.
});
test('fresh app startup clears persisted sandbox and verifies real outside GPS', async () => {
  const first = await harness();
  await first.value.setSimulatedLocation('JALPAIGURI'); await first.settle();
  const refreshed = await harness({ storage: first.storage });
  assert.equal(refreshed.value.isSimulating, false);
  assert.equal(refreshed.value.serviceAreaStatus, 'pending');
  assert.equal(refreshed.storage.has('myjpg_public_sandbox_v1'), false);
  assert.equal(refreshed.value.realDeviceLocation, null);
  await refreshed.requests[0].success(position(13.0827, 80.2707)); await refreshed.settle();
  assert.equal(refreshed.value.serviceAreaStatus, 'outside');
  assert.equal(refreshed.value.realDeviceLocation.lat, 13.0827);
  assert.equal(refreshed.sessionActive, false);
});
test('late real GPS, watcher and geocoder responses update only the real record, never active simulation', async () => {
  const r = await harness();
  let complete!: (data: unknown) => void;
  r.geocode = new Promise(resolve => { complete = resolve; });
  await r.requests[0].success(position(13.0827, 80.2707)); await r.settle();
  r.value.startLiveTracking();
  await r.value.setSimulatedLocation('JALPAIGURI'); await r.settle();
  await r.watchers[0](position(22.5726, 88.3639)); await r.settle();
  complete({ name: 'Actual address', locality: 'Actual locality', city: 'Actual city' }); await r.settle();
  assert.equal(r.value.activeMapLocation.lat, 26.5265);
  assert.equal(r.value.serviceAreaStatus, 'inside');
  assert.equal(r.value.realDeviceLocation.lat, 22.5726);
  assert.equal(r.value.realDeviceLocation.city, 'Actual city');
});
test('normal sign-in and sign-out preserve the guest sandbox and bind the verified account write lock', async () => {
  const r = await harness();
  await r.value.setSimulatedLocation('JALPAIGURI'); await r.settle();
  const user = { uid: 'ordinary-user', getIdToken: async () => 'ordinary-token' };
  r.auth.currentUser = user; await r.authChanged(user); await r.settle();
  assert.equal(r.value.isSimulating, true);
  assert.equal(r.value.activeMapLocation.lat, 26.5265);
  assert.equal(r.calls.some((call: any) => call.init.headers?.Authorization === 'Bearer ordinary-token'), true);
  r.auth.currentUser = null; await r.authChanged(null); await r.settle();
  assert.equal(r.value.isSimulating, true);
  assert.equal(r.requests.length, 1);
});
test('failed server acknowledgement leaves public sandbox inactive', async () => {
  const r = await harness();
  r.requests[0].error({ code: 1, message: 'Permission denied' }); await r.settle();
  assert.equal(r.value.status, 'permission_denied');
  assert.equal(r.value.realDeviceLocation, null);
  r.sessionOK = false;
  await assert.rejects(r.value.setSimulatedLocation('JALPAIGURI'), /Could not start test mode/);
  await r.settle();
  assert.equal(r.value.isSimulating, false);
});
test('a real inside GPS fix is eligible before address resolution and failed lookups retain actual coordinates', async () => {
  const r = await harness();
  r.addressFailure = true;
  await r.requests[0].success(position(26.5265, 88.7230)); await r.settle();
  assert.equal(r.value.serviceAreaStatus, 'inside');
  assert.equal(r.value.verifiedGpsLocation.accuracy, 10);
  assert.equal(r.value.realDeviceLocation.name, 'Current device location');
  assert.equal(r.value.realDeviceLocation.city, '');
  await new Promise(resolve => setTimeout(resolve, 1100)); await r.settle();
  assert.equal(r.value.addressStatus, 'failed');
  r.addressFailure = false; await r.value.retryRealAddress(); await r.settle();
  assert.equal(r.value.realDeviceLocation.city, 'Provider city');
  assert.equal(r.value.addressStatus, 'resolved');
});

test('stationary GPS watchers preserve current coordinates without repeated billable address lookups', async () => {
  const r = await harness();
  await r.requests[0].success(position(13.0827, 80.2707)); await r.settle();
  r.value.startLiveTracking();
  for (let i = 1; i <= 10; i++) { r.watchers[0](position(13.0827 + i * 0.00001, 80.2707)); await r.settle(); }
  assert.equal(r.addressCalls, 1);
  assert.equal(r.value.realDeviceLocation.lat, 13.0828);
  assert.equal(r.value.realDeviceLocation.city, 'Provider city');
});

test('stale, inaccurate and boundary-overlapping fixes cannot authorize a signed-in account', async () => {
  const r = await harness({signedIn: true});
  const old = position(26.5265, 88.723);
  old.timestamp -= 61000;
  for (const fix of [old, {...position(26.5265, 88.723), coords: {...old.coords, accuracy: 900}}, position(26.548, 88.705)]) {
    r.watchers[0](fix); await r.settle();
    assert.equal(r.value.coverageStatus, 'UNKNOWN');
  }
  r.watchers[0](position(26.5265, 88.723)); await r.settle();
  assert.equal(r.value.coverageStatus, 'INSIDE');
  const retry = r.value.requestCurrentLocation();
  r.watchers[0](position(26.5265, 88.723)); await r.settle();
  assert.equal(r.value.coverageStatus, 'CHECKING');
  r.requests.at(-1).error({code: 3, message: 'timeout'}); await retry; await r.settle();
  assert.equal(r.value.coverageStatus, 'UNKNOWN');
  r.watchers.at(-1)(position(51.5074, -0.1278)); await r.settle();
  assert.equal(r.value.coverageStatus, 'OUTSIDE');
});

test('explicit locationMode state machine tracks TEST_INITIALIZING, deduplicates clicks, rolls back on error, and exposes independent coverage statuses', async () => {
  const r = await harness();
  assert.equal(r.value.locationMode, 'REAL_GPS');
  assert.equal(r.value.simulatedCoverageStatus, null);
  assert.equal(r.value.sandboxSession, null);

  await r.requests[0].success(position(12.9482, 77.5973)); await r.settle();
  assert.equal(r.value.realCoverageStatus, 'OUTSIDE');
  assert.equal(r.value.coverageStatus, 'OUTSIDE');

  // Gate the sandbox /session response to observe TEST_INITIALIZING & deduping
  let release!: () => void;
  const origFetch = (globalThis as any).fetch;
  let sessionCalls = 0;
  (globalThis as any).fetch = (url: string, init: any = {}) => {
    if (url.endsWith('/session')) {
      sessionCalls++;
      return new Promise(resolve => {
        release = () => resolve(origFetch(url, init));
      });
    }
    return origFetch(url, init);
  };

  const first = r.value.setSimulatedLocation('JALPAIGURI');
  await r.settle();
  assert.equal(r.value.locationMode, 'TEST_INITIALIZING');
  // Duplicate click while initializing must NOT send a second session request
  await r.value.setSimulatedLocation('JALPAIGURI');
  assert.equal(sessionCalls, 1);

  // Release with server failure -> must roll back cleanly to REAL_GPS
  r.sessionOK = false;
  release();
  await assert.rejects(first, /Could not start test mode/);
  await r.settle();
  assert.equal(r.value.locationMode, 'REAL_GPS');
  assert.equal(r.value.isSimulating, false);
  assert.equal(r.value.realCoverageStatus, 'OUTSIDE');
  assert.equal(r.value.simulatedCoverageStatus, null);

  // Retry with healthy server -> transitions to DEVELOPER_TEST with independent coverage
  (globalThis as any).fetch = origFetch;
  r.sessionOK = true;
  await r.value.setSimulatedLocation('JALPAIGURI');
  await r.settle();
  assert.equal(r.value.locationMode, 'DEVELOPER_TEST');
  assert.equal(r.value.realCoverageStatus, 'OUTSIDE');
  assert.equal(r.value.simulatedCoverageStatus, 'INSIDE');
  assert.equal(r.value.coverageStatus, 'INSIDE');
  assert.equal(r.value.effectiveLocation.locationSource, 'simulated');
  assert.ok(r.value.sandboxSession);
});
