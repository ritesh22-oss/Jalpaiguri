import district from '../data/jalpaiguri-district.json';

// Display-scale district boundary from Guneet Narula's 2019 dataset, after the Alipurduar split.
export const districtRing = district[0];
export function insideRing([x,y]: number[], ring: number[][]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if ((ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax) inside = !inside;
  }
  return inside;
}

export function capRing(text: string) {
  const ring = text.trim().split(/\s+/).map(pair => pair.split(',').map(Number).reverse());
  if (ring.length < 4 || ring.length > 12000 || ring.some(p => p.length !== 2 || !p.every(Number.isFinite) || Math.abs(p[0]) > 180 || Math.abs(p[1]) > 90)) return [];
  const last = ring[ring.length - 1];
  return ring[0][0] === last[0] && ring[0][1] === last[1] ? ring : [];
}

function orientation(a: number[], b: number[], c: number[]) {
  return (b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]);
}

export function overlapsDistrict(ring: number[][]) {
  if (!ring.length) return false;
  if (ring.some(p => insideRing(p, districtRing)) || districtRing.some(p => insideRing(p, ring))) return true;
  return ring.slice(1).some((b, i) => districtRing.slice(1).some((d, j) => {
    const a = ring[i], c = districtRing[j];
    return orientation(a,b,c)*orientation(a,b,d) < 0 && orientation(c,d,a)*orientation(c,d,b) < 0;
  }));
}

