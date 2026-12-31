(()=>{'use strict';
const $=i=>document.getElementById(i),KEY='studio-ledger-1';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const p2=n=>String(n).padStart(2,'0'),iso=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate());
const today=()=>iso(new Date()),D8=s=>{const[a,b,c]=s.split('-');return new Date(+a,b-1,+(c||1))};
const shift=(s,n)=>{const d=D8(s),day=d.getDate();d.setDate(1);d.setMonth(d.getMonth()+n);d.setDate(Math.min(day,new Date(d.getFullYear(),d.getMonth()+1,0).getDate()));return iso(d)};
const show=(s,o)=>D8(s).toLocaleDateString('en-GB',o||{day:'numeric',month:'short',year:'numeric'});
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const sum=(a,f)=>a.reduce((t,x)=>t+(f(x)||0),0),num=v=>v===''||v==null?0:+v||0;
const CUR=['INR','USD','EUR','GBP','AUD','CAD','SGD','AED'];
const money=(n,c,dec=0)=>new Intl.NumberFormat((c||S.home)==='INR'?'en-IN':'en-US',{style:'currency',currency:c||S.home,maximumFractionDigits:dec,minimumFractionDigits:0}).format(n).replace('-','−');

function fresh(){
 const list=(p,a)=>a.map((name,i)=>({id:p+(i+1),name}));
 return{v:1,home:'INR',fy:3,range:'12',kind:'all',q:'',E:[],
 src:list('s',['AdMob','Google Play','Meta Audience Network']),
 cat:list('c',['Design and dev tools','AI subscriptions','Hosting and domains','Ads and promotion','Devices','Freelancers','Tax and accounting']),
 app:list('a',['Notch Touch','Transactr','Signal','TicTac Pro']),draft:null,sheet:'',base:{E:{},L:{}},last:0,bad:0,skip:{},mute:{}};
}
const load=()=>{try{const s=JSON.parse(localStorage.getItem(KEY));if(s?.v===1)return{skip:{},mute:{},...s}}catch{}return null};
let S=load()||fresh();
let gone=null,lockable=false,locked=false,away=0,lockwiping=false,wiping=false,busy=false,problem=null,soon,pick=null,limit=60,undo=null,timer,adding=null,error='';
let full=false;const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S));full=false}catch{full=true;status()}};
const name=(k,id)=>S[k].find(x=>x.id===id)?.name||'Unknown';
const appName=e=>e.app==='split'?'Split by app':e.app==='all'?'Whole studio':name('app',e.app);
const val=e=>e.t==='in'?e.got:e.amt;
const loss=e=>{const rate=e.cur===S.home?1:num(e.mkt);return rate?{all:e.paid*rate-e.got,fee:num(e.fee),gross:e.paid*rate}:{all:num(e.fee),fee:num(e.fee),gross:0}};
const wipeText=()=>{const n=Sync.pending(S);return n&&S.E.length?`${n} ${n===1?'change has':'changes have'} not reached the sheet and would be lost.`:'Everything here will be removed from this browser.'};
function status(){
 const n=Sync.pending(S),el=$('sync'),time=S.last?new Date(S.last).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'';
 let t,b='';
 if(!CLIENT_ID)t='Saved on this device only. Google sign-in is not set up yet.';
 else if(busy)t='Syncing with your sheet...';
 else if(!S.sheet){t='Saved on this device only';b='Connect Google Sheet'}
 else{t=n?`${n} ${n===1?'change':'changes'} to sync`:`Synced ${time}`;b='Sync now'}
 el.innerHTML=`<span>${t}</span>${b?`<button data-a="sync">${b}</button>`:''}${problem?`<span class="err">${esc(problem.message)}</span>${problem.code==='missing'?'<button data-a="restore">Put them back in the sheet</button><button data-a="remove">Remove them here too</button>':''}`:''}${S.bad?`<span class="err">${S.bad} ${S.bad===1?'row':'rows'} in the sheet can't be read. Check the date, type, amount and description.</span>`:''}${full?'<span class="err">This browser is out of storage, so the last change was not saved. Sync now.</span>':''}`;
}
async function sync(missing){
 if(busy)return;busy=true;problem=null;status();
 try{if(!Sync.signedIn())await Sync.signIn();const go=f=>navigator.locks?navigator.locks.request('studio-ledger-sync',f):f();await go(()=>Sync.run(()=>S,()=>{save();if(!$('view').contains(document.activeElement)||document.activeElement.tagName!=='INPUT')draw()},missing))}
 catch(e){problem=e}
 busy=false;save();status();if(!problem)auto()}
// Google only allows a sign-in window after a tap, so automatic syncs run only while already signed in.
function auto(){clearTimeout(soon);if(S.sheet&&!busy&&!problem&&Sync.signedIn()&&Sync.pending(S))soon=setTimeout(()=>sync(),1500)}
const views={overview,activity,renewals,setup};
const here=()=>views[location.hash.slice(1)]?location.hash.slice(1):'overview';
const title=(t,extra='')=>`<div class="top"><h1>${t}</h1>${extra}</div>`;
const seg=(key,opts)=>`<div class="seg">${opts.map(([v,l])=>`<button id="${key}-${v}" data-a="set" data-k="${key}" data-v="${v}" aria-pressed="${S[key]===v}">${l}</button>`).join('')}</div>`;
const none=()=>`<div class="empty"><h2>Nothing logged yet</h2><p>Add your first payout or expense and this page fills in.</p><button data-a="add">Add entry</button></div>`;

