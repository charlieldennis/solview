/* =====================================================================
   CORE: state, live values, charts, shell, routing
   ===================================================================== */
const $=(s,r)=>(r||document).querySelector(s),$$=(s,r)=>[...(r||document).querySelectorAll(s)];
const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const minus=s=>String(s).replace(/^-/,'−');
const f0=v=>minus(Math.round(v).toLocaleString('en-AU')),f1=v=>minus((Math.abs(v)<.05?0:v).toFixed(1)),f2=v=>minus(v.toFixed(2)),pc=v=>(v*100).toFixed(1)+'%';
const usd=v=>(v<0?'−':'')+'$'+Math.abs(Math.round(v)).toLocaleString('en-AU');
const pad2=n=>String(n).padStart(2,'0'),hm=m=>{m=Math.floor(((m%1440)+1440)%1440);return pad2(Math.floor(m/60))+':'+pad2(m%60);};
const MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],DOW=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const dayOff=n=>{const d=new Date();d.setDate(d.getDate()+n);return d;},fd=n=>{const d=dayOff(n);return d.getDate()+' '+MON[d.getMonth()];},fdl=n=>{const d=dayOff(n);return DOW[d.getDay()]+' '+fd(n);};
const START=730;
const S={page:'dashboard',m:START,pop:null,plan:'status',hero:'energy',bh:'charge',pred:'P1',day:44,mk:'price',perf:'losses',span:'today',bess:7,twin:'3d',app:'proposals',al:'open',ast:'All',astAll:0,q:'',rep:'ops',sum:0};
const L={};                                   /* live values */
const HIST=[];                                /* last three minutes, one sample a second */
const OV={};                                  /* overrides a scenario applies */
const j=(k,a)=>(hashN(k+Math.floor(Date.now()/1000))-.5)*2*a;
function live(){
  const c=calc(S.m,OV);Object.assign(L,c);
  const i=S.m/STEP,a=DAY[Math.floor(i)%N],b=DAY[Math.min(N-1,Math.floor(i)+1)];L.soc=lerp(a.soc,b.soc,i%1)+(OV.soc||0);
  if(L.solar>1&&L.why!=='price'&&L.solar<L.pot+.01)L.solar+=j('s',.25);if(Math.abs(L.batt)>1)L.batt+=j('b',.06);L.exp=L.solar+L.batt;
  L.hz=50+j('hz',.018);L.kv=133.1+j('kv',.25);L.mvar=clamp((133-L.kv)*9,-30,30)+2.1;L.pf=Math.abs(L.exp)>1?Math.abs(L.exp)/Math.hypot(L.exp,L.mvar):1;
  L.bmax=OV.bmax!=null?OV.bmax:28.4+Math.abs(L.batt)*.05+(L.amb-25)*.12;L.oil=48+L.exp*.16+(L.amb-25)*.6;L.usable=OV.bLim!=null?95:100;
  return L;}
function stLive(s){const eff=L.poa*(OV.tilt==null?1:OV.tilt);let p=stPower(s,eff,L.amb,false,OV);const tot=L.pot/NET;if(tot>0)p*=(L.solar/NET)/tot;
  const base=L.amb+7+p*6.1;const heat=OV.heat&&s.id==='C4'?OV.heat:base+(s.id==='C4'?p*3.1:0)+(hashN('ht'+s.id)-.5)*1.4;
  const id=stPower(s,L.poa,L.amb,true);const avail=stPower(s,eff,L.amb,false,OV);return {p,heat,perf:id>.05?Math.min(1.0,avail/id):null,down:!!(OV.st&&OV.st[s.id]===0)};}
