// Casa Fit · ponte privato verso Polar AccessLink
// Segreti (Cloudflare › Worker › Settings › Variables): POLAR_CLIENT_ID, POLAR_CLIENT_SECRET, APP_KEY
// Variabile: ALLOWED_ORIGIN = https://manlioferraioli.github.io
// KV binding: STORE
// Il server non salva dati Polar: conserva solo il token di accesso nel KV.
const API='https://www.polaraccesslink.com/v3';
const AUTH='https://flow.polar.com/oauth2/authorization';
const TOKEN='https://polarremote.com/v2/oauth2/token';

function same(a,b){a=String(a||'');b=String(b||'');if(!a||a.length!==b.length)return false;let r=0;for(let i=0;i<a.length;i++)r|=a.charCodeAt(i)^b.charCodeAt(i);return r===0}
function cors(env){return{'Access-Control-Allow-Origin':env.ALLOWED_ORIGIN||'https://manlioferraioli.github.io','Access-Control-Allow-Headers':'X-App-Key','Access-Control-Allow-Methods':'GET,POST,OPTIONS','Vary':'Origin'}}
function json(env,obj,status=200){return new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store',...cors(env)}})}
function page(msg,status=200){return new Response(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Casa Fit</title><body style="font:18px system-ui;padding:32px;max-width:520px;margin:auto"><h1 style="font-size:24px">Casa Fit · Polar</h1><p>${msg}</p></body>`,{status,headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'}})}
const day=(d)=>d.toISOString().slice(0,10);

async function polar(path,tok){const r=await fetch(API+path,{headers:{Authorization:'Bearer '+tok,Accept:'application/json'}});if(r.status===204||r.status===404)return null;if(r.status===401||r.status===403)throw new Error('auth');if(!r.ok)throw new Error('polar '+r.status);return r.json()}
const arr=(x,k)=>Array.isArray(x)?x:(x&&Array.isArray(x[k])?x[k]:[]);
const isoDur=s=>{const m=/PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?/.exec(s||'');return m?((+m[1]||0)*60+(+m[2]||0)+Math.round((+m[3]||0)/60)):0};

export default {
 async fetch(req,env){
  const url=new URL(req.url);const p=url.pathname;
  if(req.method==='OPTIONS')return new Response(null,{headers:cors(env)});

  if(p==='/connect'){
   if(!same(url.searchParams.get('key'),env.APP_KEY))return page('Chiave non valida.',403);
   const state=crypto.randomUUID();await env.STORE.put('state:'+state,'1',{expirationTtl:600});
   const q=new URLSearchParams({response_type:'code',client_id:env.POLAR_CLIENT_ID,scope:'accesslink.read_all',state,redirect_uri:url.origin+'/callback'});
   return Response.redirect(AUTH+'?'+q,302)}

  if(p==='/callback'){
   const state=url.searchParams.get('state'),code=url.searchParams.get('code');
   if(!state||!(await env.STORE.get('state:'+state)))return page('Richiesta scaduta. Riprova dall\'app.',400);
   await env.STORE.delete('state:'+state);
   if(!code)return page('Accesso non concesso.',400);
   const r=await fetch(TOKEN,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json;charset=UTF-8',Authorization:'Basic '+btoa(env.POLAR_CLIENT_ID+':'+env.POLAR_CLIENT_SECRET)},body:new URLSearchParams({grant_type:'authorization_code',code,redirect_uri:url.origin+'/callback'})});
   if(!r.ok)return page('Polar ha rifiutato il collegamento ('+r.status+').',502);
   const t=await r.json();
   await env.STORE.put('token',JSON.stringify({a:t.access_token,u:t.x_user_id}));
   const reg=await fetch(API+'/users',{method:'POST',headers:{Authorization:'Bearer '+t.access_token,'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({'member-id':'casafit-'+t.x_user_id})});
   if(!reg.ok&&reg.status!==409)return page('Collegato, ma la registrazione utente non è riuscita ('+reg.status+').',502);
   return page('Collegato! Torna all\'app e premi <b>Aggiorna</b>.')}

  if(!same(req.headers.get('X-App-Key'),env.APP_KEY))return json(env,{error:'key'},403);

  if(p==='/summary'){
   const raw=await env.STORE.get('token');if(!raw)return json(env,{error:'not_connected'},409);
   const {a}=JSON.parse(raw);const days=Math.min(28,Math.max(1,+url.searchParams.get('days')||14));
   const to=new Date(),from=new Date(Date.now()-(days-1)*864e5);
   try{
    const [sl,nr,ac,ex]=await Promise.all([polar('/users/sleep',a),polar('/users/nightly-recharge',a),polar(`/users/activities?from=${day(from)}&to=${day(to)}`,a),polar('/exercises',a)]);
    const since=day(from);
    const nights=arr(sl,'nights').filter(n=>n.date>=since).map(n=>({d:n.date,min:Math.round(((n.light_sleep||0)+(n.deep_sleep||0)+(n.rem_sleep||0))/60),deep:Math.round((n.deep_sleep||0)/60),rem:Math.round((n.rem_sleep||0)/60),score:n.sleep_score??null,start:n.sleep_start_time||null,end:n.sleep_end_time||null}));
    const rech=arr(nr,'recharges').filter(n=>n.date>=since).map(n=>({d:n.date,st:n.nightly_recharge_status??null,ans:n.ans_charge??null,hrv:n.heart_rate_variability_avg??null,hr:n.heart_rate_avg??null,br:n.breathing_rate_avg??null}));
    const act=arr(ac,'activities').map(x=>({d:String(x.start_time||x.date||'').slice(0,10),steps:x.steps??null,cal:x.calories??null,act:isoDur(x.active_duration)}));
    const exs=arr(ex,'exercises').filter(e=>String(e.start_time).slice(0,10)>=since).map(e=>({d:String(e.start_time).slice(0,10),sport:e.sport||e.detailed_sport_info||'',min:isoDur(e.duration),hr:e.heart_rate?e.heart_rate.average:null,cal:e.calories??null}));
    return json(env,{at:new Date().toISOString(),nights,rech,act,exs})
   }catch(e){if(e.message==='auth'){await env.STORE.delete('token');return json(env,{error:'not_connected'},409)}return json(env,{error:'polar'},502)}}

  if(p==='/disconnect'&&req.method==='POST'){await env.STORE.delete('token');return json(env,{ok:true})}
  return json(env,{error:'not_found'},404)
 }
};