function fyStart(d){const y=+d.slice(0,4),m=+d.slice(5,7)-1;return(m>=S.fy?y:y-1)+'-'+p2(S.fy+1)+'-01'}
function buckets(){
 const T=today(),first=S.E.reduce((a,e)=>e.date<a?e.date:a,T);
 if(S.range==='all'){const b=[];for(let f=fyStart(first);f<=T;f=shift(f,12)){const y=+f.slice(0,4),l=S.fy?y+'/'+String(y+1).slice(2):''+y;b.push({l,long:l,from:f,to:shift(f,12)})}return b}
 const b=[];for(let f=S.range==='fy'?fyStart(T):shift(T.slice(0,8)+'01',-11);f<=T;f=shift(f,1))b.push({l:show(f,{month:'narrow'}),long:show(f,{month:'long',year:'numeric'}),from:f,to:shift(f,1)});return b}
function group(list,keyf){const m={};list.forEach(e=>keyf(e).forEach(([k,v])=>m[k]=(m[k]||0)+v));return Object.entries(m).filter(x=>x[1]).sort((a,b)=>b[1]-a[1])}
function rows(g){const mx=g[0]?.[1]||1,tot=sum(g,x=>x[1]);return g.map(([k,v])=>`<div class="row"><div><span>${esc(k)}</span><span>${money(v)} <small>${Math.round(v/tot*100)}%</small></span></div><div class="track"><i style="width:${Math.max(1,v/mx*100)}%"></i></div></div>`).join('')||'<p class="dim">Nothing in this period.</p>'}

function overview(){
 const head=title('Overview',seg('range',[['12','12 months'],['fy','This year'],['all','All time']]));
 if(!S.E.length)return head+none();
 const T=today(),due=dueCard(Rules.missing(S,T)),B=buckets(),from=B[0].from,L=S.E.filter(e=>e.date>=from&&e.date<=T),I=L.filter(e=>e.t==='in'),O=L.filter(e=>e.t==='out'),got=sum(I,val),spent=sum(O,val);
 const pf=shift(from,-12),pt=shift(T,-12),P=S.E.filter(e=>e.date>=pf&&e.date<=pt),pk=sum(P,e=>e.t==='in'?e.got:-e.amt),kept=got-spent;
 const ch=S.range!=='all'&&pk>0?Math.round((kept/pk-1)*100):null;
 B.forEach(b=>{const x=L.filter(e=>e.date>=b.from&&e.date<b.to);b.i=sum(x.filter(e=>e.t==='in'),val);b.o=sum(x.filter(e=>e.t==='out'),val)});
 const mx=Math.max(1,...B.map(b=>Math.max(b.i,b.o))),c=B[pick]?pick:B.length-1,b=B[c];
 const X=I.map(loss),lost=sum(X,x=>x.all),fee=sum(X,x=>x.fee),gross=sum(X,x=>x.gross),R=recurring().slice(0,4);
 return head+due+`<section class="hero"><div><p>You kept</p><p class="kept">${money(kept)}</p><p>${ch===null?'After business expenses':`${Math.abs(ch)}% ${ch<0?'less':'more'} than the same period a year earlier`}</p>
 <div class="pair"><div>Reached your bank<b>${money(got)}</b></div><div>Spent<b>${money(spent)}</b></div></div></div>
 <div class="chart"><div class="read"><b>${b.long}</b><span><i class="key"></i>In ${money(b.i)}</span><span><i class="key w"></i>Out ${money(b.o)}</span></div>
 <div class="cols">${B.map((b,i)=>`<button id="col${i}" data-a="pick" data-v="${i}" aria-pressed="${i===c}" aria-label="${b.long}: in ${money(b.i)}, out ${money(b.o)}"><div class="bars"><i style="height:${b.i/mx*100}%"></i><i style="height:${b.o/mx*100}%"></i></div><span>${b.l}</span></button>`).join('')}</div></div></section>
 <div class="grid"><section class="card in"><h2>Income by source</h2>${rows(group(I,e=>[[name('src',e.src),e.got]]))}</section>
 <section class="card in"><h2>Income by app</h2>${rows(group(I,e=>e.app==='split'?Object.entries(e.split).map(([k,v])=>[name('app',k),num(v)]):[[appName(e),e.got]]))}</section>
 <section class="card"><h2>Expenses by category</h2>${rows(group(O,e=>[[name('cat',e.cat),e.amt]]))}</section>
 <section class="card"><h2>Lost on the way to your bank</h2><p class="loss">${money(lost)}</p><p class="dim">${gross?(lost/gross*100).toFixed(1)+'% of what was paid out':'Add market rates to see conversion losses'}</p>
 <div class="row"><div><span>Bank fees</span><span>${money(fee)}</span></div></div><div class="row"><div><span>Conversion and other deductions</span><span>${money(lost-fee)}</span></div></div>
 <h2 style="margin:28px 0 8px">Coming up</h2>${R.map(x=>`<div class="row"><div><span>${esc(x.name)} <small>${show(x.next,{day:'numeric',month:'short'})}</small></span><span>${money(x.amt)}</span></div></div>`).join('')||'<p class="dim">No repeating expenses.</p>'}</section></div>`}