function bLive(b){const out=OV.bOff===b.n;return {out,soc:clamp(L.soc+b.d,2,99),t:out?L.bmax:28.2+b.t+Math.abs(L.batt)*.05+(L.amb-25)*.1,kw:out?0:L.batt/(OV.bOff?19:20),mv:b.mv};}
/* ---------- charts ---------- */
let CH={},chN=0;
function chart(o){const id='c'+(++chN);CH[id]=o;return `<div class="cht" id="${id}" style="height:${o.h||220}px"></div>`;}
const key=a=>`<div class="key">${a.map(s=>`<span><i style="background:${s[1]}"></i>${s[0]}</span>`).join('')}</div>`;
function drawCharts(){for(const id in CH){const el=document.getElementById(id);if(!el){delete CH[id];continue;}drawChart(el,CH[id]);}}
function drawChart(el,o){
  const W=el.clientWidth,H=o.h||220,l=o.l||42,r=o.r||10,t=14,b=24;if(!W)return;const n=o.n||o.s[0].v.length;
  const all=o.s.flatMap(s=>s.v.filter(v=>v!=null)).concat(o.lim?[o.lim[0]]:[]);let lo=o.min!=null?o.min:Math.min(...all),hi=o.max!=null?o.max:Math.max(...all);const p=(hi-lo)*.08||1;if(o.min==null)lo-=p;if(o.max==null)hi+=p;
  const br=o.s.some(q=>q.bar),X=i=>br?l+(i+.5)/n*(W-l-r):l+i/(n-1)*(W-l-r),Y=v=>t+(1-(v-lo)/(hi-lo))*(H-t-b);const raw=(hi-lo)/4,mag=Math.pow(10,Math.floor(Math.log10(raw))),st=[1,2,2.5,5,10].map(x=>x*mag).find(x=>x>=raw*.99);
  let s=`<svg width="${W}" height="${H}" role="img" aria-label="${esc(o.a||'Chart')}">`;
  for(let v=Math.ceil(lo/st)*st;v<=hi+1e-9;v+=st)s+=`<line x1="${l}" x2="${W-r}" y1="${Y(v)}" y2="${Y(v)}" stroke="#111110" stroke-opacity="${Math.abs(v)<1e-9?.28:.07}"/><text x="${l-8}" y="${Y(v)+4}" text-anchor="end">${minus(+v.toFixed(st<1?(st<.1?2:1):0))}</text>`;
  const xs=o.x||[];const skip=Math.ceil(xs.length*46/(W-l-r));xs.forEach((q,i)=>{if(i%skip)return;const last=X(q[0])>W-r-20;s+=`<text x="${last?W-r:X(q[0])}" y="${H-4}" text-anchor="${last?'end':'middle'}">${q[1]}</text>`;});
  if(o.shade)o.shade.forEach(q=>{s+=`<rect x="${X(q[0])}" width="${X(q[1])-X(q[0])}" y="${t}" height="${H-t-b}" fill="${q[2]}"/>`+(q[3]?`<text x="${(X(q[0])+X(q[1]))/2}" y="${t+13}" text-anchor="middle">${W<520?'':q[3]}</text>`:'');});
  if(o.band)s+=`<path d="M${o.band[0].map((v,i)=>X(i)+' '+Y(v)).join('L')}L${o.band[1].map((v,i)=>X(i)+' '+Y(v)).reverse().join('L')}Z" fill="rgba(10,159,110,.13)"/>`;
  const now=o.now!=null?(typeof o.now==='function'?o.now():o.now):null;
  o.s.forEach(q=>{const path=(a,z)=>{let d='',on=false;for(let i=a;i<=z&&i<n;i++){const v=q.v[i];if(v==null){on=false;continue;}d+=(on?'L':'M')+X(i).toFixed(1)+' '+Y(v).toFixed(1);on=true;}return d;};
    if(q.bar){const w=Math.max(1.5,(W-l-r)/n*(n<60?.5:1)-1);q.v.forEach((v,i)=>{if(v)s+=`<rect x="${X(i)-w/2}" width="${w}" y="${Math.min(Y(v),Y(0))}" height="${Math.abs(Y(v)-Y(0))}" rx="1" fill="${q.col?q.col(v,i):q.c}" opacity="${now!=null&&i>now?.42:1}"/>`;});return;}
    const cut=now==null||q.full?n-1:Math.floor(now);const d=path(0,cut);if(q.fill)s+=`<path d="${d}L${X(cut)} ${Y(Math.max(lo,0))}L${X(0)} ${Y(Math.max(lo,0))}Z" fill="${q.c}" opacity=".13"/>`;
    s+=`<path d="${d}" fill="none" stroke="${q.c}" stroke-width="2" stroke-linejoin="round" ${q.dash?'stroke-dasharray="5 4"':''}/>`;if(cut<n-1)s+=`<path d="${path(cut,n-1)}" fill="none" stroke="${q.c}" stroke-width="1.6" stroke-dasharray="3 4" opacity=".6"/>`;});
  if(o.lim)s+=`<line x1="${l}" x2="${W-r}" y1="${Y(o.lim[0])}" y2="${Y(o.lim[0])}" stroke="#e5604d" stroke-width="1.5" stroke-dasharray="5 4"/><text x="${l+6}" y="${Y(o.lim[0])-6}">${o.lim[1]}</text>`;
  if(now!=null){const x=X(now);s+=`<line x1="${x}" x2="${x}" y1="${t}" y2="${H-b}" stroke="#111110" stroke-opacity=".5"/><text x="${x>W-60?x-5:x+5}" y="${t+(o.shade?26:9)}" text-anchor="${x>W-60?'end':'start'}">${o.nowL||'Now'}</text>`;}
  el.innerHTML=s+'<g class="hv"></g></svg>';
  el.onpointermove=e=>{const R=el.getBoundingClientRect(),i=clamp(Math.round((e.clientX-R.left-l)/(W-l-r)*(br?n:n-1)-(br?.5:0)),0,n-1),x=X(i);const rows=o.s.filter(q=>q.v[i]!=null);
    $('.hv',el).innerHTML=`<line x1="${x}" x2="${x}" y1="${t}" y2="${H-b}" stroke="#111110" stroke-opacity=".3"/>`+rows.filter(q=>!q.bar).map(q=>`<circle cx="${x}" cy="${Y(q.v[i])}" r="4" fill="${q.c}" stroke="#fff" stroke-width="2"/>`).join('');
    let tp=$('.tip',el);if(!tp){tp=document.createElement('div');tp.className='tip';el.appendChild(tp);}
    tp.innerHTML=`<b>${o.xl?o.xl(i):i}</b>`+rows.map(q=>`<br><i style="background:${q.c}"></i>${q.n} ${(o.f||f1)(q.v[i])}`).join('');const tw=tp.offsetWidth;tp.style.left=(x+14+tw>W?x-tw-12:x+12)+'px';};
  el.onpointerleave=()=>{const tp=$('.tip',el);if(tp)tp.remove();const h=$('.hv',el);if(h)h.innerHTML='';};}
