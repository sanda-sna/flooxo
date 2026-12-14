/* ---------- node / edge operations ---------- */
function visibleCenter(){ var sc=$('#canvasScroll'); return {x:(sc.scrollLeft+sc.clientWidth/2)/UI.zoom, y:(sc.scrollTop+sc.clientHeight/2)/UI.zoom}; }
function addNode(type){
  var m=cur(), names={input:'Nuovo input',phase:'Nuova fase',output:'Output',router:'Smistamento'};
  var n=newNode(type, names[type]);
  if(type==='input'){ R.keys.forEach(function(k){ n.volumes[k]=1000; }); }
  var base=null; if(UI.sel&&UI.sel.kind==='node') base=findNode(m,UI.sel.id);
  if(base && base.type!=='output' && type!=='input'){ n.x=base.x+W+84; n.y=base.y+(nodeH(base)-nodeH(n))/2; }
  else { var c=visibleCenter(); n.x=Math.round(c.x-W/2); n.y=Math.round(c.y-nodeH(n)/2); }
  for(var guard=0; guard<30 && m.nodes.some(function(o){ return Math.abs(o.x-n.x)<W*0.6 && Math.abs(o.y-n.y)<80; }); guard++){ n.y+=NH.phase+30; }
  n.x=Math.max(10,n.x); n.y=Math.max(10,n.y);
  commit(function(){
    m.nodes.push(n);
    if(base && base.type!=='output' && type!=='input'){
      var sum=m.edges.filter(function(e){return e.from===base.id;}).reduce(function(a,e){return a+(+e.pct||0);},0);
      m.edges.push({id:uid('e'),from:base.id,to:n.id,pct:base.type==='router'?100:(sum<100?100-sum:100),lag:0,pctByMonth:{},prio:m.edges.filter(function(e){return e.from===base.id;}).length});
    }
    UI.sel={kind:'node',id:n.id};
  });
  setTimeout(function(){ var f=$('#inspector [data-k="n.'+n.id+'.name"]'); if(f){ f.focus(); f.select(); } },0);
}
function delNode(id){
  var m=cur(), n=findNode(m,id); if(!n) return;
  commit(function(){ m.nodes=m.nodes.filter(function(x){return x.id!==id;}); m.edges=m.edges.filter(function(e){return e.from!==id&&e.to!==id;}); UI.sel=null; });
  toast('«'+(n.name||'Elemento')+'» eliminato', 'Annulla', undo);
}
function dupNode(id){
  var m=cur(), n=findNode(m,id); if(!n) return;
  var c=clone(n); c.id=uid('n'); c.name=n.name+' (copia)'; c.x=n.x+30; c.y=n.y+nodeH(n)+34;
  commit(function(){ m.nodes.push(c); UI.sel={kind:'node',id:c.id}; });
}
function addEdge(from,to){
  var m=cur(), a=findNode(m,from), b=findNode(m,to);
  if(!a||!b||from===to||a.type==='output'||b.type==='input') return false;
  if(m.edges.some(function(e){return e.from===from&&e.to===to;})){ toast('Questi due elementi sono già collegati'); return false; }
  var sum=m.edges.filter(function(e){return e.from===from;}).reduce(function(x,e){return x+(+e.pct||0);},0);
  var e={id:uid('e'),from:from,to:to,pct:a.type==='router'?100:(sum<100?Math.round((100-sum)*100)/100:100),lag:0,pctByMonth:{},prio:m.edges.filter(function(x){return x.from===from;}).length};
  commit(function(){ m.edges.push(e); UI.sel = a.type==='router' ? {kind:'node',id:a.id} : {kind:'edge',id:e.id}; });
  setTimeout(function(){ var f=$('#inspector [data-k="e.'+e.id+'.pct"]'); if(f){ f.focus(); f.select(); } },0);
  return true;
}
function delEdge(id){ var m=cur(); commit(function(){ m.edges=m.edges.filter(function(e){return e.id!==id;}); if(UI.sel&&UI.sel.id===id) UI.sel=null; }); }