const mon=(p,y=true)=>show(p,{month:'long',...(y?{year:'numeric'}:{})});
function dueCard(M){return M.length?`<section class="card due"><h2>${M.length===1?'A payout may be missing':'Some payouts may be missing'}</h2>${M.map(x=>{const p=x.months[0],n=x.months.length-1,at=`data-v="${esc(x.src)}" data-p="${p}"`;return`<div class="item"><span class="t"><b>${esc(x.name)} for ${mon(p)} isn't logged</b>${n?`<small>and ${n} later ${n===1?'month':'months'}</small>`:''}</span><button data-a="due" ${at}>Log it</button><button class="quiet" data-a="nopay" ${at}>No payout</button><button class="quiet" data-a="mute" ${at}>Stop reminding</button></div>`}).join('')}</section>`:''}
function entries(){
 const q=S.q.trim().toLowerCase(),L=S.E.filter(e=>(S.kind==='all'||e.t===S.kind)&&(!q||[e.t==='in'?name('src',e.src):e.name+' '+name('cat',e.cat),appName(e),...Object.keys(e.split||{}).map(k=>name('app',k)),e.note,val(e),show(e.date)].join(' ').toLowerCase().includes(q))).sort((a,b)=>a.date<b.date?1:a.date>b.date?-1:0);
 if(!L.length)return'<p class="dim" style="padding:32px 0">No entries match.</p>';
 let h='',m='';
 L.slice(0,limit).forEach(e=>{const k=e.date.slice(0,7);if(k!==m){m=k;const x=L.filter(e=>e.date.startsWith(k));h+=`<div class="month"><h2>${show(k,{month:'long',year:'numeric'})}</h2><span class="dim">${money(sum(x,e=>e.t==='in'?e.got:-e.amt))}</span></div>`}
 h+=`<button class="item" data-a="edit" data-v="${esc(e.id)}"><span class="t"><b>${esc(e.t==='in'?name('src',e.src):e.name)}</b><small>${show(e.date,{day:'numeric',month:'short'})}, ${esc(e.t==='in'?appName(e):name('cat',e.cat))}</small></span><span class="n ${e.t==='in'?'plus':''}">${e.t==='in'?'+':'−'}${money(val(e))}${e.t==='in'?(e.cur!==S.home?`<small>from ${money(e.paid,e.cur,2)}</small>`:''):e.orig?`<small>${money(e.orig,e.cur,2)}</small>`:''}</span></button>`});
 return h+(L.length>limit?`<button data-a="more" style="width:100%;margin-top:16px">Show older entries (${L.length-limit})</button>`:'')}
function activity(){return title('Activity',seg('kind',[['all','All'],['in','Money in'],['out','Expenses']]))+(S.E.length?`<div class="find"><input id="q" type="search" placeholder="Search source, app, category or note" aria-label="Search entries" value="${esc(S.q)}"></div><div id="list">${entries()}</div>`:none())}

function recurring(){const m={},T=today();S.E.filter(e=>e.t==='out').sort((a,b)=>a.date<b.date?-1:1).forEach(e=>m[e.cat+e.name.toLowerCase()]=e);
 return Object.values(m).filter(e=>e.rep).map(e=>{const s=e.rep==='year'?12:1;let n=1;while(shift(e.date,n*s)<T)n++;return{...e,next:shift(e.date,n*s),yearly:e.amt*12/s}}).sort((a,b)=>a.next<b.next?-1:1)}
function renewals(){const R=recurring();return title('Renewals')+(R.length?`<section class="hero" style="display:block"><p>Your subscriptions cost, per year</p><p class="kept">${money(sum(R,x=>x.yearly))}</p><p>${R.length} repeating expenses, about ${money(sum(R,x=>x.yearly)/12)} a month</p></section><section class="card" style="margin-top:16px"><h2>Next payments</h2>${R.map(x=>`<div class="item ren" style="flex-wrap:wrap"><span class="t"><b>${esc(x.name)}</b><small>${show(x.next)}, ${x.rep==='year'?'yearly':'monthly'}</small></span><span class="n">${money(x.amt)}</span><button data-a="log" data-v="${esc(x.id)}" aria-label="Log ${esc(x.name)}">Log it</button><button class="quiet" data-a="stop" data-v="${esc(x.id)}" aria-label="Stop repeating ${esc(x.name)}">Stop</button></div>`).join('')}</section>`:'<p class="dim">Mark an expense as monthly or yearly and it shows up here.</p>')}

const used=(k,id)=>S.E.filter(e=>k==='app'?e.app===id||num(e.split?.[id])>0:e[k]===id).length;
function setup(){
 const box=(k,t,ph)=>`<section class="card"><h2>${t}</h2>${S[k].map(x=>{const n=used(k,x.id);return`<div class="list ${x.off?'off':''}"><input id="nm-${x.id}" data-ren="${k}" data-v="${x.id}" value="${esc(x.name)}" aria-label="Name"><small class="uses">${n} ${n===1?'entry':'entries'}</small><button data-a="drop" data-k="${k}" data-v="${x.id}">${x.off?'Show':n?'Hide':'Delete'}</button></div>`}).join('')}
 <form class="list" data-new="${k}" style="margin-top:18px"><input id="add-${k}" placeholder="${ph}" aria-label="${ph}" maxlength="50"><button class="main">Add</button></form>${k==='src'?S.src.filter(x=>S.mute[x.id]).map(x=>`<p class="dim" style="margin-top:12px"><small>Payout reminders are off for ${esc(x.name)}.</small> <button data-a="unmute" data-v="${esc(x.id)}">Turn on</button></p>`).join(''):''}</section>`;
 return title('Setup')+`<p class="dim" style="margin:-8px 0 20px">Rename anything and past entries follow. Hidden items leave the add form but keep their history.</p><div class="grid">${box('src','Income sources','New income source')}${box('cat','Expense categories','New expense category')}${box('app','Apps','New app')}<section class="card"><h2>Currency and year</h2><div class="two"><label>Bank currency<select id="home" data-pref="home" ${S.E.length?'disabled':''}>${[...new Set([...CUR,S.home])].map(c=>`<option ${c===S.home?'selected':''}>${c}</option>`).join('')}</select></label><label>Year starts in<select id="fy" data-pref="fy">${[...Array(12)].map((_,i)=>`<option value="${i}" ${i===S.fy?'selected':''}>${show('2024-'+p2(i+1),{month:'long'})}</option>`).join('')}</select></label></div><p class="dim" style="margin-top:12px"><small>${S.E.length?'The bank currency is locked once you have entries, because changing it would not convert them.':'Choose the currency your bank account uses before adding entries.'}</small></p><h2 style="margin:28px 0 0">Data</h2><div class="chips">${S.sheet?`<a class="btn" href="https://docs.google.com/spreadsheets/d/${encodeURIComponent(S.sheet)}/edit" target="_blank" rel="noopener">Open the sheet</a>`:''}<button data-a="csv">Download CSV</button><button data-a="wipe">${wiping?'Tap again to erase this device':'Erase this device'}</button></div><p class="dim" style="margin-top:12px"><small>${wiping?wipeText():'Erasing removes the copy in this browser. It never deletes your Google Sheet.'}</small></p></section>${lockCard()}${goneCard()}</div>`}
function lockCard(){const on=Lock.on();return`<section class="card"><h2>App lock</h2><p class="dim">${on?'On for this device. It locks when you open the app, and after 2 minutes away.':!lockable?"This browser or device doesn't offer a fingerprint, face or PIN lock.":!S.sheet?'Connect your Google Sheet first, so you can get your entries back if the lock ever fails.':"Use this device's fingerprint, face or PIN to open the app. It hides your entries but doesn't encrypt them."}</p>${on||lockable&&S.sheet?`<div class="chips"><button data-a="${on?'lockoff':'lockon'}">Turn ${on?'off':'on'} app lock</button></div>`:''}</section>`}
function goneCard(){return`<section class="card"><h2>Recently deleted</h2>${!S.sheet?'<p class="dim">Connect your Google Sheet to restore deleted entries.</p>':gone===null?'<p class="dim">Deleted entries stay in your sheet, so you can bring them back.</p><div class="chips"><button data-a="gone">Show deleted entries</button></div>':gone.length?gone.slice(0,50).map((x,i)=>`<div class="item ren" style="flex-wrap:wrap"><span class="t"><b>${esc(x.who)}</b><small>${show(x.e.date)}${x.when?', deleted '+show(x.when,{day:'numeric',month:'short'}):''}</small></span><span class="n">${x.e.t==='in'?'+':'−'}${money(val(x.e))}</span><button data-a="bring" data-v="${i}" aria-label="Restore ${esc(x.who)}">Restore</button></div>`).join(''):'<p class="dim">Nothing to restore.</p>'}</section>`}

function draw(){const v=here(),f=document.activeElement?.id;$('view').innerHTML=views[v]();document.querySelectorAll('#nav a').forEach(a=>a.hash==='#'+v?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));if(f&&$(f)&&$('view').contains($(f)))$(f).focus();save();status();auto()}
function toast(t,u){undo=u;$('toast').innerHTML=`<span>${esc(t)}</span>${u?'<button data-a="undo">Undo</button>':''}`;$('toast').hidden=false;if(!u)$('toast').style.padding='12px 18px';else $('toast').style.padding='';clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,6000)}

