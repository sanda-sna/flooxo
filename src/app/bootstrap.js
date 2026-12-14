/* ---------- template capture (for saving the page with its data) ---------- */

/* ---------- page template (for the offline HTML copy) ---------- */
var HEAD_OWN = Array.prototype.map.call(document.head.querySelectorAll('[data-own]'), function(e){return e.outerHTML;}).join('\n');
var APP_HTML = document.getElementById('app').outerHTML;
var SCRIPT_HTML = (document.currentScript || document.getElementById('main-script')).outerHTML;
/* ---------- core bindings: modello, schema e motore vivono in #pm-core ---------- */
var CORE_HTML = document.getElementById('pm-core').outerHTML;
/*@CORE_BINDINGS*/
function nodeH(n, mm){ return PMCore.nodeH(n, mm||cur()); }
