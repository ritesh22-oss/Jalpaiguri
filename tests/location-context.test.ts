import { test } from 'node:test';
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
async function harness(authorized = true) {
  const r: any = { slots: [], index: 0, effects: [], requests: [], watchers: [], cleared: [], authorized, sessionOK: true, sessionActive: false };
  (globalThis as any).__locationTest = r;
  (globalThis as any).window = globalThis;
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { geolocation: {
    getCurrentPosition(success: Function, error: Function) { r.requests.push({ success, error }); },
    watchPosition(success: Function) { r.watchers.push(success); return r.watchers.length; },
    clearWatch(id: number) { r.cleared.push(id); }
  } } });
  (globalThis as any).localStorage = { getItem: () => JSON.stringify({ locationSource: 'simulated', lat: 26.5167, lng: 88.7333 }), setItem() {} };
  (globalThis as any).fetch = async () => ({ ok: true, json: async () => ({ authorized: r.authorized, testMode: false }) });
  const result = await build({
    entryPoints: ['src/context/LocationContext.tsx'], bundle: true, write: false, format: 'esm', platform: 'node', jsx: 'transform',
    define: { 'import.meta.env.VITE_API_BASE_URL': '""' },
    plugins: [{ name: 'location-test-adapters', setup(builder) {
      builder.onResolve({ filter: /^react(?:\/jsx-runtime)?$|^firebase\/auth$|\/lib\/firebase$|\/services\/apiClient$/ }, args => ({ path: args.path, namespace: 'fixture' }));
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, args => {
        if (args.path === 'react/jsx-runtime') return { contents: `export function jsx(type, props) { if(type==='location-provider') globalThis.__locationTest.value=props.value; return null; } export const jsxs=jsx;` };
        if (args.path === 'react') return { contents: reactStub };
        if (args.path === 'firebase/auth') return { contents: `export function onIdTokenChanged(_auth, cb) { globalThis.__locationTest.authChanged=cb; void cb(globalThis.__locationTest.user); return ()=>{}; }` };
        if (args.path.endsWith('/lib/firebase')) return { contents: `
          const r=globalThis.__locationTest;
          r.user={uid:'owner',getIdToken:async()=>'token'};
          export const auth={currentUser:r.user};
          export async function authenticatedFetch(_url,options) {
            const active=JSON.parse(options.body).active;
            if(r.sessionOK) r.sessionActive=active;
            return {ok:r.sessionOK};
          }` };
        return { contents: `export const apiClient={reverseGeocode: async()=>{const r=globalThis.__locationTest; if(r.geocode) return r.geocode; return {success:false};}};` };
      });
    } }]
  });
  const mod = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text + `\n// ${serial++}`).toString('base64')}`);
  r.render = () => { r.index = 0; mod.LocationProvider({ children: null }); };
  r.settle = async () => { for (let i = 0; i < 6; i++) { r.render(); while (r.effects.length) r.effects.shift()(); await Promise.resolve(); } r.render(); };
  await r.settle();
  return r;
}
const position = (lat: number, lng: number) => ({ coords: { latitude: lat, longitude: lng, accuracy: 10, altitude: null, speed: null, heading: null } });

test('ordinary outside user stays restricted; stored/manual coordinates cannot authorize access', async () => {
  const r = await harness(false);
  assert.equal(r.value.canUseDevSimulation, false);
  assert.notEqual(r.value.serviceAreaStatus, 'inside');
  await r.requests.at(-1).success(position(13.0827, 80.2707));
  await r.settle();
  assert.equal(r.value.serviceAreaStatus, 'outside');
  r.value.setManualLocation({ name: 'Jalpaiguri', locality: 'Jalpaiguri', lat: 26.5167, lng: 88.7333 });
  await r.value.setSimulatedLocation('JALPAIGURI');
  await r.settle();
  assert.equal(r.value.serviceAreaStatus, 'outside');
  assert.equal(r.value.isSimulating, false);
});
test('authorized production developer can switch presets and custom coordinates repeatedly without signing out', async () => {
  const r = await harness();
  assert.equal(r.value.canUseDevSimulation, true);
  for (const preset of ['JALPAIGURI', 'CHENNAI', 'KOLKATA', 'SILIGURI', 'JALPAIGURI']) {
    await r.value.setSimulatedLocation(preset);
    await r.settle();
    assert.equal(r.value.serviceAreaStatus, preset === 'JALPAIGURI' ? 'inside' : 'outside');
    assert.equal(r.value.location.locationSource, 'simulated');
    assert.equal(r.sessionActive, true);
    assert.equal(r.value.verifiedGpsLocation, null);
  }
  await r.value.setCustomSimulatedLocation(26.5265, 88.723);
  await r.settle();
  assert.equal(r.value.serviceAreaStatus, 'inside');
  await assert.rejects(() => r.value.setCustomSimulatedLocation(91, 0), /valid latitude/);
  r.value.setServiceAreaMode('JALPAIGURI_DISTRICT');
  await r.settle();
  assert.equal(r.value.serviceAreaMode, 'JALPAIGURI_DISTRICT');
});
test('late GPS/geocoder responses and watchers cannot overwrite simulation; reset requires a new real fix', async () => {
  const r = await harness();
  let complete!: (data: unknown) => void;
  r.geocode = new Promise(resolve => { complete = resolve; });
  const pending = r.requests.at(-1).success(position(13.0827, 80.2707));
  r.value.startLiveTracking();
  await r.value.setSimulatedLocation('JALPAIGURI');
  await r.settle();
  complete({ success: false });
  await pending;
  await r.watchers[0](position(13.0827, 80.2707));
  await r.settle();
  assert.equal(r.value.location.locality, 'Jalpaiguri');
  assert.equal(r.value.serviceAreaStatus, 'inside');
  assert.equal(r.cleared.length, 1);
  await r.value.setSimulatedLocation('RESET');
  await r.settle();
  assert.equal(r.value.isSimulating, false);
  assert.equal(r.sessionActive, false);
  assert.notEqual(r.value.serviceAreaStatus, 'inside');
  await r.requests.at(-1).success(position(13.0827, 80.2707));
  await r.settle();
  assert.equal(r.value.serviceAreaStatus, 'outside');
});
test('GPS failure fails closed and unavailable session backend cannot enable simulation', async () => {
  const r = await harness();
  r.requests.at(-1).error({ message: 'Permission denied' });
  await r.settle();
  assert.equal(r.value.serviceAreaStatus, 'outside');
  assert.equal(r.value.status, 'unavailable');
  r.sessionOK = false;
  await assert.rejects(() => r.value.setSimulatedLocation('JALPAIGURI'), /protected developer/);
  await r.settle();
  assert.equal(r.value.isSimulating, false);
  assert.equal(r.value.serviceAreaStatus, 'outside');
});

test('a real GPS callback inside Jalpaiguri admits the user without waiting for reverse geocoding', async () => {
  const r = await harness(false);
  assert.equal(r.value.location, null);
  r.geocode = new Promise(() => {}); // Address service is unavailable; eligibility must still resolve.
  await r.requests.at(-1).success(position(26.5265, 88.7230));
  await r.settle();
  assert.equal(r.value.serviceAreaStatus, 'inside');
  assert.equal(r.value.verifiedGpsLocation.locationSource, 'gps');
  assert.equal(r.value.verifiedGpsLocation.accuracy, 10);
  assert.equal(r.value.location.city, '');
});