const blank=t=>({t,id:'',src:'',cat:'',name:'',date:today(),period:shift(today().slice(0,8)+'01',-1).slice(0,7),paid:'',cur:t==='in'?'USD':S.home,got:'',fee:'',mkt:'',amt:'',orig:'',app:'all',split:{},rep:'',link:'',note:''});
function openEntry(d){S.draft=d;adding=null;error='';form();if(!$('dlg').open)$('dlg').showModal();$('dlg').scrollTop=0}
function shut(){S.draft=null;save();if($('dlg').open)$('dlg').close()}
const fld=(f,l,type,o='')=>`<label>${l}<input id="f-${f}" data-f="${f}" type="${type}" ${type==='number'?'inputmode="decimal" step="any" min="0"':''} value="${esc(S.draft[f])}" ${o}></label>`;
const opts=(a,v)=>a.map(([x,l])=>`<option value="${esc(x)}" ${x===v?'selected':''}>${esc(l)}</option>`).join('');
function chips(k,label,nw){const d=S.draft;return`<div><span class="lab">${label}</span><div class="chips">${S[k].filter(x=>!x.off||x.id===d[k]).map(x=>`<button type="button" data-a="chip" data-k="${k}" data-v="${x.id}" aria-pressed="${d[k]===x.id}">${esc(x.name)}</button>`).join('')}${adding===k?`<div class="newrow"><input id="inline" data-inline="${k}" maxlength="50" placeholder="${nw}" aria-label="${nw}"><button type="button" class="main" data-a="inline" data-k="${k}">Add</button></div>`:`<button type="button" class="new" data-a="new" data-k="${k}">+ ${nw}</button>`}</div></div>`}
const curSel=()=>`<select id="f-cur" data-f="cur" aria-label="Currency">${[...new Set([...CUR,S.draft.cur])].map(c=>`<option ${c===S.draft.cur?'selected':''}>${esc(c)}</option>`).join('')}</select>`;
function live(){
 const d=S.draft,paid=num(d.paid),got=num(d.got),fee=num(d.fee);if(!(paid&&got))return'<span>Enter both amounts to see your real rate and what was lost.</span>';
 const same=d.cur===S.home,x=loss({...d,paid,got}),r=[];
 if(!same)r.push(['Your real rate',`1 ${d.cur} = ${money(got/paid,S.home,2)}`]);
 if(fee)r.push(['Bank fee',money(fee)]);
 if(same||num(d.mkt)){r.push([same?'Other deductions':'Lost in conversion',money(x.all-fee)],['Lost in total',`${money(x.all)} (${(x.all/x.gross*100).toFixed(1)}%)`])}else r.push(['Lost in conversion','Add the market rate']);
 return r.map(([a,b])=>`<div><span>${a}</span><b>${b}</b></div>`).join('')}
