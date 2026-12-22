/* =====================================================================
   SCENARIOS: only run when asked, from the yellow play button
   ===================================================================== */
const SCN=[{id:'cloud',n:'Cloud crosses the site',s:'The battery fills the gap',c:'b',ic:I.cloud},{id:'inv',n:'Inverter overheats and trips',s:'INV-C4, one alert, work order drafted',c:'a',ic:I.fan},{id:'bess',n:'Battery cell overheats',s:'BESS-07 warns, then isolates',c:'r',ic:I.fire},{id:'hail',n:'Hail on the way',s:'Approve stow and watch the trackers move',c:'b',ic:I.hail},{id:'cap',n:'Grid asks for less',s:'Constraint to 62 MW, surplus stored',c:'a',ic:I.grid}];
const SC={id:null};
const ease=f=>{f=clamp(f,0,1);return f*f*(3-2*f);};
const al=(id,sev,n,s,raw,open,pr,src)=>{ALARMS.unshift({id,sev,st:'Active',t:hm(S.m),n,s,src:src||'Modbus TCP',raw,open,pr});};
function log(c,x){SC.log.push([c,x,hm(S.m)+':'+pad2(Math.floor(SC.t%60))]);SC.dirty=1;}
function scnClear(){for(const k in OV)delete OV[k];SC.id=null;const e=$('.ev');if(e)e.remove();}
function scnStart(id){scnClear();seed();if(id==='reset'){S.m=START;PREDS.forEach(p=>p.done=0);live();toast('Demo reset');render();return;}
  if(S.m<690||S.m>835)S.m=START;live();Object.assign(SC,{id,t:0,log:[],did:{},w0:Date.now(),exp0:L.exp,ap:0,ap0:0,dirty:1});evCard();render();if(window.gtag)try{gtag('event','fault_scenario_start',{scenario:id});}catch(e){}}
const once=(k,at,f)=>{if(SC.t>=at&&!SC.did[k]){SC.did[k]=1;f();return true;}};
function scnTick(){if(!SC.id)return;SC.t=(Date.now()-SC.w0)/1000;const t=SC.t,rr=()=>{if(S.page!=='twin'&&!DR)setTimeout(render,0);};
  if(SC.id==='cloud'){OV.hold=SC.exp0;OV.poa=1-.56*ease((t-2)/7)+.56*ease((t-20)/8);
    once('a',0,()=>log('a','Irradiance falling at met mast 2, cloud moving east'));once('b',5,()=>log('','Battery switches from charging to discharging'));once('c',10,()=>log('g','Export steady while solar has dropped by more than half'));once('d',22,()=>log('','Cloud clearing, battery easing back'));
    once('e',30,()=>{log('g','Finished. Export stayed within 1 MW of its target the whole way');delete OV.hold;delete OV.poa;SC.end=1;});}
  if(SC.id==='inv'){OV.heat=66+26*ease(t/9);once('a',0,()=>log('a','INV-C4 fan 2 has stopped, heatsink climbing 3 °C a second'));once('b',5,()=>log('a','Output reduced to protect the power electronics'));if(t>5&&t<9)OV.st={C4:.6};
    if(t>=9)OV.st={C4:0};once('c',9,()=>{log('r','INV-C4 tripped. 4.3 MW lost, 23 other inverters carry on');al('ALM-3321','r','INV-C4 tripped on temperature','Cooling fan 2 stopped, 4.3 MW offline',37,'C4','P1');rr();});
    once('d',12,()=>log('','37 signals from the inverter became one alert to the on call technician'));once('e',15,()=>{log('g','Work order drafted with the fault, the part and the store location');SC.wo=1;});}
  if(SC.id==='bess'){OV.bmax=31+27*ease((t-1)/13);once('a',0,()=>log('a','BESS-07 rack 9 is warming faster than its load explains'));once('b',5,()=>log('a','Rack 9 disconnected by its own controller at 41 °C'));
    once('c',10,()=>{OV.bOff=7;OV.bLim=47.5;log('r','Off gas detected. Container 07 isolated by its own protection');al('ALM-3322','r','Off gas in BESS-07, container isolated','Rack 9 at 52 °C, exclusion zone active',64,'BESS-07','P2');rr();});
    once('d',13,()=>log('r','Control room and site lead called. 30 metre exclusion zone set'));once('e',17,()=>log('','Emergency pack ready: site map, container contents, live temperatures'));once('f',21,()=>log('g','Site running on 19 containers, 47.5 MW still available'));}
  if(SC.id==='hail'){once('a',0,()=>{log('a','Hail cell 34 km west, moving at 70 km/h. About 28 minutes away');PROPS.unshift({id:'PRO-210',st:'Waiting',urgent:1,n:'Stow all trackers for hail',why:'Hail up to 4 cm forecast at the site in 28 minutes',when:'Now, takes about 4 minutes',val:'Costs about 24 MWh, protects 216,384 modules',on:()=>{SC.ap=1;SC.w1=Date.now();}});al('ALM-3323','r','Hail expected at '+hm(S.m+28),'Stow is waiting for approval',3,null,null,'Weather feed');rr();});
    if(SC.ap){const q=(Date.now()-SC.w1)/1000,k=ease(q/9)-(SC.rel?ease((Date.now()-SC.w2)/9000):0);OV.tl=lerp(L.tilt,60,k);OV.tilt=1-.47*k;OV.storm=ease((q-7)/6)-(SC.rel?ease((Date.now()-SC.w2)/5000):0);
      once('b',0,()=>log('','Approved by Charlie Dennis. Trackers moving to 60°, backs to the wind'));if(q>9)once('c',0,()=>log('g','1,917 of 1,920 trackers stowed. 3 stalled rows in A2 flagged to the field team'));if(q>14)once('d',0,()=>{log('','Hail passing over the site');SC.canRel=1;});
      if(SC.rel&&Date.now()-SC.w2>9500)once('e',0,()=>{log('g','Trackers following the sun again. Impact inspection list sent to the field team');delete OV.tl;delete OV.tilt;delete OV.storm;SC.ap=0;SC.end=1;});}}
  if(SC.id==='cap'){OV.cap=100-38*ease((t-2)/9);OV.absorb=1;once('a',0,()=>log('a','New dispatch cap: 62 MW, network constraint near the site'));once('b',4,()=>log('','Battery starts charging from the surplus'));
    once('c',11,()=>{const mw=-L.batt,mins=Math.round((97.5-L.soc)/(mw*.94)*60);log('g','Export at 62 MW, on target. '+f0(mw)+' MW is being stored instead of lost');log('','At this rate the battery can take the surplus for about '+mins+' minutes');});}}
