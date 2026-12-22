/* =====================================================================
   DATA: the site, one simulated day at five minute dispatch intervals.
   Every page reads from calc(), so the numbers agree everywhere.
   Times are NEM time (AEST), as the plant's own control system runs.
   ===================================================================== */
const SITE={n:'Wattle Plains Solar Farm',place:'Central West NSW',region:'NSW1',dc:127.7,ac:105.6,exp:100,bMW:50,bMWh:100};
const N=288,STEP=5,RISE=295,SET=1145;
const hashN=s=>{let h=2166136261;s=String(s);for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}h^=h>>>13;h=Math.imul(h,1540483477);h^=h>>>15;return (h>>>0)/4294967296;};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),lerp=(a,b,f)=>a+(b-a)*f;
const interp=(pts,m)=>{if(m<=pts[0][0])return pts[0][1];for(let i=1;i<pts.length;i++)if(m<=pts[i][0]){const [a,b]=[pts[i-1],pts[i]];return lerp(a[1],b[1],(m-a[0])/(b[0]-a[0]));}return pts[pts.length-1][1];};
/* ---------- weather and market ---------- */
function poaAt(m){if(m<=RISE||m>=SET)return 0;const s=Math.sin(Math.PI*(m-RISE)/(SET-RISE));let v=985*(1-Math.pow(1-s,3.4));
  const dip=(c,w,d)=>1-d*Math.exp(-Math.pow((m-c)/w,2));v*=dip(868,14,.38)*dip(935,9,.22)*dip(470,7,.12);return v*(.992+.016*hashN('p'+Math.floor(m/5)));}
const ambAt=m=>interp([[0,19],[295,15.5],[480,22],[620,29],[780,33.5],[900,34.6],[1020,32],[1145,26.5],[1440,19]],m);
const windAt=m=>interp([[0,2.1],[360,2.4],[600,3.6],[840,5.2],[1000,6.1],[1200,3.4],[1440,2.2]],m)+(hashN('w'+Math.floor(m/5))-.5)*.6;
const PRICE=[[0,72],[240,66],[330,88],[390,118],[450,96],[510,52],[560,21],[590,4],[602,-16],[640,-24],[672,-18],[684,6],[720,18],[800,24],[880,38],[960,71],[1010,124],[1050,214],[1090,268],[1130,231],[1180,158],[1230,112],[1320,86],[1440,74]];
const priceAt=m=>{const p=interp(PRICE,m);return p+(hashN('$'+Math.floor(m/5))-.5)*(Math.abs(p)*.12+3);};
/* battery plan, MW at the connection point: positive discharges, negative charges */
const PLAN=[[0,0],[535,0],[540,-15],[597,-15],[602,-40],[678,-40],[684,-10],[840,-10],[845,0],[1055,0],[1062,16],[1078,30],[1090,45],[1140,45],[1146,30],[1200,30],[1204,0],[1440,0]];
const planAt=m=>interp(PLAN,m);
/* tracker angle in degrees, east negative, with backtracking at each end of the day */
function tiltAt(m){if(m<=RISE||m>=SET)return 0;const a=clamp((m-720)/425*96,-55,55);const e=Math.min(1,Math.min(m-RISE,SET-m)/85);return a*e;}
/* ---------- the plant ---------- */
const BLOCKS=['A','B','C','D'];
const STR_PER=322,CB=14,PER_CB=23,TRK=80,ST_DC=127.7/24;
const STN=[];BLOCKS.forEach((b,bi)=>{for(let k=0;k<6;k++){const id=b+(k+1);
  const s={i:STN.length,id,inv:'INV-'+id,b,k,col:(bi%2)*3+k%3,row:(bi>1?2:0)+Math.floor(k/3),e:.988+.011*hashN('e'+id),loss:{other:0},st:'ok',strOut:0,trkOut:0,note:''};
  if(b==='D')s.loss.soil=.034+.006*hashN('s'+id);else s.loss.soil=.008+.005*hashN('s'+id);
  STN.push(s);}});
const SBY=Object.fromEntries(STN.map(s=>[s.id,s]));
Object.assign(SBY.C4,{st:'warn',note:'Cooling fan wear, derating in the heat'});SBY.C4.loss.inv=.052;
Object.assign(SBY.A2,{st:'warn',note:'3 trackers stalled',trkOut:3});SBY.A2.loss.trk=.017;
Object.assign(SBY.B5,{st:'warn',note:'6 strings low on combiner 9',strOut:6});SBY.B5.loss.str=.0186;
Object.assign(SBY.D3,{strOut:1});SBY.D3.loss.str=.0031;
const CAUSES=[['soil','Soiling'],['inv','Inverter derating'],['trk','Trackers'],['str','Strings and combiners'],['other','Unattributed']];
/* station AC power in MW for a plane of array irradiance; ideal ignores the faults */
function stPower(s,poa,amb,ideal,ov){
  const tc=amb+.028*poa,ft=1-.0034*(tc-25);let e=1;
  if(!ideal){e=1-(1-s.e);for(const k in s.loss)e*=1-s.loss[k];if(ov&&ov.st&&ov.st[s.id]!=null)e*=ov.st[s.id];}
  return Math.min(4.4,ST_DC*poa/1000*ft*.965*e);}
