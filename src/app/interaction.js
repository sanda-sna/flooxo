/* ---------- canvas interaction ---------- */
var drag=null;
function svgPoint(ev){ var svg=$('#flowSvg'), rc=svg.getBoundingClientRect(); return {x:(ev.clientX-rc.left)/UI.zoom, y:(ev.clientY-rc.top)/UI.zoom}; }
$('#canvasScroll').addEventListener('pointerdown', function(ev){
  if(ev.button!==0) return;
  var port=ev.target.closest('[data-port]');
  var m=cur();
  if(port){
    ev.preventDefault();
    var n=findNode(m,port.dataset.port), p0={x:n.x+W,y:n.y+nodeH(n)/2};
    var tmp=document.createElementNS('http://www.w3.org/2000/svg','path'); tmp.setAttribute('class','tmp-edge'); $('#flowSvg').appendChild(tmp);
    drag={mode:'link', from:n.id, p0:p0, tmp:tmp, over:null}; $('#canvasScroll').classList.add('connecting');
    return;
  }
  var nd=ev.target.closest('[data-node]');
  if(nd){
    ev.preventDefault();
    var n2=findNode(m,nd.dataset.node);
    drag={mode:'move', id:n2.id, sx:ev.clientX, sy:ev.clientY, ox:n2.x, oy:n2.y, moved:false, snap:snapshot()};
    return;
  }
  var fg=ev.target.closest('[data-flag]');
  if(fg){ UI.sel={kind:'node',id:fg.getAttribute('data-flag')}; render(); return; }
  var ed=ev.target.closest('[data-edge]');
  if(ed){ UI.sel={kind:'edge',id:ed.dataset.edge}; render(); return; }
  if(ev.target.closest('svg')){ drag={mode:'pan', sx:ev.clientX, sy:ev.clientY, sl:$('#canvasScroll').scrollLeft, st:$('#canvasScroll').scrollTop, moved:false}; }
});
window.addEventListener('pointermove', function(ev){
  if(!drag) return;
  if(drag.mode==='move'){
    var dx=(ev.clientX-drag.sx)/UI.zoom, dy=(ev.clientY-drag.sy)/UI.zoom;
    if(!drag.moved && Math.abs(dx)+Math.abs(dy)<4) return;
    drag.moved=true;
    var n=findNode(cur(),drag.id); if(!n) return;
    n.x=Math.max(0,Math.round((drag.ox+dx)/8)*8); n.y=Math.max(0,Math.round((drag.oy+dy)/8)*8);
    renderCanvas();
  } else if(drag.mode==='link'){
    var p=svgPoint(ev), x0=drag.p0.x, y0=drag.p0.y, dx2=Math.max(40,Math.abs(p.x-x0)/2);
    drag.tmp.setAttribute('d','M'+x0+','+y0+' C'+(x0+dx2)+','+y0+' '+(p.x-dx2)+','+p.y+' '+p.x+','+p.y);
    var el=document.elementFromPoint(ev.clientX,ev.clientY), t=el&&el.closest&&el.closest('[data-node]');
    $$('.node.drop-ok').forEach(function(x){x.classList.remove('drop-ok');});
    if(t){ var tn=findNode(cur(),t.dataset.node); if(tn && tn.id!==drag.from && tn.type!=='input'){ t.classList.add('drop-ok'); drag.over=tn.id; } else drag.over=null; } else drag.over=null;
  } else if(drag.mode==='pan'){
    var sc=$('#canvasScroll'); var ddx=ev.clientX-drag.sx, ddy=ev.clientY-drag.sy;
    if(Math.abs(ddx)+Math.abs(ddy)>3) drag.moved=true;
    sc.scrollLeft=drag.sl-ddx; sc.scrollTop=drag.st-ddy;
  }
});
window.addEventListener('pointerup', function(ev){
  if(!drag) return; var d=drag; drag=null;
  if(d.mode==='move'){
    if(d.moved){ undoStack.push(d.snap); if(undoStack.length>120) undoStack.shift(); redoStack=[]; lastKey=null; saveDraft(); render(); }
    else { UI.sel={kind:'node',id:d.id}; render(); }
  } else if(d.mode==='link'){
    $('#canvasScroll').classList.remove('connecting'); if(d.tmp.parentNode) d.tmp.parentNode.removeChild(d.tmp);
    if(d.over) addEdge(d.from,d.over); else renderCanvas();
  } else if(d.mode==='pan'){
    if(!d.moved && UI.sel){ UI.sel=null; render(); }
  }
});

