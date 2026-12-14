/* ---------- calendar ---------- */
var MESI = ['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'];
var MESI_L = ['gennaio','febbraio','marzo','aprile','maggio','giugno','luglio','agosto','settembre','ottobre','novembre','dicembre'];
function monthKeys(start, n){ var p=start.split('-'), y=+p[0], m=+p[1]-1, out=[]; for(var i=0;i<n;i++){ out.push(y+'-'+String(m+1).padStart(2,'0')); m++; if(m>11){m=0;y++;} } return out; }
function mLabel(k){ var p=k.split('-'); return MESI[+p[1]-1]+' '+p[0].slice(2); }
function mLong(k){ var p=k.split('-'); return MESI_L[+p[1]-1]+' '+p[0]; }
function easter(y){ var a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mo=Math.floor((h+l-7*m+114)/31),da=((h+l-7*m+114)%31)+1; return new Date(y,mo-1,da); }
var wdCache = {};
function defaultWD(k){
  if(wdCache[k]!=null) return wdCache[k];
  var p=k.split('-'), y=+p[0], mo=+p[1]-1;
  var hol = {'1-1':1,'1-6':1,'4-25':1,'5-1':1,'6-2':1,'8-15':1,'11-1':1,'12-8':1,'12-25':1,'12-26':1};
  var em = easter(y); em.setDate(em.getDate()+1); hol[(em.getMonth()+1)+'-'+em.getDate()] = 1;
  var n=0, d=new Date(y,mo,1);
  while(d.getMonth()===mo){ var wd=d.getDay(); if(wd!==0&&wd!==6&&!hol[(mo+1)+'-'+d.getDate()]) n++; d.setDate(d.getDate()+1); }
  return (wdCache[k]=n);
}
function calDays(m,k){ var v=m.calendar&&m.calendar[k]; return (v!=null&&v!=='')?+v:defaultWD(k); }