function left(){const d=S.draft,r=num(d.got)-sum(Object.values(d.split),num);return Math.abs(r)<.01?'Fully split':r>0?money(r,S.home,2)+' left to split':money(-r,S.home,2)+' too much'}
function repeats(){const d=S.draft;if(d.id)return'';
 if(d.t==='in'){const e=d.src&&Rules.lastIncome(S,d.src);return e?`<div class="chips" style="margin-top:-6px"><button type="button" class="new" data-a="repeat" data-v="${esc(e.id)}">Repeat last (${show(e.period,{month:'short',year:'numeric'})})</button></div>`:''}
 const L=Rules.lastExpenses(S,d.cat);return L.length?`<div><span class="lab">Repeat a past expense</span><div class="chips">${L.map(e=>`<button type="button" class="new" data-a="repeat" data-v="${esc(e.id)}">${esc(e.name)}, ${money(e.amt)}</button>`).join('')}</div></div>`:''}
// Copies the details of an entry into a new one and moves it on by a month. Income amounts stay empty.
function again(e,period){
 const T=today(),cap=s=>s>T?T:s;
 if(e.t==='out')return{...blank('out'),cat:e.cat,name:e.name,amt:e.amt,orig:e.orig,cur:e.cur,app:e.app,rep:e.rep,date:cap(shift(e.date,1))};
 const i=period?Rules.idx(period):Math.min(Rules.idx(e.period)+1,Rules.idx(T)),d={...blank('in'),src:e.src,cur:e.cur,fee:e.fee,app:e.app,period:Rules.per(i),date:cap(shift(e.date,i-Rules.idx(e.period)))};
 if(e.app==='split'){const t=sum(Object.values(e.split),num);if(t)d._r=Object.fromEntries(Object.entries(e.split).filter(x=>num(x[1])).map(([k,v])=>[k,num(v)/t]))}
 return d}
// After a repeat, the split follows last time's shares until it is edited by hand.
function share(){const d=S.draft;if(!d._r||d.app!=='split')return;const g=num(d.got),k=Object.keys(d._r);let rest=g;k.forEach((id,i)=>{const v=i===k.length-1?+rest.toFixed(2):+(g*d._r[id]).toFixed(2);rest-=v;d.split[id]=g?v:'';const el=$('sp-'+id);if(el)el.value=d.split[id]})}
const what=e=>e.t==='in'?`${name('src',e.src)}, ${mon(e.period)}`:`${e.name}, ${mon(e.date)}`;
function dup(){const d=S.draft,{match,others}=Rules.already(S,d);
 if(match.length)return`<p class="warn">Already logged: ${esc(what(match[0]))}, ${money(val(match[0]))}</p>`;
 return others?`<p class="warn soft">${others} already logged in ${esc(name('cat',d.cat))} that month</p>`:''}
