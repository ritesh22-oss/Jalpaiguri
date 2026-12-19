import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';

const output = await build({ entryPoints: ['src/services/deviceAddress.ts'], bundle: true, write: false, platform: 'node', format: 'esm', plugins: [{ name: 'address-adapters', setup(builder) {
  builder.onResolve({ filter: /\/apiClient$|\/utils\/googleMapsHelpers$/ }, args => ({ path: args.path, namespace: 'adapter' }));
  builder.onLoad({ filter: /.*/, namespace: 'adapter' }, args => ({ contents: args.path.includes('apiClient') ? 'export const apiClient={};' : 'export const resolveGoogleMapsApiKey=async()=>\"browser-key-only\";' }));
} }] });
const addressModule = await import(`data:text/javascript;base64,${Buffer.from(output.outputFiles[0].text).toString('base64')}`);
test('address pipeline uses real server components and falls back to the existing browser geocoder', async () => {
  const server = { success: true, name: 'Provider address', locality: 'Provider locality', city: 'Provider city', state: 'Provider state', country: 'Provider country' };
  const result = await addressModule.resolveDeviceAddress(13.0827, 80.2707, async () => server, async () => { throw new Error('Should not be called'); });
  assert.equal(result.city, 'Provider city'); assert.equal(result.source, 'server');
  const browser = { name: 'Browser provider address', city: 'Browser provider city', source: 'browser' };
  const fallback = await addressModule.resolveDeviceAddress(13.0827, 80.2707, async () => { throw new Error('REST key restricted'); }, async () => browser);
  assert.equal(fallback.city, 'Browser provider city'); assert.equal(fallback.source, 'browser');
  await assert.rejects(() => addressModule.resolveDeviceAddress(0, 0, async () => ({ success: false }), async () => { throw new Error('No address'); }), /No address/);
});
test('browser geocoder preserves provider district/state/country rather than guessing a city', () => {
  const parsed = addressModule.addressFromGoogle({ formatted_address: 'Provider full address', address_components: [
    { long_name: 'Actual locality', types: ['locality'] }, { long_name: 'Actual district', types: ['administrative_area_level_2'] },
    { long_name: 'Actual state', types: ['administrative_area_level_1'] }, { long_name: 'Actual country', types: ['country'] }
  ] });
  assert.equal(parsed.city, 'Actual locality'); assert.equal(parsed.district, 'Actual district');
  assert.equal(parsed.state, 'Actual state'); assert.equal(parsed.country, 'Actual country');
  assert.equal(addressModule.addressFromGoogle({ formatted_address: 'Unnamed address', address_components: [] }).city, '');
});
