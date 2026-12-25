import {readState, makeTrack, km, atHour, csv} from './model.mjs';
import {examples, home} from './config.mjs';
import {canPlay, linkTo} from './voyage.mjs';
import {challenge} from './challenge.mjs';
import {draw} from './chart.mjs';
const el = id => document.getElementById(id);
const set = (id, value) => el(id).textContent = value;
const n = x => x.toLocaleString('en-CA');
const day = p => +p.at.slice(8,10) + ' ' + 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[+p.at.slice(5,7)-1];
const hour = p => p.at.slice(11) + ':00';
const stamp = p => day(p) + ' ' + p.at.slice(0,4) + ' · ' + hour(p) + ' UTC';
const axis = (v, pair) => Math.abs(v).toFixed(3) + '° ' + (v ? pair[Number(v>0)] : '');
const coords = p => axis(p.lat, 'SN') + ' · ' + axis(p.lon, 'WE');
const summary = t => t.id + ' · ' + axis(t.first.lat, 'SN') + ', ' + axis(t.first.lon, 'WE');

async function file(path) {
  const response = await fetch('./data/'+path);
  if (!response.ok) throw Error('Unavailable data');
  return response.json();
}
async function main() {
  const meta = await file('status.json');
  const [land, ...files] = await Promise.all(['land.json', ...meta.files].map(file));
  const tracks = new Map(Object.entries(Object.assign({}, ...files))
    .map(([id,data]) => [id,makeTrack(id,data,meta.edition)]));
  if (tracks.size!==meta.platforms || [...tracks.values()].reduce((total,t)=>total+t.points.length,0)!==meta.positions)
    throw Error('Incomplete data');
  let {track,index,wide,invalid} = readState(new URLSearchParams(location.search), tracks, home);
  const params = new URLSearchParams(location.search), view = params.get('view');
  document.querySelector('.modes').hidden = false;
  const custom = params.has('buoy') || params.has('at');
  if (!invalid && (view==='play' || view==='reveal' || (!custom && !wide && location.hash!=='#log'))) {
    if (challenge(tracks,custom ? {track,index} : null,view==='reveal',{stamp,coords,day,hour})) {
      el('challenge-link').setAttribute('aria-current','page');
      el('notice').hidden=true;
      return;
    }
    set('notice','That day is incomplete. Choose an earlier position to play.');
    el('notice').hidden=false;
  } else el('notice').hidden = !invalid;
  el('archive-link').setAttribute('aria-current','page');
  el('viewer').hidden = false;
  if(invalid) set('notice','That buoy or time is absent from the file. Showing the last position on the available track.');
  const seek = el('seek'), select = el('buoy'), map = el('map');
  set('label','Buoy · '+tracks.size);
  let redraw, timer, dismiss;
  function link() {
    const url = new URL(location.href);
    url.searchParams.set('buoy',track.id);
    url.searchParams.set('at',track.points[index].at);
    if(wide) url.searchParams.set('view','ocean'); else url.searchParams.delete('view');
    return url;
  }
  function save() {
    const url = link();
    el('point').href = url.pathname + url.search;
    if(location.href !== url.href) history.replaceState(null,'',url);
  }
  function pause() {
    clearInterval(timer);
    timer = null;
    set('play', index===track.points.length-1 ? '▶︎ Replay' : '▶︎ Play');
  }
  function move(i) {
    pause();
    el('notice').hidden = true;
    update(i); save();
  }
  function setupMap() {
    el('wide').setAttribute('aria-pressed',wide);
    set('wide',wide ? 'Fit track' : 'See Atlantic');
    redraw = draw(map, track, land, wide, move);
    redraw(index);
  }
  function log() {
    const p = track.points[index];
    set('record','ARGOS '+track.id+' · '+stamp(p)+' · '+coords(p));
    const from = Math.max(0, Math.min(index - 2, track.points.length-5));
    const rows = track.points.slice(from,from+5).map((q,j) => {
      const row=document.createElement('tr'), stampCell=row.insertCell(), button=document.createElement('button');
      button.textContent = day(q)+' '+hour(q);
      button.onclick = () => { move(from+j); el('nearby').querySelector('[aria-current] button').focus({preventScroll:true}); };
      stampCell.append(button);
      if(q.gap) stampCell.append(' +'+q.gap+' h gap');
      if(from+j === index) row.setAttribute('aria-current','true');
      for(const s of [axis(q.lat,'SN'), axis(q.lon,'WE'), km(q.along), km(q.away)]) row.insertCell().textContent=s;
      return row;
    });
    el('nearby').replaceChildren(...rows);
  }
  function update(i) {
    index=i;
    const p=track.points[i], last=track.points.length-1;
    const ready = canPlay(track,i);
    el('predict').hidden = !ready;
    el('incomplete').hidden = ready;
    el('predict').href = linkTo(track.id,p.at,'play');
    el('challenge-link').href = ready ? el('predict').href : '?view=play';
    seek.value=i;
    seek.setAttribute('aria-valuetext',stamp(p)+' · '+coords(p));
    set('stamp',stamp(p)); set('coords',coords(p));
    set('along',km(p.along));set('away',km(p.away));
    set('count','Point '+n(i+1)+' of '+n(last+1));
    map.setAttribute('aria-label','Buoy '+track.id+' · '+stamp(p)+' · '+coords(p)+'. '+km(p.along)+' along track, '+km(p.away)+' from start.');
    el('prev').disabled = !i;
    el('next').disabled = el('end').disabled = i===last;
    const yesterday=atHour(track,i,-24), tomorrow=atHour(track,i,24);
    el('prevDay').disabled = yesterday<0;
    el('nextDay').disabled = tomorrow<0;
    const before=track.points[yesterday];
    if(before && before.gaps===p.gaps) {
      const delta=p.away-before.away;
      set('delta','Last 24 h · '+km(p.along-before.along)+' along track · '+km(Math.abs(delta))+(delta<0?' closer':delta>0?' farther':' change'));
    } else set('delta','');
    set('play',timer ? 'Ⅱ Pause' : i===last ? '▶︎ Replay' : '▶︎ Play');
    if(track.last.gaps) set('gaps',(p.gap?'After a '+p.gap+' h gap. ':'')+'Open diamonds mark breaks. '+p.gaps+' of '+track.last.gaps+' gaps reached. Along-track distance omits these intervals.');
    el('message').hidden = true;
    redraw(i); log();
    el('point').href = link().pathname + link().search;
  }
  function choose(t, i=t.points.length-1) {
    pause();
    track=t; index=i; select.value=t.id;
    seek.max=t.points.length-1;
    set('range',day(t.first)+' – '+day(t.last)+' '+meta.edition);
    set('firstDate',day(t.first)); set('lastDate',day(t.last));
    el('gaps').hidden = !t.last.gaps;
    for(const b of el('examples').children) b.setAttribute('aria-pressed',b.dataset.id===t.id);
    const prompt = el('prompt');
    prompt.replaceChildren();
    if(t.id===home) {
      const b = document.createElement('button');
      b.textContent='8 Feb · 18:00 UTC';
      b.onclick = () => move(t.points.findIndex(p => p.at==='1990-02-08T18'));
      prompt.append('Try ',b,' then +1 day. Why does the direct distance shrink?');
    } else {
      prompt.textContent='First point · '+stamp(t.first)+' · '+coords(t.first)+'. Compare the two distances as the track bends.';
    }
    setupMap(); update(index);
  }
  for (const t of tracks.values()) select.add(new Option(summary(t),t.id));
  select.onchange=()=>{ choose(tracks.get(select.value)); save(); el('notice').hidden=true; };
  for(const sample of examples) {
    const t=tracks.get(sample.id);
    if(!t) continue;
    const b=document.createElement('button'), sub=document.createElement('span');
    b.textContent=sample.title; sub.textContent=sample.hint; b.append(sub);
    b.dataset.id=t.id;
    b.onclick=()=>{wide=false; choose(t); save(); el('notice').hidden=true;};
    el('examples').append(b);
  }
  choose(track,index);
  if (location.hash==='#log') el('log').scrollIntoView();
  let width=map.clientWidth;
  new ResizeObserver(()=>{if(width!==map.clientWidth){width=map.clientWidth;setupMap();}}).observe(map);
  el('wide').onclick=()=>{wide=!wide;setupMap();save();};
  el('nextDay').onclick=()=>move(atHour(track,index,24));
  el('prevDay').onclick=()=>move(atHour(track,index,-24));
  el('next').onclick=()=>move(index+1);
  el('prev').onclick=()=>move(index-1);
  el('end').onclick=()=>move(track.points.length-1);
  seek.oninput=()=>{pause();update(+seek.value);};
  seek.onchange=save;
  el('play').onclick=()=>{
    if(timer){pause();save();return;}
    const last=track.points.length-1;
    if(index===last) move(0);
    set('play','Ⅱ Pause');
    timer=setInterval(()=>{
      let next=Math.min(last,index+Math.ceil(last/360));
      for(let j=index+1;j<=next;j++) if(track.points[j].gap){next=j;break;}
      if(track.points[next].gap || next===last) move(next); else update(next);
    },Math.max(60,5000/last));
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden && timer){pause();save();}});
  el('export').onclick=()=>{
    pause(); save();
    const a=document.createElement('a');
    a.download='drift-'+track.id+'-'+track.points[index].at+'.csv';
    a.href=URL.createObjectURL(new Blob([csv(track,index)],{type:'text/csv;charset=utf-8'}));
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
  };
  el('share').onclick=async()=>{
    pause();save();
    const url=link();url.hash='';
    try {await navigator.clipboard.writeText(url.href); set('message','Link copied for buoy '+track.id+' at '+stamp(track.points[index])+'.');}
    catch {set('message','Copy this link · '+url.href);}
    el('message').hidden=false;
    clearTimeout(dismiss);
    dismiss=setTimeout(()=>el('message').hidden=true, 8000);
  };
}
main().catch(error=>{
  el('viewer').hidden=true;
  el('notice').hidden=false;
  set('notice','The track files could not be loaded. Reload this page or open the original 1990 CSV below.');
  console.error(error);
});