function ask(match){const e=match[0];$('ask').innerHTML=`<div><h2 id="asktitle">This looks already logged</h2><p class="was"><b>${esc(what(e))}: ${money(val(e))}</b><small>${e.t==='in'?'Reached your bank':'Paid'} on ${show(e.date)}${match.length>1?`, and ${match.length-1} more like it`:''}</small></p><button class="main" data-a="askedit" data-v="${esc(e.id)}">Edit that one</button><button data-a="askadd">${S.draft.id?'Save anyway':'Add anyway'}</button><button class="quiet" data-a="askno">Cancel</button></div>`;if(!$('ask').open)$('ask').showModal()}
function unask(){if($('ask').open)$('ask').close()}
function form(){
 const d=S.draft,h=esc(S.home),f=document.activeElement?.id,apps=S.app.filter(x=>!x.off||d.app===x.id||num(d.split[x.id])||d._r?.[x.id]);
 const app=`<label>App<select id="f-app" data-f="app">${opts([['all','Whole studio'],...apps.map(x=>[x.id,x.name]),...(d.t==='in'?[['split','Split between apps']]:[])],d.app)}</select></label>`;
 $('dlg').innerHTML=`<form class="sheet" id="entry" novalidate><div class="head"><h2>${d.id?'Edit entry':'Add entry'}</h2><button type="button" class="quiet" data-a="shut">Cancel</button></div>
 ${d.id?'':`<div class="seg">${[['in','Money in'],['out','Expense']].map(([v,l])=>`<button type="button" style="flex:1" data-a="type" data-v="${v}" aria-pressed="${d.t===v}">${l}</button>`).join('')}</div>`}
 ${d.t==='in'?`${chips('src','Source','New source')}${repeats()}
 <div class="two dates">${fld('period','Earned in','month')}${fld('date','Reached bank on','date')}</div><div id="dup">${dup()}</div>
 <div class="two pay"><label for="f-paid">Amount paid out<span class="join"><input id="f-paid" data-f="paid" type="number" inputmode="decimal" step="any" min="0" value="${esc(d.paid)}">${curSel().replace('<select','<select style="margin-top:6px"')}</span></label>${fld('got',`Reached your bank <small class="dim">${h}</small>`,'number')}</div>
 <div class="two">${fld('fee',`Bank fee <small class="dim">optional</small>`,'number')}${d.cur===S.home?'<span></span>':fld('mkt',`Market rate <small class="dim">optional</small>`,'number')}</div>
 <div class="live" id="live">${live()}</div>${app}
 ${d.app==='split'?`<div class="two">${apps.map(x=>`<label>${esc(x.name)}<input id="sp-${x.id}" data-split="${x.id}" type="number" inputmode="decimal" step="any" min="0" value="${esc(d.split[x.id]??'')}"></label>`).join('')}</div><p class="dim" id="left">${left()}</p>`:''}`
 :`${chips('cat','Category','New category')}${repeats()}${fld('name','What was it for?','text','maxlength="80"')}
 <div class="two">${fld('amt',`Left your bank <small class="dim">${h}</small>`,'number')}${fld('date','Date','date')}</div><div id="dup">${dup()}</div>
 <div class="two pay"><label for="f-orig">Original price <small class="dim">optional</small><span class="join"><input id="f-orig" data-f="orig" type="number" inputmode="decimal" step="any" min="0" value="${esc(d.orig)}">${curSel().replace('<select','<select style="margin-top:6px"')}</span></label><label>Repeats<select id="f-rep" data-f="rep">${opts([['','Does not repeat'],['month','Monthly'],['year','Yearly']],d.rep)}</select></label></div>
 ${app}${fld('link','Receipt link <small class="dim">optional</small>','url','placeholder="https://"')}`}
 ${fld('note','Note <small class="dim">optional</small>','text','maxlength="200"')}
 ${/^https?:\/\//i.test(d.link)&&d.id?`<a href="${esc(d.link)}" target="_blank" rel="noopener" style="color:var(--mint)">Open receipt</a>`:''}
 <p class="err" id="err" role="alert">${esc(error)}</p>
 <div class="foot">${d.id?'<button type="button" data-a="del">Delete</button>':''}<button class="main">Save</button></div></form>`;
 if(f&&$(f))$(f).focus();save()}