const NET=.985;
function calc(m,ov){
  ov=ov||{};const poa=poaAt(m)*(ov.poa==null?1:ov.poa),amb=ambAt(m),eff=poa*(ov.tilt==null?1:ov.tilt);
  let pot=0,ideal=0;for(const s of STN){pot+=stPower(s,eff,amb,false,ov);ideal+=stPower(s,poa,amb,true);}pot*=NET;ideal*=NET;
  const price=priceAt(m),cap=ov.cap==null?SITE.exp:ov.cap,lim=ov.bLim==null?SITE.bMW:ov.bLim;
  let batt=clamp(planAt(m),-lim,lim);
  if(ov.absorb)batt=-clamp(pot-cap,0,lim);
  if(ov.hold!=null)batt=clamp(ov.hold-pot,-lim,lim);
  if(batt<0&&!ov.absorb&&ov.hold==null)batt=-Math.min(-batt,Math.max(pot,0)+0.0001);
  let room=cap-batt;let why='limit';
  if(price<0&&ov.cap==null&&ov.hold==null){room=Math.max(0,-batt);why='price';}
  const solar=Math.max(0,Math.min(pot,room));
  return {m,poa,amb,pot,ideal,solar,batt,exp:solar+batt,price,cap,curt:pot-solar,why,tilt:tiltAt(m),wind:windAt(m)};}
const DAY=[];(function(){let e=8.1,soc;for(let i=0;i<N;i++){const r=calc(i*STEP);
  if(r.batt<0)e+=-r.batt/12*.94;else e-=r.batt/12/.94;e=clamp(e,4,97.5);r.soc=e;DAY.push(r);}})();
/* totals up to a minute of the day */
function totals(m){const t={exp:0,solar:0,rev:0,ideal:0,price:0,limit:0,charge:0,dis:0,poa:0,avoid:0};CAUSES.forEach(c=>t[c[0]]=0);
  for(const r of DAY){if(r.m>=m)break;const h=1/12;t.exp+=r.exp*h;t.solar+=r.solar*h;t.rev+=r.exp*h*r.price;t.ideal+=r.ideal*h;t[r.why]+=r.curt*h;if(r.why==='price')t.avoid+=r.curt*h*-r.price;t.poa+=r.poa*h/1000;
    if(r.batt<0)t.charge-=r.batt*h;else t.dis+=r.batt*h;
    let w=0;const parts={};for(const s of STN)for(const k in s.loss){const v=s.loss[k]+(k==='other'?1-s.e:0);parts[k]=(parts[k]||0)+v;w+=v;}
    const gap=(r.ideal-r.pot)*h;for(const k in parts)t[k]+=gap*parts[k]/w;}
  t.pr=t.poa?t.solar/(SITE.dc*t.poa):0;t.prAdj=t.poa?(t.solar+t.price+t.limit)/(SITE.dc*t.poa):0;return t;}
/* ---------- the battery ---------- */
const BESS=[...Array(20).keys()].map(i=>{const n=String(i+1).padStart(2,'0');return {i,n:i+1,id:'BESS-'+n,soh:97.9-1.3*hashN('h'+n),d:(hashN('q'+n)-.5)*1.4,t:(hashN('t'+n)-.5)*1.6,mv:10+6*hashN('v'+n),flow:182+8*hashN('f'+n),st:'ok',note:''};});
Object.assign(BESS[6],{st:'warn',mv:31,note:'Rack 9 drifting out of balance',d:-1.3});
Object.assign(BESS[13],{st:'warn',flow:151,t:2.6,note:'Coolant flow falling'});
/* ---------- 30 days, MWh ---------- */
const M30={ideal:31240,soil:604,inv:188,trk:92,str:117,other:171,price:1870,limit:236,net:642};
M30.solar=M30.ideal-['soil','inv','trk','str','other','price','limit','net'].reduce((a,k)=>a+M30[k],0);
/* ---------- soiling by block, 60 days ---------- */
const RAIN=[[11,14],[29,6],[38,9]];
const SOIL=Object.fromEntries(BLOCKS.map(b=>{const rate={A:.052,B:.047,C:.055,D:.165}[b];let v=99.1;const a=[];for(let d=0;d<60;d++){v-=rate*(.7+.6*hashN(b+d));const r=RAIN.find(x=>x[0]===d);if(r)v=Math.min(99.3,v+(r[1]>8?(b==='D'?1.5:2.4):.8));a.push(v);}
  const tgt=100-STN.filter(s=>s.b===b).reduce((x,s)=>x+s.loss.soil,0)/6*100,k=tgt-a[59];return [b,a.map((x,i)=>Math.min(99.6,x+k*i/59))];}));
