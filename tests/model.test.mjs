import assert from 'node:assert/strict';
import {test} from 'node:test';
import fs from 'node:fs';
import {makeTrack, readState, distance, km, arc, atHour, csv, radius} from '../web/model.mjs';
import {home, examples} from '../web/config.mjs';

const read = name => JSON.parse(fs.readFileSync(new URL('../web/data/' + name, import.meta.url)));
const meta = read('status.json');
const tracks = new Map(meta.files.flatMap(f=>Object.entries(read(f))).map(([id,data])=>[id,makeTrack(id,data,meta.edition)]));
const t = tracks.get(home);
test('Reconcile the 1990 file, including repeats and missing times',()=>{
  const all = [...tracks.values()];
  assert.equal(all.length, 51);
  assert.equal(all.flatMap(t=>t.points).length,43198);
  assert.equal(all.reduce((n,t)=>n+t.last.gaps,0),2);
  assert.equal(all.flatMap(t=>t.points).length+meta.duplicates,43358);
  for(const e of examples) assert.ok(tracks.has(e.id));
  for(const track of all) for (const p of track.points) {
    if(!p.gaps) assert.ok(p.along+1e-8>=p.away);
  }
});
test('Labrador Sea course over three months',()=>{
  assert.equal(t.points.length,719);
  assert.equal(t.first.lon,-58.935);
  assert.equal(t.first.lat,56.906);
  assert.equal(t.last.at,'1990-03-31T18');
  assert.equal(km(t.last.along),'3,792 km');
  assert.equal(km(t.last.away),'2,189 km');
  const i=310, j=atHour(t,i,24);
  assert.equal(t.points[i].at,'1990-02-08T18');
  assert.equal(Math.round(t.points[j].along-t.points[i].along),38);
  assert.equal(Math.round(t.points[i].away-t.points[j].away),32);
  assert.equal(atHour(t,j,-24),i);
});
test('Gaps preserve the position and omit the jump',()=>{
  const s=tracks.get('0003573');
  assert.deepEqual(s.points.filter(p=>p.gap).map(p=>p.gap),[21,18]);
  s.points.forEach((p,i)=>{if(p.gap)assert.equal(p.along,s.points[i-1].along);});
  assert.equal(tracks.get('0853589').points.length,909);
  assert.equal(atHour(s,0,-24),-1);
});
test('Great circle and endpoint match',()=>{
  const a={lat:0,lon:0},b={lat:0,lon:90};
  assert.ok(Math.abs(distance(a,b)-radius*Math.PI/2)<1e-8);
  assert.equal(distance(a,a),0);
  assert.ok(Math.abs(arc(a,b)[24].lon-45)<1e-9);
});
test('Expand the catalogue, read valid states and reject unknown IDs or missing dates',()=>{
  const extra=makeTrack('0000001',[[0,0,1000],[3,1,-1000]],1990);
  const map=new Map([...tracks,[extra.id,extra]]);
  const state=q=>readState(new URLSearchParams(q),map,home);
  assert.equal(state('buoy=0000001').track,extra);
  assert.equal(state('buoy=0000001&at=1990-01-01T00').index,0);
  assert.ok(state('buoy=0003573&at=1990-06-05T12').invalid);
  assert.ok(state('buoy=bad').invalid);
  assert.throws(()=>makeTrack('0000001',[[0,0,0],[0,0,0]],1990));
  assert.throws(()=>makeTrack('0000001',[[0,0,230000]],1990));
});
test('Export only through selected position, conventional east-positive longitude',()=>{
  const rows=csv(t,1).trim().split('\r\n');
  assert.equal(rows.length,3);
  assert.ok(rows[1].startsWith('0358188,1990-01-01T00:00Z,56.906,-58.935,'));
});

import {canPlay, offset, position, direction, voyage, featured, linkTo} from '../web/voyage.mjs';
import {rounds} from '../web/config.mjs';

test('Day totals use this start even when it is late in a record',()=>{
  const list=featured(tracks,rounds);
  assert.equal(list.length,rounds.length);
  const [day]=list;
  assert.equal(day.start.at,'1990-12-19T18');
  assert.equal(day.end.at,'1990-12-20T18');
  assert.equal(day.samples.length,9);
  assert.equal(day.along.toFixed(3),'35.378');
  assert.equal(day.away.toFixed(3),'1.198');
  assert.equal(direction(day.clue),'NE');
  assert.equal(day.ring,5);
  const extra={id:home,at:'1990-02-08T18',title:'February drift'};
  const extended=featured(tracks,[...rounds,extra,{...extra,at:'1990-12-31T18'}]);
  assert.equal(extended.length,rounds.length+1);
  assert.equal(extended.at(-1).title,extra.title);
  const url=new URLSearchParams(linkTo(extra.id,extra.at,'reveal'));
  assert.equal(readState(url,tracks,home).track,t);
  assert.equal(url.get('view'),'reveal');
});

test('Only exact, complete 24-hour windows make a game',()=>{
  let windows=0;
  for(const track of tracks.values()) {
    let count=0;
    for(const [i,p] of track.points.entries()) {
      const day=voyage(track,i);
      assert.equal(canPlay(track,i),track.points[i+8]?.hour===p.hour+24);
      if (!day) continue;
      assert.ok(day.away<=day.along+1e-8);
      assert.ok(day.positions.every(({x,y})=>Math.hypot(x,y)<=day.ring*2));
      if (p.gap || !i) assert.equal(day.clue,null);
      count++;
    }
    assert.ok(count>0);
    windows+=count;
  }
  assert.equal(windows,42783);
});

test('North up, east right, and round trips even across the meridian',()=>{
  const start={lat:0,lon:0};
  assert.equal(direction(offset(start,{lat:0,lon:1})),'E');
  assert.equal(direction(offset(start,{lat:1,lon:0})),'N');
  for(const origin of [start,{lat:75,lon:179.95},{lat:-50,lon:-179.93}]) {
    for(const p of [{x:0,y:0},{x:-60,y:90},{x:43,y:-1}]) {
      const end=position(origin,p);
      assert.ok(Math.abs(distance(origin,end)-Math.hypot(p.x,p.y))<1e-7);
      const q=offset(origin,end);
      assert.ok(Math.hypot(q.x-p.x,q.y-p.y)<1e-7);
    }
  }
});
