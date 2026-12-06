export const doha = [25.2854, 51.531];
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
export function pan([lat, lon]) {
  return [clamp(lat, 24.45, 26.20), clamp(lon, 50.70, 51.65)];
}
function insideRing([lat, lon], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [x, y] = ring[i], [px, py] = ring[j];
    if ((y > lat) !== (py > lat) && lon < (px-x)*(lat-y)/(py-y)+x) inside = !inside;
  }
  return inside;
}
export function selectable(point, polygons) {
  if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) return false;
  if (!point.every((value, i) => value === pan(point)[i])) return false;
  return polygons.some(([outer, ...holes]) => insideRing(point, outer) && !holes.some(r => insideRing(point, r)));
}
export function searchText(value) {
  return value.toLowerCase().normalize('NFKD')
    .replace(/[\p{M}ـ]/gu, '')
    .replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15))
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export const plazaAddress = 'Building 28, Street 230, Zone 27';
export function matchesPlaza(query) {
  const tokens = searchText(query).split(' ').filter(Boolean);
  if (!tokens.length) return false;
  const normalized = tokens.filter(word => word !== 'رقم' && word !== 'number').join(' ').replace(/(?:ال)?منطقة/g,'zone').replace(/(?:ال)?شارع/g,'street').replace(/(?:ال)?مبنى/g,'building');
  if (!normalized) return false;
  const address = {zone:'27', street:'230', building:'28'};
  const remainder = normalized.replace(/\b(zone|street|building) (\d+)\b/g, (pair, key, n) => address[key] === n ? '' : ' mismatch ');
  const names = searchText('The Plaza Doha ذا بلازا الدوحة فندق').split(' ');
  return remainder.trim().split(/\s+/).every(word => !word || names.includes(word));
}
