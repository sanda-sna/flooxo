/* ---------- app installabile (PWA): service worker e pulsante «Installa app» ----------
   Attivo solo nella versione pubblicata su https (build in dist/pwa/, che ha <meta name="pm-pwa">).
   Il file singolo e l'artifact non registrano nulla. */
var pwaPrompt=null;
(function(){
  if(!document.querySelector('meta[name="pm-pwa"]')) return;
  window.addEventListener('beforeinstallprompt', function(e){ e.preventDefault(); pwaPrompt=e; var b=$('#installBtn'); if(b) b.hidden=false; });
  window.addEventListener('appinstalled', function(){ pwaPrompt=null; var b=$('#installBtn'); if(b) b.hidden=true; toast('FLOOXO è installata'); });
  if(!('serviceWorker' in navigator) || !(location.protocol==='https:' || location.hostname==='localhost' || location.hostname==='127.0.0.1')) return;
  window.addEventListener('load', function(){
    var hadController=!!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js').catch(function(){});
    navigator.serviceWorker.addEventListener('controllerchange', function(){ if(hadController) toast('È disponibile una versione più recente di FLOOXO.', 'Ricarica', function(){ location.reload(); }); });
  });
})();
function pwaInstall(){ if(!pwaPrompt) return; pwaPrompt.prompt(); pwaPrompt.userChoice.then(function(){ pwaPrompt=null; var b=$('#installBtn'); if(b) b.hidden=true; }); }
