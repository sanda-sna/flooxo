/* ---------- boot ---------- */
(function boot(){
  paintIcons(document);
  var saved=null; try{ saved=JSON.parse($('#saved-state').textContent||'null'); }catch(_){}
  if(saved && saved.models && saved.models.length){ S.models=saved.models.map(normModel); S.activeId=saved.activeId; }
  else { var ex=exampleModel(); S.models=[ex]; S.activeId=ex.id; }
  var draft=null; try{ draft=JSON.parse(localStorage.getItem(DRAFT_KEY)||'null'); }catch(_){}
  if(draft && draft.data && draft.data.models && draft.data.models.length){ S.models=draft.data.models.map(normModel); S.activeId=draft.data.activeId; }
  var act=null; try{ act=localStorage.getItem(ACTIVE_KEY); }catch(_){}
  if(act && S.models.some(function(x){return x.id===act;})) S.activeId=act;
  if(!S.models.some(function(x){return x.id===S.activeId;})) S.activeId=S.models[0].id;
  render();
  requestAnimationFrame(function(){ zoomFit(0.72); });
  fsInit();
  var tries=0;
  if(location.protocol==='file:' && !window.claude){ store.state='local'; saveDraft(); renderStatus(); }
  (function hook(){
    var c=window.claude;
    if(c && typeof c.use==='function'){
      c.use('downloads').then(function(d){ DL=d; }, function(){});
      c.use('desktop').then(function(d){
        DESK_NS=d; if(d && d.fs){ DESK=d;
          try{ d.app.dock.setIcon(drawAppIcon()).catch(function(){}); }catch(_){}
          d.permissions.state('full-access').then(function(st){ folderGranted = st==='granted'; }, function(){});
        }
      }, function(){});
      c.use('user').then(function(u){
        if(u && typeof u.can==='function'){ Promise.resolve(u.can('data.write')).then(function(v){ store.canWrite=v; if(v===false){ store.readOnly=true; renderStatus(); } }, function(){}); }
      }, function(){});
      c.use('db').then(function(db){ if(db) connectDB(db); else { store.state='local'; saveDraft(); renderStatus(); } }, function(){ store.state='local'; saveDraft(); renderStatus(); });
      return;
    }
    if(++tries<40) setTimeout(hook,250); else { store.state='local'; saveDraft(); renderStatus(); }
  })();
})();
