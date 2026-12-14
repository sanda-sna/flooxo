/* ---------- state ---------- */
var S = {models:[], activeId:null};
var UI = {sel:null, main:'map', month:0, zoom:1, tab:'res', metric:'bEnd', chartMetric:'bEnd', hidden:{}, grids:{}, pmFilter:'all'};
var undoStack=[], redoStack=[], lastKey=null, lastTime=0;
var savedModelsJSON = '';
var skipValueRestore = false;
var R = null;
var DL = null;
var DRAFT_KEY = 'flussi-produzione-bozza-v1';

function cur(){ return S.models.filter(function(m){return m.id===S.activeId;})[0] || S.models[0]; }
function snapshot(){ return JSON.stringify({models:S.models, activeId:S.activeId}); }
function hash(s){ var h=0; for(var i=0;i<s.length;i++){ h=(h*31+s.charCodeAt(i))|0; } return String(h); }
function commit(fn, key){
  var now=Date.now();
  if(!(key && key===lastKey && now-lastTime<1500)){ undoStack.push(snapshot()); if(undoStack.length>120) undoStack.shift(); redoStack=[]; }
  lastKey=key||null; lastTime=now;
  fn();
  if(cur()) relinkTeams(cur());
  saveDraft(); render();
}
function restore(snap){ var d=JSON.parse(snap); S.models=d.models; S.activeId=d.activeId; validateSel(); saveDraft(); render(); }
function undo(){ if(!undoStack.length) return; redoStack.push(snapshot()); restore(undoStack.pop()); lastKey=null; }
function redo(){ if(!redoStack.length) return; undoStack.push(snapshot()); restore(redoStack.pop()); lastKey=null; }
function validateSel(){
  var m=cur(); if(!m){ UI.sel=null; return; }
  if(UI.sel){ var list = UI.sel.kind==='node'?m.nodes:m.edges; if(!list.some(function(x){return x.id===UI.sel.id;})) UI.sel=null; }
  UI.month = clamp(UI.month,0,m.months-1);
}
/* saveDraft: defined with the automatic saving code below */

