export function mapPinUrl({latitude, longitude}) {
  const url = new URL('https://www.openstreetmap.org/');
  url.searchParams.set('mlat', latitude);
  url.searchParams.set('mlon', longitude);
  url.hash = `map=17/${latitude}/${longitude}`;
  return url.href;
}
