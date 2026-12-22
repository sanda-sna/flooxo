/* ---------- generic UI events ---------- */
document.addEventListener('input', function(ev){
  var t=ev.target;
  if(t.dataset && t.dataset.k && t.type!=='checkbox' && t.tagName==='INPUT' && t.type!=='month'){ commit(function(){ setByKey(t.dataset.k, t.value); }, t.dataset.k); }
});
document.addEventListener('change', function(ev){
  var t=ev.target;
  if(t.id==='modelSel'){ S.activeId=t.value; UI.sel=null; UI.month=0; lastKey=null; saveDraft(); render(); return; }
  if(t.dataset && t.dataset.ui){
    if(t.dataset.ui==='month'){ UI.month=+t.value; render(); }
    else if(t.dataset.ui==='metric'){ UI.metric=t.value; render(); }
    else if(t.dataset.ui==='chartMetric'){ UI.chartMetric=t.value; render(); }
    else if(t.dataset.ui==='optObj'){ var ws=$('#optW-'+t.dataset.k2); if(ws) ws.disabled=!t.checked; }
    else if(t.dataset.ui==='fsAuto'){ try{ localStorage.setItem(FS_AUTO_KEY, t.checked?'1':'0'); }catch(_){} if(t.checked) fsSchedule(); }
    else if(t.dataset.ui==='folderAuto'){ setFolderAuto(t.checked); if(t.checked){ var fp4=$('#folderPath'); if(fp4) setFolderPath(fp4.value); saveToFolder(false); } }
    else if(t.dataset.ui==='pmFilter'){ UI.pmFilter=t.value; render(); }
    else if(t.dataset.ui==='animSpeed'){ ANIM.speed=+t.value||1; animSchedule(); }
    else if(t.dataset.ui==='series'){ var m=cur(); var h=UI.hidden[m.id]=UI.hidden[m.id]||{}; if(t.checked) delete h[t.dataset.id]; else h[t.dataset.id]=true; render(); }
    return;
  }
  if(t.dataset && t.dataset.k){
    if(t.type==='checkbox') commit(function(){ setByKey(t.dataset.k, '', t.checked); }, null);
    else if(t.tagName==='SELECT' && /^n\.[^.]+\.team$/.test(t.dataset.k) && t.value==='__new__'){ var nid=t.dataset.k.split('.')[1]; newTeamFor(nid); }
    else if(t.tagName==='SELECT' || t.type==='month') commit(function(){ setByKey(t.dataset.k, t.value); }, null);
    else { lastKey=null; render(); }
  }
});
document.addEventListener('paste', function(ev){
  var t=ev.target; if(!t.dataset||!t.dataset.k||t.tagName!=='INPUT') return;
  var text=(ev.clipboardData||window.clipboardData).getData('text'); if(!text) return;
  var rows=text.replace(/\r/g,'').split('\n'); if(rows.length>1&&rows[rows.length-1]==='') rows.pop();
  var cells=rows.map(function(r){return r.split('\t');});
  if(rows.length===1&&cells[0].length===1) return;
  ev.preventDefault();
  var updates=[];
  var tr=t.closest('tr');
  if(tr){
    var rowInputs=function(r){ return $$('input[data-k]',r).filter(function(i){return i.type==='text';}); };
    var col=rowInputs(tr).indexOf(t), r=tr;
    cells.forEach(function(rc){ if(!r) return; var ins=rowInputs(r); rc.forEach(function(v,j){ var inp=ins[col+j]; if(inp) updates.push([inp.dataset.k,v]); }); r=r.nextElementSibling; while(r && !rowInputs(r).length) r=r.nextElementSibling; });
  } else {
    var vg=t.closest('.vgrid'); if(!vg) return; var all=$$('input[data-k]',vg), idx=all.indexOf(t), flat=[].concat.apply([],cells);
    if(idx<0) return; flat.forEach(function(v,j){ var inp=all[idx+j]; if(inp) updates.push([inp.dataset.k,v]); });
  }
  if(updates.length){ skipValueRestore=true; try{ commit(function(){ updates.forEach(function(u){ setByKey(u[0],u[1]); }); }, null); } finally { skipValueRestore=false; } toast(updates.length+' valori incollati'); }
});
document.addEventListener('click', function(ev){
  var menu=$('#expMenu'); if(!ev.target.closest('#expMenu')) menu.classList.remove('open');
  var b=ev.target.closest('[data-act]'); if(!b) return;
  if(b.closest('#canvasScroll')) return;
  var act=b.dataset.act, m=cur();
  switch(act){
    case 'menu': menu.classList.toggle('open'); break;
    case 'add-node': addNode(b.dataset.type); break;
    case 'layout': commit(function(){ autoLayout(m); }, null); setTimeout(zoomFit,0); break;
    case 'zoom-in': UI.userZoom=true; setZoom(UI.zoom*1.2); break;
    case 'zoom-out': UI.userZoom=true; setZoom(UI.zoom/1.2); break;
    case 'zoom-fit': UI.userZoom=false; zoomFit(); break;
    case 'month-prev': UI.month=clamp(UI.month-1,0,m.months-1); render(); break;
    case 'month-next': UI.month=clamp(UI.month+1,0,m.months-1); render(); break;
    case 'set-month': UI.month=+b.dataset.i; render(); break;
    case 'sel-node': UI.sel={kind:'node',id:b.dataset.id}; if(UI.main==='res'||UI.main==='scn'){ UI.main='control'; if(SUB_TABS.control.indexOf(UI.tab)<0) UI.tab='fasi'; } render(); scrollToNode(b.dataset.id); break;
    case 'sel-edge': UI.sel={kind:'edge',id:b.dataset.id}; render(); break;
    case 'deselect': UI.sel=null; render(); break;
    case 'del-node': delNode(b.dataset.id); break;
    case 'dup-node': dupNode(b.dataset.id); break;
    case 'del-edge': delEdge(b.dataset.id); break;
    case 'add-edge': var to=$('#newEdgeTo'); if(to) addEdge(b.dataset.id, to.value); break;
    case 'fill-vol': var fv=parseNum($('#toolFill').value); if(!isNaN(fv)){ var nf=findNode(m,b.dataset.id); commit(function(){ R.keys.forEach(function(k){ nf.volumes[k]=Math.max(0,fv); }); }, null); } break;
    case 'grow-vol': var gv=parseNum($('#toolGrow').value); if(!isNaN(gv)){ var ng=findNode(m,b.dataset.id), v0=+(ng.volumes[R.keys[0]])||0; commit(function(){ R.keys.forEach(function(k,i){ ng.volumes[k]=Math.round(v0*Math.pow(1+gv/100,i)); }); }, null); } break;
    case 'tab': goTab(b.dataset.tab); render(); break;
    case 'pwa-install': pwaInstall(); break;
    case 'main': UI.main=b.dataset.main; render(); if(UI.main==='map' && (UI.fitOnMap || !UI.userZoom)){ UI.fitOnMap=false; requestAnimationFrame(function(){ zoomFit(0.5); }); } break;
    case 'edge-up': case 'edge-down':
      var ee=findEdge(m,b.dataset.id); if(!ee) break; var sib=m.edges.filter(function(x){return x.from===ee.from;}).sort(function(a,c){return (a.prio||0)-(c.prio||0);});
      var ix=sib.indexOf(ee), jx=act==='edge-up'?ix-1:ix+1; if(jx<0||jx>=sib.length) break;
      commit(function(){ sib.forEach(function(x,q){ x.prio=q; }); var tmp=sib[ix].prio; sib[ix].prio=sib[jx].prio; sib[jx].prio=tmp; }, null); break;
    case 'balance':
      var bo=m.edges.filter(function(x){return x.from===b.dataset.id;}); if(bo.length<2) break; var le=bo[bo.length-1], oth=bo.slice(0,-1).reduce(function(a,x){return a+(+x.pct||0);},0);
      commit(function(){ le.pct=Math.max(0, r2(100-oth)); }, null); if(oth>100) toast('Le altre frecce superano già il 100%: riduci una delle percentuali'); break;
    case 'anim': animPlayPause(); break;
    case 'anim-stop': animStop(); break;
    case 'opt': optModal(); break;
    case 'opt-run': optRun(); break;
    case 'opt-preset': optPreset(b.dataset.p); break;
    case 'opt-again': closeModal(); optModal(); break;
    case 'opt-stop': OPT.stop=true; break;
    case 'opt-goteam': closeModal(); goTab('team'); render(); break;
    case 'opt-open': closeModal(); if(OPT.last){ S.activeId=OPT.last.id; UI.sel=null; saveDraft(); render(); requestAnimationFrame(function(){ zoomFit(0.5); }); } break;
    case 'team-add': var tkd=b.dataset.kind, nid2=uid('t'); commit(function(){ m.teams=m.teams||[]; var pre=tkd==='support'?'Supporto ':'Team ', i=tkd==='support'?supportTeams(m).length+1:m.teams.length+1, nm2=pre+i; while(teamByName(m,nm2)){ i++; nm2=pre+i; }
      if(tkd==='support'){ m.teams.push({id:nid2, name:nm2, fte:0, fteByMonth:{}, note:'', kind:'support', supportOf:[], ratio:0, round:'up', minFte:0}); return; }
      m.teams.push({id:uid('t'), name:nm2, fte:0, fteByMonth:{}, note:'', kind:b.dataset.kind==='cap'?'cap':'fte', cap:0, capByMonth:{}, split:'load'}); }, null);
      if(tkd==='support'){ var nf2=$('#bottom [data-k="tm.'+nid2+'.name"]'); if(nf2){ nf2.scrollIntoView({block:'center'}); nf2.focus(); nf2.select(); } } break;
    case 'sup-ref-del': commit(function(){ var ts=(m.teams||[]).filter(function(t){ return t.id===b.dataset.id; })[0]; if(ts) ts.supportOf=(ts.supportOf||[]).filter(function(id){ return id!==b.dataset.ref; }); }, null); break;
    case 'team-del': var td=(m.teams||[]).filter(function(t){return t.id===b.dataset.id;})[0]; if(td){ commit(function(){ m.teams=m.teams.filter(function(t){return t!==td;}); m.teams.forEach(function(t){ if(t.supportOf) t.supportOf=t.supportOf.filter(function(id){ return id!==td.id; }); }); m.nodes.forEach(function(n){ if(n.type==='phase'&&String(n.team||'').trim().toLowerCase()===td.name.trim().toLowerCase()){ var k0=R.keys[0]; if(n.capMode==='pool'){ var cv=R.months.map(function(r){return r.nodes[n.id].cap;}); n.capFixed=Math.round(cv[0]); n.capByMonth={}; R.keys.forEach(function(k,i){ if(Math.abs(cv[i]-n.capFixed)>0.5) n.capByMonth[k]=Math.round(cv[i]); }); n.capMode='fixed'; } if(n.capMode==='calc'&&n.fteMode!=='fixed'){ var fv=R.months.map(function(r){return r.nodes[n.id].fte;}); n.fte=r2(fv[0]); n.fteByMonth={}; R.keys.forEach(function(k,i){ if(Math.abs(fv[i]-n.fte)>1e-6) n.fteByMonth[k]=r2(fv[i]); }); } n.fteMode='fixed'; } }); }, null); toast(isSupportTeam(td)?'Figura di supporto «'+td.name+'» eliminata':'Team «'+td.name+'» eliminato: le fasi mantengono gli FTE attuali come valori fissi','Annulla',undo); } break;
    case 'team-from-names': commit(function(){ m.teams=m.teams||[]; var names={}; m.nodes.forEach(function(n){ if(n.type==='phase'&&n.capMode==='calc'){ var nm3=String(n.team||'').trim(); if(nm3 && !teamByName(m,nm3)) (names[nm3]=names[nm3]||[]).push(n); } });
        Object.keys(names).forEach(function(nm3){ var ps=names[nm3], tot=R.keys.map(function(k){ return ps.reduce(function(a,n){ return a+fixedFte(n,k); },0); }), base=r2(tot[0]), t={id:uid('t'), name:nm3, fte:base, fteByMonth:{}, note:''}; R.keys.forEach(function(k,i){ if(Math.abs(tot[i]-base)>1e-6) t.fteByMonth[k]=r2(tot[i]); }); m.teams.push(t); ps.forEach(function(n){ n.fteMode='fixed'; }); }); }, null); toast('Team creati con gli FTE attuali delle loro fasi'); break;
    case 'depth-auto': commit(function(){ if(b.dataset.kind==='post') m.depthPostPhases=null; else m.depthPhases=null; }, null); break;
    case 'fix': applyFix(b.dataset.fix, b.dataset.id, b.dataset.val); break;
    case 'ignore': setIgnored(b.dataset.key, true); break;
    case 'unignore': setIgnored(b.dataset.key, false); break;
    case 'mgrid': UI.grids[b.dataset.g]=!UI.grids[b.dataset.g]; render(); break;
    case 'mclear': var gp=b.dataset.g.split('.'), tgt = gp[0]==='em' ? findEdge(m,gp[1]) : findNode(m,gp[1]); if(tgt) commit(function(){ tgt[gp[2]]={}; }, null); break;
    case 'undo': undo(); break;
    case 'redo': redo(); break;
    case 'export-csv': menu.classList.remove('open'); exportCSV(); break;
    case 'export-json': menu.classList.remove('open'); exportJSON(); break;
    case 'export-html': menu.classList.remove('open'); exportHTML(); break;
    case 'folder': menu.classList.remove('open'); if(!(DESK&&DESK.fs) && FS.handle && FS.perm!=='granted' && b.id==='fsBtn') fsReconnect(); else folderModal(); break;
    case 'fs-pick': fsPick(); break;
    case 'fs-save': fsSaveAll(true); break;
    case 'fs-load': fsReadAll().then(function(en){ if(!en.length){ toast('Nessuno scenario nella cartella'); return; } FS.pending=en; fsApply(en,'replace'); }); break;
    case 'fs-forget': fsForget(); break;
    case 'fs-reconnect-modal': closeModal(); fsReconnect(); break;
    case 'fs-apply-replace': fsApply(null,'replace'); break;
    case 'fs-apply-merge': fsApply(null,'merge'); break;
    case 'fs-apply-save': fsApply(null,'save'); break;
    case 'folder-save': var fp=$('#folderPath'); if(fp) setFolderPath(fp.value); saveToFolder(false); break;
    case 'folder-load': var fp2=$('#folderPath'); if(fp2) setFolderPath(fp2.value); loadFromFolder(); break;
    case 'folder-open': var fp3=$('#folderPath'); if(fp3) setFolderPath(fp3.value); openFolder(); break;
    case 'app-install': installApp(); break;
    case 'import': menu.classList.remove('open'); openModal('Importa modelli', '<p class="note" style="margin:0">Scegli un file di backup (.json o .txt) oppure incolla qui sotto il testo copiato.</p><div><button class="btn" data-act="import-file">Scegli file…</button></div><textarea id="importText" placeholder="Incolla qui il testo del backup"></textarea>', '<button class="btn" data-act="modal-close">Annulla</button><button class="btn primary" data-act="import-text">Importa il testo incollato</button>'); break;
    case 'import-file': $('#fileIn').value=''; $('#fileIn').click(); break;
    case 'import-text': var tx=$('#importText'); if(tx&&tx.value.trim()) parseImport(tx.value); else toast('Incolla prima il testo del backup'); break;
    case 'sc-save': scSave(m); break;
    case 'sc-revert': scRevert(m); break;
    case 'sc-saveas': scSaveAsModal(); break;
    case 'sc-saveas-from-list': closeModal(); scSaveAsModal(); break;
    case 'sc-saveas-ok': scSaveAs(); break;
    case 'sc-list': UI.main='scn'; closeModal(); render(); break;
    case 'sc-open': S.activeId=b.dataset.id; UI.sel=null; UI.month=0; lastKey=null; closeModal(); saveDraft(); UI.fitOnMap=true; render(); break;
    case 'sc-export': var xm=S.models.filter(function(x){ return x.id===b.dataset.id; })[0]; if(xm) offerFile(safeName(xm.name)+'_'+stamp()+'.json', JSON.stringify({formato:'flussi-produzione', versione:1, schemaVersion:SCHEMA_VERSION, esportato:new Date().toISOString(), models:[normModel(xm)]}, null, 2), 'Scenario'); break;
    case 'sc-del': if(S.models.length<2) break; var did=b.dataset.id, dn=(S.models.filter(function(x){ return x.id===did; })[0]||{}).name; commit(function(){ S.models=S.models.filter(function(x){ return x.id!==did; }); if(S.activeId===did) S.activeId=S.models[0].id; UI.sel=null; }, null); scListModal(); toast('Scenario «'+dn+'» eliminato','Annulla',function(){ undo(); if($('#modalRoot').innerHTML) scListModal(); }); break;
    case 'model-new': var nm=blankModel('Nuovo modello'); markSaved(nm); commit(function(){ S.models.push(nm); S.activeId=nm.id; UI.sel=null; UI.month=0; }, null); setTimeout(zoomFit,0); break;
    case 'model-dup': var dm=normModel(clone(m)); dm.id=uid('m'); dm.name=m.name+' – scenario'; dm.scenario={note:'', base:m.id, savedAt:null}; markSaved(dm); commit(function(){ S.models.push(dm); S.activeId=dm.id; UI.sel=null; }, null); toast('Creato «'+dm.name+'»: modificalo per confrontarlo con l\'originale'); break;
    case 'model-del': if(S.models.length<2) break; var gone=m.name; commit(function(){ S.models=S.models.filter(function(x){return x.id!==m.id;}); S.activeId=S.models[0].id; UI.sel=null; }, null); toast('Modello «'+gone+'» eliminato','Annulla',undo); break;
    case 'banner-close': $('#banner').hidden=true; break;
    case 'banner-discard': pendingDraft=null; try{ localStorage.removeItem(DRAFT_KEY); }catch(_){} $('#banner').hidden=true; break;
    case 'banner-restore': useDraft(); break;
    case 'modal-close': closeModal(); break;
    case 'copy-text': var ta=$('#modalText'); if(ta){ ta.select(); (navigator.clipboard?navigator.clipboard.writeText(ta.value):Promise.reject()).then(function(){ b.textContent='Copiato'; }, function(){ try{ document.execCommand('copy'); b.textContent='Copiato'; }catch(_){ b.textContent='Seleziona e copia con Ctrl+C'; } }); } break;
    case 'import-add': doImport(false); break;
    case 'import-replace': doImport(true); break;
  }
});
document.addEventListener('keydown', function(ev){
  var inField = /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName);
  var mod = ev.ctrlKey||ev.metaKey;
  if(mod && ev.key.toLowerCase()==='s'){ ev.preventDefault(); if(document.activeElement&&document.activeElement.blur) document.activeElement.blur(); if(scenarioDirty(cur())) scSave(cur()); else toast('Nessuna modifica da salvare'); flush(); return; }
  if(ev.key==='Escape'){ if($('#modalRoot').innerHTML){ closeModal(); return; } if(!inField && UI.sel){ UI.sel=null; render(); } return; }
  if(inField) return;
  if(mod && ev.key.toLowerCase()==='z'){ ev.preventDefault(); if(ev.shiftKey) redo(); else undo(); return; }
  if(mod && ev.key.toLowerCase()==='y'){ ev.preventDefault(); redo(); return; }
  if((ev.key==='Delete'||ev.key==='Backspace') && UI.sel){ ev.preventDefault(); if(UI.sel.kind==='node') delNode(UI.sel.id); else delEdge(UI.sel.id); }
  if(ev.key==='ArrowRight' && !UI.sel){ UI.month=clamp(UI.month+1,0,cur().months-1); render(); }
  if(ev.key==='ArrowLeft' && !UI.sel){ UI.month=clamp(UI.month-1,0,cur().months-1); render(); }
});
function setZoom(z){
  var sc=$('#canvasScroll'), cx=(sc.scrollLeft+sc.clientWidth/2)/UI.zoom, cy=(sc.scrollTop+sc.clientHeight/2)/UI.zoom;
  UI.zoom=clamp(z,0.35,2); renderCanvas(); $('#zoomv').textContent=Math.round(UI.zoom*100)+'%';
  sc.scrollLeft=cx*UI.zoom-sc.clientWidth/2; sc.scrollTop=cy*UI.zoom-sc.clientHeight/2;
}
function zoomFit(minZ){
  var m=cur(), sc=$('#canvasScroll'); if(!m.nodes.length){ setZoom(1); return; }
  var mx=0,my=0,mnx=1e9,mny=1e9; m.nodes.forEach(function(n){ mx=Math.max(mx,n.x+W); my=Math.max(my,n.y+nodeH(n)); mnx=Math.min(mnx,n.x); mny=Math.min(mny,n.y); });
  my += 70;
  var z = Math.min((sc.clientWidth-30)/(mx+20), (sc.clientHeight-20)/(my+10), 1.1);
  UI.zoom = clamp(z,minZ||0.35,1.1); renderCanvas(); $('#zoomv').textContent=Math.round(UI.zoom*100)+'%'; sc.scrollLeft=0; sc.scrollTop=0;
}
function scrollToNode(id){
  var n=findNode(cur(),id), sc=$('#canvasScroll'); if(!n || UI.main!=='map') return;
  var x=n.x*UI.zoom, y=n.y*UI.zoom;
  if(x<sc.scrollLeft || x+W*UI.zoom>sc.scrollLeft+sc.clientWidth || y<sc.scrollTop || y+nodeH(n)*UI.zoom>sc.scrollTop+sc.clientHeight){
    sc.scrollLeft = x - sc.clientWidth/2 + W*UI.zoom/2; sc.scrollTop = y - sc.clientHeight/2 + nodeH(n)*UI.zoom/2;
  }
}
window.addEventListener('pagehide', function(){ try{ flush(); }catch(_){} });
document.addEventListener('visibilitychange', function(){ if(document.visibilityState==='hidden'){ try{ flush(); }catch(_){} } });
var rT=null; window.addEventListener('resize', function(){ clearTimeout(rT); rT=setTimeout(function(){ renderCanvas(); if(UI.main==='res'&&UI.tab==='chart') bindChart(); },120); });

