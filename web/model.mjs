export const radius = 6371.0088, rad = Math.PI / 180;
export const timestamp = (year, hour) => new Date(Date.UTC(year, 0, 1, hour)).toISOString().slice(0, 13);

export function distance(a, b) {
  const h = Math.sin((a.lat - b.lat) * rad / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((a.lon - b.lon) * rad / 2) ** 2;
  return 2 * radius * Math.asin(Math.sqrt(Math.min(1, h)));
}

// The normalized chord traces the same great circle for non-antipodal endpoints.
export function arc(a, b) {
  const xyz = ({lat, lon}) => [Math.cos(lat * rad) * Math.cos(lon * rad),
    Math.cos(lat * rad) * Math.sin(lon * rad), Math.sin(lat * rad)];
  const p = xyz(a), q = xyz(b);
  return Array.from({length: 49}, (_, i) => {
    const [x, y, z] = p.map((v, j) => v + (q[j] - v) * i / 48);
    return {lat: Math.atan2(z, Math.hypot(x, y)) / rad, lon: Math.atan2(y, x) / rad};
  });
}

export function makeTrack(id, data, year) {
  if (!/^\d{7}$/.test(id) || !Array.isArray(data) || !data.length) throw Error('Invalid platform');
  const points = [];
  for (const [hour, north, east] of data) {
    const prev = points.at(-1);
    if (![hour, north, east].every(Number.isInteger) || Math.abs(north) > 90000 ||
      Math.abs(east) > 180000 || hour < 0 || hour % 3 || (prev && hour <= prev.hour))
      throw Error('Invalid position');
    const at = timestamp(year, hour);
    if (!at.startsWith(year+'-')) throw Error('Outside edition');
    const p = {at, hour, lat: north / 1000, lon: east / 1000};
    p.gap = prev && hour - prev.hour > 3 ? hour - prev.hour : 0;
    p.gaps = (prev?.gaps ?? 0) + Number(!!p.gap);
    p.along = (prev?.along ?? 0) + (prev && !p.gap ? distance(p, prev) : 0);
    p.away = points.length ? distance(points[0], p) : 0;
    points.push(p);
  }
  return {id, points, first: points[0], last: points.at(-1)};
}

export function readState(params, tracks, home) {
  const chosen = params.get('buoy') ?? home;
  const track = tracks.get(chosen) ?? tracks.get(home);
  const index = params.has('at') ? track.points.findIndex(p => p.at === params.get('at')) : track.points.length - 1;
  return {track, index: index < 0 ? track.points.length - 1 : index,
    invalid: index < 0 || chosen !== track.id, wide: params.get('view') === 'ocean'};
}

export function atHour(track, index, delta) {
  return track.points.findIndex(p => p.hour === track.points[index].hour + delta);
}

export function km(x) {
  return x.toLocaleString('en-CA', {maximumFractionDigits: x < 100 ? 1 : 0}) + ' km';
}

export function csv(track, index) {
  const columns = 'ARGOS_ID,UTC,latitude_deg_north,longitude_deg_east,gap_before_hours,track_km,direct_km';
  const rows = track.points.slice(0, index + 1).map(p =>
    [track.id, p.at + ':00Z', p.lat.toFixed(3), p.lon.toFixed(3),
      p.gap || '', p.along.toFixed(3), p.away.toFixed(3)].join(','));
  return [columns, ...rows, ''].join('\r\n');
}
