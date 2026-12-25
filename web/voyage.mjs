import {distance, rad, radius} from './model.mjs';

// North-up azimuthal equidistant map. East is positive x, south positive y.
// Distances along rays from the day's first observation are in kilometres.
export function offset(start, point) {
  const a = start.lat * rad, b = point.lat * rad, delta = (point.lon - start.lon) * rad;
  const angle = Math.atan2(Math.sin(delta) * Math.cos(b),
    Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(delta));
  const d = distance(start, point);
  return {x: d * Math.sin(angle), y: -d * Math.cos(angle)};
}

export function position(start, {x, y}) {
  const a = start.lat * rad, d = Math.hypot(x, y) / radius, angle = Math.atan2(x, -y);
  const lat = Math.asin(Math.sin(a)*Math.cos(d) + Math.cos(a)*Math.sin(d)*Math.cos(angle));
  const delta = Math.atan2(Math.sin(angle)*Math.sin(d)*Math.cos(a), Math.cos(d) - Math.sin(a)*Math.sin(lat));
  return {lat: lat / rad, lon: (start.lon + delta / rad + 540) % 360 - 180};
}

export function direction({x,y}) {
  if (Math.hypot(x,y)<0.05) return 'at the start';
  return ['N','NE','E','SE','S','SW','W','NW'][(Math.round(Math.atan2(x,-y)/rad/45)+8)%8];
}

export function canPlay(track, i) {
  const start = track.points[i], end = track.points[i+8];
  return Boolean(start && end && end.hour-start.hour === 24 && start.gaps === end.gaps);
}

export function voyage(track, i) {
  if (!canPlay(track,i)) return null;
  const samples = track.points.slice(i,i+9), start = samples[0], end = samples.at(-1);
  const previous = !start.gap && track.points[i-1];
  const clue = previous ? offset(previous,start) : null;
  const positions = samples.map(p=>offset(start,p));
  const reach = Math.max(...positions.map(({x,y})=>Math.hypot(x,y)));
  // Give a hint about scale, without fitting axes to the precise path.
  const ring = [2,5,10,20,50,100,200].find(r=>r*2 >= reach) ?? Math.ceil(reach/2);
  return {id:track.id, start, end, samples, positions, ring, clue,
    along:end.along-start.along, away:distance(start,end)};
}

export function featured(tracks, rounds) {
  return rounds.flatMap(({id,at,title}) => {
    const track = tracks.get(id);
    if (!track) return [];
    const day = voyage(track,track.points.findIndex(p=>p.at===at));
    return day ? [{...day,title}] : [];
  });
}

export function linkTo(id, at, view='') {
  const params = new URLSearchParams({buoy:id, at});
  if (view) params.set('view',view);
  return '?' + params;
}
