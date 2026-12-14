/* ----- canvas ----- */
function canvasSize(m){
  var mx=0,my=0; m.nodes.forEach(function(n){ mx=Math.max(mx,n.x+W); my=Math.max(my,n.y+nodeH(n)); });
  var sc=$('#canvasScroll'), vw=(sc.clientWidth||900)/UI.zoom, vh=(sc.clientHeight||500)/UI.zoom;
  return {w:Math.max(mx+260, vw), h:Math.max(my+200, vh), cw:mx, ch:my};
}
function edgeGeom(m, e){
  var a=findNode(m,e.from), b=findNode(m,e.to); if(!a||!b) return null;
  var sx=a.x+W, sy=a.y+nodeH(a)/2, tx=b.x, ty=b.y+nodeH(b)/2;
  if(tx > sx+24){
    var dx=Math.max(36,(tx-sx)/2);
    var c1x=sx+dx, c2x=tx-dx;
    return {d:'M'+sx+','+sy+' C'+c1x+','+sy+' '+c2x+','+ty+' '+tx+','+ty, lx:(sx+3*c1x+3*c2x+tx)/8, ly:(sy+ty)/2, back:false, at:function(t){ var u=1-t; return {x:u*u*u*sx+3*u*u*t*c1x+3*u*t*t*c2x+t*t*t*tx, y:u*u*u*sy+3*u*u*t*sy+3*u*t*t*ty+t*t*t*ty}; }};
  }
  var bottom = Math.max(a.y+nodeH(a), b.y+nodeH(b)) + 46 + Math.min(80, Math.abs(sx-tx)*0.05);
  var mid=(sx+tx)/2;
  return {d:'M'+sx+','+sy+' C'+(sx+70)+','+sy+' '+(sx+70)+','+bottom+' '+mid+','+bottom+' S'+(tx-70)+','+ty+' '+tx+','+ty, lx:mid, ly:bottom, back:true};
}
function renderCanvas(){
  var m=cur(), sz=canvasSize(m), r=R.months[UI.month], k=R.keys[UI.month], z=UI.zoom;
  var maxFlow=0; m.edges.forEach(function(e){ maxFlow=Math.max(maxFlow, r.edges[e.id]||0); });
  var s = '<svg class="flow" id="flowSvg" width="'+Math.round(sz.w*z)+'" height="'+Math.round(sz.h*z)+'" viewBox="0 0 '+sz.w+' '+sz.h+'">';
  s += '<defs><pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1.5" cy="1.5" r="1.2" fill="var(--dot)"/></pattern>'+
       '<marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--line-2)"/></marker>'+
       '<marker id="arrS" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--accent)"/></marker></defs>';
  s += '<rect width="100%" height="100%" fill="url(#dots)" data-bg="1"/>';
  // edges
  var labels='';
  m.edges.forEach(function(e){
    var gm=edgeGeom(m,e); if(!gm) return;
    var sel = UI.sel&&UI.sel.kind==='edge'&&UI.sel.id===e.id, f=r.edges[e.id]||0;
    var w = 1.5 + (maxFlow>0 ? 4*f/maxFlow : 0);
    s += '<path class="edge-hit" d="'+gm.d+'" data-edge="'+e.id+'"/>';
    s += '<path class="edge'+(gm.back?' back':'')+(sel?' sel':'')+'" data-eid="'+e.id+'" d="'+gm.d+'" stroke-width="'+w.toFixed(2)+'" marker-end="url(#'+(sel?'arrS':'arr')+')" pointer-events="none"/>';
    var src0=findNode(m,e.from);
    if(src0 && src0.type==='router'){
      var rx=r.nodes[src0.id], ord=rx.order.indexOf(e.id), last=ord===rx.order.length-1, sh=rx.inflow>0?f/rx.inflow:0;
      var lp = gm.at ? gm.at(0.85) : {x:gm.lx, y:gm.ly}, ex = gm.at ? gm.at(1).x-10 : gm.lx, up = gm.at ? lp.y<gm.at(0.15).y : true, ly2 = gm.at ? (up ? lp.y-20 : lp.y+16) : gm.ly-6;
      labels += '<text class="elabel'+(sel?' sel':'')+'" x="'+ex+'" y="'+ly2+'" text-anchor="'+(gm.at?'end':'middle')+'" data-edge="'+e.id+'"><tspan class="ep">'+(ord+1)+' · '+(last?'resto':'satura')+' '+fpct(sh)+(transitAt(e,k)>0?' · ⏱'+fmtS(transitAt(e,k))+'g':'')+'</tspan><tspan x="'+ex+'" dy="14">'+fmt(f)+'</tspan><title>Priorità '+(ord+1)+': '+(last?'riceve il resto':'riempie la capacità libera della fase')+' · '+fmt(f)+' '+esc(m.unit)+' in '+mLabel(k)+' = '+fpct(sh)+' dello smistamento</title></text>';
      return;
    }
    labels += '<text class="elabel'+(sel?' sel':'')+'" x="'+gm.lx+'" y="'+(gm.ly-6)+'" text-anchor="middle" data-edge="'+e.id+'"><tspan class="ep">'+fmtS(pctAt(e,k))+'%'+(nOv(e.pctByMonth)?'*':'')+(e.lag?' +'+e.lag+'m':'')+(transitAt(e,k)>0?' · ⏱'+fmtS(transitAt(e,k))+'g':'')+'</tspan><tspan x="'+gm.lx+'" dy="17">'+fmt(f)+'</tspan><title>'+fmtS(pctAt(e,k))+'% del lavorato'+(nOv(e.pctByMonth)?' (varia per mese)':'')+' · '+fmt(f)+' '+esc(m.unit)+' in '+mLabel(k)+(e.lag?' · arriva dopo '+e.lag+(e.lag===1?' mese':' mesi'):'')+'</title></text>';
  });
  s += labels;
  // exits & ports
  var nodesSvg='';
  m.nodes.forEach(function(n){
    var h=nodeH(n), x=r.nodes[n.id], sel=UI.sel&&UI.sel.kind==='node'&&UI.sel.id===n.id;
    if((n.type==='phase'||n.type==='input'||n.type==='router') && x && x.outSum<99.95){
      var ex=n.x+W/2, ey=n.y+h;
      s += '<path class="exit" d="M'+ex+','+ey+' L'+ex+','+(ey+24)+'"/>';
      s += '<text class="exitl" x="'+(ex+6)+'" y="'+(ey+20)+'">esce '+fmtS(100-x.outSum)+'% · '+fmt(x.exit)+'</text>';
    }
    nodesSvg += '<foreignObject x="'+n.x+'" y="'+n.y+'" width="'+W+'" height="'+h+'">'+nodeHTML(m,n,x,k,sel)+'</foreignObject>';
    var fl=flagsFor(n.id); if(fl.length){ var ws=worstSev(fl); nodesSvg += '<g class="nflag f-'+ws+'" data-flag="'+n.id+'"><circle cx="'+(n.x+W-4)+'" cy="'+(n.y+4)+'" r="10"/><text x="'+(n.x+W-4)+'" y="'+(n.y+8.5)+'" text-anchor="middle">'+(ws==='info'?'i':(fl.length>1?fl.length:'!'))+'</text><title>'+esc(fl.map(function(f){return SEV_LABEL[f.sev]+': '+f.title;}).join('\n'))+'</title></g>'; }
    if(n.type!=='input') nodesSvg += '<circle class="inport" cx="'+n.x+'" cy="'+(n.y+h/2)+'" r="4.5" pointer-events="none"/>';
    if(n.type!=='output') nodesSvg += '<circle class="port" cx="'+(n.x+W)+'" cy="'+(n.y+h/2)+'" r="7" data-port="'+n.id+'"><title>Trascina per collegare</title></circle>';
  });
  s += nodesSvg + '</svg>';
  if(!m.nodes.length) s += '<div class="empty-canvas">Il flusso è vuoto. Aggiungi un Input e una Fase dalla barra in alto, poi collegali trascinando dal pallino blu.</div>';
  $('#canvasScroll').innerHTML = s;
  if(ANIM.on) attachOverlay();
}
function nodeHTML(m,n,x,k,sel){
  var cls = 'node n-'+n.type+(sel?' sel':'');
  if(n.type==='router'){
    var rows = x.order.map(function(eid,i){ var e=findEdge(m,eid), t=findNode(m,e.to), v=x.alloc[eid]||0, last=i===x.order.length-1;
      return '<div class="rrow"><span class="rp">'+(i+1)+'</span><span class="rn" title="'+esc(t.name)+'">'+esc(t.name||'Senza nome')+'</span><span class="rv">'+fmt(v)+'</span><span class="rs">'+(x.inflow>0?fpct(v/x.inflow):'–')+'</span></div>'; }).join('');
    if(!x.order.length) rows='<div class="nf"><span>Collega le destinazioni in ordine di priorità</span></div>';
    return '<div class="'+cls+'" data-node="'+n.id+'" xmlns="http://www.w3.org/1999/xhtml"><div class="nh">'+iconImg(nodeIcon(n))+'<span class="tag">Smistamento</span><span class="nt" title="'+esc(n.name)+'">'+esc(n.name||'Senza nome')+'</span></div>'+
      '<div class="nbig"><b>'+fmt(x.inflow)+'</b><span>da smistare · '+mLabel(k)+(x.fill<100?' · riempie al '+fmtS(x.fill)+'%':'')+'</span></div>'+rows+'</div>';
  }
  if(n.type==='input'){
    var vals = R.keys.map(function(kk){ return +(n.volumes&&n.volumes[kk])||0; }), mx=Math.max.apply(null,vals.concat([1]));
    var bw = (W-22)/vals.length, sp='<svg class="spark" width="'+(W-22)+'" height="24" aria-hidden="true">';
    vals.forEach(function(v,i){ var hh=Math.max(1,22*v/mx); sp+='<rect x="'+(i*bw+1).toFixed(1)+'" y="'+(24-hh).toFixed(1)+'" width="'+Math.max(1,bw-2).toFixed(1)+'" height="'+hh.toFixed(1)+'" rx="1"'+(i===UI.month?' class="cur"':'')+'/>'; });
    sp+='</svg>';
    return '<div class="'+cls+'" data-node="'+n.id+'" xmlns="http://www.w3.org/1999/xhtml"><div class="nh">'+iconImg(nodeIcon(n))+'<span class="tag">Input</span><span class="nt" title="'+esc(n.name)+'">'+esc(n.name||'Senza nome')+'</span></div>'+
      '<div class="nbig"><b>'+fmt(x.inflow)+'</b><span>'+esc(m.unit)+' · '+mLabel(k)+'</span></div>'+sp+'</div>';
  }
  if(n.type==='output'){
    return '<div class="'+cls+'" data-node="'+n.id+'" xmlns="http://www.w3.org/1999/xhtml"><div class="nh">'+iconImg(nodeIcon(n))+'<span class="tag">Output</span><span class="nt" title="'+esc(n.name)+'">'+esc(n.name||'Senza nome')+'</span></div>'+
      '<div class="nbig"><b>'+fmt(x.inflow)+'</b><span>consegnati · '+mLabel(k)+'</span></div><div class="nf"><span>Lead time end-to-end</span><b class="mono">'+fgg(x.ltCum)+'</b></div><div class="nf"><span>Totale da '+mLabel(R.keys[0])+'</span><span class="mono">'+fmt(x.cum)+'</span></div></div>';
  }
  var st=phaseStatus(x,m);
  var chip = x.unlimited ? 'Automatica' : (x.bEnd<0.5 ? 'Nessun backlog' : ((x.target>0&&x.bEnd<=x.target+0.5)?'In obiettivo '+fmt(x.bEnd):'Backlog '+fmt(x.bEnd)));
  var d = x.bEnd-x.bStart, dl = (Math.abs(d)>=0.5) ? signed(d) : '';
  var bd = 'LT '+fgg(x.lt);
  var bar = x.unlimited ? 100 : clamp(isFinite(x.sat)?x.sat:1,0,1)*100;
  var foot = x.unlimited ? '<span>Capacità illimitata</span>' : (x.ext ? '<span><b class="extb">Esterna</b> '+fmt(x.cap)+'/mese</span>' : x.pool ? '<span><b class="extb">Condivisa</b> '+fmt(x.cap)+' di '+fmt(x.poolCap)+'</span>' : '<span>'+fmtS(x.fte)+' FTE'+(x.abs>0?' −'+fpct(x.abs):'')+' · '+fmtS(x.prod)+'/g · '+fmtS(x.days)+' gg</span>')+((x.ext||x.pool||x.unlimited)&&x.bEnd>=0.5?'<span>sat. '+fpct(x.sat)+'</span>':'');
  if(x.ext) cls+=' ext'; if(x.pool) cls+=' pool';
  return '<div class="'+cls+' st-'+st+'" data-node="'+n.id+'" xmlns="http://www.w3.org/1999/xhtml">'+
    '<div class="nh">'+iconImg(nodeIcon(n))+'<span class="nt" title="'+esc(n.name)+'">'+esc(n.name||'Senza nome')+'</span>'+(n.team?'<span class="nteam" title="'+esc(n.team)+'">'+esc(n.team)+'</span>':'')+'</div>'+
    '<div class="ngrid"><div><span>Ingressi</span><b>'+fmt(x.inflow)+'</b></div><div><span>Capacità</span><b>'+(x.unlimited?'∞':fmt(x.cap))+'</b></div><div><span>Lavorati</span><b>'+fmt(x.proc)+'</b></div></div>'+
    '<div class="nbk"><span class="chip">'+chip+'</span><span class="delta">'+dl+'</span><span class="bd">'+bd+'</span></div>'+
    '<div class="nbar" title="Saturazione '+fpct(x.sat)+'"><i style="width:'+bar.toFixed(1)+'%"></i></div>'+
    '<div class="nf">'+foot+'</div></div>';
}

