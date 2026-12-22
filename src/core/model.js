/* ---------- model defaults ---------- */
var W = 206, NH = {input:112, phase:148, output:120};
function nodeH(n, mm){ if(n.type==='router'){ var c=mm, k=c?c.edges.filter(function(e){return e.from===n.id;}).length:0; return 70+22*Math.max(2,k); } return NH[n.type]||120; }
function newNode(type, name){
  var n = {id:uid('n'), type:type, name:name||'', x:60, y:60};
  if(type==='input'){ n.volumes={}; }
  if(type==='router'){ n.mode='prio'; n.fill=100; n.fillByMonth={}; n.note=''; }
  if(type==='phase'){ n.team=''; n.teamId=''; n.fteMode='fixed'; n.share=0; n.shareByMonth={}; n.prod=20; n.fte=1; n.days=null; n.backlog0=0; n.buffer=0; n.bufMode='units'; n.bufferByMonth={}; n.absent=null; n.workDays=null; n.capMode='calc'; n.poolPrio=0; n.capFixed=0; n.capByMonth={}; n.fteByMonth={}; n.daysByMonth={}; n.prodByMonth={}; n.absentByMonth={}; n.workByMonth={}; n.note=''; n.costMode='none'; n.cost=0; n.costByMonth={}; n.resTag=''; }
  return n;
}
function normModel(m){
  m = migrate(m||{});
  var out = {schemaVersion:m.schemaVersion, id:(m.id&&/^[A-Za-z0-9_~:@+-]{1,100}$/.test(String(m.id)))?String(m.id):uid('m'), name:String(m.name||'Modello'), unit:String(m.unit||'pz'), start:/^\d{4}-\d{2}$/.test(m.start||'')?m.start:'2027-01', months:clamp(Math.round(+m.months||12),1,36), threshold:(m.threshold!=null&&isFinite(+m.threshold))?+m.threshold:5, absent:(m.absent!=null&&isFinite(+m.absent))?clamp(+m.absent,0,95):0, absentByMonth:{}, calendar:{}, currency:String(m.currency==null?'€':m.currency).slice(0,8), nodes:[], edges:[]};
  if(m.calendar&&typeof m.calendar==='object') Object.keys(m.calendar).forEach(function(k){ var v=+m.calendar[k]; if(isFinite(v)) out.calendar[k]=v; });
  if(m.absentByMonth&&typeof m.absentByMonth==='object') Object.keys(m.absentByMonth).forEach(function(k){ var v=+m.absentByMonth[k]; if(isFinite(v)) out.absentByMonth[k]=clamp(v,0,95); });
  var unsupported={nodes:[], edges:[]}, unsupIds={};
  var srcNodes=(m.nodes||[]).concat(m.unsupported&&Array.isArray(m.unsupported.nodes)?m.unsupported.nodes:[]);
  srcNodes.forEach(function(n){
    if(!n) return;
    if(NODE_TYPES.indexOf(n.type)<0){ if(n.id!=null){ unsupported.nodes.push(clone(n)); unsupIds[n.id]=1; } return; }
    var b = newNode(n.type, n.name); b.id=String(n.id||b.id); b.x=+n.x||0; b.y=+n.y||0;
    if(n.type==='router'){ b.mode=(n.mode==='auto'||n.mode==='plan')?n.mode:'prio'; if(b.mode==='plan') b.planFallback=n.planFallback==='auto'?'auto':'prio'; b.fill=isFinite(+n.fill)&&n.fill!==null&&n.fill!==''?clamp(+n.fill,0,200):100; b.note=String(n.note||''); b.fillByMonth={}; if(n.fillByMonth) Object.keys(n.fillByMonth).forEach(function(k){ var v=+n.fillByMonth[k]; if(isFinite(v)) b.fillByMonth[k]=clamp(v,0,200); }); }
    if(n.type==='input'){ b.volumes={}; if(n.volumes) Object.keys(n.volumes).forEach(function(k){ var v=+n.volumes[k]; if(isFinite(v)) b.volumes[k]=v; }); }
    if(n.type==='phase'){
      b.team=String(n.team||''); b.teamId=String(n.teamId||''); b.prod=isFinite(+n.prod)?+n.prod:0; b.fte=isFinite(+n.fte)?+n.fte:0;
      b.days=(n.days==null||n.days===''||!isFinite(+n.days))?null:+n.days; b.backlog0=isFinite(+n.backlog0)?+n.backlog0:0; b.workDays=(n.workDays==null||n.workDays===''||!isFinite(+n.workDays))?null:clamp(+n.workDays,0,365); b.absent=(n.absent==null||n.absent===''||!isFinite(+n.absent))?null:clamp(+n.absent,0,95); b.capMode=['calc','fixed','unlimited','pool'].indexOf(n.capMode)>=0?n.capMode:(n.unlimited?'unlimited':'calc'); b.capFixed=isFinite(+n.capFixed)?Math.max(0,+n.capFixed):0; b.note=String(n.note||''); b.poolPrio=isFinite(+n.poolPrio)?Math.round(+n.poolPrio):0;
      b.capByMonth={}; if(n.capByMonth) Object.keys(n.capByMonth).forEach(function(k){ var v=+n.capByMonth[k]; if(isFinite(v)) b.capByMonth[k]=v; });
      b.fteByMonth={}; if(n.fteByMonth) Object.keys(n.fteByMonth).forEach(function(k){ var v=+n.fteByMonth[k]; if(isFinite(v)) b.fteByMonth[k]=v; });
      b.daysByMonth={}; if(n.daysByMonth) Object.keys(n.daysByMonth).forEach(function(k){ var v=+n.daysByMonth[k]; if(isFinite(v)) b.daysByMonth[k]=clamp(v,0,31); });
      b.buffer=isFinite(+n.buffer)?Math.max(0,+n.buffer):0; b.bufMode=n.bufMode==='days'?'days':'units';
      b.fteMode=['fixed','share','rest'].indexOf(n.fteMode)>=0?n.fteMode:'fixed'; b.share=isFinite(+n.share)?clamp(+n.share,0,100):0;
      b.resTag=String(n.resTag||'').trim().slice(0,40); b.costMode=COST_MODES.indexOf(n.costMode)>=0?n.costMode:'none'; b.cost=isFinite(+n.cost)?Math.max(0,+n.cost):0;
      ['prodByMonth','absentByMonth','workByMonth','bufferByMonth','shareByMonth','costByMonth'].forEach(function(f){ b[f]={}; if(n[f]) Object.keys(n[f]).forEach(function(k){ var v=+n[f][k]; if(isFinite(v)) b[f][k]=Math.max(0,v); }); });
    }
    keepExtra(n, b, NODE_LEGACY_KEYS);
    out.nodes.push(b);
  });
  var ids = {}; out.nodes.forEach(function(n){ ids[n.id]=n; });
  var srcEdges=(m.edges||[]).concat(m.unsupported&&Array.isArray(m.unsupported.edges)?m.unsupported.edges:[]);
  srcEdges.forEach(function(e){
    if(e&&(unsupIds[e.from]||unsupIds[e.to])){ unsupported.edges.push(clone(e)); return; }
    if(!e||!ids[e.from]||!ids[e.to]||e.from===e.to) return;
    if(ids[e.from].type==='output'||ids[e.to].type==='input') return;
    var tbm={}; if(e.transitByMonth) Object.keys(e.transitByMonth).forEach(function(k){ var v=+e.transitByMonth[k]; if(isFinite(v)) tbm[k]=clamp(v,0,365); });
    var pbm={}; if(e.pctByMonth) Object.keys(e.pctByMonth).forEach(function(k){ var v=+e.pctByMonth[k]; if(isFinite(v)) pbm[k]=clamp(v,0,1000); });
    var plm={}; if(e.planByMonth) Object.keys(e.planByMonth).forEach(function(k){ var v=+e.planByMonth[k]; if(/^\d{4}-\d{2}$/.test(k)&&isFinite(v)) plm[k]=clamp(v,0,100); });
    var be={id:String(e.id||uid('e')), from:e.from, to:e.to, pct:isFinite(+e.pct)?+e.pct:100, lag:clamp(Math.round(+e.lag||0),0,12), pctByMonth:pbm, transit:isFinite(+e.transit)?clamp(+e.transit,0,365):0, transitByMonth:tbm, prio:isFinite(+e.prio)?+e.prio:out.edges.length};
    if(Object.keys(plm).length) be.planByMonth=plm;
    keepExtra(e, be); out.edges.push(be);
  });
  out.teams=[]; (Array.isArray(m.teams)?m.teams:[]).forEach(function(t){ if(!t||!String(t.name||'').trim()) return; var tb={id:(t.id&&/^[A-Za-z0-9_~:@+-]{1,60}$/.test(String(t.id)))?String(t.id):uid('t'), name:String(t.name).trim(), fte:isFinite(+t.fte)?Math.max(0,+t.fte):0, fteByMonth:{}, note:String(t.note||''), kind:(t.kind==='cap'||t.kind==='support')?t.kind:'fte', cap:isFinite(+t.cap)?Math.max(0,+t.cap):0, capByMonth:{}, split:t.split==='prio'?'prio':'load', resMode:t.resMode==='fixed'?'fixed':'flex', hires:{}, maxAdd:isFinite(+t.maxAdd)?Math.max(0,Math.round(+t.maxAdd)):0, costMode:COST_MODES.indexOf(t.costMode)>=0?t.costMode:'none', cost:isFinite(+t.cost)?Math.max(0,+t.cost):0, costByMonth:{}}; if(t.costByMonth) Object.keys(t.costByMonth).forEach(function(k){ var v=+t.costByMonth[k]; if(isFinite(v)) tb.costByMonth[k]=Math.max(0,v); }); if(t.fteByMonth) Object.keys(t.fteByMonth).forEach(function(k){ var v=+t.fteByMonth[k]; if(isFinite(v)) tb.fteByMonth[k]=Math.max(0,v); }); if(t.capByMonth) Object.keys(t.capByMonth).forEach(function(k){ var v=+t.capByMonth[k]; if(isFinite(v)) tb.capByMonth[k]=Math.max(0,v); }); if(tb.kind==='support'){ tb.supportOf=(Array.isArray(t.supportOf)?t.supportOf:[]).map(String).filter(function(id,i,a){ return id!==tb.id && a.indexOf(id)===i; }); tb.ratio=(isFinite(+t.ratio)&&+t.ratio>0)?+t.ratio:0; tb.round=SUPPORT_ROUND.indexOf(t.round)>=0?t.round:'up'; tb.minFte=isFinite(+t.minFte)?Math.max(0,+t.minFte):0; }
    keepExtra(t, tb); out.teams.push(tb); });
  out.teams.forEach(function(tb){ if(tb.kind==='support') tb.supportOf=tb.supportOf.filter(function(id){ return out.teams.some(function(x){ return x.id===id; }); }); });
  relinkTeams(out);
  out.teams.forEach(function(tb,i){ var src=(Array.isArray(m.teams)?m.teams:[]).filter(function(t){ return t&&String(t.name||'').trim(); })[i]; if(src&&src.hires&&typeof src.hires==='object') Object.keys(src.hires).forEach(function(k){ var v=Math.round(+src.hires[k]); if(/^\d{4}-\d{2}$/.test(k)&&isFinite(v)&&v>0) tb.hires[k]=Math.min(v,999); });
    tb.hiresPlan=!!(src&&src.hiresPlan); tb.capAdd={}; if(src&&src.capAdd&&typeof src.capAdd==='object') Object.keys(src.capAdd).forEach(function(k){ var v=+src.capAdd[k]; if(/^\d{4}-\d{2}$/.test(k)&&isFinite(v)&&v>0) tb.capAdd[k]=Math.min(v,1e9); }); });
  out.learning=LEARN_DEFAULT.slice(); if(Array.isArray(m.learning)&&m.learning.length===3){ var L=m.learning.map(function(x){ return +x; }); if(L.every(function(x){ return isFinite(x)&&x>=0&&x<=1.5; })) out.learning=L; }
  out.depthPhases = Array.isArray(m.depthPhases) ? m.depthPhases.map(String) : null;
  out.depthPostPhases = Array.isArray(m.depthPostPhases) ? m.depthPostPhases.map(String) : null;
  out.ignored={}; if(m.ignored&&typeof m.ignored==='object') Object.keys(m.ignored).forEach(function(k){ if(m.ignored[k]) out.ignored[k]=true; });
  if(unsupported.nodes.length||unsupported.edges.length) out.unsupported=unsupported;
  out.scenario = normScenario(m.scenario);
  out.optSettings = m.optSettings ? normOpt(m.optSettings) : null;
  out.saved = (m.saved && typeof m.saved==='object') ? scenarioContent(normModel(Object.assign({}, m.saved, {id:out.id, schemaVersion:out.schemaVersion}))) : null;
  keepExtra(m, out, ['unsupported']);
  return out;
}
function exampleModel(){
  var m = {schemaVersion:SCHEMA_VERSION, id:uid('m'), name:'Produzione contenuti e-commerce', unit:'SKU', start:'2027-01', months:12, threshold:5, absent:6, absentByMonth:{'2027-12':10}, calendar:{'2027-08':15}, nodes:[], edges:[]};
  var keys = monthKeys(m.start, 12);
  function inp(name, vals){ var n=newNode('input',name); keys.forEach(function(k,i){ n.volumes[k]=vals[i]; }); m.nodes.push(n); return n; }
  function ph(name, team, prod, fte, extra){ var n=newNode('phase',name); n.team=team; n.prod=prod; n.fte=fte; if(extra) Object.keys(extra).forEach(function(k){ n[k]=extra[k]; }); m.nodes.push(n); return n; }
  function out(name){ var n=newNode('output',name); m.nodes.push(n); return n; }
  function ed(a,b,p,lag){ m.edges.push({id:uid('e'), from:a.id, to:b.id, pct:p, lag:lag||0, pctByMonth:{}, prio:m.edges.filter(function(x){return x.from===a.id;}).length}); }
  var i1 = inp('Nuovi prodotti', [1800,1900,2200,2400,2300,2100,2000,1100,2600,3000,3400,2200]);
  var i2 = inp('Aggiornamenti catalogo', [700,650,800,750,700,800,650,300,900,850,900,600]);
  var p1 = ph('Intake e briefing','Project mgmt',130,1,{backlog0:120, workDays:0.5});
  var rs = newNode('router','Smistamento shooting'); m.nodes.push(rs);
  var p2 = ph('Shooting interno','Studio interno',30,2,{backlog0:100, workDays:1, buffer:2, bufMode:'days'});
  var p2e = ph('Shooting esterno','Studio esterno',0,0,{backlog0:0, capMode:'fixed', capFixed:900, workDays:3, note:'Outsourcing: riceve solo l\'eccedenza del team interno. Capacità da contratto.'});
  p2e.capByMonth[keys[7]]=500; p2e.capByMonth[keys[9]]=1200; p2e.capByMonth[keys[10]]=1200;
  var p3 = ph('Post-produzione','Retouching',26,5,{backlog0:350, workDays:1});
  p3.fteByMonth[keys[9]]=6; p3.fteByMonth[keys[10]]=6;
  var p4 = ph('Copy e SEO','Content',55,3,{workDays:1});
  var p5 = ph('Quality check','QA',175,1,{workDays:0.5});
  var p6 = ph('Pubblicazione','Automazione',0,0,{capMode:'unlimited', workDays:1, note:'Pubblicazione notturna in batch.'});
  var o1 = out('Online');
  ed(i1,p1,100); ed(p1,rs,65); ed(rs,p2,100); ed(rs,p2e,100); ed(p1,p3,35); ed(p2,p3,100); ed(p2e,p3,100); ed(p3,p4,100); ed(i2,p4,100); ed(p4,p5,100); ed(p5,p3,8); ed(p5,p6,92); ed(p6,o1,100);
  autoLayout(m);
  return m;
}
function blankModel(name){
  var m = {schemaVersion:SCHEMA_VERSION, id:uid('m'), name:name||'Nuovo modello', unit:'pz', start:nextMonthKey(), months:12, threshold:5, absent:0, absentByMonth:{}, calendar:{}, nodes:[], edges:[]};
  var keys = monthKeys(m.start, m.months);
  var a = newNode('input','Volumi in ingresso'); keys.forEach(function(k){ a.volumes[k]=1000; });
  var b = newNode('phase','Fase 1'); b.prod=25; b.fte=2;
  var c = newNode('output','Consegnato');
  m.nodes.push(a,b,c); m.edges.push({id:uid('e'),from:a.id,to:b.id,pct:100,lag:0},{id:uid('e'),from:b.id,to:c.id,pct:100,lag:0});
  autoLayout(m); return m;
}
function nextMonthKey(){ var d=new Date(); d.setDate(1); d.setMonth(d.getMonth()+1); return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'); }
