import { spawnSync } from 'node:child_process';
import { readFile, mkdir, writeFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const temp = path.join(os.tmpdir(), 'myjpg-osm-build');
const pbf = process.env.MYJPG_EASTERN_OSM_PBF || path.join(temp, 'eastern-zone-latest.osm.pbf');
const binaries = { osmium: process.env.OSMIUM_BIN || 'osmium', tippecanoe: process.env.TIPPECANOE_BIN || 'tippecanoe', pmtiles: process.env.PMTILES_BIN || 'pmtiles' };

function run(binary, args, options = {}) {
  const result = spawnSync(binary, args, { cwd: root, encoding: 'utf8', stdio: options.quiet ? ['ignore', 'pipe', 'ignore'] : 'inherit' });
  if (result.error) throw new Error(`${binary} could not start: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`${binary} exited with status ${result.status}`);
  return result.stdout || '';
}

function optionalTag(tags, ...keys) {
  for (const key of keys) if (tags[key]) return tags[key];
  return undefined;
}

function usablePlace(tags) {
  if (tags.shop || tags.healthcare || tags.tourism && ['hotel', 'guest_house', 'hostel', 'motel'].includes(tags.tourism)) return true;
  if (tags.amenity && ['restaurant', 'cafe', 'fast_food', 'food_court', 'ice_cream', 'bakery', 'hospital', 'clinic', 'doctors', 'pharmacy', 'dentist', 'bank', 'atm', 'police', 'fire_station', 'ambulance_station', 'school', 'college', 'university', 'marketplace', 'post_office', 'townhall', 'community_centre', 'courthouse', 'library'].includes(tags.amenity)) return true;
  return Boolean((tags.railway && ['station', 'halt', 'tram_stop'].includes(tags.railway)) || tags.highway === 'bus_stop' || (tags.public_transport && ['platform', 'station', 'stop_position'].includes(tags.public_transport)) || (tags.office && ['government', 'political_party', 'association', 'administrative'].includes(tags.office)));
}

const pointKeys = new Set([
  'amenity', 'shop', 'tourism', 'healthcare', 'railway', 'highway', 'public_transport', 'office',
  'name', 'name:en', 'name:bn', 'brand', 'operator', 'cuisine', 'opening_hours', 'wheelchair',
  'addr:city', 'addr:suburb', 'addr:neighbourhood', 'addr:quarter', 'addr:street', 'addr:housenumber', 'addr:postcode',
  'dispensing', 'emergency', 'beds', 'school:type', 'religion', 'denomination', 'ref', 'level',
]);

function safeTags(tags, includeAddress = false) {
  return Object.fromEntries(Object.entries(tags).filter(([key]) => pointKeys.has(key) || includeAddress && key.startsWith('addr:')));
}

function toTileFeature(feature) {
  const tags = feature.properties || {};
  const base = { name: optionalTag(tags, 'name'), 'name:en': tags['name:en'], 'name:bn': tags['name:bn'], ref: tags.ref, min_zoom: 8 };
  let layer;
  let props;
  if (tags.highway && !['street_lamp', 'traffic_signals', 'crossing', 'bus_stop'].includes(tags.highway)) {
    layer = 'roads';
    props = { ...base, kind: 'highway', kind_detail: tags.highway, is_link: tags.highway.endsWith('_link') ? 'yes' : 'no', is_bridge: tags.bridge ? 'yes' : 'no', is_tunnel: tags.tunnel ? 'yes' : 'no', oneway: tags.oneway, surface: tags.surface };
  } else if (tags.waterway || tags.natural === 'water' || tags.water || tags.landuse === 'reservoir') {
    layer = 'water'; props = { ...base, kind: tags.waterway ? 'river' : tags.landuse === 'reservoir' ? 'reservoir' : 'water' };
  } else if (tags.building) {
    layer = 'buildings'; props = { ...base, kind: tags.building, addr_housenumber: tags['addr:housenumber'] };
  } else if (tags.landuse || tags.leisure || tags.natural) {
    layer = 'landuse'; props = { ...base, kind: tags.landuse || tags.leisure || tags.natural };
  } else if (tags.railway) {
    layer = 'transit'; props = { ...base, kind: tags.railway };
  } else if (tags.place) {
    layer = 'places'; props = { ...base, kind: tags.place, sort_key: 10 };
  } else if (usablePlace(tags)) {
    layer = 'pois'; props = { ...base, kind: tags.amenity || tags.shop || tags.tourism || tags.healthcare || tags.office || tags.railway || tags.public_transport || tags.highway || 'other', min_zoom: 13 };
  } else return null;
  const safeFeature = { type: 'Feature', geometry: feature.geometry, properties: props };
  return { layer, feature: safeFeature };
}

await mkdir(temp, { recursive: true });
if (!existsSync(pbf)) {
  const url = 'https://download.geofabrik.de/asia/india/eastern-zone-latest.osm.pbf';
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Geofabrik download failed with HTTP ${response.status}`);
  await writeFile(pbf, new Uint8Array(await response.arrayBuffer()));
}
const fileInfo = JSON.parse(run(binaries.osmium, ['fileinfo', '-j', pbf], { quiet: true }));
const sourceTimestamp = fileInfo.header?.option?.osmosis_replication_timestamp || fileInfo.header?.option?.timestamp || null;
const municipality = JSON.parse(await readFile(path.join(root, 'public/municipal-polygon.json'), 'utf8'));
const ring = [...municipality, municipality[0]].map(([lat, lng]) => `${lng} ${lat}`).join('\n');
const polygonPath = path.join(temp, 'jalpaiguri.poly');
const extractPath = path.join(temp, 'jalpaiguri-municipality.osm.pbf');
const geojsonPath = path.join(temp, 'jalpaiguri-municipality.geojson');
await writeFile(polygonPath, `Jalpaiguri_Municipality\n1\n${ring}\nEND\nEND\n`);
run(binaries.osmium, ['extract', '--polygon', polygonPath, '--set-bounds', '--overwrite', '--output', extractPath, pbf]);
run(binaries.osmium, ['export', '--add-unique-id=type_id', '--output', geojsonPath, extractPath]);
const geojson = JSON.parse(await readFile(geojsonPath, 'utf8'));
const places = [];
const tiles = new Map();
for (const feature of geojson.features) {
  const tags = feature.properties || {};
  if (feature.geometry?.type === 'Point' && usablePlace(tags)) {
    const [lng, lat] = feature.geometry.coordinates;
    const type = ['amenity', 'shop', 'tourism', 'healthcare', 'railway', 'highway', 'public_transport', 'office'].find((key) => tags[key]);
    const value = type ? tags[type] : '';
    const name = optionalTag(tags, 'name', 'name:en', 'name:bn');
    if (name) {
      places.push({
        id: String(feature.id), source: 'openstreetmap', name, nameBn: tags['name:bn'], lat, lng,
        categoryType: type, categoryValue: value,
        locality: optionalTag(tags, 'addr:suburb', 'addr:neighbourhood', 'addr:quarter') || '',
        address: [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' '),
        tags: safeTags(tags),
      });
    }
  }
  const normalized = toTileFeature(feature);
  if (!normalized) continue;
  const collection = tiles.get(normalized.layer) || [];
  collection.push(normalized.feature);
  tiles.set(normalized.layer, collection);
}

const poiPath = path.join(temp, 'jalpaiguri-local-places.json');
await writeFile(poiPath, JSON.stringify({
  metadata: { source: 'Geofabrik Eastern Zone / OpenStreetMap', sourceUrl: 'https://download.geofabrik.de/asia/india/eastern-zone/', sourceTimestamp, extractedAt: new Date().toISOString(), boundary: 'public/municipal-polygon.json', license: 'Open Database License (ODbL) 1.0' },
  features: places,
}));
const layerInputs = [];
for (const [layer, features] of tiles) {
  const source = path.join(temp, `tiles-${layer}.geojson`);
  await writeFile(source, JSON.stringify({ type: 'FeatureCollection', features }));
  layerInputs.push(`--named-layer=${layer}:${source}`);
}
const mbtilesPath = path.join(temp, 'jalpaiguri.mbtiles');
run(binaries.tippecanoe, ['--output', mbtilesPath, '--force', '--quiet', '--name=MYJPG Jalpaiguri OpenStreetMap', '--attribution=© OpenStreetMap contributors (ODbL)', '--minimum-zoom=8', '--maximum-zoom=16', '--drop-densest-as-needed', '--extend-zooms-if-still-dropping', ...layerInputs], { quiet: true });
const mapsPath = path.join(root, 'public/maps');
const dataPath = path.join(root, 'public/data');
await mkdir(mapsPath, { recursive: true });
await mkdir(dataPath, { recursive: true });
run(binaries.pmtiles, ['convert', mbtilesPath, path.join(mapsPath, 'jalpaiguri.pmtiles')], { quiet: true });
await writeFile(path.join(dataPath, 'jalpaiguri-local-places.json'), await readFile(poiPath));
run(binaries.pmtiles, ['verify', path.join(mapsPath, 'jalpaiguri.pmtiles')], { quiet: true });
const named = places.filter((place) => ['amenity', 'shop', 'healthcare', 'tourism', 'railway', 'highway', 'public_transport', 'office'].some((key) => place.categoryType === key));
console.log(JSON.stringify({ sourceTimestamp, extractFeatures: geojson.features.length, namedPlaces: named.length, tileLayers: Object.fromEntries([...tiles.entries()].map(([key, value]) => [key, value.length])) }));
await rm(temp, { recursive: true, force: true });