const HRS=[0,4,8,12,16,20,24].map(h=>[Math.min(287,h*12),pad2(h)+':00']);
const nowI=()=>S.m/STEP;
const spk=(v,c)=>{const lo=Math.min(...v),hi=Math.max(...v),d='M'+v.map((y,i)=>(i/(v.length-1)*200).toFixed(1)+' '+(33-(y-lo)/((hi-lo)||1)*28).toFixed(1)).join('L');return `<svg class="sp" viewBox="0 0 200 38" preserveAspectRatio="none" aria-hidden="true"><path d="${d}L200 38L0 38Z" fill="${c}" opacity=".13"/><path d="${d}" fill="none" stroke="${c}" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;};
/* green to amber to red, for share of expected output */
const mix=(a,b,f)=>'#'+[0,2,4].map(k=>Math.round(lerp(parseInt(a.substr(k,2),16),parseInt(b.substr(k,2),16),f)).toString(16).padStart(2,'0')).join('');
const ramp=v=>v==null?'#dcdcd8':v>=.965?mix('8fcf9f','35ad79',clamp((v-.965)/.03,0,1)):v>=.93?mix('eeb63f','8fcf9f',(v-.93)/.035):mix('e5604d','eeb63f',clamp((v-.8)/.13,0,1));
const rampT=t=>t<45?mix('7cc7a6','eeb63f',clamp((t-20)/25,0,1)):mix('eeb63f','e5604d',clamp((t-45)/28,0,1));
/* ---------- icons ---------- */
const sv=(d,w)=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w||1.9}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const I={sun:sv('<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>'),batt:sv('<rect x="3" y="7" width="16" height="10" rx="2.5"/><path d="M22 11v2M7 10v4M11 10v4"/>'),bolt:sv('<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'),bell:sv('<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15zM10 21h4"/>'),warn:sv('<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.8 2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.8a2 2 0 0 0-3.4 0Z"/>'),play:'<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',chev:sv('<path d="m6 9 6 6 6-6"/>',2.2),x:sv('<path d="M6 6l12 12M18 6 6 18"/>',2.2),grid:sv('<path d="M12 3v18M7 21l5-14 5 14M6 7h12M8.5 12h7"/>'),home:sv('<rect x="3" y="3" width="7" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="16" width="7" height="5" rx="2"/>'),cube:sv('<path d="M12 3 4 7.5v9L12 21l8-4.5v-9zM4 7.5 12 12l8-4.5M12 12v9"/>'),track:sv('<path d="M3 9 19 5M11 7v13M8 20h6M3 13l16-4"/>'),fan:sv('<circle cx="12" cy="12" r="2"/><path d="M12 10c0-5 5-6 5-3s-3 4-5 5M14 12c5 0 6 5 3 5s-4-3-5-5M12 14c0 5-5 6-5 3s3-4 5-5M10 12c-5 0-6-5-3-5s4 3 5 5"/>'),drop:sv('<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>'),cloud:sv('<path d="M7 18h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 9.5 4.3 4.3 0 0 0 7 18z"/>'),hail:sv('<path d="M7 14h10a4 4 0 0 0 .5-8A6 6 0 0 0 6 5.5 4.3 4.3 0 0 0 7 14zM8 18v.01M12 20v.01M16 18v.01"/>'),fire:sv('<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .5 2 1.500 2.500 2 2.500C11.500 9 10.500 6 12 3z"/>'),tick:sv('<path d="m5 12.5 4.500 4.500L19 7.500"/>',2.4),doc:sv('<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6"/>'),reset:sv('<path d="M3 12a9 9 0 1 0 3-6.700M3 4v5h5"/>'),more:'<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',pin:sv('<path d="M12 21s-6-5.300-6-11a6 6 0 0 1 12 0c0 5.700-6 11-6 11z"/><circle cx="12" cy="10" r="2.200"/>'),tool:sv('<path d="M14.500 6.500a4 4 0 0 0-5 5L4 17l3 3 5.500-5.500a4 4 0 0 0 5-5L15 12l-3-3z"/>')};
const MARK=(c)=>`<svg viewBox="5 14 54 46" aria-hidden="true"><path d="M14 34 A18 18 0 0 1 50 34 Z" fill="#E8B23A"/><rect x="14" y="38" width="36" height="5" rx="2.5" fill="${c||'#111110'}"/><rect x="10" y="46" width="44" height="5" rx="2.5" fill="${c||'#111110'}"/><rect x="6" y="54" width="52" height="5" rx="2.5" fill="${c||'#111110'}"/></svg>`;
/* ---------- shell ---------- */
const NAV=[['dashboard','Dashboard'],['twin','Digital Twin'],['predictive','Predictive'],['performance','Performance'],['battery','Battery'],['market','Grid and Market'],['alarms','Alarms'],['approvals','Approvals'],['assets','Assets'],['reports','Reports']];
const R={},T={};                               /* page renderers and page ticks */
const openAl=()=>ALARMS.filter(a=>a.st==='Active'),pend=()=>PROPS.filter(p=>p.st==='Waiting');
function shell(){const n=openAl().length,q=pend().length,dot=id=>(id==='alarms'&&openAl().some(a=>a.sev==='r'))||(id==='approvals'&&pend().some(p=>p.urgent))?'<i class="dot"></i>':'';
  return `<header class="top"><button class="brand" data-go="dashboard" aria-label="Solview dashboard">${MARK()}<b>Solview</b></button>
  <nav class="nav" aria-label="Main">${NAV.map(p=>`<button data-go="${p[0]}" class="${S.page===p[0]?'on':''}">${p[1]}${dot(p[0])}</button>`).join('')}</nav>
  <div class="tr"><div class="pw"><button class="chip" data-pop="site">${I.pin}<span>Wattle Plains</span>${I.chev}</button><div class="pop" id="pop-site" hidden></div></div>
  <div class="pw"><button class="ib sun" data-pop="demo" aria-label="Demo scenarios" title="Demo scenarios">${I.play}</button><div class="pop" id="pop-demo" hidden></div></div>
  <button class="ib" data-go="alarms" aria-label="${n} open alarms">${I.bell}${n?`<span class="bd">${n}</span>`:''}</button><span class="av">CD</span></div></header>
  <main id="view"></main><nav class="tabbar" aria-label="Main">${[['dashboard','Home',I.home],['twin','Twin',I.cube],['battery','Battery',I.batt],['alarms','Alarms',I.bell],['more','More',I.more]].map(p=>`<button data-go="${p[0]}" class="${S.page===p[0]||(p[0]==='more'&&!['dashboard','twin','battery','alarms'].includes(S.page))?'on':''}">${p[2]}${p[1]}${dot(p[0])}</button>`).join('')}</nav>`;}
const POP={site:()=>`<h4>Sites</h4>${SITES.map(s=>`<button class="row" data-go="${s.live?'dashboard':'portfolio'}"><span class="ic ${s.live?'a':''}">${s.batt?I.batt:I.sun}</span><span><b>${s.n}</b><span>${s.sub}</span></span></button>`).join('')}<button class="btn" style="width:100%;margin-top:6px" data-go="portfolio">All sites</button>`,
  demo:()=>`<h4>Demo scenarios</h4>${SCN.map(s=>`<button class="row" data-scn="${s.id}"><span class="ic ${s.c}">${s.ic}</span><span><b>${s.n}</b><span>${s.s}</span></span></button>`).join('')}<button class="row" data-scn="reset"><span class="ic">${I.reset}</span><span><b>Reset the demo</b><span>Back to a normal day at 12:10</span></span></button>`};
function render(){CH={};$('#app').innerHTML=shell();(R[S.page]||R.dashboard)();drawCharts();bind();}
function go(p){const same=S.page===p;if(typeof t3Stop==='function')t3Stop();closeDrawer();S.page=p;try{history.replaceState(null,'','#'+p);}catch(e){}render();if(!same)scrollTo(0,0);
  if(window.gtag)try{gtag('event','page_view',{page_title:'Solview · '+p,page_location:location.origin+'/'+p});}catch(e){}}
const view=h=>{$('#view').innerHTML=h;};
const ph=(t,sub,r)=>`<div class="ph"><div><h1>${t}</h1>${sub?`<p>${sub}</p>`:''}</div><div class="r">${r||''}</div></div>`;
const seg=(k,opts,cls)=>`<div class="seg ${cls||''}">${opts.map(o=>`<button data-set="${k}:${o[0]}" class="${S[k]===o[0]?'on':''}" aria-pressed="${S[k]===o[0]}">${o[1]}</button>`).join('')}</div>`;
const card=(t,b,r,c)=>`<section class="card"><div class="ch"><h3>${t}</h3><div class="r">${r||''}</div></div><div class="cb ${c||''}">${b}</div></section>`;
const kpi=(l,v,u,s,go_,sp)=>`<${go_?'button data-go="'+go_+'"':'div'} class="card kpi"><span class="l">${l}</span><span class="v">${v}${u?`<small>${u}</small>`:''}</span><span class="s">${s||''}</span>${sp||''}</${go_?'button':'div'}>`;
const lv=k=>`<span data-l="${k}">${LV[k]()}</span>`;
const rd=(a,b)=>`<div class="rd"><span>${a}</span><b>${b}</b></div>`;
/* live text bindings, refreshed every second */
const LV={exp:()=>f1(L.exp),solar:()=>f1(L.solar),batt:()=>f1(Math.abs(L.batt)),bst:()=>OV.bOff?'Container 07 isolated':L.batt>.4?'Discharging':L.batt<-.4?'Charging':'Idle',soc:()=>L.soc.toFixed(0),price:()=>(L.price<0?'−':'')+'$'+Math.abs(L.price).toFixed(2),pot:()=>f1(L.pot),clock:()=>hm(S.m)+' NEM time',hz:()=>L.hz.toFixed(3),kv:()=>L.kv.toFixed(1),mvar:()=>f1(L.mvar),pf:()=>L.pf.toFixed(3),poa:()=>f0(L.poa),amb:()=>f1(L.amb),wind:()=>f1(L.wind),tilt:()=>f0(Math.abs(OV.tl!=null?OV.tl:L.tilt))+'° '+((OV.tl!=null?OV.tl:L.tilt)<0?'east':'west'),cap:()=>f0(L.cap),bmax:()=>f1(L.bmax),oil:()=>f1(L.oil),curt:()=>f1(Math.max(0,L.curt)),
  rate:()=>L.price<0&&L.exp<1?'Export held at zero':usd(L.exp*L.price)+' an hour',psub:()=>L.price<0?'Paying to export':'NSW1 spot, five minute',dev:()=>f1(Math.abs(L.exp-(OV.tgt!=null?OV.tgt:L.exp-j('d',.4)))),solsub:()=>L.curt>1?f0(L.curt)+' MW held back, '+(L.why==='price'?'negative price':'at the limit'):f0(L.poa)+' W/m² on the panels',tgt:()=>f1(OV.tgt!=null?OV.tgt:L.exp)};
/* ---------- drawer and toast ---------- */
let DR=null;
function drawer(h){closeDrawer();DR=document.createElement('div');DR.innerHTML=`<div class="dbg" data-close></div><aside class="drw" role="dialog" aria-modal="true">${h}</aside>`;document.body.appendChild(DR);drawCharts();const c=$('[data-close].ib',DR);if(c)c.focus();}
function closeDrawer(){if(DR){DR.remove();DR=null;}}
const dh=(t,s,p)=>`<div class="dh"><div><h2>${t}</h2><p>${s}</p></div><div style="display:flex;gap:8px;align-items:center">${p||''}<button class="ib" data-close aria-label="Close">${I.x}</button></div></div>`;
function toast(t){let w=$('.toasts');if(!w){w=document.createElement('div');w.className='toasts';w.setAttribute('role','status');document.body.appendChild(w);}const d=document.createElement('div');d.className='toast';d.textContent=t;w.appendChild(d);setTimeout(()=>d.remove(),3200);}
/* ---------- events ---------- */
const ACT={};
document.addEventListener('click',e=>{const q=s=>e.target.closest(s);let b;
  if(q('[data-close]')){closeDrawer();return;}
  if((b=q('[data-go]'))){go(b.dataset.go);return;}
  if((b=q('[data-pop]'))){const p=$('#pop-'+b.dataset.pop),o=p.hidden;$$('.pop').forEach(x=>x.hidden=true);if(o){p.innerHTML=POP[b.dataset.pop]();p.hidden=false;}return;}
  if((b=q('[data-scn]'))){$$('.pop').forEach(x=>x.hidden=true);scnStart(b.dataset.scn);return;}
  if((b=q('[data-set]'))){const [k,v]=b.dataset.set.split(':');S[k]=/^\d+$/.test(v)?+v:v;if(k==='pred')S.day=44;if(typeof t3Stop==='function')t3Stop();render();return;}
  if((b=q('[data-open]'))){openAsset(b.dataset.open);return;}
  if((b=q('[data-act]'))){const [k,...v]=b.dataset.act.split(':');ACT[k](v.join(':'),b);return;}
  if(!q('.pw'))$$('.pop').forEach(x=>x.hidden=true);});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeDrawer();$$('.pop').forEach(x=>x.hidden=true);}if(/input|select|textarea/i.test(e.target.tagName)||e.metaKey||e.ctrlKey||e.altKey)return;const i='1234567890'.indexOf(e.key);if(i>=0)go(NAV[i][0]);});
function bind(){const w=$('#view');w.oninput=e=>{const k=e.target.dataset.in;if(k&&INP[k])INP[k](e.target);};}
const INP={};
let lastR=0,lastT=Date.now();
function tick(){const n=Date.now();if(!S.hold)S.m=(S.m+(n-lastT)/60000)%1440;lastT=n;scnTick();live();HIST.push({s:L.solar,b:L.batt,e:L.exp,p:L.poa});if(HIST.length>180)HIST.shift();
  $$('[data-l]').forEach(x=>{const v=LV[x.dataset.l]();if(x.textContent!==v)x.textContent=v;});if(T[S.page])T[S.page]();evTick();}
function boot(){const h=location.hash.slice(1);if(NAV.some(p=>p[0]===h)||h==='portfolio')S.page=h;live();for(let i=0;i<180;i++)HIST.push({s:L.solar+(hashN('a'+i)-.5)*.6,b:L.batt,e:L.exp+(hashN('a'+i)-.5)*.6,p:L.poa});render();setInterval(tick,1000);let rt;addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(drawCharts,120);});
  addEventListener('hashchange',()=>{const p=location.hash.slice(1);if(p!==S.page&&R[p])go(p);});}