function evCard(){let e=$('.ev');if(!e){e=document.createElement('section');e.className='ev';e.setAttribute('aria-live','polite');document.body.appendChild(e);}
  const s=SCN.find(x=>x.id===SC.id),b=[];if(SC.id==='hail'&&!SC.ap&&!SC.end)b.push('<button class="btn y" data-act="approve:PRO-210">Approve stow</button>');if(SC.canRel&&!SC.rel)b.push('<button class="btn y" data-act="release">All clear, release</button>');if(SC.id==='inv'&&SC.wo===1)b.push('<button class="btn y" data-act="scwo">Send the work order</button>');
  if(S.page!=='twin')b.push(`<button class="btn" data-act="see3d:${{cloud:'site',inv:'C4',bess:'bess',hail:'rows',cap:'bess'}[SC.id]}">Watch in 3D</button>`);b.push('<button class="btn" data-scn="reset">Reset</button>');
  e.innerHTML=`<div class="eh"><span class="ic ${s.c}">${s.ic}</span><b class="m">${s.n}</b><button class="btn sm" data-act="evmin">${SC.min?'Show':'Hide'}</button></div><div class="ebody"><ol>${SC.log.map(l=>`<li class="${l[0]}">${l[1]}</li>`).join('')}</ol>${liveChart(130)}<div style="margin:8px 0">${key([['Solar','#d9971a'],['Battery','#2f6fed'],['Export','#111110']])}</div><div class="ea">${b.join('')}</div></div>`;e.classList.toggle('min',!!SC.min);SC.dirty=0;drawCharts();}
ACT.evmin=()=>{SC.min=!SC.min;evCard();};ACT.release=()=>{SC.rel=1;SC.w2=Date.now();log('','All clear given. Releasing the trackers');};
ACT.scwo=()=>{const w=raiseWO('Replace cooling fan 2 and reset INV-C4','INV-C4','Today');SC.wo=2;log('g',w+' sent to field team 1');toast(w+' sent to field team 1');};
function evTick(){if(!SC.id)return;const e=$('.ev');if(!e||SC.dirty||SC.pg!==S.page){SC.pg=S.page;evCard();return;}const c=$('.cht',e);if(c&&CH[c.id]&&!$('.tip',c))drawChart(c,CH[c.id]);}
/* a page render clears the chart list, so the live card draws again after it */
render=(o=>()=>{o();if(SC.id)evCard();})(render);
