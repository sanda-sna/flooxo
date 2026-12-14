/* ---------- animation ---------- */
var ANIM={rects:[], on:false, playing:false, speed:1, timer:null, cv:null, ctx:null, dpr:1, edges:[], tanks:[], vals:{}, tStart:0, maxB:1, unit:1, raf:null, col:{}};
function reducedMotion(){ try{ return window.matchMedia('(prefers-reduced-motion: reduce)').matches; }catch(_){ return false; } }
function animPlayPause(){
  var m=cur();
  if(!ANIM.on){ ANIM.on=true; ANIM.playing=true; ANIM.vals={}; if(UI.month>=m.months-1) UI.month=0; render(); animSchedule(); }
  else if(ANIM.playing){ ANIM.playing=false; clearTimeout(ANIM.timer); }
  else { ANIM.playing=true; if(UI.month>=m.months-1){ UI.month=0; render(); } animSchedule(); }
  animControls();
}
function animStop(){
  ANIM.on=false; ANIM.playing=false; clearTimeout(ANIM.timer);
  if(ANIM.raf) cancelAnimationFrame(ANIM.raf); ANIM.raf=null;
  if(ANIM.cv && ANIM.cv.parentNode) ANIM.cv.parentNode.removeChild(ANIM.cv); ANIM.cv=null;
  animControls();
}
function animSchedule(){
  clearTimeout(ANIM.timer); if(!ANIM.on||!ANIM.playing) return;
  ANIM.timer=setTimeout(function(){
    var m=cur();
    if(UI.month>=m.months-1){ ANIM.playing=false; animControls(); return; }
    UI.month++; render(); animSchedule();
  }, 2600/ANIM.speed);
}
function animControls(){
  var b=$('#bAnim'); if(!b) return;
  b.classList.toggle('on', ANIM.on&&ANIM.playing);
  var lbl = !ANIM.on ? 'Anima' : (ANIM.playing ? 'Pausa' : (UI.month>=cur().months-1 ? 'Ricomincia' : 'Riprendi'));
  b.innerHTML='<i class="ic" data-icon="'+(ANIM.on&&ANIM.playing?'pausa-animazione':'avvia-animazione')+'"></i><span>'+lbl+'</span>'; paintIcons(b);
  $('#animSpeed').hidden=!ANIM.on; $('#bAnimStop').hidden=!ANIM.on;
}
function niceUnit(v){ if(!(v>0)) return 1; var e=Math.pow(10,Math.floor(Math.log10(v))), f=v/e; return (f<1.5?1:f<3.5?2:f<7.5?5:10)*e; }
function cssVar(n,fb){ var v=getComputedStyle(document.documentElement).getPropertyValue(n).trim(); return v||fb; }
function attachOverlay(){
  var sc=$('#canvasScroll'), svg=$('#flowSvg'); if(!svg) return;
  var dpr=window.devicePixelRatio||1, w=+svg.getAttribute('width'), h=+svg.getAttribute('height');
  var cv=document.createElement('canvas'); cv.className='anim-layer'; cv.width=Math.round(w*dpr); cv.height=Math.round(h*dpr); cv.style.width=w+'px'; cv.style.height=h+'px';
  cv.setAttribute('aria-hidden','true'); sc.appendChild(cv);
  ANIM.cv=cv; ANIM.ctx=cv.getContext('2d'); ANIM.dpr=dpr;
  ANIM.col={accent:cssVar('--accent','#2457d6'), ok:cssVar('--ok','#11803c'), warn:cssVar('--warn-bar','#e09a14'), crit:cssVar('--crit','#c42f2d'), track:cssVar('--surface-3','#e8ebf0'), lemon:cssVar('--lemon','#FFD23F'), fold:'rgba(255,255,255,.55)', garm:[cssVar('--accent','#6B3DF5'),cssVar('--cobalt','#2F5BFF'),cssVar('--orange','#FF6A13'),cssVar('--pink','#FF3D8B'),cssVar('--teal','#1FC7A0')], ink:cssVar('--ink','#141920'), ink2:cssVar('--ink-2','#4a5260'), surf:cssVar('--surface','#ffffff'), line:cssVar('--line','#dde2e8')};
  var m=cur(), r=R.months[UI.month], maxF=0;
  ANIM.edges=$$('path.edge',svg).map(function(p){
    var id=p.getAttribute('data-eid'), f=r.edges[id]||0, L=0, pts=[]; maxF=Math.max(maxF,f);
    try{ L=p.getTotalLength(); for(var i=0;i<=64;i++){ var q=p.getPointAtLength(L*i/64); pts.push([q.x,q.y]); } }catch(_){}
    return {id:id, len:Math.max(1,L), pts:pts, flow:f, seed:Math.random()};
  });
  ANIM.rects=m.nodes.map(function(n){ return [n.x-4, n.y-4, n.x+W+4, n.y+nodeH(n)+4]; });
  ANIM.unit=niceUnit(maxF/10);
  ANIM.edges.forEach(function(e){ e.n = e.flow>0.5 ? clamp(Math.round(e.flow/ANIM.unit),1,Math.max(1,Math.floor(e.len/30))) : 0; });
  var maxB=1; R.months.forEach(function(mo){ m.nodes.forEach(function(n){ if(n.type==='phase') maxB=Math.max(maxB, mo.nodes[n.id].bEnd); }); });
  ANIM.maxB=maxB;
  ANIM.tanks=m.nodes.filter(function(n){return n.type==='phase';}).map(function(n){
    var x=r.nodes[n.id], to=x.bEnd, from=(ANIM.vals[n.id]!=null)?ANIM.vals[n.id]:(UI.month>0?R.months[UI.month-1].nodes[n.id].bEnd:(+n.backlog0||0));
    return {id:n.id, x:n.x, y:n.y, from:from, to:to, st:phaseStatus(x,m), days:x.bdays, unl:x.unlimited};
  });
  ANIM.tStart=performance.now();
  if(!ANIM.raf) ANIM.raf=requestAnimationFrame(animFrame);
}
var ANIM_IMG={};
function animImg(k){ if(!ANIM_IMG[k] && ICON_URI[k]){ var im=new Image(); im.src=ICON_URI[k]; ANIM_IMG[k]=im; } var i=ANIM_IMG[k]; return (i&&i.complete&&i.naturalWidth)?i:null; }
function drawSheet(c,x,y,ang,fill,fold,edge){
  c.save(); c.translate(x,y); c.rotate(ang);
  var w=10,h=12,f=4; c.beginPath(); c.moveTo(-w/2+2,-h/2); c.lineTo(w/2-f,-h/2); c.lineTo(w/2,-h/2+f); c.lineTo(w/2,h/2-2); c.quadraticCurveTo(w/2,h/2,w/2-2,h/2); c.lineTo(-w/2+2,h/2); c.quadraticCurveTo(-w/2,h/2,-w/2,h/2-2); c.lineTo(-w/2,-h/2+2); c.quadraticCurveTo(-w/2,-h/2,-w/2+2,-h/2); c.closePath();
  c.fillStyle=fill; c.fill(); c.lineWidth=1.2; c.strokeStyle=edge; c.stroke();
  c.beginPath(); c.moveTo(w/2-f,-h/2); c.lineTo(w/2-f,-h/2+f); c.lineTo(w/2,-h/2+f); c.closePath(); c.fillStyle=fold; c.fill();
  c.restore();
}
var GARMENT_D = {
  tshirt:  'M8.2 3 5 4.4 1.8 8.2l3 2.7 1.6-1.1V21h11.2V9.8l1.6 1.1 3-2.7L19 4.4 15.8 3c-.6 1.6-2 2.6-3.8 2.6S8.8 4.6 8.2 3z',
  abito:   'M9.2 2h5.6l-.5 3.6 1.9 2.6L20 21H4l3.8-12.8 1.9-2.6z',
  pantalone:'M6 2.5h12l1.2 18.5h-5L12.2 9.5h-.4L9.8 21h-5z',
  gonna:   'M7 3.5h10l1.2 3H5.8zM5.6 7.8h12.8L21 20.5H3z',
  borsa:   'M4.5 9h15l-1.2 12H5.7zM8.4 9V7a3.6 3.6 0 0 1 7.2 0v2h-1.9V7a1.7 1.7 0 0 0-3.4 0v2z',
  sneaker: 'M2 15.2c0-2.2 1.3-4.2 3.4-4.2h3.5l2.4-3.2 3.2 1.1 1 3.2 5 1.4c1.4.4 1.9 1.5 1.9 2.9V18H2z'
};
var GARMENT_KEYS = Object.keys(GARMENT_D), GARMENT_P = {};
function garmentPath(k){ if(!GARMENT_P[k] && typeof Path2D!=='undefined') GARMENT_P[k]=new Path2D(GARMENT_D[k]); return GARMENT_P[k]; }
function drawGarment(c,x,y,kind,fill,edge,size){
  var p=garmentPath(kind); if(!p) return; var sz=size||15, k=sz/24;
  c.save(); c.translate(x,y); c.scale(k,k); c.translate(-12,-12);
  c.lineJoin='round'; c.lineWidth=2.6/k; c.strokeStyle=edge; c.stroke(p); c.fillStyle=fill; c.fill(p, 'evenodd');
  c.restore();
}
function samplePt(pts,u){ var n=pts.length-1, f=u*n, i=Math.min(n-1,Math.floor(f)), t=f-i, a=pts[i], b=pts[i+1]; return [a[0]+(b[0]-a[0])*t, a[1]+(b[1]-a[1])*t]; }
function roundRect(c,x,y,w,h,rr){ c.beginPath(); c.moveTo(x+rr,y); c.arcTo(x+w,y,x+w,y+h,rr); c.arcTo(x+w,y+h,x,y+h,rr); c.arcTo(x,y+h,x,y,rr); c.arcTo(x,y,x+w,y,rr); c.closePath(); }
function animFrame(ts){
  if(!ANIM.on){ ANIM.raf=null; return; }
  ANIM.raf=requestAnimationFrame(animFrame);
  var c=ANIM.ctx, cv=ANIM.cv; if(!c||!cv||!cv.isConnected) return;
  var z=UI.zoom, d=ANIM.dpr, col=ANIM.col, reduce=reducedMotion(), t=ts/1000, m=cur();
  c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,cv.width,cv.height);
  c.setTransform(d*z,0,0,d*z,0,0);
  // flowing volumes: little sheets travelling along the arrows
  ANIM.edges.forEach(function(e){
    if(!e.n||e.pts.length<2) return;
    var off = reduce ? 0 : ((t*60*ANIM.speed)/e.len + e.seed)%1;
    for(var i=0;i<e.n;i++){
      var u=(off+i/e.n)%1, p=samplePt(e.pts,u);
      var fade = u<0.06 ? u/0.06 : (u>0.94 ? (1-u)/0.06 : 1);
      var h = (Math.floor(e.seed*997) + i*7) % 997, kind=GARMENT_KEYS[h % GARMENT_KEYS.length], fill=col.garm[(h>>1) % col.garm.length];
      var hidden=false; for(var ri=0;ri<ANIM.rects.length;ri++){ var rc=ANIM.rects[ri]; if(p[0]>rc[0]&&p[0]<rc[2]&&p[1]>rc[1]&&p[1]<rc[3]){ hidden=true; break; } } if(hidden) continue;
      var bob = reduce ? 0 : Math.sin(t*6 + i*1.7 + e.seed*10)*0.9;
      c.globalAlpha=Math.max(0,Math.min(1,fade));
      drawGarment(c,p[0],p[1]+bob,kind,fill,col.surf,21);
    }
  });
  c.globalAlpha=1;
  // queues (backlog) above each phase
  var k=reduce?1:Math.min(1,(ts-ANIM.tStart)/750), ease=k<.5?2*k*k:1-Math.pow(-2*k+2,2)/2;
  ANIM.tanks.forEach(function(tk){
    if(tk.unl) return;
    var v=tk.from+(tk.to-tk.from)*ease; ANIM.vals[tk.id]=v;
    var bx=tk.x, by=tk.y-12, bw=W, bh=8, fw=v>0.5?Math.max(4,bw*Math.min(1,v/ANIM.maxB)):0;
    c.fillStyle=col.track; roundRect(c,bx,by,bw,bh,4); c.fill();
    if(fw>0){ c.fillStyle= tk.st==='crit'?col.crit:(tk.st==='warn'?col.warn:col.ok); roundRect(c,bx,by,fw,bh,4); c.fill(); }
    var ic=animImg(tk.st==='crit'?'coda-critica':(tk.st==='warn'?'coda-attenzione':'coda-in-linea'));
    if(ic) c.drawImage(ic, bx, by-19, 15, 15);
    c.font='700 11.5px "Fustat", system-ui, sans-serif'; c.fillStyle=col.ink2; c.textBaseline='alphabetic';
    c.fillText(v>0.5 ? 'Coda '+fmt(v)+(k>=1&&tk.days>0&&isFinite(tk.days)?' · '+fmtS(tk.days)+' gg':'') : 'Nessuna coda', bx+(ic?19:0), by-7);
  });
  // month card (fixed on screen)
  var sc=$('#canvasScroll'); c.setTransform(d,0,0,d,0,0);
  var ox=sc.scrollLeft+12, oy=sc.scrollTop+sc.clientHeight-82-12, cw=250, ch=74, prog=(UI.month+(ANIM.playing&&!reduce?Math.min(1,(ts-ANIM.tStart)/(2600/ANIM.speed)):0))/Math.max(1,m.months);
  cw=270; ch=82;
  c.save(); roundRect(c,ox,oy,cw,ch,14); c.clip();
  c.globalAlpha=0.96; c.fillStyle=col.surf; c.fillRect(ox,oy,cw,ch); c.globalAlpha=1;
  c.fillStyle=col.lemon; c.beginPath(); c.moveTo(ox+cw,oy); c.arc(ox+cw,oy,34,Math.PI/2,Math.PI); c.closePath(); c.fill();
  c.restore(); roundRect(c,ox,oy,cw,ch,14); c.strokeStyle=col.line; c.lineWidth=1; c.stroke();
  var mi=animImg('mese-corrente'); if(mi) c.drawImage(mi, ox+12, oy+11, 24, 24);
  c.fillStyle=col.ink; c.font='700 19px "Syne", system-ui, sans-serif'; c.textBaseline='alphabetic'; c.fillText(mLong(R.keys[UI.month]), ox+(mi?44:12), oy+30);
  c.fillStyle=col.track; roundRect(c,ox+12,oy+44,cw-24,6,3); c.fill();
  c.fillStyle=col.accent; roundRect(c,ox+12,oy+44,Math.max(6,(cw-24)*Math.min(1,prog)),6,3); c.fill();
  drawGarment(c, ox+19, oy+65, 'tshirt', col.accent, col.surf, 16);
  c.fillStyle=col.ink2; c.font='500 12px "Fustat", system-ui, sans-serif'; c.fillText('1 capo ≈ '+fmt(ANIM.unit)+' '+m.unit+' al mese · barra = coda', ox+32, oy+70);
}

