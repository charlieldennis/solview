/* Solview demo: a small server. The demo opens straight away unless
   REQUIRE_CODE is "true", which puts it behind one sign in.
   No dependencies. Node 20 or later.

   Environment
     REQUIRE_CODE     "true" asks for a work email and DEMO_CODE; anything else is open
     DEMO_CODE        the access code visitors enter with their work email (only with REQUIRE_CODE)
     PREVIEW_CODE     codes that sign in straight from a link: /?code=... (optional)
                      one code, or several separated by commas; a code may carry a
                      name for the logs and analytics: accelerator=abc123, investors=def456
     SESSION_SECRET   random string used to sign the session cookie (only with REQUIRE_CODE)
     PORT             defaults to 8080
     GA_ID            Google Analytics measurement ID (off unless set)
*/
'use strict';
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto'),zlib=require('zlib');

const PORT=Number(process.env.PORT||8080);
const GATED=process.env.REQUIRE_CODE==='true';
const CODE=process.env.DEMO_CODE||'';
/* one code, or several separated by commas, semicolons or new lines; quotes and spaces are ignored;
   a code may be written name=code, where the name is for the logs and analytics */
const PREVIEWS=(process.env.PREVIEW_CODE||'').split(/[,;\n\r]+/).map(s=>s.trim().replace(/^["']|["']$/g,'').trim()).filter(Boolean)
  .map(s=>{const m=/^([A-Za-z0-9 _.-]{1,40})=(.+)$/.exec(s);return m?{name:m[1].trim(),code:m[2].trim()}:{name:'link',code:s};}).filter(p=>p.code);
console.log(`${PREVIEWS.length} preview link code${PREVIEWS.length===1?'':'s'} loaded${PREVIEWS.length?' ('+PREVIEWS.map(p=>p.name).join(', ')+')':''}`);
const GUEST='guest@solview';   /* who a link sign in appears as */
const codeOk=(given,want)=>!!want&&given.length===want.length&&crypto.timingSafeEqual(Buffer.from(given),Buffer.from(want));
const SECRET=process.env.SESSION_SECRET||crypto.randomBytes(32).toString('hex');
const DAYS=7;
const GA_ID=process.env.GA_ID||'';
/* Our own people are never counted */
const INTERNAL=/@rackview\.io$/i;
const PUBLIC=path.join(__dirname,'public');
const PAGE=path.join(PUBLIC,'index.html');
if(GATED&&!CODE)console.warn('DEMO_CODE is not set: nobody can sign in');
if(GATED&&!process.env.SESSION_SECRET)console.warn('SESSION_SECRET is not set: sessions end when the server restarts');

/* the page is read once, compressed once, and re-read if the file changes */
let page={mtime:0,html:'',gz:null};
function loadPage(){
  const st=fs.statSync(PAGE);if(st.mtimeMs===page.mtime)return;
  const html=fs.readFileSync(PAGE,'utf8');page={mtime:st.mtimeMs,html,gz:null};
}

/* sessions: a signed cookie carrying the email and an expiry, nothing stored server side */
const b64u=b=>Buffer.from(b).toString('base64url');
const sign=s=>crypto.createHmac('sha256',SECRET).update(s).digest('base64url');
function makeSession(email){const body=b64u(JSON.stringify({e:email,x:Date.now()+DAYS*864e5}));return body+'.'+sign(body);}
function readSession(cookie){
  const m=/(?:^|;\s*)sv_session=([^;]+)/.exec(cookie||'');if(!m)return null;
  const [body,sig]=m[1].split('.');if(!body||!sig)return null;
  const want=sign(body);if(sig.length!==want.length||!crypto.timingSafeEqual(Buffer.from(sig),Buffer.from(want)))return null;
  try{const d=JSON.parse(Buffer.from(body,'base64url').toString('utf8'));if(!d.e||d.x<Date.now())return null;return d;}catch(e){return null;}
}
const cookieOut=(v,maxAge)=>`sv_session=${v}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
/* remembers a Rackview sign in on this browser, so the sign in page is not counted either */
const internalOut=()=>`sv_internal=1; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${365*86400}`;
const isInternal=(req,email)=>(email&&INTERNAL.test(email))||/(?:^|;\s*)sv_internal=1/.test(req.headers.cookie||'');
/* the Google tag; page views are sent by the demo itself as people move between pages */
const gaTag=(auto)=>GA_ID?`<script async src="https://www.googletagmanager.com/gtag/js?id=${GA_ID}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${GA_ID}',${auto?"{page_title:'Solview demo · Sign in'}":'{send_page_view:false}'});</script>`:'';

/* a few wrong codes from one address and it waits */
const tries=new Map();
function tooMany(ip){const now=Date.now();const t=(tries.get(ip)||[]).filter(x=>now-x<10*60e3);tries.set(ip,t);return t.length>=8;}
function noteTry(ip){const t=tries.get(ip)||[];t.push(Date.now());tries.set(ip,t);}
const ipOf=req=>(req.headers['fly-client-ip']||req.headers['x-forwarded-for']||req.socket.remoteAddress||'').toString().split(',')[0].trim();

const HEADERS={
  'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer',
  'Permissions-Policy':'camera=(), microphone=(), geolocation=()','Strict-Transport-Security':'max-age=31536000; includeSubDomains',
  'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow',
  'Content-Security-Policy':"default-src 'self'; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.google-analytics.com https://*.googletagmanager.com; font-src 'self' data:; connect-src 'self' https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com; worker-src blob:; frame-ancestors 'none'; form-action 'self'; base-uri 'none'"
};
function send(res,status,body,type,extra){
  const h=Object.assign({'Content-Type':type},HEADERS,extra||{});res.writeHead(status,h);res.end(body);
}
function sendHTML(req,res,html,extra){
  const gzOk=/\bgzip\b/.test(req.headers['accept-encoding']||'');
  if(gzOk){const gz=zlib.gzipSync(html,{level:6});return send(res,200,gz,'text/html; charset=utf-8',Object.assign({'Content-Encoding':'gzip','Vary':'Accept-Encoding'},extra||{}));}
  send(res,200,html,'text/html; charset=utf-8',extra);
}
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const LOGIN=fs.readFileSync(path.join(__dirname,'login.html'),'utf8');
const loginPage=(err,email,req)=>{let h=LOGIN.replace('{{ERROR}}',esc(err||'')).replace('{{EMAIL}}',esc(email||''));
  if(req&&!isInternal(req,email))h=h.replace('</head>',gaTag(true)+'</head>');return h;};

function readBody(req){return new Promise(res=>{let d='';req.on('data',c=>{d+=c;if(d.length>4096)req.destroy();});req.on('end',()=>res(d));});}

const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://x');
  if(url.pathname==='/health'){
    /* names and lengths only, never the codes; flags characters a browser would mangle in a link */
    const desc=PREVIEWS.map(p=>{const bad=(p.code.match(/[^A-Za-z0-9._~-]/g)||[]);return `${p.name}: ${p.code.length} characters${bad.length?` · contains ${[...new Set(bad)].map(c=>JSON.stringify(c)).join(' ')} which a link may not carry`:''}`;}).join(' | ');
    return send(res,200,`ok · ${PREVIEWS.length} preview link code${PREVIEWS.length===1?'':'s'}${desc?' · '+desc:''}`,'text/plain');}
  if(!GATED){
    if(req.method!=='GET'&&req.method!=='HEAD')return send(res,405,'Method not allowed','text/plain');
    if(url.pathname!=='/'&&url.pathname!=='/index.html')return send(res,303,'','text/plain',{'Location':'/'});
    loadPage();return sendHTML(req,res,page.html.replace('<script>',gaTag(false)+'<script>'));
  }
  if(url.pathname==='/logout'){return send(res,303,'','text/plain',{'Location':'/','Set-Cookie':cookieOut('',0)});}
  if(url.pathname==='/login'&&req.method==='POST'){
    const ip=ipOf(req);
    if(tooMany(ip))return sendHTML(req,res,loginPage('Too many attempts. Wait ten minutes and try again.','',req));
    const body=new URLSearchParams(await readBody(req));const email=(body.get('email')||'').trim().slice(0,120),code=(body.get('code')||'');
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email))return sendHTML(req,res,loginPage('Enter your work email to continue.',email,req));
    const ok=codeOk(code,CODE);
    if(!ok){noteTry(ip);return sendHTML(req,res,loginPage('That access code does not match. Check your invitation and try again.',email,req));}
    console.log(`sign in ${email} from ${ip}`);
    const cookies=[cookieOut(makeSession(email),DAYS*86400)];if(INTERNAL.test(email))cookies.push(internalOut());
    return send(res,303,'','text/plain',{'Location':INTERNAL.test(email)?'/':'/?signedin=1','Set-Cookie':cookies});
  }
  if(req.method!=='GET'&&req.method!=='HEAD')return send(res,405,'Method not allowed','text/plain');
  /* a link with the preview code signs in as a guest and drops the code from the address */
  /* the code is read straight from the address so a + inside it is kept, and tried decoded and as typed */
  const rawCode=(/[?&]code=([^&#]*)/.exec(req.url||'')||[])[1];
  if(rawCode!==undefined){
    const tries=[rawCode];try{tries.push(decodeURIComponent(rawCode));}catch(e){}tries.push(url.searchParams.get('code')||'');
    const ip=ipOf(req);
    if(tooMany(ip))return sendHTML(req,res,loginPage('Too many attempts. Wait ten minutes and try again.','',req));
    const hit=PREVIEWS.find(p=>tries.some(t=>codeOk(t.trim(),p.code)));
    if(!hit){noteTry(ip);console.log(`link sign in refused from ${ip}: code of ${rawCode.length} characters given, codes loaded are ${PREVIEWS.map(p=>p.name+':'+p.code.length).join(', ')}`);return sendHTML(req,res,loginPage('That link is no longer valid. Enter your work email and access code instead.','',req));}
    console.log(`link sign in (${hit.name}) from ${ip} on ${req.headers.host||'?'}`);
    return send(res,303,'','text/plain',{'Location':'/?signedin=1&via='+encodeURIComponent(hit.name),'Set-Cookie':cookieOut(makeSession(GUEST),DAYS*86400)});
  }
  const s=readSession(req.headers.cookie);
  if(!s)return sendHTML(req,res,loginPage('','',req));
  if(url.pathname!=='/'&&url.pathname!=='/index.html')return send(res,303,'','text/plain',{'Location':'/'});
  loadPage();
  const inject=`<script>window.SV_HOST=${JSON.stringify({email:s.e})};</script>`+(isInternal(req,s.e)?'':gaTag(false));
  const html=page.html.replace('<script>',inject+'<script>');
  return sendHTML(req,res,html);
});
server.listen(PORT,'0.0.0.0',()=>console.log(`Solview demo listening on ${PORT}`));
