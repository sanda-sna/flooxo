"""Una tantum: spezza l'HTML monolitico (step5.html) nei file sorgente di planning-model/src.
Resta come documentazione di come è nata la struttura; la fonte di verità, da ora, è src/."""
import os, re, json, sys
SRC='/root/work/step5.html'; OUT='/root/work/pm'
L=open(SRC,encoding='utf-8').read().split('\n')
assert L[-1]=='' ; L=L[:-1]
def idx(pred, start=0):
    for i in range(start,len(L)):
        if pred(L[i]): return i
    raise SystemExit('not found')
def w(path, lines):
    p=os.path.join(OUT,path); os.makedirs(os.path.dirname(p),exist_ok=True)
    open(p,'w',encoding='utf-8').write('\n'.join(lines)+'\n')
i_style=idx(lambda l:l=='<style data-own>'); i_style_end=idx(lambda l:l=='</style>',i_style)
i_app=idx(lambda l:l.startswith('<div id="app"')); i_core=idx(lambda l:l=='<script id="pm-core" data-own>')
i_core_end=idx(lambda l:l=='</script>',i_core); i_saved=idx(lambda l:'id="saved-state"' in l)
i_main=idx(lambda l:l=='<script id="main-script" data-own>'); i_main_end=len(L)-3
assert L[i_main_end]=='</script>' and L[-2:]==['</body>','</html>']
# ---- template
tpl=L[:i_style+1]+['{{STYLES}}']+L[i_style_end:i_app]+['{{BODY}}','<script id="pm-core" data-own>','{{CORE}}','</script>',L[i_saved],'<script id="main-script" data-own>','{{MAIN}}','</script>']+L[-2:]
w('src/template.html',tpl)
w('src/styles.css',L[i_style+1:i_style_end])
w('src/body.html',L[i_app:i_core])
# ---- core
core=L[i_core+1:i_core_end]
def cidx(pred,start=0):
    for i in range(start,len(core)):
        if pred(core[i]): return i
    raise SystemExit('core not found')
a=cidx(lambda l:l.startswith('var PMCore = (function'))
c_ret=cidx(lambda l:l=='return {')
c_end=cidx(lambda l:l=='})();',c_ret)
marks=[('util.js',a+2),
 ('schema.js',cidx(lambda l:l.startswith('/* ---------- schema'))),
 ('calendar.js',cidx(lambda l:l.startswith('/* ---------- calendar'))),
 ('model.js',cidx(lambda l:l.startswith('/* ---------- model defaults'))),
 ('graph.js',cidx(lambda l:l.startswith('/* ---------- graph analysis'))),
 ('simulation.js',cidx(lambda l:l.startswith('/* ---------- simulation'))),
 ('costs.js',cidx(lambda l:l.startswith('/* ---------- serie temporali'))),
 ('scenarios.js',cidx(lambda l:l.startswith('/* ---------- scenari'))),
 ('optimizer.js',cidx(lambda l:l.startswith('function phaseStatus'))),
 ('_end',c_ret)]
w('src/core/header.js',core[:a])
names=[]
for (n,s),(n2,e) in zip(marks,marks[1:]):
    w('src/core/'+n,core[s:e])
exp=[re.match(r'\s*(\w+):',l).group(1) for l in core[c_ret+1:c_end-1] if re.match(r'\s*\w+:',l)]
open(os.path.join(OUT,'src/core/exports.txt'),'w').write('\n'.join(exp)+'\n')
assert core[c_end+1].startswith('if(typeof window')
# ---- main (ui)
main=L[i_main+1:i_main_end]
assert main[0]=='(function(){' and main[1]=="'use strict';"
def midx(pred,start=0):
    for i in range(start,len(main)):
        if pred(main[i]): return i
    raise SystemExit('main not found: ')
m_end=len(main)-1; assert main[m_end]=='})();'
def mk(prefix): return midx(lambda l:l.startswith(prefix))
cuts=[('bootstrap.js',2),
 ('util.js',mk('/* ---------- utilities')),
 ('checks.js',mk('/* ---------- model checks')),
 ('state.js',mk('/* ---------- state ----------')),
 ('mutations.js',mk('/* ---------- mutations by key')),
 ('render.js',mk('/* ---------- rendering')),
 ('canvas.js',mk('/* ----- canvas -----')),
 ('inspector.js',mk('/* ----- inspector')),
 ('panes.js',mk('/* ----- bottom panel')),
 ('optimizer-ui.js',mk('/* ---------- FTE optimizer')),
 ('teams-fte.js',mk('function setTeamKind')),
 ('node-ops.js',mk('/* ---------- node / edge operations')),
 ('animation.js',mk('/* ---------- animation')),
 ('interaction.js',mk('/* ---------- canvas interaction')),
 ('events.js',mk('/* ---------- generic UI events')),
 ('modal.js',mk('/* ---------- toast & modal')),
 ('files-html.js',mk('/* ---------- export / import')),
 ('desktop-folder.js',mk('/* ---------- local folder (desktop app)')),
 ('browser-folder.js',mk('/* ---------- cartella locale del computer')),
 ('files-json-csv.js',mk('function drawAppIcon')),
 ('artifact-db.js',mk('/* ---------- automatic saving')),
 ('boot.js',mk('/* ---------- boot')),
 ('_end',m_end)]
ui=[]
for (n,s),(n2,e) in zip(cuts,cuts[1:]):
    seg=main[s:e]
    if n=='bootstrap.js':
        k=next(i for i,l in enumerate(seg) if l.startswith('var uid = PMCore.uid'))
        seg[k]='/*@CORE_BINDINGS*/'
    w('src/app/'+n,seg); ui.append(n)
json.dump({'core':[n for n,_ in marks[:-1]],'app':ui},open(os.path.join(OUT,'src/manifest.json'),'w'),indent=1)
print('split ok', len(exp),'exports')
