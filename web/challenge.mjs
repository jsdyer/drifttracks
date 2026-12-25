import {distance} from './model.mjs';
import {direction, featured, linkTo, position, voyage} from './voyage.mjs';
import {rounds} from './config.mjs';

const el = id => document.getElementById(id);
const set = (id,text) => el(id).textContent = text;
const km = d => d.toFixed(1)+' km';
const vector = p => Math.hypot(p.x,p.y)<0.05 ? 'at the start' : km(Math.hypot(p.x,p.y))+' '+direction(p);
const clamp = (v,limit) => Math.min(limit,Math.max(-limit,v));
const visible = (id,v) => el(id).setAttribute('visibility',v?'visible':'hidden');
const move = (id,p) => el(id).setAttribute('transform',`translate(${p.x} ${p.y})`);
const line = (id,points) => el(id).setAttribute('points',points.map(p=>p.x+','+p.y).join(' '));

export function challenge(tracks, chosen, reveal, {stamp,coords,day,hour}) {
  const plot = el('plot'), select = el('round'), step = el('step');
  const days = featured(tracks,rounds);
  let current = chosen ? days.findIndex(d=>d.id===chosen.track.id && d.start.at===chosen.track.points[chosen.index].at) : 0;
  if (current<0) {
    const custom = voyage(chosen.track,chosen.index);
    if (!custom) return false;
    current = days.push({...custom,title:'Selected track'})-1;
  }
  if (!days.length) return false;
  for (const d of days) select.add(new Option(d.title+' · '+day(d.start),select.length));
  let trip, factor, guess, drawing, solved, animation, route, markers;
  function save() {
    const href=linkTo(trip.id,trip.start.at,solved?'reveal':'play');
    el('permalink').href=href;
    set('permalink',solved?'Link to this answer':'Link to this challenge');
    if (location.search!==href) history.replaceState(null,'',href+location.hash);
  }
  function stop() {
    cancelAnimationFrame(animation);
    animation=null;
    set('again','Replay');
  }
  function reset(index) {
    stop();
    trip=days[index];
    select.value=index;
    factor=88/trip.ring;
    route=trip.positions.map(({x,y})=>({x:x*factor,y:y*factor}));
    guess=null; drawing=null; solved=false;
    el('guess-buttons').hidden=el('instructions').hidden=el('keys').hidden=false;
    el('answer').hidden=el('check').disabled=true;
    plot.setAttribute('tabindex','0');
    plot.setAttribute('role','application');
    plot.setAttribute('aria-label','Predict the finish on a north-up map. Outer ring '+2*trip.ring+' km.');
    set('platform','Buoy '+trip.id+' · '+stamp(trip.start));
    set('origin',coords(trip.start));
    set('question','Where will the buoy be tomorrow?');
    set('clue',trip.clue ? 'Over the last 3 hours it moved '+vector(trip.clue)+'.' : 'This is its first position after a gap or at the start of the file.');
    set('ring',trip.ring+' km');
    set('limit',trip.ring*2+' km');
    set('plot-key','Start · '+day(trip.start)+' · '+hour(trip.start)+' UTC');
    set('pointer-hint','24 h to go');
    set('forecast','');
    el('inspect').href=linkTo(trip.id,trip.start.at);
    visible('pin',false); move('float',route[0]);
    el('buoy-icon').removeAttribute('transform');
    line('pencil',[]); line('actual',[]);
    el('fixes').replaceChildren();
    save();
  }
  function predict(x,y,append) {
    guess={x:clamp(x,231),y:clamp(y,206)};
    const path=el('pencil').points;
    if (!append || path.numberOfItems>=2000) line('pencil',[route[0]]);
    const dot=plot.createSVGPoint();
    Object.assign(dot,guess); path.appendItem(dot);
    visible('pin',true); move('pin',guess);
    set('forecast','Your finish · '+vector({x:guess.x/factor,y:guess.y/factor}));
    el('check').disabled=false;
  }
  function point(event,append) {
    const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(plot.getScreenCTM().inverse());
    predict(p.x,p.y,append);
  }
  plot.onpointerdown=e=>{
    if (solved || !e.isPrimary || e.button!==0) return;
    plot.setPointerCapture(e.pointerId);
    drawing=e.pointerId;
    point(e,false);
  };
  plot.onpointermove=e=>{if (drawing===e.pointerId) point(e,true);};
  plot.onpointerup=e=>{if (drawing===e.pointerId) {point(e,true);drawing=null;}};
  plot.onlostpointercapture=()=>{drawing=null;};
  plot.onkeydown=e=>{
    if (solved) return;
    const arrow={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if (arrow) {
      e.preventDefault();
      const jump=e.shiftKey ? 2 : 11;
      predict((guess?.x||0)+arrow[0]*jump,(guess?.y||0)+arrow[1]*jump,false);
    } else if (e.key==='Enter' && guess) {e.preventDefault();finish(true);}
  };
  function paint(progress) {
    const i=Math.floor(progress), here=route[i], next=route[i+1]||here;
    const at={x:here.x+(next.x-here.x)*(progress-i),y:here.y+(next.y-here.y)*(progress-i)};
    line('actual',[...route.slice(0,i+1),at]);
    move('float',at);
    el('buoy-icon').setAttribute('transform',at.y < -165?'scale(.62)':'scale(.78)');
    markers.forEach((node,j)=>node.setAttribute('visibility',j<=i?'visible':'hidden'));
    const p=trip.samples[i];
    set('reading',coords(p));
    set('clock','+'+(i*3)+' h · '+day(p)+' · '+hour(p)+' UTC');
    step.value=i;
    step.setAttribute('aria-valuetext',stamp(p)+' · '+coords(p));
    set('plot-key',guess?'Your guess ⊕':'○ Start');
    set('pointer-hint',i===8?'● Finish':'● '+hour(p)+' UTC');
    plot.setAttribute('aria-label',stamp(p)+' · '+coords(p)+' · '+vector(trip.positions[i]));
  }
  function replay() {
    stop();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      paint(0);
      set('again','Next point');
      return;
    }
    const start=performance.now();
    function frame(now) {
      const time=Math.min(8,Math.max(0,(now-start)/400));
      paint(time);
      if (time===8) stop();
      else animation=requestAnimationFrame(frame);
    }
    set('again','Pause');
    frame(start);
  }
  function finish(animate) {
    solved=true;drawing=null;
    plot.setAttribute('tabindex','-1');
    plot.setAttribute('role','img');
    el('guess-buttons').hidden=el('keys').hidden=el('instructions').hidden=true;
    el('answer').hidden=false;
    const {start,end,along,away}=trip;
    markers=route.map(p=>{
      const dot=document.createElementNS('http://www.w3.org/2000/svg','circle');
      for (const [key,v] of Object.entries({cx:p.x,cy:p.y,r:5,fill:'#79ffda',stroke:'#07384a','stroke-width':2})) dot.setAttribute(key,v);
      el('fixes').append(dot);
      return dot;
    });
    const miss=guess && distance(end,position(start,{x:guess.x/factor,y:guess.y/factor}));
    set('forecast',guess ? (miss<0.05?'Within 50 m!':km(miss)+' from your guess') : 'Nine positions · 24 hours');
    set('question',away<along*.2?'Almost back to the start':away>along*.95?'Nearly a straight line':'Follow the turns');
    set('clue','From '+day(start)+' to '+day(end)+' 1990 · '+hour(start)+' UTC');
    set('travel',km(along)); set('apart',km(away));
    const reach=Math.max(...trip.positions.map(p=>Math.hypot(p.x,p.y)));
    const far=reach-away>0.1?'It got as far as '+km(reach)+' from the start. ':'';
    set('finding',far+'It finished '+vector(trip.positions.at(-1))+ (away>=0.05?' of the start.':'.'));
    el('inspect').href=linkTo(trip.id,end.at);
    set('next-round',select.selectedIndex===days.length-1?'First round ↺':'Next round →');
    save();
    if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) replay();
    else paint(8);
    if (animate) {
      el('again').focus({preventScroll:true});
      el('answer').scrollIntoView({block:'nearest'});
    }
  }
  function play(index) {
    reset(index);
    plot.focus({preventScroll:true});
    el('challenge').scrollIntoView({block:'start'});
  }
  select.onchange=()=>reset(select.selectedIndex);
  el('check').onclick=()=>finish(true);
  el('skip').onclick=()=>{
    guess=null;
    line('pencil',[]);
    visible('pin',false);
    finish(true);
  };
  el('again').onclick=()=>{
    if (animation) {stop();paint(+step.value);}
    else if (matchMedia('(prefers-reduced-motion: reduce)').matches && +step.value<8) {
      paint(+step.value+1);
      if (+step.value===8) stop();
    } else replay();
  };
  step.oninput=()=>{
    stop();
    paint(+step.value);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches && +step.value<8) set('again','Next point');
  };
  el('next-round').onclick=()=>play((select.selectedIndex+1)%days.length);
  el('retry').onclick=()=>play(select.selectedIndex);
  reset(current);
  if (reveal) finish(false);
  el('challenge').hidden=false;
  if (location.hash==='#sources') el('sources').scrollIntoView();
  return true;
}
