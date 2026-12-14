/* ---------- graph analysis ---------- */
function analyze(m){
  var ids = m.nodes.map(function(n){return n.id;}), byId={}, outE={}, inE={};
  m.nodes.forEach(function(n){ byId[n.id]=n; outE[n.id]=[]; inE[n.id]=[]; });
  m.edges.forEach(function(e){ if(byId[e.from]&&byId[e.to]){ outE[e.from].push(e); inE[e.to].push(e); } });
  var st={}, back={};
  function dfs(u){ st[u]=1; outE[u].forEach(function(e){ if(st[e.to]===1) back[e.id]=true; else if(!st[e.to]) dfs(e.to); }); st[u]=2; }
  m.nodes.filter(function(n){return n.type==='input';}).concat(m.nodes.filter(function(n){return n.type!=='input';})).forEach(function(n){ if(!st[n.id]) dfs(n.id); });
  var indeg={}, layer={}; ids.forEach(function(i){ indeg[i]=0; layer[i]=0; });
  m.edges.forEach(function(e){ if(!back[e.id]&&byId[e.from]&&byId[e.to]) indeg[e.to]++; });
  var q = ids.filter(function(i){ return indeg[i]===0; }), order=[];
  while(q.length){ var u=q.shift(); order.push(u); outE[u].forEach(function(e){ if(back[e.id]) return; layer[e.to]=Math.max(layer[e.to],layer[u]+1); if(--indeg[e.to]===0) q.push(e.to); }); }
  ids.forEach(function(i){ if(order.indexOf(i)<0) order.push(i); });
  return {order:order, back:back, layer:layer, outE:outE, inE:inE, byId:byId};
}
function autoLayout(m){
  var g = analyze(m), layer = clone(g.layer);
  m.nodes.forEach(function(n){ if(n.type==='input'){ var t=g.outE[n.id].filter(function(e){return !g.back[e.id];}).map(function(e){return layer[e.to];}); if(t.length) layer[n.id]=Math.max(0,Math.min.apply(null,t)-1); } });
  var cols={}, maxL=0; g.order.forEach(function(id){ var L=layer[id]; (cols[L]=cols[L]||[]).push(id); maxL=Math.max(maxL,L); });
  var rowOf={}, SLOT=184;
  for(var L=0;L<=maxL;L++){
    var col = cols[L]||[];
    if(L>0){ col.sort(function(a,b){ return bary(a)-bary(b); }); }
    col.forEach(function(id,i){ rowOf[id]=i; });
  }
  function bary(id){ var p=g.inE[id].filter(function(e){return !g.back[e.id] && rowOf[e.from]!=null;}).map(function(e){return rowOf[e.from];}); if(!p.length) return 99; return p.reduce(function(a,b){return a+b;},0)/p.length; }
  var maxRows = Math.max.apply(null, Object.keys(cols).map(function(k){return cols[k].length;}).concat([1]));
  Object.keys(cols).forEach(function(L){
    var col=cols[L], off=(maxRows-col.length)*SLOT/2;
    col.forEach(function(id,i){ var n=g.byId[id]; n.x=48+(+L)*(W+84); n.y=Math.round(36+off+i*SLOT+(NH.phase-nodeH(n,m))/2); });
  });
}

