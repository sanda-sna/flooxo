/* ---------- toast & modal ---------- */
var tT=null;
function toast(msg, actLabel, fn){
  var t=$('#toast'); t.innerHTML='<span>'+esc(msg)+'</span>'+(actLabel?'<button type="button">'+esc(actLabel)+'</button>':'');
  t.hidden=false; if(actLabel){ t.querySelector('button').onclick=function(){ t.hidden=true; fn(); }; }
  clearTimeout(tT); tT=setTimeout(function(){ t.hidden=true; }, actLabel?6000:3200);
}
function openModal(title, body, acts){
  $('#modalRoot').innerHTML='<div class="modal-bg" data-act="modal-bg"><div class="modal" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><h3>'+esc(title)+'</h3>'+body+'<div class="acts">'+acts+'</div></div></div>';
  var bg=$('#modalRoot .modal-bg'); bg.addEventListener('click', function(e){ if(e.target===bg) closeModal(); });
  var f=$('#modalRoot .modal button'); if(f) f.focus();
  /* in primo piano: se la pagina è più alta della parte visibile (es. dentro Claude), porta la finestra in vista */
  try{ var md=$('#modalRoot .modal'); if(md && md.scrollIntoView) md.scrollIntoView({block:'nearest'}); }catch(_){}
}
function closeModal(){ $('#modalRoot').innerHTML=''; }