const clean=v=>v.replace(/;/g,',').trim().slice(0,50),reserved=(k,v)=>k==='app'&&[Sync.ALL,Sync.SPLIT].some(x=>x.toLowerCase()===v.toLowerCase());
function make(k,v){v=clean(v);if(!v||reserved(k,v))return null;const x=S[k].find(x=>x.name.toLowerCase()===v.toLowerCase());if(x){x.off=false;return x.id}const id=k[0]+uid();S[k].push({id,name:v});return id}
function submit(force){
 const d=S.draft,bad=m=>{error=m;$('err').textContent=m;$('err').scrollIntoView({block:'center'})};
 if(adding){const v=$('inline')?.value;if(v?.trim()){d[adding]=make(adding,v);adding=null}}
 if(!/^\d{4}-\d\d-\d\d$/.test(d.date))return bad('Pick a date.');
 if(d.date>today())return bad('That date is in the future.');
 if(d.t==='in'){if(!d.src)return bad('Choose a source.');if(!(num(d.paid)>0&&num(d.got)>0))return bad('Enter the amount paid out and the amount that reached your bank.');if(d.app==='split'&&left()!=='Fully split')return bad('The app split has to add up to the amount that reached your bank.')}
 else{if(!d.cat)return bad('Choose a category.');if(!d.name.trim())return bad('Say what it was for.');if(!(num(d.amt)>0))return bad('Enter the amount that left your bank.')}
 if([d.fee,d.mkt,d.orig,...Object.values(d.split)].some(v=>num(v)<0))return bad("Amounts can't be negative.");
 if(d.t==='in'&&!/^\d{4}-\d\d$/.test(d.period))return bad('Pick the month it was earned in.');
 const before=d.id&&S.E.find(x=>x.id===d.id),{match}=Rules.already(S,d);
 if(!force&&match.length&&!(before&&Rules.key(before)===Rules.key(d)))return ask(match);
 const e={...d,id:d.id||uid(),name:d.name.trim()};delete e._r;['paid','got','amt'].forEach(k=>e[k]=num(e[k]));if(e.app!=='split')e.split={};
 const old=S.E;S.E=old.some(x=>x.id===e.id)?old.map(x=>x.id===e.id?e:x):[...old,e];shut();draw();const was=old.find(x=>x.id===e.id);toast(d.id?'Entry updated':'Entry saved',()=>back(e.id,was))}
function back(id,was){S.E=S.E.filter(x=>x.id!==id);if(was)S.E.push(was)}

