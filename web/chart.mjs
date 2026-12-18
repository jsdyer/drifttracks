import {arc, rad} from './model.mjs';
const places = [
  [54,-63,'Labrador'], [48.4,-56,'Newfoundland'], [67,-46,'Greenland'], [64.8,-18,'Iceland'],
  [38,-95,'North America'], [-9,-55,'South America'], [-18,21,'Africa'], [46,9,'Europe'],
  [-24,-50,'Brazil'], [28,-100,'Mexico'], [40,-5,'Iberia'], [53,-8,'Ireland']
];
const ticks = [0.05,0.1,0.2,0.5,1,2,5,10,15,20,30,45,60,90];
const step = n => ticks.find(x => x >= n) || 90;
const fmt = n => Number(n.toFixed(2));
const point = (x, y) => fmt(x) + ',' + fmt(y);
const ns = 'http://www.w3.org/2000/svg';
function add(parent, tag, values, content) {
  const node = document.createElementNS(ns, tag);
  for (const [k, v] of Object.entries(values)) node.setAttribute(k, v);
  if (content != null) node.textContent = content;
  parent.append(node);
  return node;
}

export function draw(svg, track, land, wide, select) {
  const points = track.points;
  const width = Math.max(240, svg.clientWidth), small = width < 560;
  const height = wide ? Math.min(500, width * 1.06) : Math.max(238, Math.min(421, width * 0.414));
  const lat = points.map(p => p.lat), lon = points.map(p => p.lon);
  const left = wide ? -93 : Math.min(...lon), right = wide ? 22 : Math.max(...lon);
  const bottom = wide ? -38 : Math.min(...lat), top = wide ? 64 : Math.max(...lat);
  const x0 = (left + right) / 2, y0 = (bottom + top) / 2;
  const ratio = Math.cos(y0 * rad);
  const scale = Math.min((width - (small ? 68 : 129)) / Math.max(0.25, (right-left)*ratio),
    (height - (small ? 80 : 109)) / Math.max(0.25, top-bottom));
  const x = lon => (lon - x0) * scale * ratio + width / 2 + (small ? 6 : 0);
  const y = lat => (y0 - lat) * scale + height / 2;
  const project = p => point(x(p.lon), y(p.lat));
  svg.setAttribute('viewBox', '0 0 '+width+' '+height);
  svg.style.height = height + 'px';
  svg.replaceChildren();
  // Exclude distant rings before projecting. Land data has no internal political borders.
  const extentX = (width / 2 + 15) / (scale * ratio), extentY = (height / 2 + 15) / scale;
  const coast = land.filter(ring => ring.some(([u,v]) => Math.abs(u - x0) < extentX && Math.abs(v - y0) < extentY))
    .map(ring => 'M'+ring.map(([u,v]) => point(x(u), y(v))).join('L')+'Z').join('');
  add(svg, 'path', {d: coast, class: 'land', 'fill-rule':'evenodd'});
  const grids = add(svg,'g',{class:'grids'}), labels = add(svg,'g',{class:'labels'});
  const tickX = step((small ? 76 : 112) / (scale * ratio)), tickY = step((small ? 58 : 70) / scale);
  const label = (a,b,text,align='middle') => add(labels, 'text', {x:a, y:b,'text-anchor':align}, text);
  for (let i = Math.ceil((x0-extentX)/tickX); i*tickX <= x0+extentX; i++) {
    const v = fmt(i * tickX), xx = x(v);
    if (Math.abs(v)>180) continue;
    add(grids,'path',{d:'M'+xx+',0V'+height,class:v===0?'zero':''});
    if (xx>36 && xx < width-26) label(xx,17,Math.abs(v)+'°'+(v<0?'W':v>0?'E':''));
  }
  for (let i = Math.ceil((y0-extentY)/tickY); i*tickY <= y0+extentY; i++) {
    const v = fmt(i * tickY), yy = y(v);
    if (Math.abs(v)>90) continue;
    add(grids,'path',{d:'M0,'+yy+'H'+width,class:v===0?'zero':''});
    if (yy>32 && yy<height-11) label(6,yy-4,Math.abs(v)+'°'+(v<0?'S':v>0?'N':''),'start');
  }
  for (const [a,b,name] of places) {
    if (x(b) < name.length*4.8 + 7 || x(b) > width-name.length*4.8-7 || y(a)<37 || y(a)>height-23 || (scale < 10 && !['North America','South America','Africa','Europe'].includes(name))) continue;
    add(svg,'text',{x:x(b), y:y(a), 'text-anchor':'middle', class:'geography'},name);
  }
  const pix = points.map(p => [x(p.lon),y(p.lat)]);
  const path = points.map((p,i) => (p.gap || i===0 ? 'M' : 'L') + point(...pix[i]));
  const lines = add(svg,'g',{'stroke-linejoin':'round','stroke-linecap':'round',fill:'none'});
  add(lines,'path',{d:path.join(''),class:'future'});
  const direct = add(lines,'path',{class:'direct'});
  const trail = add(lines,'path',{class:'trail'});
  points.forEach((p,i) => {
    if (!p.gap) return;
    for (const j of [i-1,i]) add(svg,'path',{d:'M'+point(...pix[j])+'m-5,0 5,-5 5,5 -5,5Z',class:'break'});
  });
  add(svg,'circle',{cx:pix[0][0],cy:pix[0][1],r:5.5,class:'start'});
  const dot = add(svg,'g',{});
  add(dot,'circle',{r:13,class:'halo'});
  add(dot,'circle',{r:6.5,class:'dot'});
  svg.onclick = e => {
    const rect = svg.getBoundingClientRect();
    const dx = e.clientX - rect.left, dy = e.clientY - rect.top;
    let best = 25, found = -1;
    pix.forEach(([a,b],i) => {
      const d = Math.hypot(a-dx,b-dy);
      if(d < best) { best = d; found = i; }
    });
    if(found !== -1) select(found);
  };
  return index => {
    direct.setAttribute('d', 'M'+arc(track.first, points[index]).map(project).join('L'));
    trail.setAttribute('d', path.slice(0,index+1).join(''));
    dot.setAttribute('transform','translate('+point(...pix[index])+')');
  };
}