function erase(){Sync.signOut();Lock.off();S=fresh();gone=null;problem=null;draw();toast('This device was erased')}
// ---- app lock
function lock(){locked=true;lockwiping=false;document.body.classList.add('locked');$('lock').hidden=false;$('lockmsg').textContent='';$('lockwipe').textContent="Can't unlock?";['ask','dlg'].forEach(i=>{if($(i).open)$(i).close()});$('unlock').focus();unlock(true)}
function reveal(){locked=false;document.body.classList.remove('locked');$('lock').hidden=true;if(S.draft)openEntry(S.draft)}
let checking=false;
async function unlock(quiet){if(checking)return;checking=true;let ok=false;try{ok=await Lock.check()}catch{}checking=false;if(!locked)return;if(ok)reveal();else if(!quiet&&!lockwiping)$('lockmsg').textContent="That didn't unlock. Try again."}
const acts={
 add:()=>openEntry(S.draft||blank('in')),
 set:b=>{S[b.dataset.k]=b.dataset.v;pick=null;limit=60;draw()},
 pick:b=>{pick=+b.dataset.v;draw()},
 more:()=>{limit+=100;$('list').innerHTML=entries()},
 edit:b=>{const e=S.E.find(e=>e.id===b.dataset.v);openEntry({...blank(e.t),...e,split:{...e.split}})},
 log:b=>{const e=S.E.find(e=>e.id===b.dataset.v);openEntry({...blank('out'),...e,id:'',date:today()})},
 stop:b=>{const old=S.E;S.E=old.map(e=>e.id===b.dataset.v?{...e,rep:''}:e);draw();toast('Stopped repeating',()=>back(b.dataset.v,old.find(e=>e.id===b.dataset.v)))},
 shut,
 type:b=>openEntry({...blank(b.dataset.v),date:S.draft.date,note:S.draft.note}),
 chip:b=>{S.draft[b.dataset.k]=b.dataset.v;adding=null;form()},
 new:b=>{adding=b.dataset.k;form();$('inline').focus()},
 inline:b=>{const id=make(b.dataset.k,$('inline').value);if(id){S.draft[b.dataset.k]=id;adding=null;form();draw()}else $('inline').focus()},
 del:()=>{const old=S.E,id=S.draft.id;S.E=old.filter(e=>e.id!==id);shut();draw();toast('Entry deleted',()=>back(id,old.find(e=>e.id===id)))},
 drop:b=>{const{k,v}=b.dataset,old=S[k],x=old.find(x=>x.id===v);if(x.off||used(k,v)){x.off=!x.off;draw()}else{S[k]=old.filter(y=>y!==x);draw();toast(x.name+' deleted',()=>{if(!S[k].some(y=>y.name.toLowerCase()===x.name.toLowerCase()))S[k].push({...x,id:k[0]+uid()})})}},
 repeat:b=>openEntry(again(S.E.find(e=>e.id===b.dataset.v))),
 askno:()=>unask(),askadd:()=>{unask();submit(true)},askedit:b=>{unask();acts.edit(b)},
 due:b=>openEntry(again(Rules.lastIncome(S,b.dataset.v),b.dataset.p)),
 nopay:b=>{const{v,p}=b.dataset;S.skip[v]=[...(S.skip[v]||[]),p];draw();toast('Marked as no payout',()=>S.skip[v]=S.skip[v].filter(x=>x!==p))},
 mute:b=>{const v=b.dataset.v;S.mute[v]=true;draw();toast('Reminders are off for '+name('src',v),()=>delete S.mute[v])},
 unmute:b=>{delete S.mute[b.dataset.v];draw()},
 gone:async()=>{await sync();if(problem||!S.sheet)return;try{gone=await Sync.deleted(S)}catch(e){problem=e}draw()},
 bring:b=>{const x=gone[b.dataset.v],e=Sync.parse(x.o,S);if(e&&!S.E.some(y=>y.id===e.id))S.E=[...S.E,e];gone=gone.filter(y=>y!==x);draw();toast('Entry restored')},
 lockon:async()=>{try{if(await Lock.enrol())toast('App lock is on')}catch{toast('App lock was not turned on.')}draw()},
 lockoff:async()=>{try{if(await Lock.check()){Lock.off();toast('App lock is off')}}catch{toast('App lock is still on.')}draw()},
 unlock:()=>unlock(),
 lockwipe:()=>{if(busy)return;if(!lockwiping){lockwiping=true;$('lockmsg').textContent=(S.sheet?'You can erase this device, then connect your Google Sheet again to get your synced entries back. ':'')+wipeText();$('lockwipe').textContent='Erase this device';return}erase();reveal()},
 undo:()=>{undo?.();undo=null;$('toast').hidden=true;draw()},
 sync:()=>sync(),restore:()=>sync('restore'),remove:()=>sync('remove'),
 wipe:()=>{if(busy)return toast('Wait for the sync to finish.');if(!wiping){wiping=true;draw();setTimeout(()=>{wiping=false;if(here()==='setup')draw()},8000);return}wiping=false;erase()},
 csv:()=>{const c=v=>'"'+String(v??'').replace(/^(?=[=+@]|-(?!\d))/,"'").replace(/"/g,'""')+'"',L=[['Date','Type','Source or category','Description','App','Earned in','Paid out','Currency','Bank fee','Market rate','Bank amount ('+S.home+')','Repeats','Receipt','Note'],...S.E.map(e=>e.t==='in'?[e.date,'Income',name('src',e.src),'',e.app==='split'?Object.entries(e.split).filter(x=>num(x[1])).map(([k,v])=>name('app',k)+': '+v).join('; '):appName(e),e.period,e.paid,e.cur,e.fee,e.mkt,e.got,'','',e.note]:[e.date,'Expense',name('cat',e.cat),e.name,appName(e),'',e.orig,e.orig?e.cur:'','','',-e.amt,e.rep,e.link,e.note])];
  const u=URL.createObjectURL(new Blob(['\ufeff'+L.map(r=>r.map(c).join(',')).join('\r\n')],{type:'text/csv'})),a=document.createElement('a');a.href=u;a.download='studio-ledger-'+today()+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),5000)}
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b)acts[b.dataset.a](b)});
document.addEventListener('submit',e=>{e.preventDefault();const k=e.target.dataset.new;if(k){const i=$('add-'+k);if(make(k,i.value)){i.value='';draw();$('add-'+k).focus()}}else submit()});
$('ask').addEventListener('cancel',e=>{e.preventDefault();unask()});
document.addEventListener('input',e=>{const t=e.target,d=S.draft;
 if(t.id==='q'){S.q=t.value;limit=60;$('list').innerHTML=entries();save()}
 else if(t.dataset.f&&d){d[t.dataset.f]=t.value;if(t.dataset.f==='got')share();if($('dup')&&['period','date','name'].includes(t.dataset.f))$('dup').innerHTML=dup();if(['app','cur'].includes(t.dataset.f))form();else{if($('live'))$('live').innerHTML=live();if($('left'))$('left').textContent=left();save()}}
 else if(t.dataset.split&&d){delete d._r;d.split[t.dataset.split]=t.value;$('left').textContent=left();save()}});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset.ren){const x=S[t.dataset.ren].find(x=>x.id===t.dataset.v);const v=clean(t.value),L=S[t.dataset.ren];if(v&&!reserved(t.dataset.ren,v)&&!L.some(y=>y!==x&&y.name.toLowerCase()===v.toLowerCase()))x.name=v;else if(v!==x.name)toast('That name is already used.');t.value=x.name;save();status();auto()}
 if(t.dataset.pref){S[t.dataset.pref]=t.id==='fy'?+t.value:t.value;draw()}});
document.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.dataset?.inline){e.preventDefault();acts.inline({dataset:{k:e.target.dataset.inline}})}});
$('dlg').addEventListener('cancel',e=>{e.preventDefault();shut()});
addEventListener('hashchange',()=>{pick=null;draw();scrollTo(0,0)});
addEventListener('storage',e=>{if(e.key===KEY){const d=S.draft;S=load()||fresh();S.draft=d;draw()}});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden)away=Date.now();
 document.body.classList.toggle('cover',document.hidden&&Lock.on());
 if(!document.hidden&&!locked&&Lock.on()&&Date.now()-away>=120000)lock();
 if(!document.hidden&&S.sheet&&!busy&&!problem&&Sync.signedIn()&&!$('dlg').open)sync()});
if(!S.draft||!['in','out'].includes(S.draft.t))S.draft=null;
draw();if(Lock.on())lock();else if(S.draft)openEntry(S.draft);
Lock.supported().then(x=>{lockable=x;if(x&&here()==='setup'&&!$('view').contains(document.activeElement))draw()});
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
navigator.storage?.persist?.();
})();
